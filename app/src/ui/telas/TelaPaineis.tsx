// Tela Painéis CCA (ESPECIFICACAO.md, seção 8, decidido em 09/12/2026): números e gráficos do ano, derivados do Dashboard do
// sistema antigo. A equipe vê com os dados sincronizados (com o valor pesquisado); o visitante vê a mesma tela pelo pedido
// público "publico_paineis", sem o valor pesquisado (EstruturaVisitante.tsx). Só leitura.
import type { ComponentChildren } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import {
  contarPor, demandasComValores, demandasDoPainel, FASES_PAINEL, maioresEOutras, monitorar, ordenarVariacao, paresVisiveis,
  previsaoPorMes, proximaOrdemVariacao, resumir, resumoPar, valorPorFase, variacao,
  type ColunaVariacao, type Contagem, type DemandaPainel, type FasePainel, type OrdemVariacao, type ParValores,
} from '../../dominio/paineis';
import { anoPadrao, anosDisponiveis, moeda } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import type { Contratacao, Ficha } from '../../dominio/tipos';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { IconeGrafico, IconeLink } from '../icones';

/** Botões do topo (os 4 do sistema antigo + o Calendário de Contratações avulso). Para trocar um endereço, mude aqui. */
export const LINKS_PAINEIS: { texto: string; url: string }[] = [
  { texto: 'Plano de Contratações Anual', url: 'https://unilab.edu.br/plano-anual-de-contratacoes/' },
  { texto: 'Painel de Contratações Vigentes', url: 'https://datastudio.google.com/u/0/reporting/e7357daa-16f4-4b76-8a33-bfe498d9e9b1/page/HuDVC?s=ml6WdBmuzEM' },
  { texto: 'Página de Licitações - Unilab', url: 'https://unilab.edu.br/licitacoes-ceara/' },
  { texto: 'SEI Unilab Pesquisa Pública', url: 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_pesquisar.php?acao_externa=protocolo_pesquisar&acao_origem_externa=protocolo_pesquisar&id_orgao_acesso_externo=0' },
];

/** Endereço do Calendário de Contratações avulso (sem menu e sem login), o mesmo da página da Unilab. */
export const ROTA_CALENDARIO_AVULSO = 'calendario-de-contratacoes';
const enderecoCalendarioAvulso = () => `${location.origin}${location.pathname}#/${ROTA_CALENDARIO_AVULSO}`;

const fmtInt = new Intl.NumberFormat('pt-BR');
const fmtPct1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtMi = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const int = (n: number) => fmtInt.format(n);
const pct = (n: number) => `${fmtPct1.format(n)}%`;
/** "R$ 48,7 mi" (ou "R$ 850 mil" abaixo de 1 milhão). */
const mi = (v: number) => (v >= 1e6 ? `R$ ${fmtMi.format(v / 1e6)} mi` : `R$ ${int(Math.round(v / 1e3))} mil`);
const sinalPct = (p: number | null) => (p === null ? '—' : `${p > 0 ? '+' : p < 0 ? '−' : ''}${fmtPct1.format(Math.abs(p))}%`);
const classeDelta = (p: number | null) => (p === null || p === 0 ? '' : p < 0 ? 'economia' : 'aumento');
const corFase = (f: FasePainel) => `var(--pn-f${f})`;
const nomeMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`;
const plural = (n: number, um: string, varios: string) => `${int(n)} ${n === 1 ? um : varios}`;

export function TelaPaineis() {
  return <PaineisCca contratacoes={useEntidade('contratacoes')} fichas={useEntidade('fichas')} anoUso={useAnoEmUso()} comPesquisa />;
}

interface PropsPaineis {
  contratacoes: Contratacao[];
  fichas: Ficha[];
  anoUso: number | null;
  /** Equipe: mostra o valor pesquisado. Visitante: não (o servidor nem o envia). */
  comPesquisa: boolean;
}

/** A tela Painéis CCA (equipe e visitante). */
export function PaineisCca({ contratacoes, fichas, anoUso, comPesquisa }: PropsPaineis) {
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const demandas = useMemo(() => (ano === null ? [] : demandasDoPainel(contratacoes, fichas, ano)), [contratacoes, fichas, ano]);

  return (
    <>
      <header class="cabecalho">
        <h1>Painéis CCA{ano !== null ? ` ${ano}` : ''}</h1>
        <span class="sub">Plano de Contratações Anual · números e gráficos do ano</span>
      </header>
      <div class="conteudo paineis">
        <div class="pn-topo">
          {anos.length > 1 && (
            <div class="segmentado" role="radiogroup" aria-label="Ano">
              {anos.map((a) => (
                <button key={a} role="radio" aria-checked={a === ano} onClick={() => setAno(a)}>{a}</button>
              ))}
            </div>
          )}
          <nav class="pn-links" aria-label="Links">
            {LINKS_PAINEIS.map((l) => (
              <a key={l.texto} href={l.url} target="_blank" rel="noopener noreferrer"><IconeLink />{l.texto}</a>
            ))}
            <a class="destaque" href={enderecoCalendarioAvulso()} target="_blank" rel="noopener">
              <IconeLink />Calendário de Contratações
            </a>
          </nav>
        </div>
        {demandas.length === 0 ? (
          <div class="vazio grande"><IconeGrafico /><strong>Nenhuma demanda neste ano</strong></div>
        ) : (
          <Conteudo demandas={demandas} comPesquisa={comPesquisa} />
        )}
      </div>
    </>
  );
}

function Conteudo({ demandas, comPesquisa }: { demandas: DemandaPainel[]; comPesquisa: boolean }) {
  const r = resumir(demandas);
  const m = monitorar(demandas, hojeISO());
  const ativas = demandas.filter((d) => d.fase !== 6);
  const eh = m.estimadoHomologado;

  return (
    <>
      <section class="pn-cartao pn-exec">
        <div class="pn-exec-linha">
          <h2 style="font-size:17px;margin:0">Executado</h2>
          <span class="pn-exec-pct">{pct(r.executado)}</span>
        </div>
        <div class="pn-trilho" role="img" aria-label={`Executado: ${pct(r.executado)}`}>
          <div class="pn-preench" style={{ width: `${Math.min(100, r.executado)}%` }} />
        </div>
        <p class="dica" style="margin:8px 0 0">
          {plural(r.porFase[4], 'concluída', 'concluídas')} de {plural(r.baseExecutado, 'demanda', 'demandas')} (as canceladas não entram no cálculo)
        </p>
      </section>

      <div class="pn-kpis fases">
        <div class="pn-kpi"><div class="pn-rotulo">Total de demandas</div><div class="pn-numero">{int(r.total)}</div></div>
        {FASES_PAINEL.map((f) => (
          <div key={f.id} class="pn-kpi">
            <div class="pn-rotulo"><span class="pn-chave" style={{ background: corFase(f.id) }} />{f.nome}</div>
            <div class="pn-numero">{int(r.porFase[f.id])}</div>
          </div>
        ))}
      </div>

      <div class="pn-kpis">
        <div class="pn-kpi">
          <div class="pn-rotulo">Valor estimado (sem canceladas)</div>
          <div class="pn-numero">{mi(m.estimado)}</div>
          <div class="pn-apoio">{plural(m.comEstimado, 'demanda com valor', 'demandas com valor')}</div>
        </div>
        <div class="pn-kpi">
          <div class="pn-rotulo">Valor homologado</div>
          <div class="pn-numero">{mi(m.homologado)}</div>
          <div class="pn-apoio">{plural(m.comHomologado, 'demanda homologada', 'demandas homologadas')}</div>
        </div>
        <div class="pn-kpi">
          <div class="pn-rotulo">Estimado → homologado</div>
          <div class={`pn-numero ${classeDelta(eh.pct)}`}>{eh.n ? sinalPct(eh.pct) : '—'}</div>
          <div class="pn-apoio">
            {eh.n ? `${eh.delta < 0 ? 'Economia' : 'Diferença'} de ${mi(Math.abs(eh.delta))} em ${plural(eh.n, 'demanda', 'demandas')}` : 'Ainda sem demandas homologadas'}
          </div>
        </div>
        <div class="pn-kpi">
          <div class="pn-rotulo">Sem processo com previsão vencida</div>
          <div class={`pn-numero${m.vencidas ? ' pn-alerta' : ''}`}>{int(m.vencidas)}</div>
          <div class="pn-apoio">{m.vencidas ? '⚠ A previsão de início já passou' : '✓ Nenhuma em atraso'}</div>
        </div>
      </div>

      <div class="pn-grade">
        <GraficoSituacao demandas={demandas} resumo={r} />
        <CartaoContagem titulo="Demandas por categoria" sub="Todas as demandas do ano" coluna="Categoria" lista={contarPor(demandas, 'categoria')} />
      </div>

      <CartaoContagem
        titulo="Demandas por unidade" sub="Todas as demandas do ano, pela UD centralizadora (as 10 maiores; todas na tabela)"
        coluna="Unidade" lista={contarPor(demandas, 'ud')} maximo={10}
      />

      <CartaoValores demandas={demandas} comPesquisa={comPesquisa} />

      <div class="pn-grade">
        <GraficoPrevisao demandas={demandas} />
        <GraficoValorFase demandas={demandas} />
      </div>

      <CartaoContagem
        titulo="Demandas por modalidade"
        sub={`${plural(ativas.filter((d) => !d.modalidade).length, 'demanda ainda sem modalidade', 'demandas ainda sem modalidade')} (é definida durante o planejamento). Sem as canceladas.`}
        coluna="Modalidade" lista={contarPor(ativas.filter((d) => d.modalidade), 'modalidade')}
      />

      <TabelaVariacao demandas={demandasComValores(demandas)} comPesquisa={comPesquisa} />
    </>
  );
}

/* ---------------- Peças ---------------- */

/** Cartão com o botão "Ver tabela" / "Ver gráfico" (como no sistema antigo). */
function Cartao({ titulo, sub, grafico, tabela }: { titulo: string; sub?: string; grafico: ComponentChildren; tabela: ComponentChildren }) {
  const [verTabela, setVerTabela] = useState(false);
  return (
    <section class="pn-cartao">
      <div class="pn-cabeca">
        <div>
          <h2>{titulo}</h2>
          {sub && <p class="dica">{sub}</p>}
        </div>
        <button class="botao pn-alternar" onClick={() => setVerTabela(!verTabela)}>{verTabela ? 'Ver gráfico' : 'Ver tabela'}</button>
      </div>
      {verTabela ? <div class="pn-rolagem">{tabela}</div> : grafico}
    </section>
  );
}

function Tabela({ cabecalhos, linhas }: { cabecalhos: string[]; linhas: (string | number)[][] }) {
  return (
    <table class="pn-tabela">
      <thead><tr>{cabecalhos.map((c, i) => <th key={c} class={i > 0 ? 'num' : ''}>{c}</th>)}</tr></thead>
      <tbody>
        {linhas.map((l, i) => (
          <tr key={i}>{l.map((c, j) => <td key={j} class={j > 0 ? 'num' : ''}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

/** Barras horizontais, uma série (a cor é a mesma; o nome da linha diz o que é). */
function Barras({ lista, formato = int }: { lista: (Contagem & { outras?: number })[]; formato?: (v: number) => string }) {
  const maior = Math.max(1, ...lista.map((c) => c.valor));
  return (
    <div class="pn-barras">
      {lista.map((c) => (
        <div key={c.nome} class={`pn-barra${c.outras ? ' outras' : ''}`} title={`${c.nome}: ${formato(c.valor)}`}>
          <span class="nome">{c.nome}</span>
          <div class="trilho"><div class="preench" style={{ width: `${(c.valor / maior) * 100}%` }} /></div>
          <span class="valor">{formato(c.valor)}</span>
        </div>
      ))}
    </div>
  );
}

function CartaoContagem({ titulo, sub, coluna, lista, maximo }: { titulo: string; sub: string; coluna: string; lista: Contagem[]; maximo?: number }) {
  const grafico = lista.length ? <Barras lista={maximo ? maioresEOutras(lista, maximo) : lista} /> : <p class="dica">Nada informado ainda.</p>;
  return <Cartao titulo={titulo} sub={sub} grafico={grafico} tabela={<Tabela cabecalhos={[coluna, 'Demandas']} linhas={lista.map((c) => [c.nome, int(c.valor)])} />} />;
}

/** Rosca das situações (com 2 px de folga entre as fatias) e a legenda com números. */
function GraficoSituacao({ demandas, resumo }: { demandas: DemandaPainel[]; resumo: ReturnType<typeof resumir> }) {
  const total = Math.max(1, demandas.length);
  const raio = 15.9;
  const volta = 2 * Math.PI * raio; // ~100
  const fatias = FASES_PAINEL.map((f) => ({ ...f, valor: resumo.porFase[f.id] })).filter((f) => f.valor > 0);
  const folga = fatias.length > 1 ? 0.6 : 0;
  let acumulado = 0;
  const grafico = (
    <div class="pn-rosca">
      <svg viewBox="0 0 42 42" role="img" aria-label="Situação das demandas">
        {fatias.map((f) => {
          const tam = (f.valor / total) * volta;
          const el = (
            <circle
              key={f.id} cx="21" cy="21" r={raio} fill="none" stroke={corFase(f.id)} stroke-width="6"
              stroke-dasharray={`${Math.max(0.1, tam - folga)} ${volta - Math.max(0.1, tam - folga)}`}
              stroke-dashoffset={volta / 4 - acumulado}
            >
              <title>{`${f.nome}: ${int(f.valor)} (${pct((f.valor / total) * 100)})`}</title>
            </circle>
          );
          acumulado += tam;
          return el;
        })}
        <text x="21" y="22.2" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor">{int(demandas.length)}</text>
        <text x="21" y="27" text-anchor="middle" font-size="2.8" fill="var(--texto-2)">demandas</text>
      </svg>
      <div class="pn-legenda">
        {FASES_PAINEL.map((f) => (
          <div key={f.id}>
            <span class="pn-chave" style={{ background: corFase(f.id) }} />
            {f.nome} <b>{int(resumo.porFase[f.id])}</b>
            <span class="pct">({pct((resumo.porFase[f.id] / total) * 100)})</span>
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <Cartao
      titulo="Situação das demandas" sub="Pelo Status de cada demanda" grafico={grafico}
      tabela={<Tabela cabecalhos={['Situação', 'Demandas', '% do total']} linhas={FASES_PAINEL.map((f) => [f.nome, int(resumo.porFase[f.id]), pct((resumo.porFase[f.id] / total) * 100)])} />}
    />
  );
}

function CartaoValores({ demandas, comPesquisa }: { demandas: DemandaPainel[]; comPesquisa: boolean }) {
  const cor: Record<string, string> = { Estimado: 'var(--pn-estimado)', Pesquisado: 'var(--pn-pesquisado)', Homologado: 'var(--pn-homologado)' };
  const resumos = paresVisiveis(comPesquisa).map((p) => ({ par: p, r: resumoPar(demandas, p) }));
  const grafico = resumos.map(({ par, r }) => {
    const maior = Math.max(r.de, r.para, 1);
    const barra = (nome: string, v: number) => (
      <div class="pn-barra" title={`${nome}: ${moeda(v)}`}>
        <span class="nome"><span class="pn-chave" style={{ background: cor[nome] }} />{nome}</span>
        <div class="trilho"><div class="preench" style={{ width: `${(v / maior) * 100}%`, background: cor[nome] }} /></div>
        <span class="valor">{mi(v)}</span>
      </div>
    );
    return (
      <div key={par.id} class="pn-par">
        <div class="pn-par-titulo">
          <strong>{par.nomeDe} → {par.nomePara}</strong>
          <span>{r.n ? `${plural(r.n, 'demanda', 'demandas')} com os dois valores` : 'nenhuma demanda com os dois valores'}</span>
        </div>
        {r.n > 0 && (
          <div class="pn-par-corpo">
            <div class="pn-barras">{barra(par.nomeDe, r.de)}{barra(par.nomePara, r.para)}</div>
            <div class={`pn-selo ${classeDelta(r.pct)}`}>
              {sinalPct(r.pct)}
              <small>{r.delta < 0 ? 'economia de ' : 'diferença de '}{mi(Math.abs(r.delta))}</small>
            </div>
          </div>
        )}
      </div>
    );
  });
  return (
    <Cartao
      titulo={comPesquisa ? 'Valores: estimado, pesquisado e homologado' : 'Valores: estimado e homologado'}
      sub="Compara as mesmas demandas entre as etapas (sem as canceladas). Menor = economia; maior = aumento."
      grafico={<>{grafico}</>}
      tabela={
        <Tabela
          cabecalhos={['Comparação', 'Demandas', 'De', 'Para', 'Diferença', 'Variação']}
          linhas={resumos.map(({ par, r }) => [
            `${par.nomeDe} → ${par.nomePara}`, int(r.n), r.n ? moeda(r.de) : '—', r.n ? moeda(r.para) : '—', r.n ? moeda(r.delta) : '—', sinalPct(r.pct),
          ])}
        />
      }
    />
  );
}

/** Colunas empilhadas por mês: em andamento (Status 1, 2, 3 e 5) e sem processo (Status 0). */
function GraficoPrevisao({ demandas }: { demandas: DemandaPainel[] }) {
  const meses = previsaoPorMes(demandas);
  const maior = Math.max(1, ...meses.map((m) => m.andamento + m.semProcesso));
  const grafico = meses.length ? (
    <>
      <div class="pn-legenda-h">
        <span><span class="pn-chave" style={{ background: 'var(--pn-f2)' }} />Em andamento</span>
        <span><span class="pn-chave" style={{ background: 'var(--pn-f0)' }} />Sem processo</span>
      </div>
      <div class="pn-colunas">
        {meses.map((m) => {
          const t = m.andamento + m.semProcesso;
          return (
            <div key={m.mes} class="pn-coluna" title={`${nomeMes(m.mes)}: ${m.andamento} em andamento, ${m.semProcesso} sem processo`}>
              <span class="total" style={{ bottom: `calc(${(t / maior) * 100}% + 2px)` }}>{t}</span>
              {m.semProcesso > 0 && <span class="seg" style={{ height: `${(m.semProcesso / maior) * 100}%`, background: 'var(--pn-f0)' }} />}
              {m.andamento > 0 && <span class="seg" style={{ height: `${(m.andamento / maior) * 100}%`, background: 'var(--pn-f2)' }} />}
            </div>
          );
        })}
      </div>
      <div class="pn-rotulos">{meses.map((m) => <span key={m.mes}>{nomeMes(m.mes)}</span>)}</div>
    </>
  ) : (
    <p class="dica">Nenhuma demanda pendente com previsão de início.</p>
  );
  return (
    <Cartao
      titulo="Previsão de início por mês" sub="Demandas ainda não concluídas, pelo mês da previsão de início (PNCP)" grafico={grafico}
      tabela={<Tabela cabecalhos={['Mês', 'Em andamento', 'Sem processo']} linhas={meses.map((m) => [nomeMes(m.mes), int(m.andamento), int(m.semProcesso)])} />}
    />
  );
}

function GraficoValorFase({ demandas }: { demandas: DemandaPainel[] }) {
  const itens = valorPorFase(demandas);
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  const curto = (f: FasePainel) => FASES_PAINEL.find((x) => x.id === f)!.curto;
  const grafico = (
    <>
      <div class="pn-colunas">
        {itens.map((i) => (
          <div key={i.fase} class="pn-coluna" title={`${i.nome}: ${moeda(i.valor)} (${plural(i.n, 'demanda', 'demandas')})`}>
            <span class="total" style={{ bottom: `calc(${(i.valor / maior) * 100}% + 2px)` }}>{i.valor ? fmtMi.format(i.valor / 1e6) : ''}</span>
            {i.valor > 0 && <span class="seg" style={{ height: `${(i.valor / maior) * 100}%`, background: corFase(i.fase) }} />}
          </div>
        ))}
      </div>
      <div class="pn-rotulos">{itens.map((i) => <span key={i.fase} title={i.nome}>{curto(i.fase)}</span>)}</div>
    </>
  );
  return (
    <Cartao
      titulo="Valor estimado por situação" sub="Soma do valor estimado, em milhões de reais (sem as canceladas)" grafico={grafico}
      tabela={<Tabela cabecalhos={['Situação', 'Demandas', 'Valor estimado']} linhas={itens.map((i) => [i.nome, int(i.n), moeda(i.valor)])} />}
    />
  );
}

const ROTULO_PAR: Record<ParValores['id'], string> = { ep: 'Est. → Pesq.', ph: 'Pesq. → Homol.', eh: 'Est. → Homol.' };

/** Tabela "Variação por demanda": ordena pelo título da coluna (▲ / ▼). */
function TabelaVariacao({ demandas, comPesquisa }: { demandas: DemandaPainel[]; comPesquisa: boolean }) {
  const [ordem, setOrdem] = useState<OrdemVariacao>({ coluna: 'pgc', crescente: true });
  const pares = paresVisiveis(comPesquisa);
  const lista = ordenarVariacao(demandas, ordem);
  const colunas: [ColunaVariacao, string, boolean][] = [
    ['pgc', 'PGC', false], ['objeto', 'Objeto', false], ['ud', 'UD', false], ['valor_estimado', 'Estimado', true],
    ...(comPesquisa ? [['valor_pesquisa', 'Pesquisado', true] as [ColunaVariacao, string, boolean]] : []),
    ['valor_homologado', 'Homologado', true],
    ...pares.map((p): [ColunaVariacao, string, boolean] => [p.id, ROTULO_PAR[p.id], true]),
  ];
  const celulaVar = (d: DemandaPainel, p: ParValores) => {
    const v = variacao(d, p);
    return <span class={classeDelta(v)}>{sinalPct(v)}</span>;
  };
  const dinheiro = (v: number) => (v > 0 ? moeda(v) : '—');
  return (
    <section class="pn-cartao">
      <div class="pn-cabeca">
        <div>
          <h2>Variação por demanda</h2>
          <p class="dica">Demandas com pelo menos dois valores (sem as canceladas). Toque no título da coluna para ordenar.</p>
        </div>
      </div>
      {demandas.length === 0 ? (
        <p class="dica">Nenhuma demanda com dois valores informados ainda.</p>
      ) : (
        <div class="pn-rolagem">
          <table class="pn-tabela">
            <thead>
              <tr>
                {colunas.map(([c, rotulo, num]) => {
                  const ativa = ordem.coluna === c;
                  return (
                    <th key={c} class={num ? 'num' : ''} aria-sort={ativa ? (ordem.crescente ? 'ascending' : 'descending') : undefined}>
                      <button type="button" class={ativa ? 'ativa' : ''} onClick={() => setOrdem(proximaOrdemVariacao(ordem, c))}>
                        {rotulo}{ativa ? (ordem.crescente ? ' ▲' : ' ▼') : ''}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {lista.map((d) => (
                <tr key={d.id}>
                  <td><strong>{d.pgc}</strong></td>
                  <td>{d.objeto}</td>
                  <td>{d.ud || '—'}</td>
                  <td class="num">{dinheiro(d.valor_estimado)}</td>
                  {comPesquisa && <td class="num">{dinheiro(d.valor_pesquisa)}</td>}
                  <td class="num">{dinheiro(d.valor_homologado)}</td>
                  {pares.map((p) => <td key={p.id} class="num">{celulaVar(d, p)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
