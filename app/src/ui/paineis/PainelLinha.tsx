// Painel lateral da Linha de produção: a etapa de um processo, a lista do obrigatório e o histórico.
// Cada área altera os seus itens; a Coordenação, tudo (o servidor confere).
import { useState } from 'preact/hooks';
import type { Caminho, LeituraSei, LinhaProducao, NumeroEtapa } from '../../dominio/tipos';
import { editaTudo } from '../../dominio/acesso';
import { dataBR } from '../../dominio/contratacoes';
import { fichaPadrao } from '../../dominio/fichas';
import { hojeISO } from '../../dominio/datas';
import {
  atua, CAMINHOS, caminhoSugerido, CONCLUIDA, descreverHistoricoLinha, diasNaEtapa, ETAPAS, etapaNoCaminho, itensDaLinha, LISTA_CAMINHOS, MIN_MOTIVO,
  prontaParaConcluir, proximaEtapa, rotuloAreas, statusDiverge, type ItemMarcado,
} from '../../dominio/linha';
import { aberturaDoProcesso, caminhoDaLeitura, docsDoItem, etapaSugerida } from '../../dominio/pistas';
import { BlocoConferirSei, LinkDocumento } from './BlocoConferirSei';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { acertarStatus, aguardarLimite, concluirEtapa, corrigirDataEtapa, marcarItem, pularEtapa, registrarNaLinha, trocarCaminho, voltarEtapa } from '../acoes/linha';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const fmtQuando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function PainelLinha({ id }: { id: string }) {
  const { abrirPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  const contratacao = useEntidade('contratacoes').find((c) => c.id === id);
  const salva = useEntidade('fichas').find((f) => f.id === id);
  const linhas = useEntidade('linhas').filter((l) => l.contratacao === id).sort((a, b) => a.linha - b.linha);
  const historico = useEntidade('linha_historico').filter((h) => h.contratacao === id).sort((a, b) => b.data.localeCompare(a.data));
  const sei = useEntidade('sei').find((s) => s.id === id);
  const lida = useEntidade('sei_leituras').find((s) => s.id === id);
  if (!contratacao) return <p class="dica">Demanda não encontrada.</p>;
  // A leitura só vale para o link que está na ficha hoje
  const leitura = lida && sei?.link === lida.link ? lida : undefined;
  const ficha = salva ?? fichaPadrao(contratacao);
  const n = Number(ficha.status.charAt(0));
  const foraDaLinha = n === 0 || !linhas.length;

  return (
    <div class="formulario">
      {n === 5 && <p class="alerta">Demanda suspensa: a etapa fica guardada. A Coordenação a retoma em Demandas, mudando o Status.</p>}
      {n === 6 && <p class="alerta">Demanda cancelada.</p>}
      {n !== 4 && n !== 6 && <BlocoConferirSei id={id} link={sei?.link ?? ''} leitura={leitura} linha={foraDaLinha ? undefined : linhas[0]} />}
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
        linhas.map((l) => <BlocoLinha key={l.id} l={l} leitura={l.linha === 1 ? leitura : undefined} ativa={n >= 1 && n <= 4} status={ficha.status} diverge={statusDiverge(l, ficha)} mostraNumero={linhas.length > 1} />)
      )}

      <fieldset>
        <legend>Histórico</legend>
        {historico.length === 0 && <p class="dica">Nada registrado ainda.</p>}
        <ul class="historico-prazos">
          {historico.map((h) => (
            <li key={h.id} class={h.tipo === 'volta' || h.tipo === 'pulo' ? 'destaque' : ''}>
              {descreverHistoricoLinha(h, linhas.find((l) => l.linha === h.linha)?.caminho ?? 'licitacao')}
              {h.motivo && <em>“{h.motivo}”</em>}
              <small>
                {fmtQuando.format(new Date(h.data))} · {h.usuario}
              </small>
            </li>
          ))}
        </ul>
      </fieldset>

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

/** Executa pedidos ao servidor, um de cada vez, com o erro na tela. */
function usePedido() {
  const { avisar } = useEstado();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function executar(pedido: () => Promise<void>, aviso = ''): Promise<boolean> {
    setOcupado(true);
    setErro('');
    try {
      await pedido();
      if (aviso) avisar({ texto: aviso });
      return true;
    } catch (e) {
      setErro(mensagem(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { erro, setErro, ocupado, executar };
}

/** Processo fora da linha: Iniciar Abertura (Status 0) ou registrar a etapa em que já está (Status 1 a 3). */
function FormRegistrar({ contratacao, status, modalidade, leitura }: { contratacao: string; status: string; modalidade: string; leitura: LeituraSei | undefined }) {
  const hoje = hojeISO(useAgora());
  const { erro, ocupado, executar } = usePedido();
  const n = Number(status.charAt(0));
  const [caminho, setCaminho] = useState<Caminho | ''>(caminhoSugerido(modalidade) || (leitura ? caminhoDaLeitura(leitura) : ''));
  const [etapa, setEtapa] = useState<NumeroEtapa | 0>(n === 0 ? 1 : 0);
  const [desde, setDesde] = useState(n === 0 ? aberturaDoProcesso(leitura) || hoje : '');
  const etapas = caminho ? (CAMINHOS[caminho].etapas as NumeroEtapa[]) : [];
  const etapaOk = etapa && etapas.includes(etapa) ? etapa : 0;
  const novoStatus = etapaOk ? ETAPAS[etapaOk].status : '';
  const sugerida = leitura && caminho ? etapaSugerida(leitura, caminho) : null;
  return (
    <fieldset>
      <legend>{n === 0 ? 'Iniciar Abertura' : 'Registrar a etapa'}</legend>
      <p class="dica">
        {n === 0
          ? 'A demanda entra na linha de produção. Se o processo já estiver adiante, escolha a etapa.'
          : 'Confira no SEI em que etapa o processo está. O sistema não adivinha.'}
      </p>
      <label class="rotulo">
        Caminho {modalidade && <small>(modalidade: {modalidade})</small>}
        <select class="campo" value={caminho} disabled={ocupado} onChange={(e) => setCaminho(e.currentTarget.value as Caminho | '')}>
          <option value="">Escolha…</option>
          {LISTA_CAMINHOS.map((c) => (
            <option key={c} value={c}>
              {CAMINHOS[c].rotulo}
            </option>
          ))}
        </select>
      </label>
      <label class="rotulo">
        Etapa
        <select class="campo" value={String(etapaOk)} disabled={ocupado || !caminho} onChange={(e) => setEtapa(Number(e.currentTarget.value) as NumeroEtapa)}>
          <option value="0">Escolha…</option>
          {etapas.map((e) => (
            <option key={e} value={String(e)}>
              {e} {ETAPAS[e].rotulo}
            </option>
          ))}
        </select>
      </label>
      {sugerida && (
        <div class="sugestao-sei">
          <p>
            O SEI sugere <strong>{ETAPAS[sugerida.etapa].rotulo}</strong>, por causa de:
          </p>
          <LinkDocumento d={sugerida.doc} />
          {etapaOk !== sugerida.etapa && (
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
      {etapaOk === 1 && aberturaDoProcesso(leitura) && desde !== aberturaDoProcesso(leitura) && (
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
        disabled={ocupado || !caminho || !etapaOk || !desde}
        onClick={() => void executar(() => registrarNaLinha(contratacao, caminho as Caminho, etapaOk as NumeroEtapa, desde), 'Etapa registrada')}
      >
        {ocupado ? 'Salvando…' : n === 0 && etapaOk === 1 ? 'Iniciar Abertura' : 'Registrar a etapa'}
      </button>
    </fieldset>
  );
}

type Form = 'concluir' | 'voltar' | 'pular' | 'caminho' | 'data' | null;

function BlocoLinha({ l, leitura, ativa, status, diverge, mostraNumero }: { l: LinhaProducao; leitura: LeituraSei | undefined; ativa: boolean; status: string; diverge: boolean; mostraNumero: boolean }) {
  const usuario = useUsuario();
  const coord = editaTudo(usuario);
  const hoje = hojeISO(useAgora());
  const { erro, setErro, ocupado, executar } = usePedido();
  const [form, setForm] = useState<Form>(null);
  const [data, setData] = useState('');
  const [texto, setTexto] = useState('');
  const [alvo, setAlvo] = useState('');
  const [naoSeAplica, setNaoSeAplica] = useState('');

  const def = ETAPAS[l.etapa];
  const caminho = CAMINHOS[l.caminho];
  const concluida = l.etapa === CONCLUIDA;
  const daEtapa = atua(usuario, def.areas) && ativa;
  const itens = itensDaLinha(l);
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
    setErro('');
  };
  const enviar = async (pedido: () => Promise<void>, aviso: string) => {
    if (await executar(pedido, aviso)) abrir(null);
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
  const campoMotivo = (
    <label class="rotulo">
      Motivo (obrigatório)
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

  function Item({ i }: { i: ItemMarcado }) {
    const pode = ativa && atua(usuario, i.areas);
    const feito = i.marca?.situacao === 'feito';
    return (
      <li class="item-etapa" data-situacao={i.marca?.situacao ?? ''}>
        <label>
          <input
            type="checkbox"
            checked={feito}
            disabled={ocupado || !pode || i.marca?.situacao === 'na'}
            onClick={(e) => {
              e.preventDefault(); // a marca só muda quando o servidor confirmar
              void executar(() => marcarItem(l, i.chave, feito ? '' : 'feito'));
            }}
          />
          <span>
            {i.rotulo}
            <small>
              {rotuloAreas(i.areas)}
              {i.marca && !i.marca.incluido_em && ` · ${i.marca.situacao === 'na' ? 'não se aplica' : 'feito'} em ${dataBR(i.marca.em)} · ${i.marca.por}`}
              {i.marca?.documento && !i.marca.incluido_em && ` · SEI nº ${i.marca.documento}`}
            </small>
            {i.marca?.incluido_em && (
              <>
                <small class="data-artefato">
                  Incluído no SEI em {dataBR(i.marca.incluido_em)} · nº {i.marca.documento}
                </small>
                <small>
                  registrado por {i.marca.por} em {dataBR(i.marca.em)}
                </small>
              </>
            )}
            {i.marca?.motivo && <em>“{i.marca.motivo}”</em>}
          </span>
        </label>
        {pode && i.marca?.situacao === 'na' && (
          <button type="button" class="link" disabled={ocupado} onClick={() => void executar(() => marcarItem(l, i.chave, ''))}>
            Desmarcar
          </button>
        )}
        {pode && !i.marca && !i.essencial && naoSeAplica !== i.chave && (
          <button
            type="button"
            class="link"
            disabled={ocupado}
            onClick={() => {
              abrir(null);
              setNaoSeAplica(i.chave);
            }}
          >
            Não se aplica
          </button>
        )}
      </li>
    );
  }

  /** Documentos do SEI que parecem ser este item; confirmar marca o item com o número do documento. */
  function Sugestoes({ i }: { i: ItemMarcado }) {
    const s = docsDoItem(leitura!, i.chave, l.caminho);
    if (!s.docs.length) return null;
    const pode = ativa && atua(usuario, i.areas);
    return (
      <li class="sugestao-sei">
        {s.confira && <p>Confira antes: {s.confira}</p>}
        {s.docs.map((d) => (
          <div key={d.numero} class="linha">
            <LinkDocumento d={d} />
            {pode && (
              <button type="button" class="botao" disabled={ocupado} onClick={() => void executar(() => marcarItem(l, i.chave, 'feito', '', d.numero), `${i.rotulo}: feito`)}>
                É este
              </button>
            )}
          </div>
        ))}
      </li>
    );
  }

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
          <ul class="itens-etapa">
            {itens.map((i) => (
              <>
                {Item({ i })}
                {leitura && !i.marca && Sugestoes({ i })}
                {naoSeAplica === i.chave && (
                  <li class="form-prazo">
                    <strong>{i.rotulo}: não se aplica</strong>
                    {campoMotivo}
                    {botoes('Marcar', motivoOk, () => enviar(() => marcarItem(l, i.chave, 'na', texto), 'Item marcado'))}
                  </li>
                )}
              </>
            ))}
          </ul>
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

      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}

      {!form && daEtapa && (
        <div class="linha acoes-prazo">
          {!concluida && (
            <button type="button" class="botao primario" disabled={ocupado || !prontaParaConcluir(l)} onClick={() => abrir('concluir', { data: hoje })}>
              Concluir etapa
            </button>
          )}
          {anteriores.length > 0 && (
            <button type="button" class="botao" disabled={ocupado} onClick={() => abrir('voltar', { alvo: String(anteriores[anteriores.length - 1]) })}>
              {concluida ? 'Reabrir' : 'Voltar etapa'}
            </button>
          )}
          {coord && l.etapa < 8 && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('pular')}>
              Pular etapa
            </button>
          )}
          {coord && !concluida && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('caminho')}>
              Trocar caminho
            </button>
          )}
          {coord && (
            <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => abrir('data', { data: l.desde })}>
              Corrigir data
            </button>
          )}
        </div>
      )}
      {!form && daEtapa && !concluida && !prontaParaConcluir(l) && <p class="dica">Para concluir, marque todos os itens da lista (ou “Não se aplica”).</p>}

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
              {campoMotivo}
              {botoes('Voltar etapa', motivoOk && !!alvo, () => enviar(() => voltarEtapa(l, Number(alvo) as NumeroEtapa, texto), 'Etapa voltada'))}
            </>
          )}
          {form === 'pular' && seguinte && (
            <>
              <p class="dica">
                O processo vai para <strong>{ETAPAS[seguinte].rotulo}</strong> sem a lista completa.
              </p>
              {campoMotivo}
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
              {campoMotivo}
              {botoes('Trocar caminho', motivoOk && !!alvo, () => enviar(() => trocarCaminho(l, alvo as Caminho, texto), 'Caminho trocado'))}
            </>
          )}
          {form === 'data' && (
            <>
              {campoData(concluida ? 'Concluída em' : 'Nesta etapa desde')}
              {botoes('Corrigir data', !!data, () => enviar(() => corrigirDataEtapa(l, data), 'Data corrigida'))}
            </>
          )}
        </div>
      )}
    </>
  );
}
