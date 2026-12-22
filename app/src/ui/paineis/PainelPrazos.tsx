// Painel lateral da tela Prazos: os prazos de uma demanda. Todos veem; só a Coordenação altera (o servidor confere).
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { AtoPrazo, Prazo } from '../../dominio/tipos';
import { editaTudo } from '../../dominio/acesso';
import { dataBR } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import {
  ATOS, dataCompleta, datasDaLista, definicao, descreverDuracao, descreverHistorico, DILACAO_TR, limiteDoPrazo, limiteLivre, MIN_JUSTIFICATIVA, proximoAto, rotuloPrazo,
  situacaoDoPrazo, somarDiasUteis,
} from '../../dominio/prazos';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { SeloPrazo } from '../telas/TelaPrazos';
import { corrigirInicio, entregarPrazo, excluirPrazo, iniciarPrazo, justificarAtraso, prorrogarPrazo, reabrirPrazo, salvarAcao } from '../acoes/prazos';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const fmtQuando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** Formulário aberto no painel (um por vez). */
type Aberto = { tipo: 'entregar' | 'prorrogar' | 'justificar' | 'inicio'; id: string } | { tipo: 'novo'; ato: AtoPrazo | '' } | null;

export function PainelPrazos({ id }: { id: string }) {
  const { avisar, perguntar, abrirPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  const contratacoes = useEntidade('contratacoes');
  const todos = useEntidade('prazos');
  const historico = useEntidade('prazos_historico');
  const acoes = useEntidade('prazos_acoes');
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);

  const contratacao = contratacoes.find((c) => c.id === id);
  const prazos = todos
    .filter((p) => p.contratacao === id && p.situacao === 'ativo')
    .sort((a, b) => ordem(a) - ordem(b) || a.inicio.localeCompare(b.inicio) || a.criado_em.localeCompare(b.criado_em));
  const instrucao = prazos.find((p) => p.ato === 'instrucao');
  const acaoSalva = acoes.find((a) => a.id === id)?.acao ?? '';

  const [aberto, setAberto] = useState<Aberto>(null);
  const [data, setData] = useState('');
  const [texto, setTexto] = useState('');
  /** Data-limite da fase externa, no formulário "Iniciar um prazo". */
  const [limite, setLimite] = useState('');
  const [acao, setAcao] = useState(acaoSalva);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setAberto(null);
    setErro('');
  }, [id]);
  useEffect(() => setAcao(acaoSalva), [id, acaoSalva]);

  if (!contratacao) return <p class="dica">Demanda não encontrada.</p>;

  const abrir = (a: Aberto, dataInicial = '') => {
    setAberto(a);
    setData(dataInicial);
    setTexto('');
    setLimite('');
    setErro('');
  };

  /** Executa um pedido ao servidor; devolve se deu certo. */
  /** O formulário fecha na hora; o servidor confirma em seguida (F09). Se recusar, o motivo aparece na tela. */
  async function executar(pedido: () => Promise<void>, aviso: string): Promise<boolean> {
    setOcupado(true);
    setErro('');
    setAberto(null);
    try {
      await pedido();
      avisar({ texto: aviso });
      return true;
    } catch (e) {
      setErro(mensagem(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function aoEntregar(p: Prazo) {
    const entrega = data;
    if (!(await executar(() => entregarPrazo(p.id, entrega), `${rotuloPrazo(p)}: entregue`))) return;
    // Sugere começar o prazo seguinte; a Coordenação confirma, muda a data ou deixa para depois
    const proximo = proximoAto(p.ato);
    if (!proximo || prazos.some((x) => x.ato === proximo)) return;
    const d = definicao(proximo);
    const r = await perguntar(
      `Iniciar o prazo seguinte?`,
      [
        { valor: 'sim', rotulo: `Iniciar em ${dataBR(entrega)}`, estilo: 'primario' },
        { valor: 'data', rotulo: 'Escolher outra data' },
      ],
      `${d.rotulo} — ${descreverDuracao(d)}. Contando de ${dataBR(entrega)}, vence em ${dataBR(somarDiasUteis(entrega, d.dias, lista))}.`,
    );
    if (r === 'sim') await executar(() => iniciarPrazo(id, proximo, entrega), `${d.rotulo}: iniciado`);
    if (r === 'data') abrir({ tipo: 'novo', ato: proximo }, entrega);
  }

  async function aoExcluir(p: Prazo) {
    const extra = p.ato === 'etp' ? ' A contagem informativa dos 90 dias sai junto.' : '';
    const ok = await perguntar(
      `Excluir o prazo?`,
      [{ valor: 'sim', rotulo: 'Excluir', estilo: 'perigo' }],
      `${rotuloPrazo(p)}. Use só se foi iniciado por engano; a exclusão fica no histórico.${extra}`,
    );
    if (ok) await executar(() => excluirPrazo(p.id), `${rotuloPrazo(p)}: excluído`);
  }

  const desfazerEntrega = (p: Prazo) => executar(() => reabrirPrazo(p.id), `${rotuloPrazo(p)}: em aberto de novo`);

  const botoes = (rotulo: string, aoConfirmar: () => unknown, pronto: boolean) => (
    <div class="linha">
      <button type="button" class="botao" disabled={ocupado} onClick={() => abrir(null)}>
        Cancelar
      </button>
      <button type="button" class="botao primario" disabled={ocupado || !pronto} onClick={() => void aoConfirmar()}>
        {ocupado ? 'Salvando…' : rotulo}
      </button>
    </div>
  );

  const campoData = (rotulo: string, max?: string) => (
    <label class="rotulo">
      {rotulo}
      <input class="campo" type="date" value={data} max={max} disabled={ocupado} onInput={(e) => setData(e.currentTarget.value)} />
    </label>
  );

  const campoMotivo = (
    <label class="rotulo">
      Justificativa (obrigatória)
      <textarea class="campo" rows={3} maxLength={500} value={texto} disabled={ocupado} onInput={(e) => setTexto(e.currentTarget.value)} />
      <small>Fica no histórico, visível a toda a CCA. Não escreva dados pessoais.</small>
    </label>
  );
  const motivoOk = texto.trim().length >= MIN_JUSTIFICATIVA;

  function formulario(p: Prazo) {
    if (!aberto || aberto.tipo === 'novo' || aberto.id !== p.id) return null;
    const s = situacaoDoPrazo(p, hoje, lista);
    return (
      <div class="form-prazo">
        {aberto.tipo === 'entregar' && (
          <>
            {campoData('Entregue em', hoje)}
            {botoes('Marcar entrega', () => aoEntregar(p), dataCompleta(data))}
          </>
        )}
        {aberto.tipo === 'inicio' && (
          <>
            {campoData(definicao(p.ato).inicio, p.ato === 'orientacao' ? undefined : hoje)}
            {botoes('Corrigir data', () => executar(() => corrigirInicio(p.id, data), 'Data corrigida'), dataCompleta(data))}
          </>
        )}
        {aberto.tipo === 'prorrogar' && (
          <>
            <p class="dica">
              Vence em <strong>{dataBR(s.limite)}</strong>.
            </p>
            {p.ato === 'tr' && (
              <button type="button" class="botao" disabled={ocupado} onClick={() => setData(somarDiasUteis(s.limite, DILACAO_TR, lista))}>
                + {DILACAO_TR} dias úteis (§ 3º: pesquisa complexa ou mais de 20 itens)
              </button>
            )}
            {campoData('Nova data')}
            {campoMotivo}
            {botoes('Prorrogar', () => executar(() => prorrogarPrazo(p.id, data, texto), `${rotuloPrazo(p)}: prorrogado`), dataCompleta(data) && motivoOk)}
          </>
        )}
        {aberto.tipo === 'justificar' && (
          <>
            <p class="dica">A data não muda; o atraso deixa de contar como pendência.</p>
            {campoMotivo}
            {botoes('Justificar atraso', () => executar(() => justificarAtraso(p.id, texto), 'Atraso justificado'), motivoOk)}
          </>
        )}
        {erro && <p class="erros" role="alert">{erro}</p>}
      </div>
    );
  }

  const disponiveis = ATOS.filter((a) => a.ato !== 'instrucao' && (a.ato === 'outro' || !prazos.some((p) => p.ato === a.ato)));
  const doHistorico = historico.filter((h) => h.contratacao === id).sort((a, b) => b.data.localeCompare(a.data));
  const descricaoDe = new Map(todos.map((p) => [p.id, p.descricao]));
  const novo = aberto?.tipo === 'novo' ? aberto : null;
  const defNovo = novo?.ato ? definicao(novo.ato) : null;

  return (
    <div class="formulario">
      <AvisoInstrucao p={instrucao} hoje={hoje} lista={lista} />
      {instrucao && coord && !instrucao.entregue_em && (
        <div class="linha">
          <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir({ tipo: 'prorrogar', id: instrucao.id })}>
            Prorrogar os 90 dias
          </button>
        </div>
      )}
      {instrucao && formulario(instrucao)}

      <fieldset>
        <legend>Prazos{!coord && <small> (somente leitura)</small>}</legend>
        {prazos.every((p) => p.ato === 'instrucao') && <p class="dica">Nenhum prazo iniciado nesta demanda.</p>}
        {prazos
          .filter((p) => p.ato !== 'instrucao')
          .map((p) => {
            const a = definicao(p.ato);
            const s = situacaoDoPrazo(p, hoje, lista);
            return (
              <div key={p.id} class="cartao-prazo">
                <div class="cartao-prazo-topo">
                  <strong>{rotuloPrazo(p)}</strong>
                  <SeloPrazo s={s} />
                </div>
                <small>
                  {a.etapa} · {descreverDuracao(a)}
                </small>
                <ul class="info-lista">
                  <li>
                    <span>{a.inicio}</span>
                    <strong>{dataBR(p.inicio)}</strong>
                  </li>
                  <li>
                    <span>Até{p.prorrogado_para && !limiteLivre(p.ato) ? ' (prorrogado)' : ''}</span>
                    <strong>{dataBR(s.limite)}</strong>
                  </li>
                  {p.entregue_em && (
                    <li>
                      <span>Entregue em</span>
                      <strong>{dataBR(p.entregue_em)}</strong>
                    </li>
                  )}
                  {p.justificativa && !p.entregue_em && (
                    <li>
                      <span>Justificativa</span>
                      <strong>{p.justificativa}</strong>
                    </li>
                  )}
                </ul>
                {coord && !(aberto && aberto.tipo !== 'novo' && aberto.id === p.id) && (
                  <div class="linha acoes-prazo">
                    {!p.entregue_em && (
                      <button type="button" class="botao primario" disabled={ocupado} onClick={() => abrir({ tipo: 'entregar', id: p.id }, hoje)}>
                        Marcar entrega
                      </button>
                    )}
                    {!p.entregue_em && (
                      <button type="button" class="botao" disabled={ocupado} onClick={() => abrir({ tipo: 'prorrogar', id: p.id })}>
                        Prorrogar
                      </button>
                    )}
                    {s.tipo === 'atrasado' && (
                      <button type="button" class="botao" disabled={ocupado} onClick={() => abrir({ tipo: 'justificar', id: p.id })}>
                        Justificar atraso
                      </button>
                    )}
                    {p.entregue_em && (
                      <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => void desfazerEntrega(p)}>
                        Desfazer entrega
                      </button>
                    )}
                    <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir({ tipo: 'inicio', id: p.id }, p.inicio)}>
                      Corrigir data
                    </button>
                    <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => void aoExcluir(p)}>
                      Excluir
                    </button>
                  </div>
                )}
                {formulario(p)}
              </div>
            );
          })}
      </fieldset>

      {coord && !novo && (
        <button type="button" class="botao" disabled={ocupado} onClick={() => abrir({ tipo: 'novo', ato: '' }, hoje)}>
          Iniciar um prazo
        </button>
      )}
      {coord && novo && (
        <div class="form-prazo">
          <label class="rotulo">
            Qual prazo
            <select class="campo" value={novo.ato} disabled={ocupado} onChange={(e) => setAberto({ tipo: 'novo', ato: e.currentTarget.value as AtoPrazo | '' })}>
              <option value="">Escolha…</option>
              {disponiveis.map((a) => (
                <option key={a.ato} value={a.ato}>
                  {a.etapa}: {a.rotulo}
                </option>
              ))}
            </select>
          </label>
          {defNovo && (
            <>
              {novo.ato === 'outro' && (
                <label class="rotulo">
                  O que precisa ser feito
                  <input class="campo" maxLength={120} placeholder="Autorização do ETP" value={texto} disabled={ocupado} onInput={(e) => setTexto(e.currentTarget.value)} />
                </label>
              )}
              {campoData(defNovo.inicio, novo.ato === 'orientacao' ? undefined : hoje)}
              {defNovo.contagem === 'livre' && (
                <label class="rotulo">
                  Data-limite
                  <input class="campo" type="date" value={limite} min={data || undefined} disabled={ocupado} onInput={(e) => setLimite(e.currentTarget.value)} />
                </label>
              )}
              <p class="dica">
                {descreverDuracao(defNovo)}
                {dataCompleta(data) && defNovo.contagem !== 'livre' && (
                  <> · vence em <strong>{dataBR(limiteDoPrazo({ ato: defNovo.ato, inicio: data, prorrogado_para: '' }, lista))}</strong></>
                )}
                {novo.ato === 'etp' && '. Começa também a contagem informativa dos 90 dias.'}
              </p>
            </>
          )}
          {erro && <p class="erros" role="alert">{erro}</p>}
          {botoes(
            'Iniciar',
            () => executar(() => iniciarPrazo(id, novo.ato as AtoPrazo, data, novo.ato === 'outro' ? texto : '', defNovo?.contagem === 'livre' ? limite : ''), 'Prazo iniciado'),
            !!defNovo && dataCompleta(data) && (novo.ato !== 'outro' || texto.trim().length >= 3) && (defNovo.contagem !== 'livre' || (dataCompleta(limite) && limite > data)),
          )}
        </div>
      )}
      {erro && !aberto && <p class="erros" role="alert">{erro}</p>}

      <fieldset>
        <legend>Ação / cobrança</legend>
        {coord ? (
          <>
            <textarea class="campo" rows={2} maxLength={500} aria-label="Ação ou cobrança" value={acao} disabled={ocupado} onInput={(e) => setAcao(e.currentTarget.value)} />
            {acao.trim() !== acaoSalva && (
              <button type="button" class="botao primario" disabled={ocupado} onClick={() => void executar(() => salvarAcao(id, acao), 'Ação salva')}>
                {ocupado ? 'Salvando…' : 'Salvar ação'}
              </button>
            )}
          </>
        ) : (
          <p class="dica">{acaoSalva || 'Nenhuma ação registrada.'}</p>
        )}
      </fieldset>

      <fieldset>
        <legend>Histórico</legend>
        {doHistorico.length === 0 && <p class="dica">Nada registrado ainda.</p>}
        <ul class="historico-prazos">
          {doHistorico.map((h) => (
            <li key={h.id} class={h.tipo === 'prorrogacao' ? 'destaque' : ''}>
              {descreverHistorico(h, descricaoDe.get(h.prazo) ?? '')}
              {h.motivo && h.tipo !== 'inicio' && h.tipo !== 'exclusao' && <em>“{h.motivo}”</em>}
              <small>
                {fmtQuando.format(new Date(h.data))} · {h.usuario}
              </small>
            </li>
          ))}
        </ul>
      </fieldset>

      <button type="button" class="botao fantasma" onClick={() => abrirPainel({ tipo: 'demanda', id })}>
        Abrir a ficha da demanda
      </button>
    </div>
  );
}

const POSICAO = new Map(ATOS.map((a, i) => [a.ato, i]));
const ordem = (p: Prazo) => POSICAO.get(p.ato) ?? 99;

/** Os 90 dias: só informação, sem cor de alerta. */
function AvisoInstrucao({ p, hoje, lista }: { p: Prazo | undefined; hoje: string; lista: ReadonlySet<string> }) {
  if (!p) return <p class="dica">Sem portaria da equipe registrada: inicie o prazo do ETP com a data da portaria.</p>;
  const s = situacaoDoPrazo(p, hoje, lista);
  const passou = s.dias < 0;
  return (
    <p class="info-90">
      Portaria da equipe em <strong>{dataBR(p.inicio)}</strong> · 90 dias corridos{p.prorrogado_para ? ', prorrogados,' : ''} até{' '}
      <strong>{dataBR(s.limite)}</strong>
      <small>
        {s.dias === 0 ? 'Termina hoje' : passou ? `Passaram ${-s.dias} ${s.dias === -1 ? 'dia' : 'dias'}` : `Faltam ${s.dias} ${s.dias === 1 ? 'dia' : 'dias'}`}. Só
        informativo: não gera alerta.
      </small>
    </p>
  );
}
