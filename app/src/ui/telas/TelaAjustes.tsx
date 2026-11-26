// Tela Ajustes: conexão com o Google, preferências e informações do aparelho.
import { useEffect, useState } from 'preact/hooks';
import type { Config, Tema } from '../../dominio/tipos';
import { lerInterno, salvarConfig } from '../../dados/repositorio';
import { useConfig, useConsulta } from '../../dados/ganchos';
import { baixarTudo, conectar, copiarDadosPca, desconectar, ErroApi, sincronizar, zerarDadosPncp } from '../../sync/motor';
import { APP } from '../../app.config';
import { descreverUltimaSync, ROTULO_STATUS, useSync } from '../../sync/ganchos';
import { useEstado } from '../estado';
import { aplicarTema } from '../tema';

export function TelaAjustes() {
  return (
    <>
      <header class="cabecalho">
        <h1>Ajustes</h1>
      </header>
      <div class="conteudo ajustes">
        <CartaoGoogle />
        <CartaoTestePncp />
        <CartaoPreferencias />
        <CartaoAparelho />
      </div>
    </>
  );
}

/* ---------------- Testes do PNCP (só aparece no modo de teste do backend) ---------------- */

function CartaoTestePncp() {
  const { avisar, perguntar } = useEstado();
  const modoTeste = useConsulta(() => lerInterno<boolean>('_modo_teste_pncp'), undefined);
  const [ocupado, setOcupado] = useState(false);
  if (!modoTeste) return null;

  async function aoZerar() {
    const r = await perguntar(
      'Apagar os dados importados do PNCP?',
      [{ valor: 'sim', rotulo: 'Apagar e recomeçar', estilo: 'perigo' }],
      'Apaga as contratações, itens, histórico e o registro de sincronizações — na planilha e em todos os aparelhos. Não mexe na planilha do PCA. Use para testar a importação a partir do zero.',
    );
    if (!r) return;
    setOcupado(true);
    try {
      await zerarDadosPncp();
      avisar({ texto: 'Dados importados apagados. Use “Sincronizar agora” para importar de novo.' });
    } catch (e) {
      avisar({ texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setOcupado(false);
    }
  }

  async function aoCopiar() {
    const r = await perguntar(
      'Copiar os dados do PCA atual?',
      [{ valor: 'sim', rotulo: 'Copiar', estilo: 'primario' }],
      'Cria a ficha de cada demanda com status, modalidade, integrante (titular), UD, processos e valores da planilha do PCA atual. ' +
        'A prioridade vem da Portaria 811: (5) vira Altíssima, (3) vira Média e (1) vira Baixíssima. ' +
        'SUBSTITUI o que foi registrado na tela Demandas. A planilha do PCA não é alterada.',
    );
    if (!r) return;
    setOcupado(true);
    try {
      const c = await copiarDadosPca();
      avisar({ texto: `${c.fichas} fichas copiadas do PCA (${c.classificadas} já classificadas)` });
    } catch (e) {
      avisar({ texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Testes da importação (PNCP)</h2>
      <p class="dica">
        Modo de teste ligado: a busca automática diária está pausada e é possível recomeçar a importação do zero.
      </p>
      <div style={{ marginTop: '14px' }}>
        <div class="linha">
          <button class="botao" onClick={aoCopiar} disabled={ocupado}>
            Copiar dados do PCA
          </button>
          <button class="botao perigo" onClick={aoZerar} disabled={ocupado}>
            {ocupado ? 'Aguarde…' : 'Apagar dados importados'}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Conexão com o Google ---------------- */

function CartaoGoogle() {
  const sync = useSync();
  const { avisar, perguntar } = useEstado();
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [, forcarRelogio] = useState(0);

  useEffect(() => {
    const id = setInterval(() => forcarRelogio((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  async function aoConectar(e: Event) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      await conectar(codigo);
      setCodigo('');
      avisar({ texto: 'Conectado ao Google! Seus dados estão sendo enviados à planilha.' });
    } catch (x) {
      setErro(x instanceof ErroApi ? x.message : 'Não foi possível conectar.');
    } finally {
      setOcupado(false);
    }
  }

  async function aoDesconectar() {
    const r = await perguntar(
      'Desconectar deste aparelho?',
      [{ valor: 'sim', rotulo: 'Desconectar', estilo: 'perigo' }],
      'Os dados continuam aqui e na planilha. Alterações feitas depois ficarão só neste aparelho até conectar de novo.',
    );
    if (r) await desconectar();
  }

  async function aoBaixarTudo() {
    setOcupado(true);
    await baixarTudo();
    setOcupado(false);
    avisar({ texto: 'Dados da planilha conferidos' });
  }

  const conectado = sync.status !== 'desconectado';

  return (
    <section class="cartao">
      <h2>Sincronização com o Google</h2>
      {!conectado ? (
        <form class="formulario" onSubmit={aoConectar}>
          <p class="dica">
            Conecte o app à sua conta Google para guardar tudo numa planilha (backup) e sincronizar entre os seus
            aparelhos.
          </p>
          <textarea
            class="campo codigo"
            rows={3}
            placeholder="Cole aqui o código de conexão (começa com APP1:)"
            value={codigo}
            onInput={(e) => setCodigo(e.currentTarget.value)}
            autoCapitalize="off"
            autoCorrect="off"
            spellcheck={false}
          />
          {erro && <p class="erros" role="alert">{erro}</p>}
          <div class="linha">
            <button type="submit" class="botao primario" disabled={ocupado || !codigo.trim()}>
              {ocupado ? 'Conectando…' : 'Conectar'}
            </button>
          </div>
        </form>
      ) : (
        <div class="sync-painel">
          <div class={`sync-status ${sync.status}`}>
            <span class={`status-ponto ${sync.status}`} />
            <strong>{ROTULO_STATUS[sync.status]}</strong>
            <span>
              {sync.pendentes > 0 ? `${sync.pendentes} alteraç${sync.pendentes > 1 ? 'ões' : 'ão'} a enviar · ` : ''}
              última sincronização: {descreverUltimaSync(sync.ultimaSync)}
            </span>
          </div>
          {sync.erro && <p class="erros" role="alert">{sync.erro}</p>}
          <div class="linha">
            <button class="botao primario" disabled={sync.status === 'sincronizando'} onClick={() => sincronizar()}>
              Sincronizar agora
            </button>
            {sync.planilha && (
              <a class="botao" href={sync.planilha} target="_blank" rel="noopener noreferrer">
                Abrir planilha
              </a>
            )}
            <button class="botao" disabled={ocupado} onClick={aoBaixarTudo}>
              Baixar tudo da planilha
            </button>
            <button class="botao perigo" onClick={aoDesconectar}>
              Desconectar
            </button>
          </div>
          <p class="dica">
            A sincronização acontece sozinha: ao abrir o app, alguns segundos após cada alteração, quando a internet
            volta e a cada 5 minutos.
          </p>
        </div>
      )}
    </section>
  );
}

/* ---------------- Preferências ---------------- */

const TEMAS: { valor: Tema; rotulo: string }[] = [
  { valor: 'sistema', rotulo: 'Sistema' },
  { valor: 'claro', rotulo: 'Claro' },
  { valor: 'escuro', rotulo: 'Escuro' },
];

function CartaoPreferencias() {
  const config = useConfig();
  const mudar = (parcial: Partial<Config>) => salvarConfig(parcial);
  const escolherTema = (tema: Tema) => {
    aplicarTema(tema);
    mudar({ tema });
  };

  return (
    <section class="cartao">
      <h2>Preferências</h2>
      <div class="preferencias">
        <label>
          <span>Tema</span>
          <div class="segmentado pequeno" role="radiogroup" aria-label="Tema">
            {TEMAS.map((t) => (
              <button key={t.valor} type="button" role="radio" aria-checked={config.tema === t.valor} onClick={() => escolherTema(t.valor)}>
                {t.rotulo}
              </button>
            ))}
          </div>
        </label>
        <label>
          <span>A semana começa no</span>
          <div class="segmentado pequeno">
            <button role="radio" aria-checked={config.primeiro_dia_semana === 0} onClick={() => mudar({ primeiro_dia_semana: 0 })}>
              Domingo
            </button>
            <button role="radio" aria-checked={config.primeiro_dia_semana === 1} onClick={() => mudar({ primeiro_dia_semana: 1 })}>
              Segunda
            </button>
          </div>
        </label>
      </div>
      <p class="dica">As preferências valem para este aparelho. “Sistema” acompanha o modo claro/escuro do aparelho.</p>
    </section>
  );
}

export function Numero(props: { rotulo: string; sufixo: string; valor: number; opcoes: number[]; aoMudar: (v: number) => void }) {
  return (
    <label>
      <span>{props.rotulo}</span>
      <span class="linha">
        <select class="campo" value={props.valor} onChange={(e) => props.aoMudar(Number(e.currentTarget.value))}>
          {props.opcoes.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
        {props.sufixo}
      </span>
    </label>
  );
}

/* ---------------- Este aparelho ---------------- */

function CartaoAparelho() {
  const [persistente, setPersistente] = useState<boolean | null>(null);
  const [uso, setUso] = useState<string>('');

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistente).catch(() => setPersistente(null));
    navigator.storage
      ?.estimate?.()
      .then((e) => setUso(e.usage ? `${(e.usage / 1024 / 1024).toFixed(1)} MB` : ''))
      .catch(() => undefined);
  }, []);

  return (
    <section class="cartao">
      <h2>Este aparelho</h2>
      <ul class="info-lista">
        <li>
          <span>Proteção dos dados locais</span>
          <strong>
            {persistente === null ? '—' : persistente ? '✔ Ativa' : '⚠ Inativa (instale o app na tela inicial)'}
          </strong>
        </li>
        {uso && (
          <li>
            <span>Espaço usado</span>
            <strong>{uso}</strong>
          </li>
        )}
        <li>
          <span>Pensado para</span>
          <strong>{APP.dispositivos.join(', ')}</strong>
        </li>
        <li>
          <span>Versão do app</span>
          <strong>{__VERSAO__}</strong>
        </li>
      </ul>
    </section>
  );
}
