// DAPC > Acompanhamento (ESPECIFICACAO.md, seção 5): os processos em planejamento, por integrante. Tocar abre o painel da
// Linha de produção — são os mesmos registros (itens, datas e observações).
import { useMemo, useState } from 'preact/hooks';
import { DIAS_PARADA, filtroInicial, montarAcompanhamento, passaNoFiltro, SECOES_ACOMP, ultimaObservacao, type LinhaAcomp, type SecaoAcomp } from '../../dominio/acompanhamento';
import { anoPadrao, anosDisponiveis, dataBR, normalizar } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { demandasDaTela } from '../../dominio/fichas';
import { ETAPAS, prazoMaisUrgente, rotuloAreas } from '../../dominio/linha';
import { datasDaLista, rotuloPrazo } from '../../dominio/prazos';
import { useAgora, useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconePrancheta } from '../icones';
import { useUsuario } from '../sessao';
import { SeloPrazo } from './TelaPrazos';

export function TelaAcompanhamento() {
  const { abrirPainel, painel } = useEstado();
  const usuario = useUsuario();
  const nome = usuario?.nome ?? '';
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const linhas = useEntidade('linhas');
  const historico = useEntidade('linha_historico');
  const dapc = useEntidade('dapc');
  const edicoes = useEntidade('linha_edicoes');
  const prazos = useEntidade('prazos');
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [ud, setUd] = useState('');
  const [escolhido, setEscolhido] = useState<string | null>(null); // null = o da abertura
  const [abertas, setAbertas] = useState<Partial<Record<SecaoAcomp, boolean>>>({});

  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const demandas = useMemo(() => (ano === null ? [] : demandasDaTela(contratacoes, fichas, viradas, ano)), [contratacoes, fichas, viradas, ano]);
  const secoes = useMemo(() => montarAcompanhamento(demandas, linhas, historico, hoje), [demandas, linhas, historico, hoje]);
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);
  const sinteseDe = useMemo(() => new Map(dapc.map((d) => [d.id, d.sintese])), [dapc]);
  const observadoEm = useMemo(() => ultimaObservacao(historico, new Set(edicoes.filter((e) => e.acao === 'retirada').map((e) => e.historico))), [historico, edicoes]);
  const todas = SECOES_ACOMP.flatMap((s) => secoes[s.id]);
  const daTela = todas.map((l) => l.demanda);
  const titulares = [...new Set(daTela.map((d) => d.ficha.integrante_titular).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const uds = [...new Set(daTela.map((d) => d.ficha.ud).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const filtro = escolhido ?? filtroInicial(daTela, nome);

  const termo = normalizar(busca);
  const visivel = ({ demanda: d }: LinhaAcomp) =>
    passaNoFiltro(d, filtro, nome) &&
    (!ud || d.ficha.ud === ud) &&
    (!termo ||
      normalizar([d.contratacao.pgc, d.contratacao.id, d.contratacao.objeto, sinteseDe.get(d.contratacao.id) ?? '', d.ficha.ud, d.ficha.processo_contratacao, d.ficha.processo_origem].join(' ')).includes(termo));
  const mostradas = todas.filter(visivel);
  const paradas = mostradas.filter((l) => l.parada).length;

  return (
    <>
      <header class="cabecalho">
        <h1>Acompanhamento {ano ?? ''}</h1>
        <span class="sub">
          {mostradas.filter((l) => l.secao === 'planejamento').length} em planejamento · {mostradas.filter((l) => l.secao === 'ajustes').length} em ajustes finais
          {paradas > 0 && (
            <>
              {' · '}
              <span class="texto-alerta">
                {paradas} {paradas === 1 ? 'parada' : 'paradas'} há {DIAS_PARADA} dias ou mais
              </span>
            </>
          )}
        </span>
      </header>
      <div class="conteudo">
        {todas.length === 0 ? (
          <div class="vazio grande">
            <IconePrancheta />
            <strong>Nenhum processo em acompanhamento</strong>
            Aparecem aqui os processos com a etapa registrada na Linha de produção.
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
              <select
                class="campo"
                aria-label="Integrante"
                value={filtro}
                onChange={(e) => setEscolhido(e.currentTarget.value)}
              >
                <option value="">Todos os integrantes</option>
                <option value="eu">Sou titular</option>
                <option value="eu_suplente">Sou titular ou suplente</option>
                <option value="sem">Sem titular</option>
                {(filtro.startsWith('=') && !titulares.includes(filtro.slice(1)) ? [filtro.slice(1), ...titulares] : titulares).map((t) => (
                  <option key={t} value={`=${t}`}>
                    {t}
                  </option>
                ))}
              </select>
              {uds.length > 1 && (
                <select class="campo" aria-label="Unidade demandante" value={ud} onChange={(e) => setUd(e.currentTarget.value)}>
                  <option value="">Todas as unidades</option>
                  {uds.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              )}
            </div>
            {mostradas.length === 0 && (
              <p class="dica">
                Nenhum processo com estes filtros.{' '}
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
                <span class="ultimo">Último documento</span>
                <span class="situacao">Situação</span>
              </div>
              {SECOES_ACOMP.map((s) => {
                const itens = secoes[s.id].filter(visivel);
                const aberta = itens.length > 0 && (abertas[s.id] ?? (s.aberta || !!termo));
                return (
                  <section key={s.id} class={`secao-demandas ac-${s.id}`} data-aberta={aberta} data-vazia={itens.length === 0}>
                    <button class="secao-topo" aria-expanded={aberta} disabled={itens.length === 0} onClick={() => setAbertas({ ...abertas, [s.id]: !aberta })}>
                      <span class="seta" aria-hidden="true">
                        {aberta ? '▾' : '▸'}
                      </span>
                      {s.titulo}
                      <span class="contagem">{itens.length}</span>
                    </button>
                    {aberta &&
                      itens.map((x) => (
                        <LinhaDaTela
                          key={x.linha?.id ?? x.demanda.contratacao.id}
                          x={x}
                          observado={observadoEm.get(x.demanda.contratacao.id) ?? ''}
                          sintese={sinteseDe.get(x.demanda.contratacao.id) ?? ''}
                          prazo={x.linha && x.secao !== 'suspensas' ? prazoMaisUrgente(prazos, x.linha, hoje, lista) : null}
                          atual={painel?.tipo === 'linha' && painel.id === x.demanda.contratacao.id}
                          aoAbrir={() => abrirPainel({ tipo: 'linha', id: x.demanda.contratacao.id })}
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

function LinhaDaTela({ x, observado, sintese, prazo, atual, aoAbrir }: {
  x: LinhaAcomp;
  observado: string;
  sintese: string;
  prazo: ReturnType<typeof prazoMaisUrgente>;
  atual: boolean;
  aoAbrir: () => void;
}) {
  const { contratacao: c, ficha: f } = x.demanda;
  const etapa = x.linha && ETAPAS[x.linha.etapa];
  const processo = f.processo_contratacao || f.processo_origem;
  return (
    <div
      class="linha-demanda linha-acomp"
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
      <span class="pgc">
        {c.pgc}
        {x.linha && x.linha.linha > 1 && <small> linha {x.linha.linha}</small>}
      </span>
      <span class="objeto">
        <strong title={c.objeto}>{sintese || c.objeto}</strong>
        <small>
          {f.integrante_titular || 'sem titular'}
          {processo && ` · ${processo}`}
        </small>
      </span>
      <span class="ultimo">
        {x.ultimo ? (
          <>
            {x.ultimo.rotulo}
            <small>{dataBR(x.ultimo.dia)}</small>
          </>
        ) : (
          <small>sem documento</small>
        )}
        <small>{observado ? `Observação em ${dataBR(observado)}` : 'sem observação'}</small>
      </span>
      <span class="situacao">
        {etapa && (
          <small>
            {etapa.rotulo}
            {x.secao === 'outra_area' && ` · ${rotuloAreas(etapa.areas)}`}
          </small>
        )}
        {x.encerrado_em && <small>TR final em {dataBR(x.encerrado_em)}</small>}
        {x.faltam.length > 0 && (
          <small class="falta">
            Falta: {x.faltam[0]}
            {x.faltam.length > 1 && ` (+${x.faltam.length - 1})`}
          </small>
        )}
        {x.parada > 0 && <span class="selo-prazo vencendo">Parada há {x.parada} dias</span>}
        {prazo && (
          <span class="prazo-acomp">
            <small>{rotuloPrazo(prazo.prazo)}</small> <SeloPrazo s={prazo.situacao} />
          </span>
        )}
      </span>
    </div>
  );
}
