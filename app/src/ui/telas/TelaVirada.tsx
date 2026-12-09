// Tela CCA · Coordenação → Virada do ano (decidida com o usuário em 07/12/2026; ESPECIFICACAO.md, seção 5B, "Virada do ano").
// 1) Anotar, aos poucos: cada demanda não finalizada continua numa do ano seguinte, ou não continua. Nada muda nas outras telas.
// 2) "Virar para AAAA" (Coordenação, digitando VIRAR), com todas anotadas: cópia de segurança e cópia do trabalho para os números
//    novos; as antigas ficam no ano anterior, só para consulta. Servidor: backend/virada.js. Ações: ../acoes/virada.ts.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { numeroPgc } from '../../dominio/contratacoes';
import { fichaPadrao } from '../../dominio/fichas';
import { ETAPAS } from '../../dominio/linha';
import type { Contratacao } from '../../dominio/tipos';
import { pgcDoCodigo } from '../../dominio/virada';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { lerVerComo } from '../../sync/motor';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { SeloStatusPca } from '../componentes/SeloStatusPca';
import { anotarVirada, carregarVirada, naoContinuarVarias, simularVirada, virarAno, type PendenteVirada, type ResumoVirada, type SituacaoVirada } from '../acoes/virada';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const curto = (t: string, n = 70) => (t.length > n ? `${t.slice(0, n - 1)}…` : t);

export function TelaVirada() {
  const coord = editaTudo(useUsuario());
  const { avisar, abrirPainel } = useEstado();
  const anoUso = useAnoEmUso();
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const linhas = useEntidade('linhas');
  const [situacao, setSituacao] = useState<SituacaoVirada | null>(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [filtro, setFiltro] = useState<'sem' | 'todas'>('sem');
  const [resumo, setResumo] = useState<ResumoVirada | null>(null);
  const [feita, setFeita] = useState<{ resumo: ResumoVirada; copia: string } | null>(null);

  const porId = useMemo(() => new Map(contratacoes.map((c) => [c.id, c])), [contratacoes]);
  const fichaDe = (c: Contratacao) => fichas.find((f) => f.id === c.id) ?? fichaPadrao(c);
  const etapaDe = (id: string) => linhas.find((l) => l.contratacao === id && l.linha === 1)?.etapa;

  const carregar = () => {
    setErro('');
    carregarVirada()
      .then(setSituacao)
      .catch((e) => setErro(mensagem(e)));
  };
  useEffect(carregar, [anoUso]);

  /** Um clique = uma ida ao servidor, que devolve a situação nova (F09). */
  async function fazer(chave: string, acao: () => Promise<SituacaoVirada>, texto: string) {
    setOcupado(chave);
    setErro('');
    setResumo(null);
    try {
      setSituacao(await acao());
      avisar({ texto });
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado('');
    }
  }

  async function simular() {
    setOcupado('simular');
    setErro('');
    try {
      setResumo(await simularVirada());
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado('');
    }
  }

  const pendentes = useMemo(
    () =>
      (situacao?.pendentes ?? [])
        .filter((p) => porId.has(p.contratacao))
        .sort((a, b) => numeroPgc(porId.get(a.contratacao)!.pgc) - numeroPgc(porId.get(b.contratacao)!.pgc)),
    [situacao, porId],
  );
  const visiveis = filtro === 'sem' ? pendentes.filter((p) => !p.decisao) : pendentes;
  const destinos = useMemo(
    () => (situacao?.destinos ?? []).map((id) => porId.get(id)).filter((c): c is Contratacao => !!c).sort((a, b) => numeroPgc(a.pgc) - numeroPgc(b.pgc)),
    [situacao, porId],
  );
  // Sem processo e sem classificação, ainda sem decisão: dá para marcar todas como "Não continuada" de uma vez
  const semNada = pendentes.filter((p) => {
    const c = porId.get(p.contratacao)!;
    const f = fichaDe(c);
    return !p.decisao && !p.sugestao && f.status.startsWith('0') && !f.prioridade;
  });

  const ano = situacao?.ano ?? anoUso;
  const destino = situacao?.destino ?? anoUso + 1;
  const decididas = pendentes.length - (situacao?.faltam ?? 0);

  return (
    <>
      <header class="cabecalho">
        <h1>
          Virada do ano {ano} → {destino}
        </h1>
        <button class="botao" onClick={carregar}>
          Atualizar
        </button>
      </header>
      <div class="conteudo virada">
        {erro && (
          <p class="erros" role="alert">
            {erro}
          </p>
        )}
        {feita && <CartaoFeita feita={feita} />}
        {!situacao && !erro && <p class="dica">Carregando…</p>}
        {situacao && !feita && (
          <>
            <section class="cartao">
              <h2>Como funciona</h2>
              <ol class="passos-virada">
                <li>
                  <strong>Anote, aos poucos,</strong> o que acontece com cada demanda de {ano} que ainda não terminou: <em>continua</em> numa demanda do PCA {destino} (o trabalho todo vai
                  junto: etapa, histórico, prazos, equipe, CheckList, DAPC e SEI), <em>termina em {ano}</em> (fase avançada: segue com o número de {ano}, sem PGC novo, e aparece
                  também nas telas de {destino} até ser concluída) ou <em>não continua</em>. Anotar não muda nada nas outras telas.
                </li>
                <li>
                  Com todas anotadas, <strong>Virar para {destino}</strong>: o sistema faz uma cópia de segurança e as telas passam a abrir em {destino}. As demandas de {ano}{' '}
                  continuam lá para consulta, como "Levada para …" ou "Não continuada".
                </li>
              </ol>
              <ul class="info-lista">
                <li>
                  <span>PCA {destino} no PNCP</span>
                  <strong>{situacao.destino_publicado ? 'Publicado (aparece no Plano)' : 'Ainda não apareceu: sincronize no Plano'}</strong>
                </li>
                <li>
                  <span>Demandas de {ano} a decidir</span>
                  <strong>
                    {decididas} de {pendentes.length} anotadas{situacao.faltam ? ` · faltam ${situacao.faltam}` : ''}
                  </strong>
                </li>
              </ul>
              {!coord && <p class="dica">Só a Coordenação anota e faz a virada. Aqui você acompanha.</p>}
            </section>

            {pendentes.length > 0 && (
              <>
                <div class="filtros">
                  <button class="chip" aria-pressed={filtro === 'sem'} onClick={() => setFiltro('sem')}>
                    Sem decisão ({situacao.faltam})
                  </button>
                  <button class="chip" aria-pressed={filtro === 'todas'} onClick={() => setFiltro('todas')}>
                    Todas ({pendentes.length})
                  </button>
                  {coord && semNada.length > 0 && (
                    <button
                      class="botao"
                      disabled={!!ocupado}
                      onClick={() => fazer('varias', () => naoContinuarVarias(semNada.map((p) => p.contratacao)), `${semNada.length} demanda(s) anotadas como "Não continua"`)}
                    >
                      {ocupado === 'varias' ? 'Anotando…' : `"Não continua" nas ${semNada.length} sem processo e não classificadas`}
                    </button>
                  )}
                </div>
                <div class="lista-virada">
                  {visiveis.map((p) => {
                    const c = porId.get(p.contratacao)!;
                    return (
                      <LinhaVirada
                        key={p.contratacao}
                        p={p}
                        c={c}
                        status={fichaDe(c).status}
                        etapa={etapaDe(c.id)}
                        destinos={destinos}
                        porId={porId}
                        coord={coord}
                        ano={ano}
                        ocupado={ocupado}
                        aoAbrir={() => abrirPainel({ tipo: 'demanda', id: c.id })}
                        aoAnotar={(decisao, para) =>
                          fazer(
                            c.id,
                            () => anotarVirada(c.id, decisao, para),
                            decisao === 'levar'
                              ? `${c.pgc} continua em ${pgcDoCodigo(para)}`
                              : decisao === 'terminar'
                                ? `${c.pgc}: termina em ${ano}`
                                : decisao
                                  ? `${c.pgc}: não continua`
                                  : `${c.pgc}: anotação desfeita`,
                          )
                        }
                      />
                    );
                  })}
                  {!visiveis.length && <p class="dica" style={{ padding: '14px' }}>Todas as demandas já têm decisão.</p>}
                </div>
              </>
            )}
            {!pendentes.length && <p class="dica">Nenhuma demanda de {ano} precisa de decisão.</p>}

            {coord && <CartaoVirar situacao={situacao} resumo={resumo} ocupado={ocupado} aoSimular={simular} aoVirar={setFeita} aoErro={setErro} />}
          </>
        )}
      </div>
    </>
  );
}

interface PropsLinha {
  p: PendenteVirada;
  c: Contratacao;
  status: string;
  etapa: number | undefined;
  destinos: Contratacao[];
  porId: Map<string, Contratacao>;
  coord: boolean;
  ano: number;
  ocupado: string;
  aoAbrir: () => void;
  aoAnotar: (decisao: PendenteVirada['decisao'], destino: string) => void;
}

function LinhaVirada({ p, c, status, etapa, destinos, porId, coord, ano, ocupado, aoAbrir, aoAnotar }: PropsLinha) {
  const [escolha, setEscolha] = useState('');
  const sugerida = p.sugestao ? porId.get(p.sugestao) : undefined;
  const destino = p.destino ? porId.get(p.destino) : undefined;
  const esta = ocupado === c.id;
  return (
    <div class="linha-virada" data-decidida={!!p.decisao}>
      <button class="linha-virada-demanda" onClick={aoAbrir} title="Abrir a demanda">
        <span class="pgc">{c.pgc}</span>
        <span class="objeto">
          <strong>{c.objeto}</strong>
          <small>
            <SeloStatusPca status={status} />
            {etapa ? ` Etapa: ${ETAPAS[etapa as keyof typeof ETAPAS]?.rotulo ?? etapa}` : ''}
          </small>
        </span>
      </button>
      <div class="linha-virada-decisao">
        {p.decisao === 'levar' && (
          <p class="decisao-virada levar">
            Continua em <strong>{destino?.pgc ?? pgcDoCodigo(p.destino)}</strong>
            {destino && <small>{curto(destino.objeto)}</small>}
          </p>
        )}
        {p.decisao === 'terminar' && (
          <p class="decisao-virada levar">
            Termina em <strong>{ano}</strong>
            <small>Sem PGC novo; aparece também nas telas do ano seguinte até ser concluída</small>
          </p>
        )}
        {p.decisao === 'nao_continuar' && <p class="decisao-virada nao">Não continua</p>}
        {p.decisao && (
          <small class="dica">
            Anotada por {p.anotada_por}
            {coord && (
              <>
                {' · '}
                <button class="link-inline" disabled={!!ocupado} onClick={() => aoAnotar('', '')}>
                  {esta ? 'Desfazendo…' : 'Desfazer'}
                </button>
              </>
            )}
          </small>
        )}
        {!p.decisao && coord && (
          <>
            {p.sugere_terminar && !sugerida && (
              <button class="botao primario" disabled={!!ocupado} onClick={() => aoAnotar('terminar', '')} title="Fase avançada: segue com o número atual">
                {esta ? 'Anotando…' : `Termina em ${ano} (sugerida)`}
              </button>
            )}
            {sugerida && (
              <button class="botao primario" disabled={!!ocupado} onClick={() => aoAnotar('levar', sugerida.id)} title={sugerida.objeto}>
                {esta ? 'Anotando…' : `Continua em ${sugerida.pgc} (sugerida)`}
              </button>
            )}
            <div class="escolha-virada">
              <select class="campo" value={escolha} aria-label={`Demanda do ano seguinte para ${c.pgc}`} onChange={(e) => setEscolha(e.currentTarget.value)}>
                <option value="">{sugerida ? 'Ou escolher outra…' : 'Continua em…'}</option>
                {destinos.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.pgc} · {curto(d.objeto, 60)}
                  </option>
                ))}
              </select>
              <button class="botao" disabled={!escolha || !!ocupado} onClick={() => aoAnotar('levar', escolha)}>
                Anotar
              </button>
            </div>
            {(!p.sugere_terminar || sugerida) && (
              <button class="botao" disabled={!!ocupado} onClick={() => aoAnotar('terminar', '')}>
                Termina em {ano}
              </button>
            )}
            <button class="botao" disabled={!!ocupado} onClick={() => aoAnotar('nao_continuar', '')}>
              Não continua
            </button>
          </>
        )}
        {!p.decisao && !coord && <small class="dica">Sem decisão</small>}
      </div>
    </div>
  );
}

/** Simular e virar (só Coordenação). A virada só é liberada com todas anotadas, e pede VIRAR. */
function CartaoVirar({ situacao, resumo, ocupado, aoSimular, aoVirar, aoErro }: {
  situacao: SituacaoVirada;
  resumo: ResumoVirada | null;
  ocupado: string;
  aoSimular: () => void;
  aoVirar: (r: { resumo: ResumoVirada; copia: string }) => void;
  aoErro: (t: string) => void;
}) {
  const { avisar } = useEstado();
  const [palavra, setPalavra] = useState('');
  const [virando, setVirando] = useState(false);
  const pronta = situacao.faltam === 0 && situacao.destino_publicado;

  async function virar(e: Event) {
    e.preventDefault();
    setVirando(true);
    aoErro('');
    try {
      if (lerVerComo()) throw new Error('Saia do “Ver como…” antes.');
      const r = await virarAno(palavra);
      avisar({ texto: `Virada para ${r.resumo.destino} feita` });
      aoVirar(r);
    } catch (erro) {
      aoErro(mensagem(erro));
    } finally {
      setVirando(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Virar para {situacao.destino}</h2>
      {!pronta && (
        <p class="dica">
          {situacao.destino_publicado ? `Faltam ${situacao.faltam} demanda(s) sem decisão.` : `O PCA ${situacao.destino} ainda não apareceu no Plano.`} A virada fica liberada quando
          todas estiverem anotadas. A simulação mostra, sem gravar nada, o que seria feito com o que já foi anotado.
        </p>
      )}
      <div class="acoes-linha">
        <button class="botao" disabled={!situacao.destino_publicado || !!ocupado || virando} onClick={aoSimular}>
          {ocupado === 'simular' ? 'Simulando…' : 'Simular (não grava nada)'}
        </button>
      </div>
      {resumo && <ResumoDaVirada resumo={resumo} simulacao />}
      {pronta && (
        <form class="formulario confirmar-virada" onSubmit={virar}>
          <p class="alerta">
            Antes de gravar, o sistema faz uma <strong>cópia de segurança</strong> ("antes da virada {situacao.destino}", na pasta Backups). Para desfazer, o Administrador a
            restaura em Planilha e backups; o que for feito depois da virada se perde.
          </p>
          <label class="rotulo">
            Digite VIRAR para confirmar
            <input class="campo" value={palavra} autoComplete="off" onInput={(e) => setPalavra(e.currentTarget.value)} />
          </label>
          <div class="acoes-linha">
            <button type="submit" class="botao primario" disabled={palavra.trim().toUpperCase() !== 'VIRAR' || virando || !!ocupado}>
              {virando ? 'Virando… (pode levar um minuto)' : `Virar para ${situacao.destino}`}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function ResumoDaVirada({ resumo, simulacao = false }: { resumo: ResumoVirada; simulacao?: boolean }) {
  return (
    <div class="resumo-virada">
      <p>
        {simulacao ? 'A virada vai ' : 'Foram '}
        {simulacao ? 'levar' : 'levadas'} <strong>{resumo.levadas.length}</strong> demanda(s) para {resumo.destino}, {simulacao ? 'encerrar' : 'encerradas'}{' '}
        <strong>{resumo.nao_continuadas.length}</strong> como "Não continuada" e {simulacao ? 'gravar' : 'gravados'} {resumo.registros} registros.
      </p>
      {resumo.levadas.length > 0 && (
        <ul class="lista-resumo-virada">
          {resumo.levadas.map((l) => (
            <li key={l.de}>
              {l.de} → <strong>{l.para}</strong>
              {l.etapa && <small> (com a Linha de produção)</small>}
            </li>
          ))}
        </ul>
      )}
      {!!resumo.terminam?.length && (
        <p class="dica">
          Terminam em {resumo.ano} (seguem ativas, sem PGC novo): {resumo.terminam.join(', ')}
        </p>
      )}
      {resumo.nao_continuadas.length > 0 && <p class="dica">Não continuadas: {resumo.nao_continuadas.join(', ')}</p>}
      {!!resumo.sem_decisao?.length && (
        <p class="dica">
          Ainda sem decisão (ficariam de fora; a virada só é liberada sem nenhuma): <strong>{resumo.sem_decisao.length}</strong>
        </p>
      )}
    </div>
  );
}

function CartaoFeita({ feita }: { feita: { resumo: ResumoVirada; copia: string } }) {
  return (
    <section class="cartao">
      <h2>Virada para {feita.resumo.destino} feita</h2>
      <ResumoDaVirada resumo={feita.resumo} />
      <p class="dica">
        Cópia de segurança: <strong>{feita.copia}</strong> (pasta Backups). As telas agora abrem em {feita.resumo.destino}; as demandas de {feita.resumo.ano} continuam lá para
        consulta (escolha o ano no alto de cada tela).
      </p>
    </section>
  );
}
