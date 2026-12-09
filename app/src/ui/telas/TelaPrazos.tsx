// Tela Prazos (ESPECIFICACAO.md, seção 5.5): prazos da Portaria 811 em aberto, pela situação. Tocar abre o painel.
import { useMemo, useState } from 'preact/hooks';
import { anoPadrao, anosDisponiveis, dataBR, normalizar } from '../../dominio/contratacoes';
import { type Demanda, demandasDaTela } from '../../dominio/fichas';
import { hojeISO } from '../../dominio/datas';
import { acimaDoLimite, ATOS, datasDaLista, definicao, descreverSituacao, LIMITE_PROCESSOS, montarListaPrazos, rotuloPrazo, type LinhaPrazo, type SituacaoPrazo } from '../../dominio/prazos';
import { useAgora, useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconeAlerta, IconeCalendario, IconeRelogio } from '../icones';

type Secao = 'atrasados' | 'vencendo' | 'no_prazo' | 'sem_prazo' | 'suspensos' | 'sem_processo';

const SECOES: { id: Secao; titulo: string; aberta: boolean }[] = [
  { id: 'atrasados', titulo: 'Atrasados', aberta: true },
  { id: 'vencendo', titulo: 'Vencendo', aberta: true },
  { id: 'no_prazo', titulo: 'No prazo', aberta: true },
  { id: 'sem_prazo', titulo: 'Sem prazo em aberto', aberta: false },
  { id: 'suspensos', titulo: 'Suspensas', aberta: false },
  { id: 'sem_processo', titulo: 'Sem processo', aberta: false },
];

const ETAPAS = [...new Set(ATOS.filter((a) => a.ato !== 'instrucao').map((a) => a.etapa))];
const ehLinha = (x: LinhaPrazo | Demanda): x is LinhaPrazo => 'prazo' in x;
const daLinha = (x: LinhaPrazo | Demanda): Demanda => (ehLinha(x) ? x.demanda : x);

export function SeloPrazo({ s }: { s: SituacaoPrazo }) {
  return <span class={`selo-prazo ${s.tipo}${s.justificado ? ' justificado' : ''}`}>{descreverSituacao(s)}</span>;
}

export function TelaPrazos() {
  const { abrirPainel, painel } = useEstado();
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const prazos = useEntidade('prazos');
  const acoes = useEntidade('prazos_acoes');
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [integrante, setIntegrante] = useState('');
  const [etapa, setEtapa] = useState('');
  const [abertas, setAbertas] = useState<Partial<Record<Secao, boolean>>>({});

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const demandas = useMemo(() => (ano === null ? [] : demandasDaTela(contratacoes, fichas, viradas, ano)), [contratacoes, fichas, viradas, ano]);
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);
  const secoes = useMemo(() => montarListaPrazos(demandas, prazos, hoje, lista), [demandas, prazos, hoje, lista]);
  const acima = useMemo(() => acimaDoLimite(contratacoes, fichas), [contratacoes, fichas]);
  const acaoDe = useMemo(() => new Map(acoes.map((a) => [a.id, a.acao])), [acoes]);
  const integrantes = [...new Set(demandas.map((d) => d.ficha.integrante_titular).filter(Boolean))].sort();

  const termo = normalizar(busca);
  const visivel = (x: LinhaPrazo | Demanda) => {
    const d = daLinha(x);
    if (integrante && d.ficha.integrante_titular !== integrante) return false;
    if (etapa && !(ehLinha(x) && definicao(x.prazo.ato).etapa === etapa)) return false;
    if (!termo) return true;
    const c = d.contratacao;
    const texto = [c.pgc, c.id, c.objeto, d.ficha.ud, d.ficha.processo_contratacao, d.ficha.processo_origem, acaoDe.get(c.id) ?? '', ehLinha(x) ? rotuloPrazo(x.prazo) : ''];
    return normalizar(texto.join(' ')).includes(termo);
  };

  const pendentes = secoes.atrasados.filter((l) => !l.situacao.justificado).length;
  const justificados = secoes.atrasados.length - pendentes;

  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Prazos {ano ?? ''}</h1>
          <span class="sub">
            <span class={pendentes ? 'texto-alerta' : ''}>
              {pendentes} {pendentes === 1 ? 'atrasado' : 'atrasados'}
            </span>
            {justificados > 0 && ` (e ${justificados} com justificativa)`} · {secoes.vencendo.length} vencendo · {secoes.no_prazo.length} no prazo
          </span>
        </div>
        <button class="botao" onClick={() => abrirPainel({ tipo: 'feriados', id: '' })}>
          <IconeCalendario /> Feriados
        </button>
      </header>
      <div class="conteudo">
        {acima.map((a) => (
          <p key={a.servidor} class="alerta alerta-limite">
            <IconeAlerta />
            <span>
              <strong>{a.servidor}</strong> está em {a.pgcs.length} processos de planejamento ao mesmo tempo (limite: {LIMITE_PROCESSOS} — Portaria 811,
              art. 10): {a.pgcs.join(', ')}.
            </span>
          </p>
        ))}
        {demandas.length === 0 ? (
          <div class="vazio grande">
            <IconeRelogio />
            <strong>Nenhuma demanda ainda</strong>
            Sincronize com o PNCP na tela Plano.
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
              <input class="campo busca" type="search" placeholder="Buscar por número, objeto, UD ou processo" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
              <select class="campo" aria-label="Titular" value={integrante} onChange={(e) => setIntegrante(e.currentTarget.value)}>
                <option value="">Todos os titulares</option>
                {integrantes.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
              <select class="campo" aria-label="Etapa" value={etapa} onChange={(e) => setEtapa(e.currentTarget.value)}>
                <option value="">Todas as etapas</option>
                {ETAPAS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </div>

            <div class="tabela-plano demandas">
              <div class="linha-demanda linha-prazo cabeca" aria-hidden="true">
                <span>Nº</span>
                <span>Objeto · titular</span>
                <span class="nome-prazo">Prazo</span>
                <span class="limite">Até</span>
                <span>Situação</span>
              </div>
              {SECOES.map((s) => {
                const itens = (secoes[s.id] as (LinhaPrazo | Demanda)[]).filter(visivel);
                // Com busca, abre o que tiver resultado (senão a demanda fica escondida numa seção fechada)
                const aberta = itens.length > 0 && (abertas[s.id] ?? (s.aberta || !!termo));
                return (
                  <section key={s.id} class={`secao-demandas sp-${s.id}`} data-aberta={aberta} data-vazia={itens.length === 0}>
                    <button class="secao-topo" aria-expanded={aberta} disabled={itens.length === 0} onClick={() => setAbertas({ ...abertas, [s.id]: !aberta })}>
                      <span class="seta" aria-hidden="true">
                        {aberta ? '▾' : '▸'}
                      </span>
                      {s.titulo}
                      <span class="contagem">{itens.length}</span>
                    </button>
                    {aberta &&
                      itens.map((x) => {
                        const id = daLinha(x).contratacao.id;
                        return (
                          <LinhaDaTela
                            key={ehLinha(x) ? x.prazo.id : id}
                            x={x}
                            acao={acaoDe.get(id) ?? ''}
                            atual={painel?.tipo === 'prazos' && painel.id === id}
                            aoAbrir={() => abrirPainel({ tipo: 'prazos', id })}
                          />
                        );
                      })}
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

function LinhaDaTela({ x, acao, atual, aoAbrir }: { x: LinhaPrazo | Demanda; acao: string; atual: boolean; aoAbrir: () => void }) {
  const { contratacao: c, ficha: f } = daLinha(x);
  return (
    <div
      class="linha-demanda linha-prazo"
      role="button"
      tabIndex={0}
      aria-current={atual}
      onClick={aoAbrir}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        aoAbrir();
      }}
    >
      <span class="pgc">{c.pgc}</span>
      <span class="objeto">
        <strong>{c.objeto}</strong>
        <small>{f.integrante_titular || 'sem titular'}</small>
        {acao && <small class="acao-cobranca">Ação: {acao}</small>}
      </span>
      {ehLinha(x) ? (
        <>
          <span class="nome-prazo">
            {rotuloPrazo(x.prazo)}
            <small>{definicao(x.prazo.ato).etapa}</small>
          </span>
          <span class="limite">
            {dataBR(x.situacao.limite)}
            {x.prazo.prorrogado_para && <small>prorrogado</small>}
          </span>
          <span>
            <SeloPrazo s={x.situacao} />
          </span>
        </>
      ) : (
        <>
          <span class="nome-prazo">—</span>
          <span class="limite">—</span>
          <span class="status-curto">{f.status}</span>
        </>
      )}
    </div>
  );
}
