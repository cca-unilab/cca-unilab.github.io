// Tela Calendário de Contratações (ESPECIFICACAO.md, seção 6): Demandas em andamento, previstas e concluídas, no
// padrão do sistema antigo. Só leitura; tocar abre o painel da demanda. Todos veem.
// F14 (07/12/2026): a lista (CalendarioContratacoes) é a mesma da visão de visitante, que não abre nada ao tocar.
import { useMemo, useState } from 'preact/hooks';
import {
  comPreviaDaVirada, distintos, FILTRO_CALENDARIO_VAZIO, GRUPOS_CALENDARIO, montarCalendario, ordenarCalendario, passaNoFiltro, proximaOrdem,
  type ColunaCalendario, type GrupoCalendario, type OrdemCalendario,
} from '../../dominio/calendario';
import { anoPadrao, anosDisponiveis } from '../../dominio/contratacoes';
import type { Contratacao, Ficha, LinhaProducao, Virada } from '../../dominio/tipos';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconeCalendario } from '../icones';

export function TelaCalendario() {
  const { abrirPainel, painel } = useEstado();
  return (
    <CalendarioContratacoes
      contratacoes={useEntidade('contratacoes')}
      fichas={useEntidade('fichas')}
      linhas={useEntidade('linhas')}
      viradas={useEntidade('viradas')}
      anoUso={useAnoEmUso()}
      selecionado={painel?.id}
      aoTocar={(id) => abrirPainel({ tipo: 'demanda', id })}
    />
  );
}

interface PropsCalendario {
  contratacoes: Contratacao[];
  fichas: Ficha[];
  linhas: LinhaProducao[];
  /** Anotações da virada do ano: o calendário do ano seguinte mostra a prévia (09/12/2026). */
  viradas?: Virada[];
  anoUso: number | null;
  /** Demanda com o painel aberto (destaca a linha). */
  selecionado?: string;
  /** Tocar numa demanda. Sem ele (visitante), as linhas não são botões. */
  aoTocar?: (id: string) => void;
}

/** A lista do Calendário de Contratações (equipe e visitante). */
export function CalendarioContratacoes({ contratacoes, fichas, linhas, viradas = [], anoUso, selecionado, aoTocar }: PropsCalendario) {
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [filtro, setFiltro] = useState(FILTRO_CALENDARIO_VAZIO);
  const [recolhidos, setRecolhidos] = useState<Partial<Record<GrupoCalendario, boolean>>>({});
  // Ordenar pelo título da coluna (07/12/2026): vale para os três grupos
  const [ordem, setOrdem] = useState<OrdemCalendario | null>(null);

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const cal = useMemo(() => {
    if (ano === null) return null;
    const p = comPreviaDaVirada(contratacoes, fichas, linhas, viradas, ano);
    return montarCalendario(contratacoes, p.fichas, p.linhas, ano);
  }, [contratacoes, fichas, linhas, viradas, ano]);
  const filtrando = filtro.busca !== '' || filtro.ud !== '' || filtro.categoria !== '';
  const mudar = (campo: keyof typeof filtro, valor: string) => setFiltro({ ...filtro, [campo]: valor });

  if (!cal) {
    return (
      <>
        <header class="cabecalho"><h1>Calendário de Contratações</h1></header>
        <div class="conteudo">
          <div class="vazio grande"><IconeCalendario /><strong>Nenhuma demanda ainda</strong>Sincronize com o PNCP na tela Plano.</div>
        </div>
      </>
    );
  }

  const visiveis = Object.fromEntries(
    GRUPOS_CALENDARIO.map((g) => [g.id, ordenarCalendario(cal[g.id].filter((i) => passaNoFiltro(i, filtro)), ordem)]),
  ) as typeof cal;
  // Título da coluna: tocar ordena (▲), de novo inverte (▼), na terceira volta à ordem de sempre
  const Titulo = ({ coluna, rotulo, classe }: { coluna: ColunaCalendario; rotulo: string; classe?: string }) => {
    const ativa = ordem?.coluna === coluna;
    return (
      <button
        type="button"
        class={`cal-titulo${classe ? ` ${classe}` : ''}${ativa ? ' ativa' : ''}`}
        aria-sort={ativa ? (ordem!.crescente ? 'ascending' : 'descending') : undefined}
        title={ativa && !ordem!.crescente ? 'Voltar à ordem de sempre' : `Ordenar por ${rotulo}`}
        onClick={() => setOrdem(proximaOrdem(ordem, coluna))}
      >
        {rotulo}
        {ativa && <span class="cal-seta" aria-hidden="true">{ordem!.crescente ? '▲' : '▼'}</span>}
      </button>
    );
  };
  const total = GRUPOS_CALENDARIO.reduce((s, g) => s + visiveis[g.id].length, 0);

  return (
    <>
      <header class="cabecalho">
        <h1>Calendário de Contratações {ano}</h1>
        <span class="sub">{total} {total === 1 ? 'demanda' : 'demandas'} no calendário</span>
      </header>
      <div class="conteudo calendario">
        <div class="filtros">
          {anos.length > 1 && (
            <div class="segmentado" role="radiogroup" aria-label="Ano">
              {anos.map((a) => (
                <button key={a} role="radio" aria-checked={a === ano} onClick={() => setAno(a)}>{a}</button>
              ))}
            </div>
          )}
          <input class="campo busca" type="search" placeholder="Buscar por número ou objeto" value={filtro.busca} onInput={(e) => mudar('busca', e.currentTarget.value)} />
          <select class="campo" aria-label="UD Centralizadora" value={filtro.ud} onChange={(e) => mudar('ud', e.currentTarget.value)}>
            <option value="">Todas as UDs</option>
            {distintos(cal, 'ud').map((v) => <option key={v}>{v}</option>)}
          </select>
          <select class="campo" aria-label="Categoria" value={filtro.categoria} onChange={(e) => mudar('categoria', e.currentTarget.value)}>
            <option value="">Todas as categorias</option>
            {distintos(cal, 'categoria').map((v) => <option key={v}>{v}</option>)}
          </select>
          {filtrando && <button class="botao" onClick={() => setFiltro(FILTRO_CALENDARIO_VAZIO)}>Limpar</button>}
        </div>

        {GRUPOS_CALENDARIO.map((g) => {
          const lista = visiveis[g.id];
          const aberto = !recolhidos[g.id];
          return (
            <section key={g.id} class="cal-grupo" data-aberto={aberto}>
              <button class="cal-grupo-topo" aria-expanded={aberto} onClick={() => setRecolhidos({ ...recolhidos, [g.id]: aberto })}>
                <span class="seta" aria-hidden="true">{aberto ? '▾' : '▸'}</span>
                <h2>{g.titulo}</h2>
                <span class="contagem">{lista.length}</span>
              </button>
              {aberto && (
                lista.length === 0 ? (
                  <p class="dica cal-vazio">Nenhuma demanda neste grupo{cal[g.id].length ? ' com os filtros atuais' : ''}.</p>
                ) : (
                  <div class="cal-tabela">
                    <div class="cal-linha cabeca">
                      <Titulo coluna="pgc" rotulo="PGC" />
                      <Titulo coluna="ud" rotulo="UD Centralizadora" />
                      <Titulo coluna="objeto" rotulo="Objeto" />
                      <Titulo coluna="categoria" rotulo="Categoria" classe="cal-categoria" />
                      <Titulo coluna="situacao" rotulo={g.id === 'previstas' ? 'Ordem' : 'Etapa'} />
                    </div>
                    {lista.map((i) => {
                      const celulas = (
                        <>
                          <span class="pgc">{i.pgc}</span>
                          <span class="cal-ud">{i.ud || '—'}</span>
                          <span class="cal-objeto">{i.objeto}</span>
                          <span class="cal-categoria">{i.categoria || '—'}</span>
                          <span class={`cal-situacao${i.situacao === 'Suspensa' ? ' suspensa' : ''}`}>{i.situacao}</span>
                        </>
                      );
                      return aoTocar ? (
                        <button key={i.id} class="cal-linha" aria-current={selecionado === i.id} onClick={() => aoTocar(i.id)}>
                          {celulas}
                        </button>
                      ) : (
                        <div key={i.id} class="cal-linha so-leitura">{celulas}</div>
                      );
                    })}
                  </div>
                )
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
