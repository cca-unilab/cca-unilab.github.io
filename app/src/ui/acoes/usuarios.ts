// Gestão de usuários (só com internet: estes dados nunca ficam guardados nos aparelhos).
import { useEffect, useState } from 'preact/hooks';
import type { Area, Nivel, Usuario } from '../../dominio/acesso';
import { aoMudarSessao, chamarComSessao, lerSessao } from '../../sync/motor';

let lista: Usuario[] | null = null;
let erro = '';
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((fn) => fn());

// A lista só vale para quem a carregou: ao sair ou trocar de pessoa, é esquecida
let dono: string | null = null;
aoMudarSessao(() => {
  const atual = lerSessao()?.usuario.id ?? null;
  if (atual !== dono) {
    dono = atual;
    lista = null;
    erro = '';
  }
});

export async function carregarUsuarios() {
  try {
    lista = (await chamarComSessao<{ usuarios: Usuario[] }>('usuarios')).usuarios;
    erro = '';
  } catch (e) {
    erro = e instanceof Error ? e.message : String(e);
  }
  avisar();
}

/** Troca a lista inteira (ações que devolvem todos os usuários, como as funções temporárias). */
export function substituirLista(nova: Usuario[]) {
  lista = [...nova].sort((a, b) => a.nome.localeCompare(b.nome));
  avisar();
}

function guardar(u: Usuario) {
  lista = [...(lista ?? []).filter((x) => x.id !== u.id), u].sort((a, b) => a.nome.localeCompare(b.nome));
  avisar();
}

/** Lista de usuários (null = carregando) e o erro da última tentativa. */
export function useUsuarios(): { usuarios: Usuario[] | null; erro: string } {
  const [, forcar] = useState(0);
  useEffect(() => {
    const fn = () => forcar((n) => n + 1);
    ouvintes.add(fn);
    if (lista === null) void carregarUsuarios();
    return () => void ouvintes.delete(fn);
  }, []);
  return { usuarios: lista, erro };
}

export interface DadosUsuario {
  id?: string;
  nome: string;
  login: string;
  nivel: Nivel;
  areas: Area[];
  ativo: boolean;
  /* F10 (03/12/2026) */
  sem_acesso: boolean;
  nome_completo: string;
  email: string;
  unidade: string;
  siape: string;
  integrante: '' | 'SIM' | 'NAO';
  /** Sem o campo, o servidor mantém o CPF que já está lá (só o Administrador vê e envia). */
  cpf?: string;
  /** F11: 'AAAA-MM-DD'. Sem o campo, o servidor mantém a data (só o Administrador vê e envia). */
  nascimento?: string;
}

/** Cria ou altera. Ao criar (ou ao dar acesso a quem não tinha), devolve a senha provisória (mostrada uma única vez). */
export async function salvarUsuario(dados: DadosUsuario): Promise<{ usuario: Usuario; senha_provisoria?: string }> {
  const r = await chamarComSessao<{ usuario: Usuario; senha_provisoria?: string }>('salvar_usuario', { usuario: dados });
  guardar(r.usuario);
  return r;
}

export async function resetarSenha(id: string): Promise<string> {
  const r = await chamarComSessao<{ usuario: Usuario; senha_provisoria: string }>('resetar_senha', { id });
  guardar(r.usuario);
  return r.senha_provisoria;
}

export async function encerrarSessoes(id: string): Promise<void> {
  await chamarComSessao('encerrar_sessoes', { id });
}
