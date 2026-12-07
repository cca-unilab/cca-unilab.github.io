// Quem é o usuário e o que ele pode alterar (ESPECIFICACAO.md, seções 3 e 4).
// A tela usa isto só para ESCONDER/BLOQUEAR botões: quem decide de verdade é o servidor
// (backend/acesso_nucleo.js, camposPermitidos — um teste garante que as duas tabelas são iguais).
import type { Entidade } from './tipos';

export type Nivel = 'administrador' | 'coordenacao' | 'chefe' | 'servidor';
export type Area = 'CCA' | 'DAPC' | 'DILIC' | 'SAD' | 'DCCA';

export const NIVEIS: { valor: Nivel; rotulo: string }[] = [
  { valor: 'administrador', rotulo: 'Administrador' },
  { valor: 'coordenacao', rotulo: 'Coordenação' },
  { valor: 'chefe', rotulo: 'Chefe de Divisão' },
  { valor: 'servidor', rotulo: 'Servidor' },
];
export const AREAS: Area[] = ['CCA', 'DAPC', 'DILIC', 'SAD', 'DCCA'];

export const rotuloNivel = (n: Nivel) => NIVEIS.find((x) => x.valor === n)?.rotulo ?? n;

export interface Usuario {
  id: string;
  login: string;
  nome: string;
  nivel: Nivel;
  areas: Area[];
  ativo: boolean;
  /** Ainda não trocou a senha provisória. */
  senha_pendente: boolean;
  bloqueado: boolean;
  /** Coordenador substituto: 'SEM_PRAZO', 'AAAA-MM-DD' ou '' (não é). */
  substituto_ate?: string;
  /** Administrador delegado até 'AAAA-MM-DD' ('' = não é). */
  delegado_ate?: string;
  admin_senha_definida?: boolean;
  /** Calculados pelo servidor (Etapa 2B). */
  poderes?: Poderes;
  /* F10 (03/12/2026): cadastro da pessoa (só na tela Usuários; nunca guardado nos aparelhos). */
  nome_completo?: string;
  email?: string;
  /** Unidade da pessoa (lista de Cadastros > Unidades). */
  unidade?: string;
  /** Só cadastro, sem login nem senha (ex.: pessoa de outra unidade que é integrante de uma equipe). */
  sem_acesso?: boolean;
  siape?: string;
  /** Pode ser integrante administrativo: '' = pela área (CCA ou DAPC). */
  integrante?: '' | 'SIM' | 'NAO';
  tem_cpf?: boolean;
  /** Só vem para o Administrador. */
  cpf?: string;
  /** Aniversário 'MM-DD' (só dia e mês; 07/12/2026). Só vem para o Administrador. */
  nascimento?: string;
}

export interface Poderes {
  /** Edita tudo (Coordenação, Administrador, substituto em exercício). */
  coordena: boolean;
  /** Gestão de usuários (modo administrador ligado ou administrador delegado). */
  gerencia: boolean;
  substituto?: boolean;
  delegado?: boolean;
  /** Até quando o modo administrador fica ligado nesta sessão ('' = desligado). */
  modo_admin_ate?: string;
  /** Temporário (07/12/2026): modo administrador sempre ligado até o sistema ser liberado aos servidores. */
  modo_admin_sempre?: boolean;
}

export const SEM_PRAZO = 'SEM_PRAZO';

/**
 * Seções da tela Usuários (F10, 07/12/2026): quem entra no sistema, quem é só cadastro (sem usuário nem senha, ex.:
 * integrante de outra unidade) e, à parte, os desativados (de um tipo ou de outro).
 */
export function separarPorAcesso<T extends Pick<Usuario, 'ativo' | 'sem_acesso'>>(pessoas: T[]): { comAcesso: T[]; semAcesso: T[]; desativados: T[] } {
  return {
    comAcesso: pessoas.filter((p) => p.ativo && !p.sem_acesso),
    semAcesso: pessoas.filter((p) => p.ativo && p.sem_acesso),
    desativados: pessoas.filter((p) => !p.ativo),
  };
}

type Perfil = Pick<Usuario, 'nivel' | 'areas'> & { poderes?: Pick<Poderes, 'coordena'> & Partial<Poderes> };

/** Coordena = edita tudo. Sem os poderes calculados pelo servidor, vale o nível. */
const coordena = (u: Perfil) => (u.poderes ? u.poderes.coordena : u.nivel === 'administrador' || u.nivel === 'coordenacao');

/** Campos que o usuário pode gravar: '*' = todos; [] = só visualiza. */
export function camposEditaveis(u: Perfil | null, entidade: Entidade): '*' | string[] {
  if (!u) return [];
  // Link do SEI: todas as unidades colam e testam (28/11/2026); o resultado do teste só o servidor grava
  if (entidade === 'sei') return coordena(u) || u.areas.length ? ['link'] : [];
  if (coordena(u)) return '*';
  if (entidade !== 'fichas') return [];
  const campos: string[] = [];
  if (u.areas.includes('DAPC')) campos.push('valor_pesquisa', 'numero_dfd');
  if (u.areas.includes('DILIC') || u.areas.includes('SAD')) campos.push('valor_homologado');
  return campos;
}

export function podeEditar(u: Perfil | null, entidade: Entidade, campo: string): boolean {
  const c = camposEditaveis(u, entidade);
  return c === '*' || c.includes(campo);
}

/** Coordenação e Administrador: editam tudo e usam as ferramentas de teste/importação. */
export const editaTudo = (u: Perfil | null) => !!u && coordena(u);
/** Gestão de usuários agora (modo administrador ligado, ou delegado). */
export const gerenciaUsuarios = (u: Perfil | null) => !!u?.poderes?.gerencia;
/** É o administrador principal ou o delegado (vê o grupo Administração completo). */
export const ehAdministrador = (u: Perfil | null) => u?.nivel === 'administrador' || !!u?.poderes?.delegado;
/** Define o coordenador substituto (Coordenador e Administrador — ESPECIFICACAO 3.3). */
export const defineSubstituto = (u: Perfil | null) => u?.nivel === 'coordenacao' || u?.nivel === 'administrador';
