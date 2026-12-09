// DAPC > CheckList (ESPECIFICACAO.md, 5.4 "Tela CheckList da DAPC"): a lista de verificação do planejamento de cada
// demanda. A lista das demandas abre nas da pessoa (como o Acompanhamento); tocar abre a lista inteira na tela.
// Editam o titular, o suplente, a CCA e a Coordenação; os demais só leem. A gravação é automática.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  avisoDoPapel, camposDaResposta, contratoSugerido, diaLocal, faltaParaConcluir, itensDaLista, modeloDoContrato, papelNoChecklist,
  precisaJustificativa, progresso, respostaCompleta,
  situacaoDoChecklist, TIPOS_CHECKLIST, tipoSugerido, type DadosChecklist, type ItemChecklist,
} from '../../dominio/checklist';
import { filtroInicial, passaNoFiltro } from '../../dominio/acompanhamento';
import { anoPadrao, anosDisponiveis, normalizar } from '../../dominio/contratacoes';
import { type Demanda, demandasDaTela } from '../../dominio/fichas';
import { ETAPAS } from '../../dominio/linha';
import type { Checklist, LinhaProducao, RespostaChecklist } from '../../dominio/tipos';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { listarTodos } from '../../dados/repositorio';
import { baixarRelatorioChecklist, concluirChecklist, reabrirChecklist, salvarChecklist, type RespostaChecklistServidor } from '../acoes/checklist';
import { useEstado } from '../estado';
import { IconeTarefas } from '../icones';
import { irPara } from '../rotas';
import { useUsuario } from '../sessao';
import { usePedido } from '../paineis/usePedido';

/** Pedido de outra tela (atalho no painel da Linha de produção): abrir a lista desta demanda. */
// Vale por alguns segundos (a tela pode ser montada mais de uma vez enquanto troca), e sai ao voltar à lista.
let pedidoAbrir: { id: string; em: number } | null = null;
export function abrirNoChecklist(id: string) {
  pedidoAbrir = { id, em: Date.now() };
  irPara('dapc-checklist');
}
const pedidoValido = () => (pedidoAbrir && Date.now() - pedidoAbrir.em < 5000 ? pedidoAbrir.id : null);

type Secao = 'preenchimento' | 'nao_iniciado' | 'concluido';
const SECOES: { id: Secao; titulo: string; aberta: boolean }[] = [
  { id: 'preenchimento', titulo: 'Em preenchimento', aberta: true },
  { id: 'nao_iniciado', titulo: 'Não iniciadas', aberta: true },
  { id: 'concluido', titulo: 'Concluídas', aberta: false },
];

const numeroStatus = (d: Demanda) => Number(d.ficha.status.match(/^(\d)/)?.[1] ?? 0);

export function TelaChecklist() {
  const { fecharPainel } = useEstado();
  const [aberta, setAberta] = useState<string | null>(pedidoValido);
  useEffect(() => {
    if (aberta) fecharPainel();
  }, [aberta, fecharPainel]);
  return aberta ? <CarregarChecklist
      key={aberta}
      id={aberta}
      aoVoltar={() => {
        pedidoAbrir = null;
        setAberta(null);
      }}
    /> : <ListaChecklist aoAbrir={setAberta} />;
}

/**
 * Lê do aparelho a lista gravada (e a modalidade e o caminho, para as sugestões) ANTES de montar o formulário: sem isso,
 * a tela começaria vazia e a gravação automática poderia apagar respostas já gravadas.
 */
function CarregarChecklist({ id, aoVoltar }: { id: string; aoVoltar: () => void }) {
  const [inicial, setInicial] = useState<DadosChecklist | null>(null);
  useEffect(() => {
    let ativo = true;
    void Promise.all([listarTodos('checklists'), listarTodos('fichas'), listarTodos('linhas')]).then(([cs, fs, ls]) => {
      if (!ativo) return;
      const linha = ls.find((l) => l.contratacao === id && l.linha === 1);
      setInicial(dadosIniciais(cs.find((c) => c.id === id), fs.find((f) => f.id === id)?.modalidade ?? '', linha));
    });
    return () => {
      ativo = false;
    };
  }, [id]);
  if (!inicial) return <div class="conteudo"><p class="dica">Abrindo a lista…</p></div>;
  return <FormChecklist id={id} inicial={inicial} aoVoltar={aoVoltar} />;
}

/* ---------------- Lista das demandas ---------------- */

function ListaChecklist({ aoAbrir }: { aoAbrir: (id: string) => void }) {
  const usuario = useUsuario();
  const nome = usuario?.nome ?? '';
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const linhas = useEntidade('linhas');
  const checklists = useEntidade('checklists');
  const dapc = useEntidade('dapc');
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [abertas, setAbertas] = useState<Partial<Record<Secao, boolean>>>({});

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const porId = useMemo(() => new Map(checklists.map((c) => [c.id, c])), [checklists]);
  const linhaDe = useMemo(() => new Map(linhas.filter((l) => l.linha === 1).map((l) => [l.contratacao, l])), [linhas]);
  const sinteseDe = useMemo(() => new Map(dapc.map((d) => [d.id, d.sintese])), [dapc]);
  // As demandas em andamento (Status 1 a 3) e qualquer uma que já tenha lista
  const daTela = useMemo(
    () => (ano === null ? [] : demandasDaTela(contratacoes, fichas, viradas, ano).filter((d) => (numeroStatus(d) >= 1 && numeroStatus(d) <= 3) || porId.has(d.contratacao.id))),
    [contratacoes, fichas, viradas, ano, porId],
  );
  const titulares = [...new Set(daTela.map((d) => d.ficha.integrante_titular).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const filtro = escolhido ?? filtroInicial(daTela, nome);
  const termo = normalizar(busca);
  const mostradas = daTela.filter(
    (d) =>
      passaNoFiltro(d, filtro, nome) &&
      (!termo || normalizar([d.contratacao.pgc, d.contratacao.objeto, sinteseDe.get(d.contratacao.id) ?? '', d.ficha.processo_contratacao, d.ficha.processo_origem].join(' ')).includes(termo)),
  );
  const porSecao = (s: Secao) => mostradas.filter((d) => situacaoDoChecklist(porId.get(d.contratacao.id)) === s);

  return (
    <>
      <header class="cabecalho">
        <h1>CheckList {ano ?? ''}</h1>
        <span class="sub">
          {porSecao('preenchimento').length} em preenchimento · {porSecao('concluido').length} {porSecao('concluido').length === 1 ? 'concluída' : 'concluídas'}
        </span>
      </header>
      <div class="conteudo">
        {daTela.length === 0 ? (
          <div class="vazio grande">
            <IconeTarefas />
            <strong>Nenhuma demanda em andamento</strong>
            Aparecem aqui as demandas com Status de 1 a 3 e as que já têm lista de verificação.
          </div>
        ) : (
          <>
            <div class="filtros">
              {anos.length > 1 && (
                <div class="segmentado" role="radiogroup" aria-label="Ano">
                  {anos.map((a) => (
                    <button key={a} role="radio" aria-checked={a === ano} onClick={() => setAno(a)}>
                      {a}
                    </button>
                  ))}
                </div>
              )}
              <input class="campo busca" type="search" placeholder="Buscar por número, objeto ou processo" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
              <select class="campo" aria-label="Integrante" value={filtro} onChange={(e) => setEscolhido(e.currentTarget.value)}>
                <option value="">Todos os integrantes</option>
                <option value="eu">Sou titular</option>
                <option value="eu_suplente">Sou titular ou suplente</option>
                <option value="sem">Sem titular</option>
                {titulares.map((t) => (
                  <option key={t} value={`=${t}`}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {mostradas.length === 0 && (
              <p class="dica">
                Nenhuma demanda com estes filtros.{' '}
                {filtro && (
                  <button class="link-inline" onClick={() => setEscolhido('')}>
                    Ver todos os integrantes
                  </button>
                )}
              </p>
            )}
            <div class="tabela-plano demandas">
              <div class="linha-demanda linha-acomp cabeca" aria-hidden="true">
                <span>Nº</span>
                <span>Objeto · titular</span>
                <span class="ultimo">Etapa</span>
                <span class="situacao">Lista</span>
              </div>
              {SECOES.map((s) => {
                const itens = porSecao(s.id);
                const abertaSecao = itens.length > 0 && (abertas[s.id] ?? (s.aberta || !!termo));
                return (
                  <section key={s.id} class={`secao-demandas chk-${s.id}`} data-aberta={abertaSecao} data-vazia={itens.length === 0}>
                    <button class="secao-topo" aria-expanded={abertaSecao} disabled={itens.length === 0} onClick={() => setAbertas({ ...abertas, [s.id]: !abertaSecao })}>
                      <span class="seta" aria-hidden="true">
                        {abertaSecao ? '▾' : '▸'}
                      </span>
                      {s.titulo}
                      <span class="contagem">{itens.length}</span>
                    </button>
                    {abertaSecao &&
                      itens.map((d) => (
                        <LinhaDaLista
                          key={d.contratacao.id}
                          d={d}
                          c={porId.get(d.contratacao.id)}
                          l={linhaDe.get(d.contratacao.id)}
                          sintese={sinteseDe.get(d.contratacao.id) ?? ''}
                          aoAbrir={() => aoAbrir(d.contratacao.id)}
                        />
                      ))}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function LinhaDaLista({ d, c, l, sintese, aoAbrir }: { d: Demanda; c: Checklist | undefined; l: LinhaProducao | undefined; sintese: string; aoAbrir: () => void }) {
  const { contratacao: k, ficha: f } = d;
  const processo = f.processo_contratacao || f.processo_origem;
  const p = c ? progresso(k.categoria, c) : null;
  return (
    <div
      class="linha-demanda linha-acomp"
      role="button"
      tabIndex={0}
      onClick={aoAbrir}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        aoAbrir();
      }}
    >
      <span class="pgc">{k.pgc}</span>
      <span class="objeto">
        <strong title={k.objeto}>{sintese || k.objeto}</strong>
        <small>
          {f.integrante_titular || 'sem titular'}
          {processo && ` · ${processo}`}
        </small>
      </span>
      <span class="ultimo">{l ? ETAPAS[l.etapa].rotulo : <small>sem etapa</small>}</span>
      <span class="situacao">
        {!c && <small>não iniciada</small>}
        {c?.situacao === 'preenchimento' && p && (
          <small>
            {p.feitos} de {p.total} respondidos{!c.tipo && ' · sem tipo'}
          </small>
        )}
        {c?.situacao === 'concluido' && (
          <small>
            Concluída em {diaLocal(c.concluido_em)}
            {c.concluido_por && ` por ${c.concluido_por}`}
          </small>
        )}
      </span>
    </div>
  );
}

/* ---------------- A lista de uma demanda ---------------- */

const ESPERA_GRAVAR_MS = 1500;
type Gravacao = { estado: 'nada' | 'pendente' | 'gravando' | 'gravado' | 'erro'; hora?: string; erro?: string };

function dadosIniciais(c: Checklist | undefined, modalidade: string, l: LinhaProducao | undefined): DadosChecklist {
  return {
    tipo: c?.tipo || tipoSugerido(modalidade),
    contrato: c?.contrato || contratoSugerido(l?.caminho),
    natureza_tic: c?.natureza_tic ?? '',
    respostas: c?.respostas && !Array.isArray(c.respostas) ? c.respostas : {},
    observacoes: c?.observacoes ?? '',
  };
}

function FormChecklist({ id, inicial, aoVoltar }: { id: string; inicial: DadosChecklist; aoVoltar: () => void }) {
  const usuario = useUsuario();
  const contratacao = useEntidade('contratacoes').find((c) => c.id === id);
  const ficha = useEntidade('fichas').find((f) => f.id === id);
  const linha = useEntidade('linhas').find((l) => l.contratacao === id && l.linha === 1);
  const sintese = useEntidade('dapc').find((d) => d.id === id)?.sintese ?? '';
  const registro = useEntidade('checklists').find((c) => c.id === id);
  const { erro, setErro, ocupado, executar } = usePedido();

  const [d, setD] = useState<DadosChecklist>(inicial);
  const [gravacao, setGravacao] = useState<Gravacao>({ estado: 'nada' });
  const atual = useRef(d);
  const registroRef = useRef(registro);
  registroRef.current = registro;
  const timer = useRef<number | undefined>(undefined);
  const gravando = useRef<Promise<unknown> | null>(null);
  const deNovo = useRef(false);

  const papel = papelNoChecklist(usuario, ficha);
  const concluida = registro?.situacao === 'concluido';
  const editavel = !!papel && !concluida;
  const categoria = contratacao?.categoria ?? '';
  const visiveis = itensDaLista(categoria, d);
  const { feitos, total } = progresso(categoria, d);
  const falta = faltaParaConcluir(categoria, d);
  const sugeridoTipo = !registro?.tipo && !!d.tipo && d.tipo === tipoSugerido(ficha?.modalidade ?? '');
  const sugeridoContrato = !registro?.contrato && !!d.contrato && d.contrato === contratoSugerido(linha?.caminho);

  async function gravarAgora() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (gravando.current) {
      deNovo.current = true;
      return gravando.current;
    }
    if (!contratacao) return;
    setGravacao({ estado: 'gravando' });
    const pedido = salvarChecklist(id, contratacao.ano, registroRef.current, atual.current)
      .then(() => setGravacao({ estado: 'gravado', hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) }))
      .catch((e: unknown) => setGravacao({ estado: 'erro', erro: e instanceof Error ? e.message : String(e) }));
    gravando.current = pedido;
    await pedido;
    gravando.current = null;
    if (deNovo.current) {
      deNovo.current = false;
      await gravarAgora();
    }
  }

  function mudar(mudanca: Partial<DadosChecklist>) {
    if (!editavel) return;
    const novo = { ...atual.current, ...mudanca };
    atual.current = novo;
    setD(novo);
    setGravacao({ estado: 'pendente' });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void gravarAgora(), ESPERA_GRAVAR_MS);
  }

  // Ao sair da tela (ou trocar de demanda), grava o que ficou pendente
  useEffect(
    () => () => {
      if (timer.current !== undefined) void gravarAgora();
    },
    [],
  );

  // A justificativa e os campos ficam guardados na tela ao trocar de resposta (o servidor guarda só o que vale)
  function responder(i: ItemChecklist, r: string) {
    const antes = atual.current.respostas[i.codigo];
    const nova: RespostaChecklist = { r, j: antes?.j ?? '' };
    if (antes?.c) nova.c = antes.c;
    mudar({ respostas: { ...atual.current.respostas, [i.codigo]: nova } });
  }
  function justificar(i: ItemChecklist, j: string) {
    const antes = atual.current.respostas[i.codigo];
    mudar({ respostas: { ...atual.current.respostas, [i.codigo]: { ...antes, r: antes?.r ?? '', j } } });
  }
  function preencher(i: ItemChecklist, chave: string, valor: string) {
    const antes = atual.current.respostas[i.codigo];
    mudar({ respostas: { ...atual.current.respostas, [i.codigo]: { r: antes?.r ?? '', j: antes?.j ?? '', c: { ...antes?.c, [chave]: valor } } } });
  }

  async function voltar() {
    if (timer.current !== undefined || gravando.current) await gravarAgora();
    aoVoltar();
  }

  async function concluir() {
    if (!contratacao) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (gravando.current) await gravando.current;
    const ok = await executar(
      () => concluirChecklist(id, contratacao.ano, registroRef.current, atual.current),
      (r: RespostaChecklistServidor) => ({
        texto: r.marcou_linha
          ? `CheckList concluído. "Lista de verificação" marcada na Linha de produção${r.automaticas?.length ? ' (e a etapa concluiu sozinha)' : ''}.`
          : 'CheckList concluído.',
      }),
    );
    if (ok) setGravacao({ estado: 'nada' });
  }

  const [baixando, setBaixando] = useState(false);
  /** Relatório (PDF) da lista concluída: o servidor monta a partir da cópia congelada. */
  async function baixarPdf() {
    setBaixando(true);
    try {
      await executar(() => baixarRelatorioChecklist(id), () => ({ texto: 'PDF baixado.' }));
    } finally {
      setBaixando(false);
    }
  }

  async function reabrir() {
    if (!registro) return;
    await executar(() => reabrirChecklist(registro), (r: RespostaChecklistServidor) => ({
      texto: r.desmarcou_linha ? 'CheckList reaberto. "Lista de verificação" desmarcada na Linha de produção.' : 'CheckList reaberto.',
    }));
  }

  if (!contratacao) {
    return (
      <div class="conteudo">
        <p class="dica">Demanda não encontrada.</p>
        <button class="botao" onClick={aoVoltar}>
          Voltar à lista
        </button>
      </div>
    );
  }

  const aviso = avisoDoPapel(papel, ficha);
  const modelo = modeloDoContrato(categoria, d.natureza_tic);
  const blocos: { titulo: string; itens: ItemChecklist[] }[] = [];
  visiveis.forEach((i) => {
    const ultimo = blocos[blocos.length - 1];
    if (ultimo && ultimo.titulo === i.bloco) ultimo.itens.push(i);
    else blocos.push({ titulo: i.bloco, itens: [i] });
  });
  let n = 0;

  return (
    <>
      <header class="cabecalho chk-cabecalho">
        <button class="botao fantasma" onClick={() => void voltar()}>
          ← Lista
        </button>
        <div>
          <h1>CheckList · PGC {contratacao.pgc}</h1>
          <span class="sub">{sintese || contratacao.objeto}</span>
        </div>
      </header>
      <div class="conteudo chk-form">
        {aviso && <p class={`chk-aviso${papel ? '' : ' leitura'}`}>{aviso}</p>}
        {concluida && registro && (
          <p class="chk-aviso concluida">
            Lista concluída em {diaLocal(registro.concluido_em)}
            {registro.concluido_por && ` por ${registro.concluido_por}`}
            {registro.papel_conclusao && ` (${registro.papel_conclusao.toLowerCase()})`}. Para mudar, reabra a lista.
          </p>
        )}

        <section class="chk-bloco">
          <h2>Identificação</h2>
          <dl class="chk-ident">
            <dt>Processo</dt>
            <dd>{ficha?.processo_contratacao || ficha?.processo_origem || '—'}</dd>
            <dt>Objeto</dt>
            <dd>{contratacao.objeto}</dd>
            <dt>Categoria</dt>
            <dd>{categoria || '—'}</dd>
            <dt>Modalidade</dt>
            <dd>{ficha?.modalidade || '—'}</dd>
            <dt>Integrante administrativo</dt>
            <dd>{[ficha?.integrante_titular && `${ficha.integrante_titular} (titular)`, ficha?.integrante_suplente && `${ficha.integrante_suplente} (suplente)`].filter(Boolean).join(' · ') || '—'}</dd>
            <dt>Linha de produção</dt>
            <dd>{linha ? ETAPAS[linha.etapa].rotulo : 'sem etapa'}</dd>
          </dl>
        </section>

        <section class="chk-bloco">
          <h2>Tipo de contratação</h2>
          <div class="chk-campos">
            <label class="rotulo">
              Tipo
              <select class="campo" value={d.tipo} disabled={!editavel} onChange={(e) => mudar({ tipo: e.currentTarget.value })}>
                <option value="">Escolha…</option>
                {TIPOS_CHECKLIST.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              {sugeridoTipo && <small>Sugerido pela modalidade da demanda. Confira.</small>}
            </label>
            <div class="rotulo">
              Haverá contrato?
              <div class="segmentado" role="radiogroup" aria-label="Haverá contrato?">
                {(
                  [
                    ['sim', 'Sim, termo de contrato'],
                    ['nao', 'Não (instrumento substituto)'],
                  ] as const
                ).map(([v, r]) => (
                  <button key={v} type="button" role="radio" aria-checked={d.contrato === v} disabled={!editavel} onClick={() => mudar({ contrato: v })}>
                    {r}
                  </button>
                ))}
              </div>
              {sugeridoContrato && <small>Sugerido pelo caminho da Linha de produção. Confira.</small>}
            </div>
            {categoria === 'TIC' && (
              <div class="rotulo">
                A contratação de TIC é
                <div class="segmentado" role="radiogroup" aria-label="Natureza da contratação de TIC">
                  {(['Compra', 'Serviço'] as const).map((v) => (
                    <button key={v} type="button" role="radio" aria-checked={d.natureza_tic === v} disabled={!editavel} onClick={() => mudar({ natureza_tic: v })}>
                      {v}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {blocos.map((b) => (
          <section key={b.titulo} class="chk-bloco">
            <h2>{b.titulo}</h2>
            {b.titulo === 'DCCA (minuta do contrato)' && (
              <p class="dica chk-modelo">
                {modelo
                  ? `Modelo de termo de contrato da AGU: ${modelo} (versão de dezembro/2025), pela categoria da demanda. Os números abaixo seguem este modelo.`
                  : 'Informe acima se a contratação é compra ou serviço para ver os números do modelo de contrato da AGU.'}
                {modelo && categoria === 'Engenharia' && ' Obras e serviços de engenharia têm modelo próprio: confira os números.'}
              </p>
            )}
            {b.itens.map((i) => {
              n += 1;
              const r = d.respostas[i.codigo];
              const pendente = !respostaCompleta(r, i, modelo);
              const ref = i.refs[modelo] ?? '';
              const comum = i.comum[modelo];
              const campos = camposDaResposta(i, r?.r);
              return (
                <div key={i.codigo} class="chk-item" data-pendente={pendente}>
                  <div class="chk-pergunta">
                    <span class="chk-num">{n}</span>
                    <div>
                      <p>
                        {ref && <b class="chk-ref">{ref}</b>}
                        {i.texto}
                      </p>
                      {i.ajuda && <small>{i.ajuda}</small>}
                      {comum && <small class="chk-comum">Comum neste modelo: {comum.toLowerCase()}. Se for diferente, justifique.</small>}
                    </div>
                  </div>
                  {i.opcoes.length > 0 && (
                    <div class="segmentado pequeno chk-resp" role="radiogroup" aria-label={`Resposta do item ${n}`}>
                      {i.opcoes.map((v) => (
                        <button
                          key={v}
                          type="button"
                          role="radio"
                          aria-checked={r?.r === v}
                          disabled={!editavel}
                          class={v === 'N/A' ? 'r-na' : i.justificar.includes(v) || v === 'Excluir' ? 'r-nao' : 'r-sim'}
                          onClick={() => responder(i, v)}
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  )}
                  {campos.length > 0 && (
                    <div class="chk-just chk-prazos">
                      {campos.map((c) => (
                        <label key={c.chave} class="rotulo">
                          {c.rotulo} (obrigatório)
                          {c.opcoes.length ? (
                            <select class="campo" value={r?.c?.[c.chave] ?? ''} disabled={!editavel} onChange={(e) => preencher(i, c.chave, e.currentTarget.value)}>
                              <option value="">Escolha…</option>
                              {c.opcoes.map((o) => (
                                <option key={o} value={o}>
                                  {o}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input class="campo" maxLength={300} value={r?.c?.[c.chave] ?? ''} disabled={!editavel} onInput={(e) => preencher(i, c.chave, e.currentTarget.value)} />
                          )}
                        </label>
                      ))}
                    </div>
                  )}
                  {precisaJustificativa(i, r?.r, modelo) && r && (
                    <label class="rotulo chk-just">
                      Justificativa (obrigatória)
                      <textarea class="campo" rows={2} maxLength={1500} value={r.j} disabled={!editavel} onInput={(e) => justificar(i, e.currentTarget.value)} />
                    </label>
                  )}
                </div>
              );
            })}
          </section>
        ))}
        {!d.tipo && <p class="dica">Escolha o tipo de contratação para ver todos os itens que valem para esta demanda.</p>}

        <section class="chk-bloco">
          <h2>Observações</h2>
          <textarea class="campo" rows={4} maxLength={4000} value={d.observacoes} disabled={!editavel} placeholder={editavel ? 'Opcional' : ''} onInput={(e) => mudar({ observacoes: e.currentTarget.value })} />
        </section>

        {registro && registro.historico.length > 0 && (
          <section class="chk-bloco chk-historico">
            <h2>Quem mexeu</h2>
            <ul>
              {registro.historico
                .slice()
                .reverse()
                .slice(0, 8)
                .map((h, k) => (
                  <li key={k}>
                    {diaLocal(h.data)} · {h.nome}
                    {h.papel && ` (${h.papel.toLowerCase()})`} · {h.acao}
                  </li>
                ))}
            </ul>
          </section>
        )}
      </div>

      <footer class="chk-rodape">
        <span class="chk-progresso">
          <strong>
            {feitos} de {total}
          </strong>{' '}
          respondidos
          <small>
            {gravacao.estado === 'pendente' && 'alterações a gravar…'}
            {gravacao.estado === 'gravando' && 'gravando…'}
            {gravacao.estado === 'gravado' && `gravado às ${gravacao.hora}`}
            {gravacao.estado === 'erro' && <span class="texto-alerta">não gravado: {gravacao.erro}</span>}
          </small>
        </span>
        {erro && (
          <span class="erros" role="alert">
            {erro}
            <button class="link-inline" onClick={() => setErro('')}>
              fechar
            </button>
          </span>
        )}
        {editavel && (
          <button class="botao primario" disabled={ocupado || !!falta} title={falta || 'Concluir a lista'} onClick={() => void concluir()}>
            Concluir
          </button>
        )}
        {concluida && (
          <button class="botao primario" disabled={ocupado} onClick={() => void baixarPdf()}>
            {baixando ? 'Gerando o PDF…' : 'Baixar PDF'}
          </button>
        )}
        {concluida && papel && (
          <button class="botao" disabled={ocupado} onClick={() => void reabrir()}>
            Reabrir
          </button>
        )}
        {editavel && falta && <small class="chk-falta">{falta}</small>}
      </footer>
    </>
  );
}
