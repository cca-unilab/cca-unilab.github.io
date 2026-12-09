// DAPC > Relatórios (ESPECIFICACAO.md, seção 5.4, "Tela Relatórios da DAPC"): o Relatório Mensal de Acompanhamento.
// A prévia do mês é calculada neste aparelho com os registros da Linha de produção (dominio/relatoriosDapc.ts); a Coordenação e o
// Chefe da DAPC revisam os textos e congelam; depois, o PDF sai do servidor. Congelado, só os textos podem ser corrigidos.
import { useMemo, useState } from 'preact/hooks';
import {
  gerarRelatorioDapc, indicadoresDoMes, MAX_TEXTO_RELATORIO, mesAnterior, mesesParaEscolher, mesInicial, rotuloMes, variacao,
  type AvisoRelatorio, type DadosRelatorioDapc, type Indicador, type PontoAtencao,
} from '../../dominio/relatoriosDapc';
import { hojeISO } from '../../dominio/datas';
import type { RelatorioDapc } from '../../dominio/tipos';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { usePedido } from '../paineis/usePedido';
import { useUsuario } from '../sessao';
import { baixarRelatorioDapc, congelarRelatorioDapc, corrigirRelatorioDapc, importarRelatoriosDapc } from '../acoes/relatoriosDapc';

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const dataBr = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);
const num = (v: number | null | undefined) => (v === null || v === undefined ? '-' : String(v));

/** Textos em edição: síntese por processo (pela posição na lista) e os pontos de atenção. */
interface Edicao {
  sinteses: string[];
  pontos: PontoAtencao[];
}

export function TelaRelatoriosDapc() {
  const usuario = useUsuario();
  const pode = !!usuario && (!!usuario.poderes?.coordena || (usuario.nivel === 'chefe' && usuario.areas.includes('DAPC')));
  const coordena = !!usuario?.poderes?.coordena;
  const hoje = hojeISO(useAgora());
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const linhas = useEntidade('linhas');
  const historico = useEntidade('linha_historico');
  const edicoes = useEntidade('linha_edicoes');
  const dapc = useEntidade('dapc');
  const relatorios = useEntidade('relatorios_dapc');
  const { erro, ocupado, executar } = usePedido();
  const [mesEscolhido, setMes] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [baixando, setBaixando] = useState(false);

  const mes = mesEscolhido ?? mesInicial(hoje);
  const congelado = relatorios.find((r) => r.id === mes);
  const meses = mesesParaEscolher(hoje, relatorios.map((r) => r.id));
  const entrada = useMemo(
    () => ({ contratacoes, fichas, linhas, historico, dapc, retirados: new Set(edicoes.filter((e) => e.acao === 'retirada').map((e) => e.historico)) }),
    [contratacoes, fichas, linhas, historico, dapc, edicoes],
  );
  // Prévia (só quando o mês não foi congelado): compara com o mês anterior congelado ou, sem ele, calculado agora
  const previa = useMemo(() => {
    if (congelado) return null;
    const anterior = relatorios.find((r) => r.id === mesAnterior(mes));
    const indAnterior = anterior ? (anterior.dados as DadosRelatorioDapc).indicadoresGerais : indicadoresDoMes(entrada, mesAnterior(mes));
    return gerarRelatorioDapc(entrada, mes, indAnterior);
  }, [congelado, relatorios, entrada, mes]);
  const dados = (congelado?.dados as DadosRelatorioDapc | undefined) ?? previa?.dados;
  const importados = relatorios.some((r) => r.origem === 'pca');

  function escolherMes(m: string) {
    setMes(m);
    setEdicao(null);
  }

  const editar = () => dados && setEdicao({ sinteses: dados.listaProcessos.map((p) => p.sintese), pontos: dados.pontosAtencao.map((p) => ({ ...p })) });
  const pontosLimpos = (e: Edicao) => e.pontos.map((p) => ({ ...p, texto: p.texto.trim() })).filter((p) => p.texto);

  async function congelar() {
    if (!previa || !usuario) return;
    const e = edicao;
    const final: DadosRelatorioDapc = e
      ? { ...previa.dados, listaProcessos: previa.dados.listaProcessos.map((p, i) => ({ ...p, sintese: (e.sinteses[i] ?? p.sintese).trim() })), pontosAtencao: pontosLimpos(e) }
      : previa.dados;
    if (!window.confirm(`Congelar o relatório de ${rotuloMes(mes)}? Depois disso, os números não mudam mais; só os textos podem ser corrigidos.`)) return;
    if (await executar(() => congelarRelatorioDapc(mes, final, usuario.nome), `Relatório de ${rotuloMes(mes)} congelado.`)) setEdicao(null);
  }

  async function salvarCorrecoes() {
    if (!congelado || !edicao || !usuario) return;
    if (await executar(() => corrigirRelatorioDapc(congelado, edicao.sinteses.map((s) => s.trim()), pontosLimpos(edicao), usuario.nome), 'Correções salvas.')) setEdicao(null);
  }

  async function baixarPdf() {
    setBaixando(true);
    try {
      await executar(() => baixarRelatorioDapc(mes), 'PDF baixado.');
    } finally {
      setBaixando(false);
    }
  }

  const importar = () =>
    executar(importarRelatoriosDapc, (r) => ({
      texto: r.trazidos
        ? `${r.trazidos} ${r.trazidos === 1 ? 'relatório trazido' : 'relatórios trazidos'} do sistema antigo.`
        : r.ja
          ? 'Os relatórios do sistema antigo já estavam aqui.'
          : 'Nenhum relatório congelado encontrado no sistema antigo.',
    }));

  const podeEditar = pode && (!congelado || congelado.origem !== 'pca');

  return (
    <>
      <header class="cabecalho">
        <h1>Relatórios da DAPC</h1>
        <span class="sub">Relatório Mensal de Acompanhamento</span>
      </header>
      <div class="conteudo rel-dapc">
        <div class="filtros rel-barra">
          <select class="campo" aria-label="Mês de referência" value={mes} onChange={(e) => escolherMes(e.currentTarget.value)}>
            {meses.map((m) => (
              <option key={m} value={m}>
                {maiuscula(rotuloMes(m))}
                {relatorios.some((r) => r.id === m) ? ' (congelado)' : ''}
              </option>
            ))}
          </select>
          <EstadoDoRelatorio r={congelado} />
          <span class="rel-espaco" />
          {edicao ? (
            <>
              {congelado ? (
                <button class="botao primario" disabled={ocupado} onClick={() => void salvarCorrecoes()}>
                  Salvar correções
                </button>
              ) : (
                <button class="botao primario" disabled={ocupado} onClick={() => void congelar()}>
                  Congelar relatório
                </button>
              )}
              <button class="botao" disabled={ocupado} onClick={() => setEdicao(null)}>
                Cancelar
              </button>
            </>
          ) : (
            <>
              {podeEditar && dados && (
                <button class="botao" disabled={ocupado} onClick={editar}>
                  {congelado ? 'Corrigir textos' : 'Revisar textos'}
                </button>
              )}
              {pode && !congelado && (
                <button class="botao primario" disabled={ocupado} onClick={() => void congelar()}>
                  Congelar relatório
                </button>
              )}
              {congelado && (
                <button class="botao primario" disabled={ocupado} onClick={() => void baixarPdf()}>
                  {baixando ? 'Gerando o PDF…' : 'Baixar PDF'}
                </button>
              )}
            </>
          )}
        </div>
        {erro && (
          <p class="erros" role="alert">
            {erro}
          </p>
        )}
        {!congelado && (
          <p class="rel-nota">
            {pode
              ? 'Prévia calculada agora com os registros da Linha de produção. Revise as sínteses e os pontos de atenção e congele o relatório quando o mês estiver fechado.'
              : 'Prévia calculada agora com os registros da Linha de produção. O relatório oficial sai quando a Coordenação ou o Chefe da DAPC congelá-lo.'}
          </p>
        )}
        {previa && pode && <Avisos avisos={previa.avisos} />}
        {dados && <CorpoRelatorio dados={dados} edicao={edicao} setEdicao={setEdicao} />}
        {coordena && !importados && (
          <p class="rel-nota">
            Relatórios congelados no sistema antigo (PCA):{' '}
            <button class="botao" disabled={ocupado} onClick={() => void importar()}>
              Trazer do sistema antigo
            </button>
          </p>
        )}
      </div>
    </>
  );
}

function EstadoDoRelatorio({ r }: { r: RelatorioDapc | undefined }) {
  if (!r) return <span class="rel-estado previa">Prévia — ainda não congelado</span>;
  const quando = r.origem === 'pca' ? `Congelado no sistema antigo${r.congelado_em ? ` em ${r.congelado_em}` : ''}` : `Congelado em ${dataBr(r.congelado_em)} por ${r.congelado_por}`;
  return (
    <span class="rel-estado congelado" title={r.corrigido_em ? `Textos corrigidos em ${dataBr(r.corrigido_em)} por ${r.corrigido_por}` : undefined}>
      {quando}
      {r.corrigido_em ? ' (textos corrigidos)' : ''}
    </span>
  );
}

function Avisos({ avisos }: { avisos: AvisoRelatorio[] }) {
  const semSei = avisos.filter((a) => a.tipo === 'sem-sei');
  const semAbertura = avisos.filter((a) => a.tipo === 'sem-abertura');
  return (
    <>
      {semSei.length > 0 && (
        <div class="rel-aviso critico">
          <b>
            {semSei.length} {semSei.length === 1 ? 'processo sem nº SEI' : 'processos sem nº SEI'}
          </b>{' '}
          — o número é importante no relatório. Preencha o processo na ficha da demanda (Demandas) antes de congelar:
          <ul>
            {semSei.map((a, i) => (
              <li key={i}>{a.texto}</li>
            ))}
          </ul>
        </div>
      )}
      {semAbertura.length > 0 && (
        <div class="rel-aviso">
          <b>
            {semAbertura.length} {semAbertura.length === 1 ? 'processo sem a data de abertura' : 'processos sem a data de abertura'}
          </b>{' '}
          — o tempo do processo contou do 1º documento registrado. Use “Conferir no SEI” no painel da demanda para trazer a abertura:
          <ul>
            {semAbertura.map((a, i) => (
              <li key={i}>{a.texto}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function CartaoIndicador({ rotulo, i }: { rotulo: string; i: Indicador | undefined }) {
  const v = variacao(i);
  return (
    <div class="pn-kpi">
      <div class="pn-rotulo">{rotulo}</div>
      <div class="pn-numero">{num(i?.atual)}</div>
      <div class="pn-apoio">
        Mês anterior: {num(i?.anterior)}
        {v !== null && ` · ${v > 0 ? '+' : ''}${v.toFixed(1).replace('.', ',')}%`}
      </div>
    </div>
  );
}

function CorpoRelatorio({ dados, edicao, setEdicao }: { dados: DadosRelatorioDapc; edicao: Edicao | null; setEdicao: (e: Edicao) => void }) {
  const ind = dados.indicadoresGerais;
  const mudarPonto = (i: number, texto: string) => edicao && setEdicao({ ...edicao, pontos: edicao.pontos.map((p, j) => (j === i ? { ...p, texto } : p)) });
  const tirarPonto = (i: number) => edicao && setEdicao({ ...edicao, pontos: edicao.pontos.filter((_, j) => j !== i) });
  const mudarSintese = (i: number, texto: string) => edicao && setEdicao({ ...edicao, sinteses: edicao.sinteses.map((s, j) => (j === i ? texto : s)) });
  return (
    <>
      <section class="pn-cartao">
        <div class="pn-cabeca">
          <h2>Indicadores gerais</h2>
        </div>
        <div class="pn-kpis">
          <CartaoIndicador rotulo="Processos acompanhados" i={ind.processosEmAcompanhamento} />
          <CartaoIndicador rotulo="Planejamentos concluídos no mês" i={ind.processosConcluidosNoMes} />
          <CartaoIndicador rotulo="Novos recebidos (portaria da equipe)" i={ind.processosNovosRecebidos} />
          <CartaoIndicador rotulo="Tempo médio dos concluídos (dias)" i={ind.tempoMedioConcluidos} />
        </div>
      </section>

      <section class="pn-cartao">
        <div class="pn-cabeca">
          <h2>Situação por artefato</h2>
        </div>
        <table class="pn-tabela">
          <thead>
            <tr>
              <th>Artefato</th>
              <th class="num">Em elaboração</th>
              <th class="num">Concluído no mês</th>
            </tr>
          </thead>
          <tbody>
            {dados.statusPorArtefato.map((a) => (
              <tr key={a.artefato}>
                <td>{a.artefato}</td>
                <td class="num">{a.emElaboracao}</td>
                <td class="num">{a.concluido}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section class="pn-cartao">
        <div class="pn-cabeca">
          <h2>Pontos de atenção</h2>
        </div>
        {edicao ? (
          <div class="rel-pontos">
            {edicao.pontos.map((p, i) => (
              <div key={i} class="rel-ponto">
                <textarea class="campo" rows={2} maxLength={MAX_TEXTO_RELATORIO} value={p.texto} aria-label={`Ponto de atenção ${i + 1}`} onInput={(e) => mudarPonto(i, e.currentTarget.value)} />
                <button class="botao" onClick={() => tirarPonto(i)}>
                  Tirar
                </button>
              </div>
            ))}
            <div>
              <button class="botao" onClick={() => setEdicao({ ...edicao, pontos: [...edicao.pontos, { tipo: 'manual', texto: '' }] })}>
                + Ponto de atenção
              </button>
            </div>
          </div>
        ) : dados.pontosAtencao.length ? (
          <ul class="rel-lista">
            {dados.pontosAtencao.map((p, i) => (
              <li key={i}>{p.texto}</li>
            ))}
          </ul>
        ) : (
          <p class="dica">Nenhum ponto de atenção.</p>
        )}
      </section>

      <section class="pn-cartao">
        <div class="pn-cabeca">
          <h2>Processos acompanhados no período</h2>
          <span class="dica">{dados.listaProcessos.length}</span>
        </div>
        {dados.listaProcessos.length ? (
          <div class="rel-rolagem">
            <table class="pn-tabela rel-processos">
              <thead>
                <tr>
                  <th>Nº do processo (SEI)</th>
                  <th>Unidade</th>
                  <th class="num">Tempo (dias)</th>
                  <th>Síntese do estado</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {dados.listaProcessos.map((p, i) => (
                  <tr key={`${p.idDemanda}-${i}`}>
                    <td>
                      {p.processoSei ? <b>{p.processoSei}</b> : <b class="texto-alerta">sem nº SEI</b>}
                      <small class="rel-objeto">
                        {p.pgc ? `PGC ${p.pgc} · ` : ''}
                        {p.sinteseObjeto || p.objeto}
                      </small>
                    </td>
                    <td>{p.unidade || '-'}</td>
                    <td class="num">{num(p.tempoProcessual)}</td>
                    <td>
                      {edicao ? (
                        <textarea class="campo" rows={2} maxLength={MAX_TEXTO_RELATORIO} value={edicao.sinteses[i] ?? ''} aria-label="Síntese do estado" onInput={(e) => mudarSintese(i, e.currentTarget.value)} />
                      ) : (
                        p.sintese || '-'
                      )}
                    </td>
                    <td>{p.responsavel || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p class="dica">Nenhum processo no período.</p>
        )}
      </section>

      <section class="pn-cartao">
        <div class="pn-cabeca">
          <h2>Distribuição de processos no setor</h2>
        </div>
        {dados.distribuicaoPorServidor.length ? (
          <table class="pn-tabela">
            <thead>
              <tr>
                <th>Servidor</th>
                <th class="num">Em andamento</th>
                <th class="num">Iniciados</th>
                <th class="num">Concluídos</th>
              </tr>
            </thead>
            <tbody>
              {dados.distribuicaoPorServidor.map((s) => (
                <tr key={s.servidor}>
                  <td>{s.servidor}</td>
                  <td class="num">{s.emAndamento}</td>
                  <td class="num">{s.iniciados}</td>
                  <td class="num">{s.concluidos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p class="dica">Nenhum integrante com processo no período.</p>
        )}
      </section>
    </>
  );
}
