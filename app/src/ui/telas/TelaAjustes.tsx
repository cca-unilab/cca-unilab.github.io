// Tela Ajustes: conexão com o Google, preferências e informações do aparelho.
import { useEffect, useState } from 'preact/hooks';
import type { Config, Tema } from '../../dominio/tipos';
import { lerInterno, salvarConfig } from '../../dados/repositorio';
import { useConfig, useConsulta } from '../../dados/ganchos';
import { baixarTudo, lerVerComo, recomecarDados, sincronizar, zerarDadosPncp } from '../../sync/motor';
import { useSair } from '../acoes/sair';
import { editaTudo, gerenciaUsuarios, rotuloNivel } from '../../dominio/acesso';
import { useUsuario } from '../sessao';
import { irPara } from '../rotas';
import { FormSenha } from './TelaLogin';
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
        <CartaoConta />
        <CartaoSincronizacao />
        <CartaoTestePncp />
        <CartaoRecomecar />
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
  const usuario = useUsuario();
  const [ocupado, setOcupado] = useState(false);
  if (!modoTeste || !editaTudo(usuario)) return null;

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

  return (
    <section class="cartao">
      <h2>Testes da importação (PNCP)</h2>
      <p class="dica">
        Modo de teste ligado: a busca automática diária está pausada e é possível recomeçar a importação do zero.
      </p>
      <div style={{ marginTop: '14px' }}>
        <div class="linha">
          <button class="botao perigo" onClick={aoZerar} disabled={ocupado}>
            {ocupado ? 'Aguarde…' : 'Apagar dados importados'}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ---------------- Recomeçar dados de trabalho (modo de teste; só o Administrador) ---------------- */

function CartaoRecomecar() {
  const { avisar } = useEstado();
  const modoTeste = useConsulta(() => lerInterno<boolean>('_modo_teste_pncp'), undefined);
  const usuario = useUsuario();
  const [palavra, setPalavra] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!modoTeste || usuario?.nivel !== 'administrador') return null;
  const ligado = gerenciaUsuarios(usuario);

  async function aoRecomecar(e: Event) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      if (lerVerComo()) throw new Error('Saia do “Ver como…” antes.');
      const n = await recomecarDados(palavra);
      setPalavra('');
      avisar({ texto: `Dados recomeçados: ${n} fichas copiadas do PCA` });
    } catch (x) {
      setErro(x instanceof Error ? x.message : String(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Recomeçar dados de trabalho</h2>
      <p class="dica">
        <strong>Apaga</strong> fichas (com prioridade e ordem), Linha de produção, histórico, observações, prazos, ações e dados da DAPC, aqui e na planilha, e refaz as
        fichas com a cópia do PCA. <strong>Mantém</strong> usuários, cadastros, feriados, links do SEI, o plano do PNCP e a auditoria. Não dá para desfazer: antes, use
        “Fazer cópia agora” em Administração → Planilha e backups.
      </p>
      {!ligado ? (
        <p class="alerta">
          Ligue o modo administrador para recomeçar.{' '}
          <button class="link-inline" onClick={() => irPara('modo-admin')}>
            Ligar o modo administrador
          </button>
        </p>
      ) : (
        <form class="formulario" onSubmit={aoRecomecar}>
          <label class="rotulo">
            Digite RECOMEÇAR para confirmar
            <input class="campo" autoComplete="off" value={palavra} disabled={ocupado} onInput={(e) => setPalavra(e.currentTarget.value)} />
          </label>
          {erro && <p class="erros" role="alert">{erro}</p>}
          <button type="submit" class="botao perigo" disabled={ocupado || palavra.trim().toUpperCase() !== 'RECOMEÇAR'}>
            {ocupado ? 'Recomeçando…' : 'Apagar e recomeçar'}
          </button>
        </form>
      )}
    </section>
  );
}

/* ---------------- Conta (quem está conectado) ---------------- */

function CartaoConta() {
  const usuario = useUsuario();
  const { avisar } = useEstado();
  const aoSair = useSair();
  const [trocando, setTrocando] = useState(false);
  if (!usuario) return null;

  return (
    <section class="cartao">
      <h2>Sua conta</h2>
      <ul class="info-lista">
        <li><span>Nome</span><strong>{usuario.nome}</strong></li>
        <li><span>Usuário</span><strong>{usuario.login}</strong></li>
        <li><span>Nível de acesso</span><strong>{rotuloNivel(usuario.nivel)}</strong></li>
        <li><span>Áreas</span><strong>{usuario.areas.join(', ') || '—'}</strong></li>
      </ul>
      {trocando ? (
        <div style={{ marginTop: '14px' }}>
          <FormSenha
            aoConcluir={() => {
              setTrocando(false);
              avisar({ texto: 'Senha trocada. Os outros aparelhos em que você estava conectado foram desconectados.' });
            }}
          />
          <button class="botao fantasma" style={{ marginTop: '8px' }} onClick={() => setTrocando(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <div class="linha" style={{ marginTop: '14px' }}>
          <button class="botao" onClick={() => setTrocando(true)}>
            Trocar senha
          </button>
          <button class="botao perigo" onClick={aoSair}>
            Sair
          </button>
        </div>
      )}
      <p class="dica" style={{ marginTop: '12px' }}>
        A sessão termina sozinha no fim do dia ou depois de 2 horas sem uso.
      </p>
    </section>
  );
}

/* ---------------- Sincronização ---------------- */

function CartaoSincronizacao() {
  const sync = useSync();
  const { avisar } = useEstado();
  const [ocupado, setOcupado] = useState(false);
  const [, forcarRelogio] = useState(0);

  useEffect(() => {
    const id = setInterval(() => forcarRelogio((n) => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  async function aoBaixarTudo() {
    setOcupado(true);
    await baixarTudo();
    setOcupado(false);
    avisar({ texto: 'Dados da planilha conferidos' });
  }

  return (
    <section class="cartao">
      <h2>Sincronização</h2>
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
          <button class="botao" disabled={ocupado} onClick={aoBaixarTudo}>
            Baixar tudo de novo
          </button>
          {sync.planilha && (
            <a class="botao" href={sync.planilha} target="_blank" rel="noopener noreferrer">
              Abrir planilha
            </a>
          )}
        </div>
        <p class="dica">
          A sincronização acontece sozinha: ao abrir o app, alguns segundos após cada alteração, quando a internet volta e a cada 5
          minutos.
        </p>
      </div>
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
