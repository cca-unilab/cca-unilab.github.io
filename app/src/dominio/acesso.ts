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
}

/** Campos que o usuário pode gravar: '*' = todos; [] = só visualiza. */
export function camposEditaveis(u: Pick<Usuario, 'nivel' | 'areas'> | null, entidade: Entidade): '*' | string[] {
  if (!u) return [];
  if (u.nivel === 'administrador' || u.nivel === 'coordenacao') return '*';
  if (entidade !== 'fichas') return [];
  const campos: string[] = [];
  if (u.areas.includes('DAPC')) campos.push('valor_pesquisa');
  if (u.areas.includes('DILIC') || u.areas.includes('SAD')) campos.push('valor_homologado');
  return campos;
}

export function podeEditar(u: Pick<Usuario, 'nivel' | 'areas'> | null, entidade: Entidade, campo: string): boolean {
  const c = camposEditaveis(u, entidade);
  return c === '*' || c.includes(campo);
}

/** Coordenação e Administrador: editam tudo e usam as ferramentas de teste/importação. */
export const editaTudo = (u: Pick<Usuario, 'nivel'> | null) => u?.nivel === 'administrador' || u?.nivel === 'coordenacao';
export const gerenciaUsuarios = (u: Pick<Usuario, 'nivel'> | null) => u?.nivel === 'administrador';
