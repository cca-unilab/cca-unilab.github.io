// Painel lateral da tela da Coordenação: edição da ficha + dados do PNCP (só leitura) logo abaixo.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { STATUS_PCA } from '../../dominio/contratacoes';
import { demandasDoAno, fichaPadrao, mostraIniciarAbertura, processoSeiValido, PRIORIDADES, reposicionar, rotuloPrioridade, SECOES, secaoDe, usaClassificacao } from '../../dominio/fichas';
import { ETAPAS, statusEscolhiveis } from '../../dominio/linha';
import type { Ficha, Prioridade } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { salvarFichas } from '../acoes/fichas';
import { PainelContratacao } from './PainelContratacao';
import { BlocoSei } from './BlocoSei';
import { BlocoEquipe } from './BlocoEquipe';
import { BlocoPartes } from './BlocoPartes';
import { editaTudo, podeEditar } from '../../dominio/acesso';
import { useUsuario } from '../sessao';
import { congelada, rotuloVirada } from '../../dominio/virada';
import { hojeISO } from '../../dominio/datas';
import { registrarNaLinha } from '../acoes/linha';
import { usePedido } from './usePedido';

const numeroStatusTexto = (s: string) => Number(s.match(/^(\d)/)?.[1] ?? 0);

/** Modalidades do sistema atual, usadas se a lista do PCA ainda não chegou (MODALIDADES_PADRAO). */
export const MODALIDADES_PADRAO = [
  'Concorrência Eletrônica', 'Dispensa – demais hipóteses (art. 75)', 'Dispensa Eletrônica – valor (art. 75, I e II)', 'Inexigibilidade (art. 74)', 'Pregão Eletrônico',
  'Pregão Eletrônico – SRP',
]; // nomes de 22/12/2026 (Lei 14.133/2021 e tabela do PNCP)

const fmtValor = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const valorParaTexto = (v: number) => (v ? fmtValor.format(v) : '');

/** "1.234,56" → 1234.56 (vazio → 0; inválido → null). */
export function textoParaValor(t: string): number | null {
  const limpo = t.replace(/[R$\s]/g, '');
  if (!limpo) return 0;
  const n = Number(limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo);
  return isNaN(n) || n < 0 ? null : Math.round(n * 100) / 100;
}

/** Nº do DFD no PGC: "37/2026" (número/ano). */
const DFD_VALIDO = /^\d{1,6}\/\d{4}$/;

/** Texto do campo "Ordem de processamento": o número atual ou para onde a demanda vai ao salvar. */
function descreverOrdem(original: Ficha, form: Ficha): string {
  const secaoNova = secaoDe(form);
  if (secaoDe(original) === secaoNova && original.prioridade === form.prioridade) return original.ordem ? `${original.ordem}º na seção` : '—';
  if (secaoNova === 'nao_classificadas') return 'sem ordem (não classificada)';
  const titulo = SECOES.find((s) => s.id === secaoNova)?.titulo ?? '';
  return `fim do nível ${rotuloPrioridade(form.prioridade)} em ${titulo}`;
}

export function PainelDemanda({ id }: { id: string }) {
  const { avisar, fecharPainel, perguntar } = useEstado();
  const abertura = usePedido();
  const usuario = useUsuario();
  const coord = editaTudo(usuario);
  const editaPesquisa = podeEditar(usuario, 'fichas', 'valor_pesquisa');
  const editaHomologado = podeEditar(usuario, 'fichas', 'valor_homologado');
  const editaDfd = podeEditar(usuario, 'fichas', 'numero_dfd');
  const editaAlgo = coord || editaPesquisa || editaHomologado || editaDfd;
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const opcoes = useEntidade('opcoes');
  const viradas = useEntidade('viradas');
  const naLinha = useEntidade('linhas').find((l) => l.contratacao === id && l.linha === 1);
  const contratacao = contratacoes.find((c) => c.id === id);
  const salva = fichas.find((f) => f.id === id);
  const original: Ficha | null = salva ?? (contratacao ? fichaPadrao(contratacao) : null);

  const [form, setForm] = useState<Ficha | null>(original);
  const [valores, setValores] = useState({ pesquisa: '', homologado: '' });
  const [erro, setErro] = useState('');

  // Recarrega ao trocar de demanda (ou quando a ficha chega do servidor e ainda não foi mexida)
  useEffect(() => {
    setForm(original);
    setValores({ pesquisa: valorParaTexto(original?.valor_pesquisa ?? 0), homologado: valorParaTexto(original?.valor_homologado ?? 0) });
    setErro('');
  }, [id, salva?.atualizado_em]);

  const lista = (chave: string, padrao: string[] = []) => {
    const v = opcoes.find((o) => o.id === chave)?.valores ?? [];
    return v.length ? v : padrao;
  };
  const comAtual = (itens: string[], atual: string) => (atual && !itens.includes(atual) ? [atual, ...itens] : itens);
  const modalidades = useMemo(() => lista('modalidades', MODALIDADES_PADRAO), [opcoes]);
  const integrantes = useMemo(() => lista('integrantes'), [opcoes]);
  const unidades = useMemo(() => lista('unidades'), [opcoes]);

  if (!contratacao || !form || !original) return <p class="dica">Demanda não encontrada.</p>;
  const mudar = (parcial: Partial<Ficha>) => setForm({ ...form, ...parcial });
  // Encerrada na virada do ano (Status 7 ou 8): só consulta
  const fechada = congelada(original);
  const salvaAlgo = editaAlgo && !fechada;

  /** As fichas a gravar (esta e as renumeradas), ou o texto do erro. */
  function fichasParaSalvar(): { alteradas: Ficha[]; originais: Ficha[] } | string {
    const pesquisa = textoParaValor(valores.pesquisa);
    const homologado = textoParaValor(valores.homologado);
    if (pesquisa === null || homologado === null) return 'Valor inválido. Use o formato 1.234,56.';
    const dfd = (form!.numero_dfd ?? '').trim();
    if (dfd && !DFD_VALIDO.test(dfd)) return 'Nº do DFD inválido. Use o formato 37/2026.';
    if (form!.integrante_suplente && form!.integrante_suplente === form!.integrante_titular) {
      return 'O DAPC suplente precisa ser diferente do titular.';
    }
    const demandas = demandasDoAno(contratacoes, fichas, contratacao!.ano);
    // Mudou prioridade ou status (seção): vai para o fim do nível na seção e renumera as outras
    const { ordem: _ordem, ...campos } = form!;
    const alteradas = reposicionar(demandas, id, { ...campos, processo_contratacao: form!.processo_contratacao.trim(), numero_dfd: dfd, valor_pesquisa: pesquisa, valor_homologado: homologado });
    return { alteradas, originais: demandas.map((d) => d.ficha) };
  }

  const mudouAlgo =
    JSON.stringify(form) !== JSON.stringify(original) ||
    valores.pesquisa !== valorParaTexto(original.valor_pesquisa ?? 0) ||
    valores.homologado !== valorParaTexto(original.valor_homologado ?? 0);

  /** "Salvar equipe" e o link do SEI gravam a ficha sem fechar o painel. '' = tudo certo; senão, o motivo. */
  async function gravarSeMudou(): Promise<string> {
    if (!mudouAlgo) return '';
    const r = fichasParaSalvar();
    if (typeof r === 'string') return r;
    if (r.alteradas.length) await salvarFichas(r.alteradas, r.originais);
    return '';
  }

  async function salvar(e: Event) {
    e.preventDefault();
    const r = fichasParaSalvar();
    if (typeof r === 'string') return setErro(r);
    if (!r.alteradas.length) return fecharPainel();
    const desfazer = await salvarFichas(r.alteradas, r.originais);
    avisar({ texto: `Demanda ${contratacao!.pgc} salva`, desfazer });
    fecharPainel();
  }

  /**
   * Botão "Iniciar Abertura" (09/12/2026): salva a ficha com o número digitado e inicia a Abertura com a mesma ação da
   * Linha de produção (registrar, etapa 1, caminho a definir), com a data de hoje. A ficha vai junto na mesma ida ao
   * servidor (a fila é enviada antes do pedido). O número precisa estar no formato do SEI — regra só deste botão.
   */
  async function iniciarAbertura() {
    abertura.setErro('');
    if (!processoSeiValido(form!.processo_contratacao)) {
      return abertura.setErro('Confira o número do processo: o formato é 23282.XXXXXX/AAAA-XX.');
    }
    const r = fichasParaSalvar();
    if (typeof r === 'string') return abertura.setErro(r);
    const ok = await perguntar('Iniciar Abertura?', [{ valor: 'sim', rotulo: 'Iniciar Abertura', estilo: 'primario' }], 'A demanda vai para Em andamento, na Abertura. Continuar?');
    if (!ok) return;
    if (r.alteradas.length) await salvarFichas(r.alteradas, r.originais);
    const feito = await abertura.executar(() => registrarNaLinha(id, 'a_definir', 1, hojeISO(new Date())), `Demanda ${contratacao!.pgc}: Abertura iniciada`);
    if (feito) fecharPainel();
  }

  return (
    <>
      {fechada && (
        <p class="alerta">
          {rotuloVirada(original, viradas)} na virada do ano. Esta demanda é só para consulta{numeroStatusTexto(original.status) === 8 ? '; o trabalho continua no número novo' : ''}.
        </p>
      )}
      <form class="formulario" onSubmit={salvar}>
        <fieldset disabled={!coord || fechada}>
          <legend>Coordenação{!coord && <small> (somente leitura)</small>}</legend>
          <div class="grade-campos">
            {usaClassificacao(form) && (
              <>
                <label class="rotulo">
                  Prioridade
                  <select class="campo" value={String(form.prioridade)} onChange={(e) => mudar({ prioridade: Number(e.currentTarget.value) as Prioridade })}>
                    <option value="0">Não classificada</option>
                    {PRIORIDADES.map((p) => (
                      <option key={p.valor} value={String(p.valor)}>
                        {p.rotulo}
                      </option>
                    ))}
                  </select>
                </label>
                <div class="rotulo">
                  Ordem de processamento
                  <span class="valor-fixo">
                    {descreverOrdem(original, form)}
                  </span>
                </div>
              </>
            )}
            <label class="rotulo inteira">
              Status
              <select class="campo" value={form.status} onChange={(e) => mudar({ status: e.currentTarget.value })}>
                {(fechada ? [original.status] : statusEscolhiveis(naLinha, original.status, STATUS_PCA)).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              {naLinha && (
                <small>
                  {original.status.startsWith('0') ? 'Para recomeçar, use a Linha de produção.' : `Etapa: ${ETAPAS[naLinha.etapa].rotulo}. Os Status 1 a 4 mudam pela Linha de produção.`}
                </small>
              )}
            </label>
            <label class="rotulo inteira">
              Processo de origem da demanda
              <input class="campo" value={form.processo_origem} placeholder="23282.XXXXXX/AAAA-XX" onInput={(e) => mudar({ processo_origem: e.currentTarget.value })} />
            </label>
            <label class="rotulo inteira">
              Processo de contratação
              <input class="campo" value={form.processo_contratacao} placeholder="23282.XXXXXX/AAAA-XX" onInput={(e) => mudar({ processo_contratacao: e.currentTarget.value })} />
            </label>
            {!fechada && mostraIniciarAbertura(original, form, coord) && (
              <div class="rotulo inteira iniciar-abertura">
                <button type="button" class="botao primario" disabled={abertura.ocupado} onClick={() => void iniciarAbertura()}>
                  {abertura.ocupado ? 'Iniciando…' : 'Iniciar Abertura'}
                </button>
                <small>Salva a ficha e coloca a demanda na Abertura, com a data de hoje.</small>
                {abertura.erro && (
                  <p class="erros" role="alert">
                    {abertura.erro}
                  </p>
                )}
              </div>
            )}
          </div>
        </fieldset>

        <BlocoSei id={id} ano={contratacao.ano} antes={gravarSeMudou} />
        <BlocoEquipe
          id={id}
          ficha={original}
          dapc={{
            titular: form.integrante_titular, suplente: form.integrante_suplente, opcoes: integrantes, edita: coord && !fechada, mudou: mudouAlgo,
            mudar, salvar: gravarSeMudou,
          }}
        />

        <fieldset disabled={!coord || fechada}>
          <legend>Modalidade e unidade</legend>
          <div class="grade-campos">
            <label class="rotulo inteira">
              Modalidade
              <select class="campo" value={form.modalidade} onChange={(e) => mudar({ modalidade: e.currentTarget.value })}>
                <option value="">—</option>
                {comAtual(modalidades, form.modalidade).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label class="rotulo inteira">
              UD Centralizadora
              <select class="campo" value={form.ud} onChange={(e) => mudar({ ud: e.currentTarget.value })}>
                <option value="">—</option>
                {comAtual(unidades, form.ud).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </label>
          </div>
        </fieldset>

        <fieldset disabled={fechada}>
          <legend>DFD e valores</legend>
          <div class="grade-campos">
            <label class="rotulo">
              Nº do DFD <small>(CCA/DAPC)</small>
              {/* Sem texto cinza dentro do campo: parecia já preenchido (09/12/2026). O formato vai na dica abaixo. */}
              <input class="campo" disabled={!editaDfd} value={form.numero_dfd ?? ''} onInput={(e) => mudar({ numero_dfd: e.currentTarget.value })} />
              {editaDfd && <small>Formato: número/ano, ex.: 37/2026</small>}
            </label>
            <span />
            <label class="rotulo">
              Valor de pesquisa <small>(DAPC)</small>
              <input class="campo" inputMode="decimal" placeholder="0,00" disabled={!editaPesquisa} value={valores.pesquisa} onInput={(e) => setValores({ ...valores, pesquisa: e.currentTarget.value })} />
            </label>
            <label class="rotulo">
              Valor homologado <small>(DILIC)</small>
              <input class="campo" inputMode="decimal" placeholder="0,00" disabled={!editaHomologado} value={valores.homologado} onInput={(e) => setValores({ ...valores, homologado: e.currentTarget.value })} />
            </label>
          </div>
        </fieldset>

        {erro && <p class="erros">{erro}</p>}
        <div class="acoes-form">
          <button type="button" class="botao" onClick={fecharPainel}>
            {salvaAlgo ? 'Cancelar' : 'Fechar'}
          </button>
          {salvaAlgo && (
            <button type="submit" class="botao primario">
              Salvar
            </button>
          )}
        </div>
      </form>
      <BlocoPartes c={contratacao} coord={coord} />
      <div class="separador-painel">
        <h3>Dados do PNCP (somente leitura)</h3>
      </div>
      <PainelContratacao id={id} />
    </>
  );
}
