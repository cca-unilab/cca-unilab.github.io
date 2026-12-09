// Tela da Coordenação (ESPECIFICACAO.md, seção 5B): demandas do ano em seções, pela ordem de processamento.
// Na linha mudam direto a prioridade e a ordem; o resto, no painel lateral.
import { useMemo, useState } from 'preact/hooks';
import { anoPadrao, anosDisponiveis, normalizar } from '../../dominio/contratacoes';
import { classificar, demandasDoAno, demandasQueTerminamNoAnoDeOrigem, moverPara, PRIORIDADES, rotuloPrioridade, SECOES, secaoDe, separarEmSecoes, usaClassificacao, type Demanda, type Secao } from '../../dominio/fichas';
import type { Ficha, Prioridade } from '../../dominio/tipos';
import { congelada, pgcDoCodigo, rotuloVirada } from '../../dominio/virada';
import { comPreviaDaVirada, origensDaPrevia } from '../../dominio/calendario';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { salvarFichas } from '../acoes/fichas';
import { IconeTarefas } from '../icones';
import { SeloStatusPca } from '../componentes/SeloStatusPca';
import { editaTudo } from '../../dominio/acesso';
import { useUsuario } from '../sessao';

export function TelaDemandas() {
  const { abrirPainel, painel, avisar, perguntar } = useEstado();
  /** Só a Coordenação (e o administrador) muda prioridade e ordem; os demais só visualizam. */
  const editavel = editaTudo(useUsuario());
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [integrante, setIntegrante] = useState('');
  /** Seções abertas/fechadas pelo usuário (senão vale o padrão da seção). */
  const [abertas, setAbertas] = useState<Partial<Record<Secao, boolean>>>({});

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  // Prévia da virada (09/12/2026): antes da virada, as anotadas "Continua em…" já aparecem no ano seguinte com a
  // classificação (e o resto) da demanda do ano anterior — a mesma do Calendário. Só leitura: muda-se na de origem.
  const origens = useMemo(() => (ano === null ? new Map<string, string>() : origensDaPrevia(viradas, ano)), [viradas, ano]);
  const demandas = useMemo(
    () => (ano === null ? [] : demandasDoAno(contratacoes, comPreviaDaVirada(contratacoes, fichas, [], viradas, ano).fichas, ano)),
    [contratacoes, fichas, viradas, ano],
  );
  /** O que se grava nunca leva os dados da prévia (esses ficam só na demanda de origem). */
  const reais = (lista: Ficha[]) => lista.filter((f) => !origens.has(f.id));
  const integrantes = [...new Set(demandas.flatMap((d) => [d.ficha.integrante_titular, d.ficha.integrante_suplente]).filter(Boolean))].sort();

  const termo = normalizar(busca);
  // Virada do ano (09/12/2026): as de anos anteriores que terminam com o número antigo, numa seção própria (sem ordem)
  const anteriores = useMemo(() => (ano === null ? [] : demandasQueTerminamNoAnoDeOrigem(contratacoes, fichas, viradas, ano)), [contratacoes, fichas, viradas, ano]);
  const filtrar = (d: Demanda) => {
    if (integrante && d.ficha.integrante_titular !== integrante && d.ficha.integrante_suplente !== integrante) return false;
    if (!termo) return true;
    const c = d.contratacao;
    return normalizar([c.pgc, c.id, c.objeto, d.ficha.ud, d.ficha.processo_contratacao, d.ficha.processo_origem].join(' ')).includes(termo);
  };
  const visiveis = demandas.filter(filtrar);
  const anterioresVisiveis = anteriores.filter(filtrar);
  const [anterioresAbertas, setAnterioresAbertas] = useState(true);
  const secoes = separarEmSecoes(visiveis);

  async function aoClassificar(d: Demanda, p: Prioridade) {
    const alteradas = classificar(demandas, d.ficha.id, p);
    const desfazer = await salvarFichas(reais(alteradas), fichas);
    const nova = alteradas.find((f) => f.id === d.ficha.id);
    avisar({ texto: p ? `${d.contratacao.pgc}: ${rotuloPrioridade(p)}, ordem ${nova?.ordem ?? '—'}` : `${d.contratacao.pgc}: sem classificação`, desfazer });
  }

  async function aoMudarOrdem(d: Demanda, valor: string, campo: HTMLInputElement) {
    // Só números, de 1 até o tamanho da seção (ex.: seção com 26 → digitar 30 vira 26)
    const tamanho = separarEmSecoes(demandas)[secaoDe(d.ficha)].length;
    const digitado = parseInt(valor.replace(/\D/g, ''), 10);
    const numero = Math.min(Math.max(digitado || 0, 1), tamanho);
    campo.value = String(digitado ? numero : d.ficha.ordem);
    if (!digitado || numero === d.ficha.ordem) return;
    const m = moverPara(demandas, d.ficha.id, numero);
    if (!m.alteradas.length) return;
    if (m.prioridadeNova) {
      const ok = await perguntar(
        'A classificação vai mudar',
        [{ valor: 'sim', rotulo: `Mudar para ${rotuloPrioridade(m.prioridadeNova)}`, estilo: 'primario' }],
        `Na posição ${numero}, a demanda ${d.contratacao.pgc} fica entre as de prioridade ${rotuloPrioridade(m.prioridadeNova)}. ` +
          `A classificação dela muda de ${rotuloPrioridade(d.ficha.prioridade)} para ${rotuloPrioridade(m.prioridadeNova)}.`,
      );
      if (!ok) {
        campo.value = String(d.ficha.ordem); // desistiu: volta o número de antes
        return;
      }
    }
    const desfazer = await salvarFichas(reais(m.alteradas), fichas);
    avisar({ texto: `${d.contratacao.pgc} agora é a nº ${m.alteradas.find((f) => f.id === d.ficha.id)?.ordem}`, desfazer });
  }

  const semClassificacao = demandas.filter((d) => secaoDe(d.ficha) === 'nao_classificadas').length;
  const estaAberta = (s: (typeof SECOES)[number]) => (secoes[s.id].length === 0 ? false : (abertas[s.id] ?? s.aberta));

  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Demandas {ano ?? ''}</h1>
          <span class="sub">
            {demandas.length} {demandas.length === 1 ? 'demanda' : 'demandas'} no total,{' '}
            <span class={semClassificacao ? 'texto-alerta' : ''}>{semClassificacao} sem classificação</span>
          </span>
        </div>
        {editavel && (
          <button class="botao" onClick={() => abrirPainel({ tipo: 'pca', id: '' })}>
            Atualizar pelo PCA
          </button>
        )}
      </header>
      <div class="conteudo">
        {demandas.length === 0 ? (
          <div class="vazio grande">
            <IconeTarefas />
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
              <select class="campo" aria-label="Integrante" value={integrante} onChange={(e) => setIntegrante(e.currentTarget.value)}>
                <option value="">Todos os integrantes</option>
                {integrantes.map((i) => (
                  <option key={i}>{i}</option>
                ))}
              </select>
            </div>

            <div class="tabela-plano demandas">
              <div class="linha-demanda cabeca" aria-hidden="true">
                <span>Ordem</span>
                <span>Nº</span>
                <span>Objeto · UD</span>
                <span>Prioridade</span>
                <span class="modalidade">Modalidade</span>
                <span class="integrantes">Titular / suplente</span>
              </div>
              {anterioresVisiveis.length > 0 && (
                <section class="secao-demandas s-em_andamento" data-aberta={anterioresAbertas}>
                  <button class="secao-topo" aria-expanded={anterioresAbertas} onClick={() => setAnterioresAbertas(!anterioresAbertas)}>
                    <span class="seta" aria-hidden="true">
                      {anterioresAbertas ? '▾' : '▸'}
                    </span>
                    Do PCA anterior · terminam com o número antigo
                    <span class="contagem">{anterioresVisiveis.length}</span>
                  </button>
                  {anterioresAbertas &&
                    anterioresVisiveis.map((d) => (
                      <LinhaDemanda
                        key={d.ficha.id}
                        d={d}
                        atual={painel?.id === d.ficha.id}
                        aoAbrir={() => abrirPainel({ tipo: 'demanda', id: d.ficha.id })}
                        aoClassificar={() => undefined}
                        aoMudarOrdem={() => undefined}
                        editavel={false}
                        virada=""
                      />
                    ))}
                </section>
              )}
              {SECOES.map((s) => {
                const lista = secoes[s.id];
                // As da virada do ano só aparecem depois dela
                if (!lista.length && (s.id === 'nao_continuadas' || s.id === 'levadas')) return null;
                const aberta = estaAberta(s);
                return (
                  <section key={s.id} class={`secao-demandas s-${s.id}`} data-aberta={aberta} data-vazia={lista.length === 0}>
                    <button
                      class="secao-topo"
                      aria-expanded={aberta}
                      disabled={lista.length === 0}
                      onClick={() => setAbertas({ ...abertas, [s.id]: !aberta })}
                    >
                      <span class="seta" aria-hidden="true">
                        {aberta ? '▾' : '▸'}
                      </span>
                      {s.titulo}
                      <span class="contagem">{lista.length}</span>
                    </button>
                    {aberta &&
                      lista.map((d) => {
                        // Prévia: tocar abre a demanda de origem (é nela que se muda até a virada)
                        const origem = origens.get(d.ficha.id);
                        return (
                          <LinhaDemanda
                            key={d.ficha.id}
                            d={d}
                            atual={painel?.id === d.ficha.id || (!!origem && painel?.id === origem)}
                            aoAbrir={() => abrirPainel({ tipo: 'demanda', id: origem ?? d.ficha.id })}
                            aoClassificar={(p) => aoClassificar(d, p)}
                            aoMudarOrdem={(v, campo) => aoMudarOrdem(d, v, campo)}
                            editavel={editavel && !congelada(d.ficha) && !origem}
                            virada={origem ? `Vem da ${pgcDoCodigo(origem)}` : rotuloVirada(d.ficha, viradas)}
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

interface PropsLinha {
  d: Demanda;
  atual: boolean;
  aoAbrir: () => void;
  aoClassificar: (p: Prioridade) => void;
  aoMudarOrdem: (valor: string, campo: HTMLInputElement) => void;
  editavel: boolean;
  /** "Levada para 57/2027" ou "Não continuada em 2027" (virada do ano); '' nas demais. */
  virada: string;
}

function LinhaDemanda({ d, atual, aoAbrir, aoClassificar, aoMudarOrdem, editavel, virada }: PropsLinha) {
  const { contratacao: c, ficha: f } = d;
  const parar = (e: Event) => e.stopPropagation();
  // Concluídas, canceladas, suspensas e as da virada: sem prioridade nem ordem na tela (o valor fica guardado)
  const classifica = usaClassificacao(f);
  return (
    <div class={`linha-demanda${c.situacao_pncp === 'retirada' ? ' retirada' : ''}`} aria-current={atual} onClick={aoAbrir}>
      <span onClick={classifica ? parar : undefined}>
        {!classifica ? (
          <span class="sem-ordem">—</span>
        ) : f.prioridade && !editavel ? (
          <span class="ordem-fixa">{f.ordem || '—'}</span>
        ) : f.prioridade ? (
          <input
            key={f.ordem}
            class="campo campo-ordem"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            autoComplete="off"
            aria-label={`Ordem de ${c.pgc}`}
            defaultValue={String(f.ordem)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            onBlur={(e) => aoMudarOrdem(e.currentTarget.value, e.currentTarget)}
          />
        ) : (
          <span class="sem-ordem">—</span>
        )}
      </span>
      <span class="pgc">{c.pgc}</span>
      <span class="objeto">
        <strong>{c.objeto}</strong>
        <small>
          {f.ud || 'UD não informada'}
          {virada ? <span class="selo s-virada">{virada}</span> : !f.status.startsWith('0') && <SeloStatusPca status={f.status} />}
        </small>
      </span>
      <span onClick={editavel && classifica ? parar : undefined}>
        {!classifica ? (
          <span class="sem-ordem">—</span>
        ) : !editavel ? (
          <span class={`prioridade-fixa p${f.prioridade}`}>{f.prioridade ? rotuloPrioridade(f.prioridade) : 'Não classificada'}</span>
        ) : (
        <select
          class={`campo campo-prioridade p${f.prioridade}`}
          aria-label={`Prioridade de ${c.pgc}`}
          value={String(f.prioridade)}
          onChange={(e) => aoClassificar(Number(e.currentTarget.value) as Prioridade)}
        >
          <option value="0">Classificar…</option>
          {PRIORIDADES.map((p) => (
            <option key={p.valor} value={String(p.valor)}>
              {p.rotulo}
            </option>
          ))}
        </select>
        )}
      </span>
      <span class="modalidade">{f.modalidade || '—'}</span>
      <span class="integrantes">
        {f.integrante_titular || '—'}
        <small>{f.integrante_suplente || 'sem suplente'}</small>
      </span>
    </div>
  );
}
