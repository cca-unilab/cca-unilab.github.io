// Ações da Etapa 2B: modo administrador, funções temporárias, auditoria e "Ver como…" (exigem internet).
import type { Usuario } from '../../dominio/acesso';
import { atualizarUsuario, chamarComSessao, definirVerComo } from '../../sync/motor';
import { substituirLista } from './usuarios';

type ComUsuario = { usuario: Usuario };

/** Cria (com a senha do dia a dia) ou troca (com a senha de administrador atual) a senha de administrador. */
export async function definirSenhaAdmin(senhaComum: string, adminAtual: string, nova: string) {
  const r = await chamarComSessao<ComUsuario>('senha_admin', { senha_comum: senhaComum, admin_atual: adminAtual, nova });
  await atualizarUsuario(r.usuario);
}

export async function ligarModoAdmin(senha: string) {
  const r = await chamarComSessao<ComUsuario>('modo_admin', { senha });
  await atualizarUsuario(r.usuario);
}

export async function desligarModoAdmin() {
  const r = await chamarComSessao<ComUsuario>('sair_modo_admin');
  await atualizarUsuario(r.usuario);
}

/** Pergunta ao servidor como está o usuário agora (ex.: quando o modo administrador vence). */
export async function atualizarEu() {
  const r = await chamarComSessao<ComUsuario>('eu');
  await atualizarUsuario(r.usuario);
}

/** Liga (id) ou desliga (id vazio) o coordenador substituto. `ate` vazio = sem data de término. */
export async function definirSubstituto(id: string, ate: string) {
  const r = await chamarComSessao<{ usuarios: Usuario[] }>('substituto', { id, ate });
  substituirLista(r.usuarios);
}

/** Liga (id + data obrigatória) ou desliga (id vazio) a delegação de administrador. */
export async function delegarAdministrador(id: string, ate: string) {
  const r = await chamarComSessao<{ usuarios: Usuario[] }>('delegar', { id, ate });
  substituirLista(r.usuarios);
}

export interface RegistroAuditoria {
  data: string;
  usuario: string;
  acao: string;
  alvo: string;
  detalhe: string;
}

export async function carregarAuditoria(limite = 500): Promise<RegistroAuditoria[]> {
  return (await chamarComSessao<{ registros: RegistroAuditoria[] }>('auditoria', { limite })).registros;
}

/** Começa o "Ver como…" (fica registrado na auditoria); o aparelho passa a não gravar nada. */
export async function verComo(id: string) {
  const r = await chamarComSessao<ComUsuario>('ver_como', { id });
  definirVerComo(r.usuario);
}

export const pararVerComo = () => definirVerComo(null);
