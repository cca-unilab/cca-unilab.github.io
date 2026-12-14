// Motor de sincronização (RS01–RS11).
//
// Um ciclo = uma ou mais chamadas "sincronizar" ao backend. Cada chamada:
//   1) envia um lote da fila local (até 50 alterações);
//   2) recebe tudo o que o servidor recebeu depois do último cursor (de qualquer aparelho).
import type { Entidade, ItemFila, Registro } from '../dominio/tipos';
import { ENTIDADES, ENTIDADES_PNCP, ENTIDADES_TRABALHO } from '../dominio/tipos';
import {
  aoGravarLocal,
  aplicarRemotos,
  apagarDadosLocais,
  confirmarEnvio,
  lerInterno,
  limparEntidades, esquecerFila,
  listarFila,
  registrarFalhas,
  salvarInterno,
  definirSomenteLeitura,
  substituirLocais,
} from '../dados/repositorio';
import type { Usuario } from '../dominio/acesso';
import { URL_BACKEND } from '../app.config';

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
  resultados?: { id: string; ok: boolean; erro?: string; ignorado?: boolean; negado?: boolean; atual?: Registro | null; ajustado?: Registro }[];
  /** Quem está conectado (nível e áreas podem mudar enquanto a sessão está aberta). */
  usuario?: Usuario;
  trocar_senha?: boolean;
  dados?: Partial<Record<Entidade, Registro[]>>;
  cursor?: string;
  planilha?: string;
  versao?: number;
  /** Muda quando os dados importados do PNCP são apagados no servidor (modo de teste). */
  geracao_pncp?: string;
  geracao_trabalho?: string;
  /** Muda quando uma cópia de segurança é restaurada (backup.js): o aparelho apaga tudo e baixa de novo. */
  geracao_dados?: string;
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
      body: JSON.stringify({ ...corpo, token: conexao.token, ativo: consumirInteracao() }),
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

/* ---------------- Sessão (login) ---------------- */

export interface Sessao {
  usuario: Usuario;
  /** Entrou com senha provisória: precisa criar a própria senha antes de usar o app. */
  trocar_senha: boolean;
  /** Dia (AAAA-MM-DD, horário do aparelho) em que entrou: a sessão termina no fim dele. */
  dia: string;
}

const OCIOSO_MS = 2 * 60 * 60_000;
const CHAVE_INTERACAO = 'cca_ultima_interacao';

let sessao: Sessao | null | undefined; // undefined = ainda carregando
let motivoSaida = '';
const ouvintesSessao = new Set<() => void>();

export const lerSessao = () => sessao;

/** Troca os dados do usuário da sessão (ex.: ao ligar/desligar o modo administrador). */
export async function atualizarUsuario(usuario: Usuario) {
  if (!sessao) return;
  const s = { ...sessao, usuario };
  await salvarInterno('_sessao', s);
  definirSessao(s);
}

/* "Ver como…" (Etapa 2B): a tela passa a mostrar o sistema como OUTRA pessoa o vê, e nada é gravado.
   Vale só na memória (recarregar a página ou sair encerra). */
let verComo: Usuario | null = null;
export const lerVerComo = () => verComo;

export function definirVerComo(u: Usuario | null) {
  verComo = u;
  definirSomenteLeitura(!!u);
  ouvintesSessao.forEach((fn) => fn());
}
/** Por que a pessoa voltou à tela de login (sessão venceu, foi encerrada…). */
export const lerMotivoSaida = () => motivoSaida;

export function aoMudarSessao(fn: () => void): () => void {
  ouvintesSessao.add(fn);
  return () => ouvintesSessao.delete(fn);
}

function definirSessao(s: Sessao | null) {
  sessao = s;
  ouvintesSessao.forEach((fn) => fn());
}

const diaLocal = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/* Uso do app: só toques e teclas contam (a sincronização automática não mantém a sessão viva). */
let interagiu = false;

function lerUltimaInteracao(): number {
  try {
    return Number(localStorage.getItem(CHAVE_INTERACAO)) || 0;
  } catch {
    return 0;
  }
}

export function registrarInteracao() {
  interagiu = true;
  try {
    localStorage.setItem(CHAVE_INTERACAO, String(Date.now()));
  } catch {
    /* navegação privada: o servidor continua conferindo */
  }
}

function consumirInteracao(): boolean {
  const v = interagiu;
  interagiu = false;
  return v;
}

/** A sessão deste aparelho já venceu pelas regras (fim do dia, 2h sem uso)? Confere mesmo sem internet. */
function motivoDeVencimento(s: Sessao, agora = new Date()): string {
  if (s.dia !== diaLocal(agora)) return 'A sessão termina no fim de cada dia. Entre novamente.';
  const ultima = lerUltimaInteracao();
  if (ultima && agora.getTime() - ultima > OCIOSO_MS) return 'A sessão terminou depois de 2 horas sem uso. Entre novamente.';
  return '';
}

/** Lê a sessão guardada ao abrir o app (e encerra se já venceu). */
export async function carregarSessao(): Promise<Sessao | null> {
  const s = (await lerInterno<Sessao>('_sessao')) ?? null;
  const conexao = await lerInterno<Conexao>('_conexao');
  if (s && conexao) {
    const motivo = motivoDeVencimento(s);
    if (!motivo) {
      definirSessao(s);
      return s;
    }
    await encerrarLocal(motivo);
  } else {
    // Aparelho que usava o antigo código de conexão (APP1): descarta e pede login
    if (conexao) await encerrarLocal('O sistema agora usa usuário e senha. Entre com os dados que você recebeu do administrador.');
    else definirSessao(null);
  }
  return null;
}

/** Usuário e senha → sessão. Se outra pessoa usou este aparelho antes, apaga os dados dela primeiro. */
export async function entrar(login: string, senha: string): Promise<Sessao> {
  if (semInternet()) throw new ErroApi('Sem internet: o login precisa de conexão.');
  const r = (await chamar({ url: URL_BACKEND, token: '' }, { acao: 'login', usuario: login, senha })) as RespostaSync & {
    token: string;
    usuario: Usuario;
    trocar_senha: boolean;
  };
  const dono = await lerInterno<string>('_dono');
  if (dono && dono !== r.usuario.id) await apagarDadosLocais();
  await salvarInterno('_dono', r.usuario.id);
  await salvarInterno('_conexao', { url: URL_BACKEND, token: r.token });
  const s: Sessao = { usuario: r.usuario, trocar_senha: r.trocar_senha, dia: diaLocal() };
  await salvarInterno('_sessao', s);
  registrarInteracao();
  motivoSaida = '';
  definirSessao(s);
  if (!s.trocar_senha) void sincronizar();
  return s;
}

/** F14 (07/12/2026): pedido público ao servidor, sem sessão (visão de visitante). Exige internet. */
export async function chamarPublico<T = Record<string, unknown>>(acao: string, dados: object = {}): Promise<T> {
  if (semInternet()) throw new ErroApi('Sem internet: esta tela precisa de conexão.');
  return (await chamar({ url: URL_BACKEND, token: '' }, { ...dados, acao })) as unknown as T;
}

/** Chamada de uma ação com a sessão atual (Usuários, troca de senha…). Exige internet. */
export async function chamarComSessao<T = Record<string, unknown>>(acao: string, dados: object = {}): Promise<T> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao) throw new ErroApi('Entre com seu usuário e senha.');
  if (semInternet()) throw new ErroApi('Sem internet.');
  try {
    return (await chamar(conexao, { acao, ...dados })) as unknown as T;
  } catch (e) {
    if (e instanceof ErroApi && e.codigo === 401) await encerrarLocal(e.message);
    throw e;
  }
}

export async function trocarSenha(atual: string, nova: string): Promise<void> {
  const r = await chamarComSessao<{ usuario: Usuario }>('trocar_senha', { atual, nova });
  if (!sessao) return;
  const s: Sessao = { ...sessao, usuario: r.usuario, trocar_senha: false };
  await salvarInterno('_sessao', s);
  definirSessao(s);
  void sincronizar();
}

/** Botão Sair: encerra a sessão no servidor (se houver internet) e apaga os dados deste aparelho. */
export async function sair(): Promise<void> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (conexao && !semInternet()) {
    try {
      await tentar(conexao, { acao: 'sair' });
    } catch {
      /* sem resposta: a sessão vence sozinha no fim do dia */
    }
  }
  await encerrarLocal('', true);
}

/**
 * Fim da sessão neste aparelho. Os dados são apagados — exceto se houver alterações ainda não enviadas
 * e a saída não foi pedida pela pessoa (sessão venceu): aí ficam guardados até ELA entrar de novo
 * (se outra pessoa entrar, tudo é apagado antes).
 */
export async function encerrarLocal(motivo: string, apagarTudo = false) {
  clearTimeout(timerRetentativa);
  const pendentes = (await listarFila()).length;
  await salvarInterno('_conexao', undefined);
  await salvarInterno('_sessao', undefined);
  if (apagarTudo || !pendentes) await apagarDadosLocais();
  motivoSaida = motivo;
  definirVerComo(null);
  definirSessao(null);
  await atualizarStatus(null);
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
  if (!conexao) throw new ErroApi('Entre com seu usuário e senha.');
  if (semInternet()) throw new ErroApi('Sem internet.');
  const r = (await chamar(conexao, { acao: 'sincronizar_pncp' })) as RespostaSync & { pncp?: ResultadoPncp };
  await sincronizar();
  return r.pncp ?? { resultado: 'erro', resumo: 'O servidor não devolveu o resultado', detalhes: '' };
}

/** Ajustes → "Recomeçar dados de trabalho" (modo de teste; Administrador com o modo administrador ligado). */
export async function recomecarDados(palavra: string): Promise<number> {
  await sincronizar(); // o que estava na fila vai antes: não volta depois do recomeço
  const r = await chamarComSessao<{ fichas: number }>('recomecar', { palavra });
  await sincronizar();
  return r.fichas;
}

/** Ajustes → "Apagar dados importados" (só no modo de teste): apaga na planilha e neste aparelho. */
export async function zerarDadosPncp(): Promise<void> {
  const conexao = await lerInterno<Conexao>('_conexao');
  if (!conexao) throw new ErroApi('Entre com seu usuário e senha.');
  await chamar(conexao, { acao: 'zerar_pncp' });
  await sincronizar();
}

/**
 * Se os dados importados foram apagados no servidor (geração mudou), apaga a cópia deste aparelho
 * e baixa tudo de novo. Devolve true quando é preciso repetir o ciclo.
 */
async function conferirGeracaoPncp(r: RespostaSync): Promise<boolean> {
  if (r.modo_teste_pncp !== undefined) await salvarInterno('_modo_teste_pncp', r.modo_teste_pncp);
  const restaurou = await conferirGeracaoDados(r);
  const recomecou = await conferirGeracaoTrabalho(r);
  return (await conferirImportados(r)) || recomecou || restaurou;
}

/** Uma cópia de segurança foi restaurada na planilha: apaga TODA a cópia deste aparelho (e a fila) e baixa tudo de novo. */
async function conferirGeracaoDados(r: RespostaSync): Promise<boolean> {
  if (r.geracao_dados === undefined) return false;
  const conhecida = await lerInterno<string>('_geracao_dados');
  if (conhecida === r.geracao_dados) return false;
  await salvarInterno('_geracao_dados', r.geracao_dados);
  if (conhecida === undefined) return false; // primeira vez neste aparelho: nada a limpar
  await esquecerFila(ENTIDADES);
  await limparEntidades(ENTIDADES);
  await salvarInterno('_cursor', undefined);
  return true;
}

/** Os dados de trabalho foram recomeçados: apaga a cópia deste aparelho (e o que ficou na fila) e baixa tudo de novo. */
async function conferirGeracaoTrabalho(r: RespostaSync): Promise<boolean> {
  if (r.geracao_trabalho === undefined) return false;
  const guardada = await lerInterno<string>('_geracao_trabalho');
  const temDados = (await lerInterno('_cursor')) !== undefined;
  await salvarInterno('_geracao_trabalho', r.geracao_trabalho);
  // Aparelho que já tinha dados e ainda não conhecia a geração: a primeira é a '1'. Aparelho vazio: nada a limpar.
  if (guardada === undefined && !temDados) return false;
  if ((guardada ?? '1') === r.geracao_trabalho) return false;
  await esquecerFila(ENTIDADES_TRABALHO);
  await limparEntidades(ENTIDADES_TRABALHO);
  await salvarInterno('_cursor', undefined);
  return true;
}

async function conferirImportados(r: RespostaSync): Promise<boolean> {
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
  definir({ status, pendentes: fila.length, erro, planilha: (await lerInterno<string>('_planilha')) ?? null });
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
  if (!conexao || semInternet() || sessao === null || sessao?.trocar_senha) return atualizarStatus(null);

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
      // O servidor corrigiu (gravou só os campos permitidos) ou recusou: o aparelho fica com a versão dele
      const correcoes: { entidade: Entidade; id: string; registro: Registro | null }[] = [];
      for (const res of r.resultados ?? []) {
        const item = porId.get(res.id);
        if (!item) continue;
        if (res.ok) {
          sucessos.push(item);
          if (res.ajustado) correcoes.push({ entidade: item.entidade, id: item.registro_id, registro: res.ajustado });
        } else if (res.negado) {
          sucessos.push(item); // sai da fila: reenviar não adianta
          correcoes.push({ entidade: item.entidade, id: item.registro_id, registro: res.atual ?? null });
        } else falhas.push({ item, erro: res.erro ?? 'erro' });
      }
      await confirmarEnvio(sucessos);
      if (correcoes.length) await substituirLocais(correcoes);
      if (falhas.length) await registrarFalhas(falhas);
      if (r.usuario && sessao && JSON.stringify(r.usuario) !== JSON.stringify(sessao.usuario)) {
        const s = { ...sessao, usuario: r.usuario };
        await salvarInterno('_sessao', s);
        definirSessao(s);
      }
      if (await conferirGeracaoPncp(r)) {
        repetir = true; // baixa tudo de novo no próximo ciclo
        break;
      }
      await aplicarRemotos(r.dados ?? {});
      if (r.planilha) await salvarInterno('_planilha', r.planilha);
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
    if (e instanceof ErroApi && e.codigo === 401) return encerrarLocal(e.message);
    falhasSeguidas++;
    const msg = e instanceof Error ? e.message : String(e);
    await atualizarStatus(semInternet() ? null : msg);
    // RS06 — nova tentativa com intervalo crescente (5 s, 15 s, 45 s… até 5 min)
    const espera = Math.min(INTERVALO_MS, 5_000 * 3 ** (falhasSeguidas - 1));
    timerRetentativa = setTimeout(() => sincronizar(), espera);
  }
}

/* ---------------- Início automático ---------------- */

/** Ao voltar à aba, só sincroniza se a última foi há mais de 2 minutos (09/12/2026: muitas abas abertas enchiam a fila do servidor). */
const INTERVALO_MINIMO_AO_VOLTAR_MS = 2 * 60_000;

/** Ao voltar ao app: sincroniza se a última sincronização foi há mais de 2 minutos ou se há algo esperando envio. */
export function precisaSincronizarAoVoltar(ultimaSync: string | null, pendentes: number, agora = Date.now()): boolean {
  if (pendentes > 0 || !ultimaSync) return true;
  const ultima = new Date(ultimaSync).getTime();
  return !Number.isFinite(ultima) || agora - ultima >= INTERVALO_MINIMO_AO_VOLTAR_MS;
}

function aoVoltarAoApp() {
  if (precisaSincronizarAoVoltar(estado.ultimaSync, estado.pendentes)) void sincronizar();
}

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
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, registrarInteracao, { passive: true, capture: true });
  // Confere a cada minuto se a sessão venceu (fim do dia, 2h sem uso), mesmo sem internet
  setInterval(() => {
    const motivo = sessao ? motivoDeVencimento(sessao) : '';
    if (motivo) void encerrarLocal(motivo);
  }, 60_000);
  window.addEventListener('online', () => sincronizar());
  window.addEventListener('offline', () => atualizarStatus(null));
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && aoVoltarAoApp());
  setInterval(() => sincronizar(), INTERVALO_MS);
  await sincronizar();
}
