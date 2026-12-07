// Painel lateral da Linha de produção: a etapa de um processo, a lista do obrigatório e o histórico.
// Cada área altera os seus itens; a Coordenação, tudo (o servidor confere).
import { useState } from 'preact/hooks';
import type { Caminho, LeituraSei, LinhaProducao, NumeroEtapa } from '../../dominio/tipos';
import { editaTudo } from '../../dominio/acesso';
import { BlocoChecklist } from './BlocoChecklist';
import { BlocoDapc } from './BlocoDapc';
import { BlocoEquipe } from './BlocoEquipe';
import { dataBR } from '../../dominio/contratacoes';
import { fichaPadrao } from '../../dominio/fichas';
import { hojeISO } from '../../dominio/datas';
import {
  atua, CAMINHOS, caminhoInicial, caminhosCadastrados, COLUNAS, CONCLUIDA, dataDeConclusao, diasNaEtapa, ETAPAS, etapaNoCaminho, itensDaLinha, LISTA_CAMINHOS, MIN_MOTIVO,
  podeMarcar, prontaParaConcluir, proximaEtapa, rotuloAreas, rotuloMarca, soFaltaCaminho, statusDiverge, type ItemMarcado,
} from '../../dominio/linha';
import { aberturaDoProcesso, caminhoDaLeitura, docsDoItem, etapaSugerida, linkDocumentoSei, nomeDocumento, todosOsDocumentos } from '../../dominio/pistas';
import { BlocoConferirSei, LinkDocumento, textoAvanco } from './BlocoConferirSei';
import { HistoricoLinha } from './HistoricoLinha';
import { usePedido } from './usePedido';
import { useTela } from '../rotas';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado, type Aviso } from '../estado';
import { MODALIDADES_PADRAO } from './PainelDemanda';
import { useUsuario } from '../sessao';
import { rotuloVirada } from '../../dominio/virada';
import {
  acertarStatus, aguardarLimite, concluirEtapa, corrigirDataEtapa, corrigirEtapa, definirModalidade, desfazerConclusao, marcarItem, pularEtapa, registrarNaLinha, trocarCaminho, voltarEtapa,
  type RespostaLinha,
} from '../acoes/linha';

export function PainelLinha({ id }: { id: string }) {
  const { abrirPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  const naDapc = useTela() === 'dapc-acompanhamento';
  const contratacao = useEntidade('contratacoes').find((c) => c.id === id);
  const salva = useEntidade('fichas').find((f) => f.id === id);
  const linhas = useEntidade('linhas').filter((l) => l.contratacao === id).sort((a, b) => a.linha - b.linha);
  const sei = useEntidade('sei').find((s) => s.id === id);
  const lida = useEntidade('sei_leituras').find((s) => s.id === id);
  const viradas = useEntidade('viradas');
  if (!contratacao) return <p class="dica">Demanda não encontrada.</p>;
  // A leitura só vale para o link que está na ficha hoje
  const leitura = lida && sei?.link === lida.link ? lida : undefined;
  const ficha = salva ?? fichaPadrao(contratacao);
  const n = Number(ficha.status.charAt(0));
  const foraDaLinha = n === 0 || !linhas.length;
  // No Acompanhamento da DAPC, as observações vêm primeiro (são as do relatório e não podem ser esquecidas)
  const observacoes = <HistoricoLinha id={id} linhas={linhas} so="observacoes" />;

  return (
    <div class="formulario">
      {naDapc && observacoes}
      {n === 5 && <p class="alerta">Demanda suspensa: a etapa fica guardada. A Coordenação a retoma em Demandas, mudando o Status.</p>}
      {n === 6 && <p class="alerta">Demanda cancelada.</p>}
      {(n === 7 || n === 8) && <p class="alerta">{rotuloVirada(ficha, viradas)} na virada do ano. Esta demanda é só para consulta.</p>}
      {n !== 4 && n < 6 && <BlocoConferirSei id={id} link={sei?.link ?? ''} leitura={leitura} linha={foraDaLinha ? undefined : linhas[0]} />}
      {foraDaLinha ? (
        n <= 3 ? (
          coord ? (
            <FormRegistrar key={`${ficha.status}|${ficha.modalidade}|${leitura?.lido_em ?? ''}`} contratacao={id} status={ficha.status} modalidade={ficha.modalidade} leitura={leitura} />
          ) : (
            <p class="dica">{n === 0 ? 'Demanda ainda sem processo.' : 'Processo ainda sem etapa registrada.'} Quem registra é a Coordenação.</p>
          )
        ) : (
          <p class="dica">Sem etapa registrada ({ficha.status}).</p>
        )
      ) : (
        linhas.map((l) => <BlocoLinha key={l.id} l={l} leitura={l.linha === 1 ? leitura : undefined} modalidade={ficha.modalidade} ativa={n >= 1 && n <= 4} status={ficha.status} diverge={statusDiverge(l, ficha)} mostraNumero={linhas.length > 1} />)
      )}

      {n !== 0 && <BlocoDapc id={id} ficha={ficha} />}
      {n >= 1 && n <= 4 && <BlocoChecklist id={id} categoria={contratacao.categoria} />}
      <BlocoEquipe id={id} ficha={ficha} />
      {!naDapc && observacoes}
      <HistoricoLinha id={id} linhas={linhas} />

      <div class="linha">
        <button type="button" class="botao fantasma" onClick={() => abrirPainel({ tipo: 'demanda', id })}>
          Abrir a ficha
        </button>
        <button type="button" class="botao fantasma" onClick={() => abrirPainel({ tipo: 'prazos', id })}>
          Abrir os prazos
        </button>
      </div>
    </div>
  );
}

/** Processo fora da linha: Iniciar Abertura (Status 0) ou registrar a etapa em que já está (Status 1 a 3). */
function FormRegistrar({ contratacao, status, modalidade, leitura }: { contratacao: string; status: string; modalidade: string; leitura: LeituraSei | undefined }) {
  const hoje = hojeISO(useAgora());
  const { erro, ocupado, executar } = usePedido();
  const n = Number(status.charAt(0));
  const cadastros = useEntidade('cadastros');
  const [caminho, setCaminho] = useState<Caminho | ''>(caminhoInicial(cadastros, modalidade) || (leitura ? caminhoDaLeitura(leitura) : ''));
  const sugerida = leitura ? etapaSugerida(leitura, caminho || 'licitacao') : null;
  const [etapa, setEtapa] = useState<NumeroEtapa | 0>(n === 0 ? 1 : (sugerida?.etapa ?? 0));
  const [desde, setDesde] = useState(hoje);
  // Até o Planejamento, o caminho não faz falta: a modalidade é definida depois do ETP
  const pedeCaminho = etapa >= 3;
  const caminhosDaEtapa = LISTA_CAMINHOS.filter((c) => CAMINHOS[c].etapas.includes(etapa));
  const escolhido: Caminho | '' = !pedeCaminho ? 'a_definir' : caminho && caminhosDaEtapa.includes(caminho) ? caminho : '';
  const novoStatus = etapa ? ETAPAS[etapa].status : '';
  return (
    <fieldset>
      <legend>{n === 0 ? 'Iniciar Abertura' : 'Registrar a etapa'}</legend>
      {n === 0 && <p class="dica">A demanda entra na linha de produção. Se o processo já estiver adiante, escolha a etapa.</p>}
      <label class="rotulo">
        Etapa
        <select class="campo" value={String(etapa)} disabled={ocupado} onChange={(e) => setEtapa(Number(e.currentTarget.value) as NumeroEtapa)}>
          <option value="0">Escolha…</option>
          {COLUNAS.map((e) => (
            <option key={e} value={String(e)}>
              {e} {ETAPAS[e].rotulo}
            </option>
          ))}
        </select>
      </label>
      {pedeCaminho && (
        <label class="rotulo">
          Caminho {modalidade && <small>(modalidade: {modalidade})</small>}
          <select class="campo" value={escolhido} disabled={ocupado} onChange={(e) => setCaminho(e.currentTarget.value as Caminho | '')}>
            <option value="">Escolha…</option>
            {caminhosDaEtapa.map((c) => (
              <option key={c} value={c}>
                {CAMINHOS[c].rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      {sugerida && (
        <div class="sugestao-sei">
          <p>
            O SEI sugere <strong>{ETAPAS[sugerida.etapa].rotulo}</strong>, por causa de:
          </p>
          <LinkDocumento d={sugerida.doc} />
          {etapa !== sugerida.etapa && (
            <button type="button" class="botao" disabled={ocupado} onClick={() => setEtapa(sugerida.etapa)}>
              Usar {ETAPAS[sugerida.etapa].rotulo}
            </button>
          )}
        </div>
      )}
      <label class="rotulo">
        Está nesta etapa desde
        <input class="campo" type="date" value={desde} max={hoje} disabled={ocupado} onInput={(e) => setDesde(e.currentTarget.value)} />
      </label>
      {etapa === 1 && aberturaDoProcesso(leitura) && desde !== aberturaDoProcesso(leitura) && (
        <button type="button" class="botao" disabled={ocupado} onClick={() => setDesde(aberturaDoProcesso(leitura))}>
          Usar a abertura no SEI ({dataBR(aberturaDoProcesso(leitura))})
        </button>
      )}
      {novoStatus && novoStatus !== status && (
        <p class="alerta">
          O Status vai mudar de <strong>{status}</strong> para <strong>{novoStatus}</strong>.
        </p>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      <button
        type="button"
        class="botao primario"
        disabled={ocupado || !escolhido || !etapa || !desde}
        onClick={() => void executar(() => registrarNaLinha(contratacao, escolhido as Caminho, etapa as NumeroEtapa, desde), 'Etapa registrada')}
      >
        {ocupado ? 'Salvando…' : n === 0 && etapa === 1 ? 'Iniciar Abertura' : 'Registrar a etapa'}
      </button>
    </fieldset>
  );
}

type Form = 'concluir' | 'voltar' | 'pular' | 'caminho' | 'data' | null;

function BlocoLinha({ l, leitura, modalidade, ativa, status, diverge, mostraNumero }: { l: LinhaProducao; leitura: LeituraSei | undefined; modalidade: string; ativa: boolean; status: string; diverge: boolean; mostraNumero: boolean }) {
  const usuario = useUsuario();
  const coord = editaTudo(usuario);
  const hoje = hojeISO(useAgora());
  const { erro, setErro, ocupado, executar } = usePedido();
  const [form, setForm] = useState<Form>(null);
  const [data, setData] = useState('');
  const [texto, setTexto] = useState('');
  const [alvo, setAlvo] = useState('');
  const [naoSeAplica, setNaoSeAplica] = useState('');
  const [marcando, setMarcando] = useState('');
  const [escolhendo, setEscolhendo] = useState('');
  const [filtroDoc, setFiltroDoc] = useState('');
  const [verTodos, setVerTodos] = useState(false);

  const def = ETAPAS[l.etapa];
  const caminho = CAMINHOS[l.caminho];
  const concluida = l.etapa === CONCLUIDA;
  const daEtapa = atua(usuario, def.areas) && ativa;
  const anteriores = caminho.etapas.filter((e) => e < l.etapa) as NumeroEtapa[];
  const seguinte = concluida ? null : proximaEtapa(l.caminho, l.etapa);
  const motivoOk = texto.trim().length >= MIN_MOTIVO;
  const dias = diasNaEtapa(l, hoje);

  const abrir = (f: Form, inicial: { data?: string; alvo?: string } = {}) => {
    setForm(f);
    setData(inicial.data ?? '');
    setAlvo(inicial.alvo ?? '');
    setTexto('');
    setNaoSeAplica('');
    setMarcando('');
    setEscolhendo('');
    setFiltroDoc('');
    setVerTodos(false);
    setErro('');
  };
  /** O formulário fecha na hora; o servidor confirma em seguida (F09). Se recusar, o motivo aparece na tela. */
  const enviar = async (pedido: () => Promise<unknown>, aviso: string) => {
    abrir(null);
    await executar(pedido, aviso);
  };
  /**
   * Aviso depois de marcar: se a etapa concluiu sozinha (F05), diz para onde o processo foi e oferece "Desfazer"
   * (volta a etapa e desmarca o item, sem motivo).
   */
  const avisoDe = (texto: string, item: string) => (r: RespostaLinha): Aviso => {
    const automaticas = r.automaticas ?? [];
    const nova = r.linha;
    if (!automaticas.length || !nova) return { texto };
    return { texto: textoAvanco(automaticas), desfazer: () => void executar(() => desfazerConclusao(nova, item), 'Desfeito: a etapa voltou e o item foi desmarcado') };
  };
  /** Marca o item: o formulário fecha e a marca aparece na hora; o servidor confirma em seguida (F07). */
  const marcar = (i: ItemMarcado, situacao: 'feito' | 'na', aviso: string, extras: { motivo?: string; documento?: string; data?: string; incluido?: string } = {}) => {
    abrir(null);
    void executar(() => marcarItem(l, i.chave, situacao, extras.motivo ?? '', extras.documento ?? '', extras.data ?? '', extras.incluido ?? ''), avisoDe(aviso, i.chave));
  };

  const botoes = (rotulo: string, pronto: boolean, aoConfirmar: () => unknown) => (
    <div class="linha">
      <button type="button" class="botao" disabled={ocupado} onClick={() => abrir(null)}>
        Cancelar
      </button>
      <button type="button" class="botao primario" disabled={ocupado || !pronto} onClick={() => void aoConfirmar()}>
        {ocupado ? 'Salvando…' : rotulo}
      </button>
    </div>
  );
  const campoMotivo = (obrigatorio = true) => (
    <label class="rotulo">
      Motivo ({obrigatorio ? 'obrigatório' : 'opcional'})
      <textarea class="campo" rows={3} maxLength={500} value={texto} disabled={ocupado} onInput={(e) => setTexto(e.currentTarget.value)} />
      <small>Fica no histórico, visível a toda a CCA. Não escreva dados pessoais.</small>
    </label>
  );
  const campoData = (rotulo: string, min?: string) => (
    <label class="rotulo">
      {rotulo}
      <input class="campo" type="date" value={data} min={min} max={hoje} disabled={ocupado} onInput={(e) => setData(e.currentTarget.value)} />
    </label>
  );

  function Item({ i, etapa }: { i: ItemMarcado; etapa: number }) {
    // Etapas futuras já preenchidas pelo SEI são só leitura
    const pode = ativa && etapa <= l.etapa && podeMarcar(usuario, i);
    const feito = i.marca?.situacao === 'feito';
    const doc = i.marca?.documento && leitura ? todosOsDocumentos(leitura).find((d) => d.numero === i.marca!.documento) : undefined;
    const href = doc ? linkDocumentoSei(doc) : '';
    const ehModalidade = i.chave === 'modalidade';
    // Item já marcado (02/12/2026): sem caixa de marcar (evita desmarcar por engano); só o nome e a data,
    // e os detalhes e ações (Abrir, Mudar data, Desmarcar) ao expandir.
    if (i.marca) {
      const m = i.marca;
      const nome = i.dispensavel ? rotuloMarca(i.chave, m.situacao) : m.situacao === 'na' ? `${i.rotulo}: não se aplica` : i.rotulo;
      const quando = m.incluido_em || m.em;
      const podeDesmarcar = pode && (!ehModalidade || l.etapa === 2);
      const mudaData = pode && feito && !ehModalidade && !m.documento && marcando !== i.chave;
      return (
        <li class="item-etapa marcado" data-situacao={m.situacao}>
          <details>
            <summary>
              <span class="sinal-item" aria-hidden="true">{m.situacao === 'na' ? '–' : '✓'}</span>
              <span>
                {nome}
                {quando && <small>{dataBR(quando)}</small>}
              </span>
            </summary>
            <div class="detalhe-item">
              <small>
                {rotuloAreas(i.areas)}
                {i.tambem && ` (ou ${rotuloAreas(i.tambem)})`}
                {i.opcional && ' · não obrigatório'}
              </small>
              {m.documento && <small>SEI nº {m.documento}</small>}
              {m.em && (
                <small>
                  {m.automatico ? 'Preenchido ao conferir no SEI' : 'Registrado'} por {m.por} em {dataBR(m.em)}
                </small>
              )}
              {m.motivo && <em>“{m.motivo}”</em>}
              {(href || mudaData || podeDesmarcar) && (
                <div class="acoes-item">
                  {href && (
                    <a class="link" href={href} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${i.rotulo} no SEI`}>
                      Abrir no SEI ↗
                    </a>
                  )}
                  {mudaData && (
                    <button
                      type="button"
                      class="link"
                      disabled={ocupado}
                      onClick={() => {
                        abrir(null, { data: m.incluido_em || m.em });
                        setMarcando(i.chave);
                      }}
                    >
                      Mudar data
                    </button>
                  )}
                  {podeDesmarcar && (
                    <button type="button" class="link" disabled={ocupado} onClick={() => void executar(() => marcarItem(l, i.chave, ''))}>
                      Desmarcar
                    </button>
                  )}
                </div>
              )}
            </div>
          </details>
        </li>
      );
    }
    // Item ainda não marcado: a caixa marca (pede a data)
    return (
      <li class="item-etapa">
        <label>
          <input
            type="checkbox"
            checked={false}
            disabled={ocupado || !pode || ehModalidade}
            onClick={(e) => {
              e.preventDefault(); // a marca só muda quando o servidor confirmar
              abrir(null, { data: hoje });
              setMarcando(i.chave);
            }}
          />
          <span>
            {i.rotulo}
            <small>
              {rotuloAreas(i.areas)}
              {i.tambem && ` (ou ${rotuloAreas(i.tambem)})`}
              {i.opcional && ' · não obrigatório'}
            </small>
          </span>
        </label>
        {pode && leitura && !ehModalidade && escolhendo !== i.chave && todosOsDocumentos(leitura).length > 0 && (
          <button
            type="button"
            class="link"
            disabled={ocupado}
            onClick={() => {
              abrir(null);
              setEscolhendo(i.chave);
            }}
          >
            Escolher no SEI
          </button>
        )}
        {pode && !i.essencial && !i.opcional && naoSeAplica !== i.chave && (
          <button
            type="button"
            class="link"
            disabled={ocupado}
            onClick={() => {
              abrir(null);
              setNaoSeAplica(i.chave);
            }}
          >
            {i.dispensavel ? 'Dispensada' : 'Não se aplica'}
          </button>
        )}
      </li>
    );
  }

  /** Documentos do SEI que parecem ser este item; confirmar marca o item com o número do documento. */
  function Sugestoes({ i }: { i: ItemMarcado }) {
    const s = docsDoItem(leitura!, i.chave, l.caminho);
    // A minuta e o TR final são sempre documentos diferentes
    const doOutro = i.chave === 'tr' ? l.itens.tr_final?.documento : i.chave === 'tr_final' ? l.itens.tr?.documento : '';
    const docs = s.docs.filter((d) => !doOutro || d.numero !== doOutro);
    if (!docs.length) return null;
    const pode = ativa && podeMarcar(usuario, i);
    return (
      <li class="sugestao-sei">
        {s.confira && <p>Confira antes: {s.confira}</p>}
        {docs.map((d) => (
          <div key={d.numero} class="linha">
            <LinkDocumento d={d} />
            {pode && (
              <button type="button" class="botao" disabled={ocupado} onClick={() => marcar(i, 'feito', `${i.rotulo}: feito`, { documento: d.numero, incluido: d.inclusao })}>
                É este
              </button>
            )}
          </div>
        ))}
      </li>
    );
  }

  /**
   * "Escolher no SEI": os documentos lidos, mais recentes primeiro, em lista enxuta ("1581993 - DFD"). Mostra poucos;
   * "Ver todos" ou a busca trazem o resto (03/12/2026).
   */
  function EscolherDocumento({ i }: { i: ItemMarcado }) {
    const POUCOS = 8;
    const busca = filtroDoc.trim().toLowerCase();
    const doOutro = i.chave === 'tr' ? l.itens.tr_final?.documento : i.chave === 'tr_final' ? l.itens.tr?.documento : '';
    const todos = todosOsDocumentos(leitura!).filter((d) => d.numero !== doOutro);
    const achados = todos.filter((d) => !busca || `${nomeDocumento(d)} ${d.numero} ${d.unidade}`.toLowerCase().includes(busca));
    const mostrados = busca || verTodos ? achados : achados.slice(0, POUCOS);
    return (
      <li class="sugestao-sei">
        <p>
          <strong>{i.rotulo}</strong>: escolha o documento na lista do SEI.
        </p>
        <input class="campo" type="search" placeholder="Buscar pelo nome ou número" value={filtroDoc} onInput={(e) => setFiltroDoc(e.currentTarget.value)} />
        {mostrados.map((d) => {
          const href = linkDocumentoSei(d);
          const texto = `${d.numero} - ${nomeDocumento(d)}`;
          return (
            <div key={d.numero} class="linha">
              {href ? (
                <a class="link-documento" href={href} target="_blank" rel="noopener noreferrer" title="Abrir no SEI">
                  {texto} ↗
                </a>
              ) : (
                <span class="link-documento" title="Sem acesso público no SEI">
                  {texto}
                </span>
              )}
              <button type="button" class="botao" disabled={ocupado} onClick={() => marcar(i, 'feito', `${i.rotulo}: feito`, { documento: d.numero, incluido: d.inclusao })}>
                É este
              </button>
            </div>
          );
        })}
        {!busca && !verTodos && achados.length > POUCOS && (
          <button type="button" class="link" onClick={() => setVerTodos(true)}>
            Ver todos os {achados.length} documentos
          </button>
        )}
        {!achados.length && <p class="dica">Nenhum documento encontrado.</p>}
        {!leitura!.outros && <p class="dica">Esta leitura é antiga e só tem os documentos reconhecidos. Use “Conferir de novo no SEI” para ver todos.</p>}
        <button type="button" class="botao" onClick={() => abrir(null)}>
          Fechar
        </button>
      </li>
    );
  }

  /** Os itens de uma etapa, com sugestões e "não se aplica". */
  function ListaDeItens({ etapa }: { etapa: number }) {
    return (
      <ul class="itens-etapa">
        {itensDaLinha(l, etapa).map((i) => (
          <>
            {Item({ i, etapa })}
            {i.chave === 'modalidade' && !i.marca && etapa <= l.etapa && (
              <li>
                <FormModalidade l={l} pode={ativa && atua(usuario, i.areas)} modalidade={modalidade} ocupado={ocupado} aoDefinir={(m, c) => void executar(() => definirModalidade(l, m, c), (r) => ({ texto: r.automaticas?.length ? `Modalidade definida. ${textoAvanco(r.automaticas)}` : 'Modalidade definida' }))} />
              </li>
            )}
            {leitura && !i.marca && etapa <= l.etapa && Sugestoes({ i })}
            {escolhendo === i.chave && leitura && EscolherDocumento({ i })}
            {marcando === i.chave && (
              <li class="form-prazo">
                <strong>{i.dispensavel ? rotuloMarca(i.chave, 'feito') : i.rotulo}</strong>
                {campoData('Data do documento')}
                {botoes(i.marca ? 'Mudar data' : 'Marcar', !!data, () => marcar(i, 'feito', `${i.dispensavel ? rotuloMarca(i.chave, 'feito') : i.rotulo}: ${i.marca ? 'data alterada' : 'feito'}`, { data }))}
              </li>
            )}
            {naoSeAplica === i.chave && (
              <li class="form-prazo">
                <strong>{i.dispensavel ? rotuloMarca(i.chave, 'na') : `${i.rotulo}: não se aplica`}</strong>
                {campoMotivo(!i.dispensavel)}
                {botoes('Marcar', motivoOk || !!i.dispensavel, () => marcar(i, 'na', 'Item marcado', { motivo: texto }))}
              </li>
            )}
          </>
        ))}
      </ul>
    );
  }
  const outras = (caminho.etapas as NumeroEtapa[]).filter((e) => e !== l.etapa && (e < l.etapa || itensDaLinha(l, e).some((i) => i.marca)));

  return (
    <>
      {mostraNumero && <h3>Linha {l.linha}</h3>}
      <div class="trilha" aria-label="Etapas do caminho">
        {caminho.etapas.map((e) => (
          <span key={e} data-estado={e < l.etapa ? 'feita' : e === l.etapa ? 'atual' : 'futura'} aria-current={e === l.etapa ? 'step' : undefined}>
            {e < l.etapa && '✓ '}
            {ETAPAS[e as NumeroEtapa].rotulo}
          </span>
        ))}
        {l.caminho === 'a_definir' && <span data-estado="futura">a definir…</span>}
      </div>
      <ul class="info-lista">
        <li>
          <span>Etapa</span>
          <strong>{def.rotulo}</strong>
        </li>
        <li>
          <span>{concluida ? 'Concluída em' : 'Nesta etapa desde'}</span>
          <strong>
            {dataBR(l.desde)}
            {!concluida && dias > 0 && ` (há ${dias} ${dias === 1 ? 'dia' : 'dias'})`}
          </strong>
        </li>
        <li>
          <span>Caminho</span>
          <strong>{caminho.rotulo}</strong>
        </li>
      </ul>

      {diverge && (
        <div class="alerta">
          <p>
            O Status da ficha é <strong>{status}</strong>, mas o da etapa é <strong>{def.status}</strong>. Se a etapa estiver errada, use Voltar ou Pular; se o errado for o
            Status, acerte-o aqui.
          </p>
          {coord && (
            <button type="button" class="botao" disabled={ocupado} onClick={() => void executar(() => acertarStatus(l), 'Status acertado')}>
              Acertar o Status pela etapa
            </button>
          )}
        </div>
      )}

      {!concluida && (
        <fieldset>
          <legend>Para sair da etapa {def.rotulo}</legend>
          {ListaDeItens({ etapa: l.etapa })}
          {soFaltaCaminho(l) && <p class="alerta">Tudo marcado. Defina a modalidade (e o caminho) para o processo seguir.</p>}
          {l.etapa === 7 && (
            <label class="interruptor">
              <input type="checkbox" checked={l.aguardando_limite} disabled={ocupado || !daEtapa} onChange={(e) => void executar(() => aguardarLimite(l, e.currentTarget.checked))} />
              <span>
                Aguardando limite orçamentário <small>O processo continua no Empenho.</small>
              </span>
            </label>
          )}
        </fieldset>
      )}

      {outras.map((e) => (
        <details key={e} class="outra-etapa">
          <summary>
            {e} {ETAPAS[e].rotulo}{' '}
            <small>
              {itensDaLinha(l, e).filter((i) => i.marca && !i.opcional).length} de {itensDaLinha(l, e).filter((i) => !i.opcional).length}
            </small>
          </summary>
          {ListaDeItens({ etapa: e })}
        </details>
      ))}

      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}

      {!form && daEtapa && (
        <div class="linha acoes-prazo">
          {!concluida && (
            <button type="button" class="botao primario" disabled={ocupado || !prontaParaConcluir(l)} onClick={() => abrir('concluir', { data: dataDeConclusao(l, hoje) })}>
              Concluir etapa
            </button>
          )}
          {anteriores.length > 0 && (
            <button type="button" class="botao" disabled={ocupado} onClick={() => abrir('voltar', { alvo: String(anteriores[anteriores.length - 1]) })}>
              {concluida ? 'Reabrir' : 'Voltar etapa'}
            </button>
          )}
          {coord && l.etapa < 8 && !(l.caminho === 'a_definir' && l.etapa >= 2) && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('pular')}>
              Pular etapa
            </button>
          )}
          {coord && !concluida && l.caminho !== 'a_definir' && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('caminho')}>
              Trocar caminho
            </button>
          )}
          {coord && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('data', { data: l.desde, alvo: String(l.etapa) })}>
              {concluida ? 'Corrigir data' : 'Corrigir etapa ou data'}
            </button>
          )}
        </div>
      )}
      {!form && daEtapa && !concluida && !prontaParaConcluir(l) && <p class="dica">Quando todos os itens estiverem marcados (ou “Não se aplica”), a etapa conclui sozinha.</p>}

      {form && (
        <div class="form-prazo">
          {form === 'concluir' && seguinte && (
            <>
              <p class="dica">
                {seguinte === CONCLUIDA ? (
                  <>A demanda fica <strong>concluída</strong>.</>
                ) : (
                  <>
                    O processo vai para <strong>{ETAPAS[seguinte].rotulo}</strong> ({rotuloAreas(ETAPAS[seguinte].areas)}).
                  </>
                )}
                {ETAPAS[seguinte].status !== status && <> O Status passa a ser <strong>{ETAPAS[seguinte].status}</strong>.</>}
              </p>
              {campoData('Concluída em', l.desde)}
              <p class="dica">Sugerida: a data do último documento obrigatório.</p>
              {botoes('Concluir etapa', !!data, () => enviar(() => concluirEtapa(l, data), `${def.rotulo}: concluída`))}
            </>
          )}
          {form === 'voltar' && (
            <>
              <label class="rotulo">
                Voltar para
                <select class="campo" value={alvo} disabled={ocupado} onChange={(e) => setAlvo(e.currentTarget.value)}>
                  {anteriores.map((e) => (
                    <option key={e} value={String(e)}>
                      {e} {ETAPAS[e].rotulo}
                    </option>
                  ))}
                </select>
              </label>
              <p class="dica">As marcações dessa etapa em diante serão refeitas. Novo ETP, TR ou minuta depois do parecer não é voltar: é Ajustes finais.</p>
              {campoMotivo()}
              {botoes('Voltar etapa', motivoOk && !!alvo, () => enviar(() => voltarEtapa(l, Number(alvo) as NumeroEtapa, texto), 'Etapa voltada'))}
            </>
          )}
          {form === 'pular' && seguinte && (
            <>
              <p class="dica">
                O processo vai para <strong>{ETAPAS[seguinte].rotulo}</strong> sem a lista completa.
              </p>
              {campoMotivo()}
              {botoes('Pular etapa', motivoOk, () => enviar(() => pularEtapa(l, texto), `${def.rotulo}: pulada`))}
            </>
          )}
          {form === 'caminho' && (
            <>
              <label class="rotulo">
                Novo caminho
                <select class="campo" value={alvo} disabled={ocupado} onChange={(e) => setAlvo(e.currentTarget.value)}>
                  <option value="">Escolha…</option>
                  {LISTA_CAMINHOS.filter((c) => c !== l.caminho).map((c) => (
                    <option key={c} value={c}>
                      {CAMINHOS[c].rotulo}
                    </option>
                  ))}
                </select>
              </label>
              {alvo && etapaNoCaminho(alvo as Caminho, l.etapa) !== l.etapa && (
                <p class="alerta">
                  Este caminho não tem {def.rotulo}: o processo vai para <strong>{ETAPAS[etapaNoCaminho(alvo as Caminho, l.etapa)].rotulo}</strong>.
                </p>
              )}
              {campoMotivo()}
              {botoes('Trocar caminho', motivoOk && !!alvo, () => enviar(() => trocarCaminho(l, alvo as Caminho, texto), 'Caminho trocado'))}
            </>
          )}
          {form === 'data' && (
            <>
              {!concluida && (
                <label class="rotulo">
                  Etapa certa
                  <select class="campo" value={alvo} disabled={ocupado} onChange={(e) => setAlvo(e.currentTarget.value)}>
                    {(caminho.etapas as NumeroEtapa[]).map((e) => (
                      <option key={e} value={String(e)}>
                        {e} {ETAPAS[e].rotulo}
                      </option>
                    ))}
                  </select>
                  <small>Use só se foi registrada errada: os itens ficam. Se o processo voltou de verdade, use Voltar etapa.</small>
                </label>
              )}
              {campoData(concluida ? 'Concluída em' : 'Nesta etapa desde')}
              {botoes('Corrigir', !!data, () =>
                enviar(() => (concluida || Number(alvo) === l.etapa ? corrigirDataEtapa(l, data) : corrigirEtapa(l, Number(alvo) as NumeroEtapa, data)), 'Corrigido'),
              )}
            </>
          )}
        </div>
      )}
    </>
  );
}

/** Escolha da modalidade (depois do ETP): o caminho vem junto; dispensa (demais) e inexigibilidade perguntam qual. */
function FormModalidade({ l, pode, modalidade, ocupado, aoDefinir }: { l: LinhaProducao; pode: boolean; modalidade: string; ocupado: boolean; aoDefinir: (modalidade: string, caminho: Caminho) => void }) {
  const lista = useEntidade('opcoes').find((o) => o.id === 'modalidades')?.valores ?? [];
  const opcoes = [...new Set([...(modalidade ? [modalidade] : []), ...(lista.length ? lista : MODALIDADES_PADRAO)])];
  const [escolhida, setEscolhida] = useState(modalidade);
  const [caminho, setCaminho] = useState<Caminho | ''>('');
  const cadastros = useEntidade('cadastros');
  const caminhos = escolhida ? caminhosCadastrados(cadastros, escolhida) : [];
  const final: Caminho | '' = caminhos.length === 1 ? caminhos[0] : caminho && caminhos.includes(caminho) ? caminho : '';
  if (!l.itens.etp) return <p class="dica">A modalidade é definida depois do ETP.</p>;
  if (!pode) return <p class="dica">Quem define é a CCA, a DAPC ou a Coordenação.</p>;
  return (
    <div class="form-prazo">
      <label class="rotulo">
        Modalidade
        <select class="campo" value={escolhida} disabled={ocupado} onChange={(e) => setEscolhida(e.currentTarget.value)}>
          <option value="">Escolha…</option>
          {opcoes.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {caminhos.length > 1 && (
        <label class="rotulo">
          Caminho
          <select class="campo" value={caminho} disabled={ocupado} onChange={(e) => setCaminho(e.currentTarget.value as Caminho | '')}>
            <option value="">Escolha…</option>
            {caminhos.map((c) => (
              <option key={c} value={c}>
                {CAMINHOS[c].rotulo}
              </option>
            ))}
          </select>
        </label>
      )}
      {caminhos.length === 1 && <p class="dica">Caminho: {CAMINHOS[caminhos[0]].rotulo}</p>}
      <button type="button" class="botao primario" disabled={ocupado || !final} onClick={() => aoDefinir(escolhida, final as Caminho)}>
        Definir modalidade
      </button>
    </div>
  );
}
