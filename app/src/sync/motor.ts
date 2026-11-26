// Motor de sincronização (RS01–RS11).
//
// Um ciclo = uma ou mais chamadas "sincronizar" ao backend. Cada chamada:
//   1) envia um lote da fila local (até 50 alterações);
//   2) recebe tudo o que o servidor recebeu depois do último cursor (de qualquer aparelho).
import type { Entidade, ItemFila, Registro } from '../dominio/tipos';
import { ENTIDADES, ENTIDADES_PNCP } from '../dominio/tipos';
import {
  aoGravarLocal,
  aplicarRemotos,
  confirmarEnvio,
  lerInterno,
  limparEntidades,
  listarFila,
  registrarFalhas,
  salvarInterno,
} from '../dados/repositorio';

export interface Conexao {
  url: string;
  token: string;
  planilha?: string;
}

export type StatusSync = 'desconectado' | 'offline' | 'sincronizando' | 'sincronizado' | 'pendente' | 'erro';

export interface EstadoSync {
  status: StatusSync;
  pendentes: number;
  ultimaSync: string | null;
  erro: string | null;
  planilha: string | null;
}

const TAMANHO_LOTE = 50;
const INTERVALO_MS = 5 * 60_000;
const ESPERA_ENVIO_MS = 2_500;
const FALHAS_PARA_ERRO = 5;

/* ---------------- Código de conexão ---------------- */

/** Prefixo do código de conexão (o backend usa o mesmo, em configurar.js). */
export const PREFIXO_CODIGO = 'APP1:';

/** "APP1:<base64url de {u, t}>" → conexão. */
export function decodificarCodigo(codigo: string): Conexao | null {
  const limpo = codigo.trim().replace(/\s+/g, '');
  if (!limpo.startsWith(PREFIXO_CODIGO)) return null;
  try {
    const b64 = limpo.slice(PREFIXO_CODIGO.length).replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const json = JSON.parse(new TextDecoder().decode(bytes));
    // http://localhost só é aceito para testes com o servidor falso
    const urlValida = typeof json.u === 'string' && (json.u.startsWith('https://') || json.u.startsWith('http://localhost:'));
    if (!urlValida || typeof json.t !== 'string') return null;
    return { url: json.u, token: json.t };
  } catch {
    return null;
  }
}

/* ---------------- Estado observável ---------------- */

let estado: EstadoSync = { status: 'desconectado', pendentes: 0, ultimaSync: null, erro: null, planilha: null };
const ouvintes = new Set<(e: EstadoSync) => void>();

export const lerEstadoSync = () => estado;

export function aoMudarSync(fn: (e: EstadoSync) => void): () => void {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

function definir(parcial: Partial<EstadoSync>) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((fn) => fn(estado));
}

/* ---------------- Chamada ao backend ---------------- */

export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly codigo?: number,
  ) {
    super(mensagem);
  }
}

interface RespostaSync {
  ok: boolean;
  erro?: string;
  codigo?: number;
  resultados?: { id: string; ok: boolean; erro?: string; ignorado?: boolean }[];
  dados?: Partial<Record<Entidade, Registro[]>>;
  cursor?: string;
  planilha?: string;
  versao?: number;
  /** Muda quando os dados importados do PNCP são apagados no servidor (modo de teste). */
  geracao_pncp?: string;
  modo_teste_pncp?: boolean;
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const TENTATIVAS = 4;

/** Uma tentativa; devolve a resposta do backend ou lança um erro com a causa. */
async function tentar(conexao: Conexao, corpo: object): Promise<RespostaSync> {
  let resposta: Response;
  try {
    // text/plain evita a verificação prévia (CORS) que o Apps Script não suporta
    resposta = await fetch(conexao.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...corpo, token: conexao.token }),
      redirect: 'follow',
      credentials: 'omit',
    });
  } catch {
    throw new Error(semInternet() ? 'Sem internet' : 'O servidor do Google não respondeu');
  }
  if (!resposta.ok) throw new Error(`O servidor do Google respondeu com erro ${resposta.status}`);
  try {
    return await resposta.json();
  } catch {
    throw new Error('O Google devolveu uma página de erro em vez da resposta');
  }
}

/**
 * Chama o backend. O Google às vezes falha de forma passageira (página de erro, lentidão),
 * então tenta algumas vezes com espera crescente. Reenviar é seguro: o servidor ignora
 * versões repetidas ou mais antigas.
 */
async function chamar(conexao: Conexao, corpo: object): Promise<RespostaSync> {
  let ultimoErro = '';
  for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
    try {
      const json = await tentar(conexao, corpo);
      // Resposta válida do backend: erros dele (ex.: token inválido) não adianta repetir
      if (!json.ok) throw new ErroApi(json.erro ?? 'Erro no servidor', json.codigo);
      return json;
    } catch (e) {
      if (e instanceof ErroApi) throw e;
      ultimoErro = e instanceof Error ? e.message : String(e);
      if (semInternet()) break;
      if (tentativa < TENTATIVAS) await esperar(1500 * tentativa);
    }
  }
  throw new ErroApi(`${ultimoErro}. O app tentará de novo sozinho em instantes.`);
}

/* ---------------- Conectar / desconectar ---------------- */

/** Testa o código de conexão e, se funcionar, guarda e dispara a primeira sincronização. */
export async function conectar(codigo: string): Promise<void> {
  const conexao = decodificarCodigo(codigo);
  if (!conexao) throw new ErroApi('Código de conexão inválido. Ele começa com "APP1:".');
  if (/\/dev\/?$/.test(conexao.url)) {
    throw new ErroApi('Este código aponta para o endereço de teste do Apps Script (/dev), que exige login. Execute configurar() de novo para gerar um código com o endereço público.');
  }
  const r = await chamar(conexao, { acao: 'ping' });
  await salvarInterno('_conexao', { ...conexao, planilha: r.planilha });
  await salvarInterno('_cursor', undefined);
  definir({ planilha: r.planilha ?? null, erro: null });
  await sincronizar();
}

export async function desconectar() {
  await salvarInterno('_conexao', undefined);
  await salvarInterno('_cursor', undefined);
  definir({ planilha: null, erro: null });
  await atualizarStatus();
}

/**
 * Uma versão nova do app pode trazer um tipo de dado novo (entidade nova). Se o aparelho sincronizou
 * antes de se atualizar, recebeu esses registros, descartou-os (não os conhecia) e avançou o cursor —
 * e nunca mais os pediria. Por isso guardamos quais entidades este aparelho conhecia na última
 * sincronização: se agora conhece alguma a mais, baixa tudo de novo uma vez (mescla, sem apagar nada).
 * (Descoberto no EstudoSystem: o tablet ficou sem os "cursos" novos.)
 */
export async function precisaBaixarTudo(): Promise<boolean> {
  const conhecidas = (await lerInterno<string[]>('_entidades')) ?? [];
  return ENTIDADES.some((e) => !conhecidas.includes(e));
}

/** Baixa novamente tudo da planilha (mescla com o que há no aparelho). */
export async function baixarTudo() {
  await salvarInterno('_cursor', undefined);
  await sincronizar();
}

/* ---------------- Módulo 1: PNCP ---------------- */

export interface ResultadoPncp {
  resultado: 'ok' | 'aviso' | 'erro';
  resumo: string;
  detalhes: string;
}

/**
 * Botão "Sincronizar agora": pede ao backend para buscar o PNCP já (leva alguns segundos)
 * e em seguida baixa o resultado. Exige conexão com a planilha.
 */
export async function sincronizarPncpAgora(): Promise<ResultadoPncp> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao) throw new ErroApi('Conecte o app à planilha em Ajustes primeiro.');
  if (semInternet()) throw new ErroApi('Sem internet.');
  const r = (await chamar(conexao, { acao: 'sincronizar_pncp' })) as RespostaSync & { pncp?: ResultadoPncp };
  await sincronizar();
  return r.pncp ?? { resultado: 'erro', resumo: 'O servidor não devolveu o resultado', detalhes: '' };
}

/** Ajustes → "Copiar dados do PCA" (só no modo de teste): recria as fichas a partir do PCA atual. */
export async function copiarDadosPca(): Promise<{ fichas: number; classificadas: number }> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao) throw new ErroApi('Conecte o app à planilha em Ajustes primeiro.');
  const r = (await chamar(conexao, { acao: 'copiar_pca' })) as RespostaSync & { copia?: { fichas: number; classificadas: number } };
  await sincronizar();
  return r.copia ?? { fichas: 0, classificadas: 0 };
}

/** Ajustes → "Apagar dados importados" (só no modo de teste): apaga na planilha e neste aparelho. */
export async function zerarDadosPncp(): Promise<void> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao) throw new ErroApi('Conecte o app à planilha em Ajustes primeiro.');
  await chamar(conexao, { acao: 'zerar_pncp' });
  await sincronizar();
}

/**
 * Se os dados importados foram apagados no servidor (geração mudou), apaga a cópia deste aparelho
 * e baixa tudo de novo. Devolve true quando é preciso repetir o ciclo.
 */
async function conferirGeracaoPncp(r: RespostaSync): Promise<boolean> {
  if (r.modo_teste_pncp !== undefined) await salvarInterno('_modo_teste_pncp', r.modo_teste_pncp);
  if (r.geracao_pncp === undefined) return false;
  const conhecida = await lerInterno<string>('_geracao_pncp');
  if (conhecida === r.geracao_pncp) return false;
  await salvarInterno('_geracao_pncp', r.geracao_pncp);
  if (conhecida === undefined) return false; // primeira vez neste aparelho: nada a limpar
  await limparEntidades(ENTIDADES_PNCP);
  await salvarInterno('_cursor', undefined);
  return true;
}

/* ---------------- Ciclo de sincronização ---------------- */

let rodando: Promise<void> | null = null;
let repetir = false;
let falhasSeguidas = 0;
let timerRetentativa: ReturnType<typeof setTimeout> | undefined;

const semInternet = () => typeof navigator !== 'undefined' && navigator.onLine === false;

async function atualizarStatus(erro: string | null = estado.erro) {
  const conexao = await lerInterno<Conexao>('_conexao');
  const fila = await listarFila();
  const travados = fila.some((i) => i.tentativas >= FALHAS_PARA_ERRO);
  const status: StatusSync = !conexao
    ? 'desconectado'
    : semInternet()
      ? 'offline'
      : erro || travados
        ? 'erro'
        : fila.length
          ? 'pendente'
          : 'sincronizado';
  definir({ status, pendentes: fila.length, erro, planilha: conexao?.planilha ?? null });
}

/** Executa um ciclo completo. Chamadas simultâneas são agrupadas. */
export function sincronizar(): Promise<void> {
  if (rodando) {
    repetir = true;
    return rodando;
  }
  rodando = (async () => {
    try {
      do {
        repetir = false;
        await ciclo();
      } while (repetir);
    } finally {
      rodando = null;
    }
  })();
  return rodando;
}

async function ciclo() {
  clearTimeout(timerRetentativa);
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao || semInternet()) return atualizarStatus(null);

  definir({ status: 'sincronizando' });
  try {
    let fila = await listarFila();
    let voltas = 0;
    do {
      const lote = fila.slice(0, TAMANHO_LOTE);
      const cursor = (await precisaBaixarTudo()) ? null : ((await lerInterno<string>('_cursor')) ?? null);
      const r = await chamar(conexao, {
        acao: 'sincronizar',
        cursor,
        operacoes: lote.map((i) => ({ id: i.id, entidade: i.entidade, registro_id: i.registro_id, operacao: i.operacao, payload: i.payload })),
      });

      const porId = new Map(lote.map((i) => [i.id, i]));
      const sucessos: ItemFila[] = [];
      const falhas: { item: ItemFila; erro: string }[] = [];
      for (const res of r.resultados ?? []) {
        const item = porId.get(res.id);
        if (!item) continue;
        if (res.ok) sucessos.push(item);
        else falhas.push({ item, erro: res.erro ?? 'erro' });
      }
      await confirmarEnvio(sucessos);
      if (falhas.length) await registrarFalhas(falhas);
      if (await conferirGeracaoPncp(r)) {
        repetir = true; // baixa tudo de novo no próximo ciclo
        break;
      }
      await aplicarRemotos(r.dados ?? {});
      if (r.cursor) await salvarInterno('_cursor', r.cursor);
      await salvarInterno('_entidades', [...ENTIDADES]);

      fila = await listarFila();
      voltas++;
      // Continua enquanto houver mais itens do que cabem num lote e houve progresso
      if (!(lote.length === TAMANHO_LOTE && sucessos.length > 0)) break;
    } while (fila.length && voltas < 50);

    falhasSeguidas = 0;
    const agora = new Date().toISOString();
    await salvarInterno('_ultima_sync', agora);
    definir({ ultimaSync: agora });
    await atualizarStatus(null);
  } catch (e) {
    falhasSeguidas++;
    const msg = e instanceof ErroApi && e.codigo === 401 ? 'O código de conexão não é mais válido — conecte de novo.' : e instanceof Error ? e.message : String(e);
    await atualizarStatus(semInternet() ? null : msg);
    // RS06 — nova tentativa com intervalo crescente (5 s, 15 s, 45 s… até 5 min)
    const espera = Math.min(INTERVALO_MS, 5_000 * 3 ** (falhasSeguidas - 1));
    timerRetentativa = setTimeout(() => sincronizar(), espera);
  }
}

/* ---------------- Início automático ---------------- */

let iniciado = false;

/** Liga os gatilhos: ao abrir, ao voltar a internet, ao voltar ao app, após gravações e a cada 5 min. */
export async function iniciarSincronizacao() {
  if (iniciado) return;
  iniciado = true;
  definir({ ultimaSync: (await lerInterno<string>('_ultima_sync')) ?? null });

  let timerEnvio: ReturnType<typeof setTimeout> | undefined;
  aoGravarLocal(() => {
    clearTimeout(timerEnvio);
    timerEnvio = setTimeout(() => sincronizar(), ESPERA_ENVIO_MS);
    void atualizarStatus();
  });
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('offline', () => atualizarStatus(null));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && sincronizar());
  setInterval(() => sincronizar(), INTERVALO_MS);
  await sincronizar();
}
