// Linha de produção (ESPECIFICACAO.md, seção 5): os processos em colunas, uma por etapa. Tocar no cartão abre o painel.
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import { anoPadrao, anosDisponiveis, dataBR, normalizar } from '../../dominio/contratacoes';
import { type Demanda, demandasDaTela } from '../../dominio/fichas';
import { hojeISO } from '../../dominio/datas';
import { acabouDeChegar, COLUNAS, diasNaEtapa, ETAPAS, montarQuadro, prazoMaisUrgente, rotuloAreas, statusDiverge, type Cartao } from '../../dominio/linha';
import { datasDaLista, rotuloPrazo } from '../../dominio/prazos';
import type { Area } from '../../dominio/acesso';
import { editaTudo } from '../../dominio/acesso';
import type { LinhaProducao } from '../../dominio/tipos';
import { useAgora, useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { IconeAlerta, IconeFluxo } from '../icones';
import { SeloPrazo } from './TelaPrazos';

type Lateral = 'sem_processo' | 'suspensas' | 'concluidas' | 'encerradas';
/** Fora das etapas: numa faixa só, no alto e fechada, para todos saberem que existem (decidido 02/12/2026). */
const LATERAIS: { id: Lateral; titulo: string }[] = [
  { id: 'sem_processo', titulo: 'Sem processo' },
  { id: 'concluidas', titulo: 'Concluídas' },
  { id: 'suspensas', titulo: 'Suspensas' },
  { id: 'encerradas', titulo: 'Encerradas na virada do ano' },
];

export function TelaLinha() {
  const { abrirPainel, painel } = useEstado();
  const usuario = useUsuario();
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const linhas = useEntidade('linhas');
  const prazos = useEntidade('prazos');
  const feriados = useEntidade('feriados');
  const dapc = useEntidade('dapc');
  const hoje = hojeISO(useAgora());
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [titular, setTitular] = useState('');
  const [minha, setMinha] = useState(false);
  const [abertas, setAbertas] = useState<Partial<Record<Lateral, boolean>>>({});
  const [foraAberta, setForaAberta] = useState<boolean | null>(null);

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const demandas = useMemo(() => (ano === null ? [] : demandasDaTela(contratacoes, fichas, viradas, ano)), [contratacoes, fichas, viradas, ano]);
  const quadro = useMemo(() => montarQuadro(demandas, linhas), [demandas, linhas]);
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);
  // Nome curto que a DAPC dá à demanda (Dados da DAPC): no cartão, no lugar do objeto do PNCP
  const sinteseDe = useMemo(() => new Map(dapc.map((d) => [d.id, d.sintese])), [dapc]);
  const titulares = [...new Set(demandas.map((d) => d.ficha.integrante_titular).filter(Boolean))].sort();

  const minhas: Area[] = usuario ? [...usuario.areas, ...(editaTudo(usuario) ? (['CCA'] as Area[]) : [])] : [];
  const ehMinha = (areas: Area[]) => areas.some((a) => minhas.includes(a));
  const termo = normalizar(busca);
  const visivel = ({ contratacao: c, ficha: f }: Demanda) =>
    (!titular || f.integrante_titular === titular) &&
    (!termo || normalizar([c.pgc, c.id, c.objeto, sinteseDe.get(c.id) ?? '', f.ud, f.processo_contratacao, f.processo_origem].join(' ')).includes(termo));

  const colunas = COLUNAS.map((e) => ({ etapa: e, itens: quadro.colunas[e].filter((c) => visivel(c.demanda)) })).filter((c) => !minha || ehMinha(ETAPAS[c.etapa].areas));
  const semEtapa = minha && !editaTudo(usuario) ? [] : quadro.sem_etapa.filter(visivel);
  const total = COLUNAS.reduce((n, e) => n + quadro.colunas[e].length, 0);
  const abrir = (id: string) => abrirPainel({ tipo: 'linha', id });
  const aberto = (id: string) => painel?.tipo === 'linha' && painel.id === id;
  const fora = LATERAIS.map((l) => ({ ...l, itens: (quadro[l.id] as (Demanda & { linha?: LinhaProducao })[]).filter(visivel) }));
  const totalFora = fora.reduce((n, l) => n + l.itens.length, 0);
  // Fechada ao entrar; com busca, abre sozinha se achar algo aqui
  const grupoAberto = totalFora > 0 && (foraAberta ?? !!termo);

  return (
    <>
      <header class="cabecalho">
        <h1>Linha de produção {ano ?? ''}</h1>
        <span class="sub">
          {total} {total === 1 ? 'processo' : 'processos'} nas etapas · {quadro.sem_etapa.length} sem etapa
        </span>
      </header>
      <div class="conteudo">
        {quadro.divergentes.length > 0 && (
          <p class="alerta alerta-limite">
            <IconeAlerta />
            <span>
              Status diferente da etapa em{' '}
              {quadro.divergentes.map((c, i) => (
                <span key={c.linha.id}>
                  {i > 0 && ', '}
                  <button class="link-inline" onClick={() => abrir(c.demanda.contratacao.id)}>
                    {c.demanda.contratacao.pgc}
                  </button>
                </span>
              ))}
              . A etapa não muda sozinha: confira qual dos dois está certo.
            </span>
          </p>
        )}
        {demandas.length === 0 ? (
          <div class="vazio grande">
            <IconeFluxo />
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
              <select class="campo" aria-label="Titular" value={titular} onChange={(e) => setTitular(e.currentTarget.value)}>
                <option value="">Todos os titulares</option>
                {titulares.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              {minhas.length > 0 && (
                <button class="chip" aria-pressed={minha} onClick={() => setMinha(!minha)}>
                  Só a minha área
                </button>
              )}
            </div>

            <section class="secao-demandas sp-sem_prazo fora-da-linha" data-aberta={grupoAberto} data-vazia={totalFora === 0}>
              <button class="secao-topo" aria-expanded={grupoAberto} disabled={totalFora === 0} onClick={() => setForaAberta(!grupoAberto)}>
                <span class="seta" aria-hidden="true">
                  {grupoAberto ? '▾' : '▸'}
                </span>
                {quadro.encerradas.length ? 'Concluídas, suspensas, sem processo e encerradas' : 'Concluídas, suspensas e sem processo'}
                <span class="contagem">{totalFora}</span>
              </button>
              {grupoAberto &&
                fora.map(({ id, titulo, itens }) => {
                  const aberta = itens.length > 0 && (abertas[id] ?? !!termo);
                  return (
                    <section key={id} class="secao-demandas sp-sem_prazo" data-aberta={aberta} data-vazia={itens.length === 0}>
                      <button class="secao-topo" aria-expanded={aberta} disabled={itens.length === 0} onClick={() => setAbertas({ ...abertas, [id]: !aberta })}>
                        <span class="seta" aria-hidden="true">
                          {aberta ? '▾' : '▸'}
                        </span>
                        {titulo}
                        <span class="contagem">{itens.length}</span>
                      </button>
                      {aberta && (
                        <div class="grade-cartoes">
                          {itens.map((d) => (
                            <CartaoSimples key={d.linha?.id ?? d.contratacao.id} d={d} sintese={sinteseDe.get(d.contratacao.id) ?? ''} atual={aberto(d.contratacao.id)} aoAbrir={() => abrir(d.contratacao.id)} />
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
            </section>

            <section class="secao-demandas s-em_andamento em-andamento-linha" data-aberta="true">
              <div class="secao-topo">
                Processos em andamento
                <span class="contagem">{semEtapa.length + colunas.reduce((n, c) => n + c.itens.length, 0)}</span>
              </div>
            <div class="quadro">
              {semEtapa.length > 0 && (
                <Coluna titulo="Sem etapa" areas="Coordenação registra" quantidade={semEtapa.length} extra="sem-etapa">
                  {semEtapa.map((d) => (
                    <CartaoSimples key={d.contratacao.id} d={d} sintese={sinteseDe.get(d.contratacao.id) ?? ''} atual={aberto(d.contratacao.id)} aoAbrir={() => abrir(d.contratacao.id)} />
                  ))}
                </Coluna>
              )}
              {colunas.map(({ etapa, itens }) => (
                <Coluna key={etapa} titulo={`${etapa} ${ETAPAS[etapa].rotulo}`} areas={rotuloAreas(ETAPAS[etapa].areas)} quantidade={itens.length} extra={ehMinha(ETAPAS[etapa].areas) ? 'minha' : ''}>
                  {itens.map((c) => (
                    <CartaoProcesso key={c.linha.id} c={c} sintese={sinteseDe.get(c.demanda.contratacao.id) ?? ''} hoje={hoje} feriados={lista} prazo={prazoMaisUrgente(prazos, c.linha, hoje, lista)} atual={aberto(c.demanda.contratacao.id)} aoAbrir={() => abrir(c.demanda.contratacao.id)} />
                  ))}
                </Coluna>
              ))}
            </div>
            </section>
          </>
        )}
      </div>
    </>
  );
}

function Coluna({ titulo, areas, quantidade, extra, children }: { titulo: string; areas: string; quantidade: number; extra: string; children: ComponentChildren }) {
  return (
    <section class={`coluna-etapa ${extra}`} data-vazia={quantidade === 0} aria-label={`${titulo}: ${quantidade}`}>
      <header>
        <strong>{titulo}</strong>
        <span class="contagem">{quantidade}</span>
        <small>{areas}</small>
      </header>
      <div class="coluna-cartoes">{children}</div>
    </section>
  );
}

function CartaoProcesso({ c, sintese, hoje, feriados, prazo, atual, aoAbrir }: {
  c: Cartao;
  sintese: string;
  hoje: string;
  feriados: ReadonlySet<string>;
  prazo: ReturnType<typeof prazoMaisUrgente>;
  atual: boolean;
  aoAbrir: () => void;
}) {
  const { contratacao, ficha } = c.demanda;
  const dias = diasNaEtapa(c.linha, hoje);
  const tempo = dias === 0 ? 'hoje' : dias === 1 ? 'há 1 dia' : `há ${dias} dias`;
  return (
    <button class="cartao-etapa" aria-current={atual} onClick={aoAbrir}>
      <span class="pgc">
        {contratacao.pgc}
        {c.linha.linha > 1 && ` · linha ${c.linha.linha}`}
      </span>
      <span class="objeto" title={contratacao.objeto}>{sintese || contratacao.objeto}</span>
      {/* Enxuto (02/12/2026): titular e tempo na etapa; itens e "Falta" ficam no painel */}
      <small>{ficha.integrante_titular ? `${ficha.integrante_titular} · ${tempo}` : tempo}</small>
      <span class="selos">
        {acabouDeChegar(c.linha, hoje, feriados) && <span class="selo-prazo chegou">chegou {dataBR(c.linha.desde).slice(0, 5)}</span>}
        {c.linha.aguardando_limite && <span class="selo-prazo vencendo">Aguardando limite</span>}
        {statusDiverge(c.linha, ficha) && <span class="selo-prazo vencendo">Status: {ficha.status.slice(4)}</span>}
        {prazo && (
          <span class="prazo-cartao">
            <small>
              {rotuloPrazo(prazo.prazo)}
              {prazo.outros > 0 && ` (+${prazo.outros})`}
            </small>
            <SeloPrazo s={prazo.situacao} />
          </span>
        )}
      </span>
    </button>
  );
}

function CartaoSimples({ d, sintese, atual, aoAbrir }: { d: Demanda & { linha?: LinhaProducao }; sintese: string; atual: boolean; aoAbrir: () => void }) {
  return (
    <button class="cartao-etapa" aria-current={atual} onClick={aoAbrir}>
      <span class="pgc">{d.contratacao.pgc}</span>
      <span class="objeto" title={d.contratacao.objeto}>{sintese || d.contratacao.objeto}</span>
      <small>{d.ficha.status}</small>
      {d.linha && d.ficha.status.startsWith('5') && <small>Parou em: {ETAPAS[d.linha.etapa].rotulo}</small>}
    </button>
  );
}
