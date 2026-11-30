// Tela Cadastros (ESPECIFICACAO.md, seção 6). Funções puras, com testes (cadastros.test.ts).
import type { Ficha } from './tipos';

/** "12345678909" → "123.456.789-09" (o que não tiver 11 números fica como está). */
export const formatarCpf = (cpf: string) => (/^\d{11}$/.test(cpf) ? cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : cpf);

/** "•••.456.789-••": a lista não mostra o número inteiro. */
export const ocultarCpf = (cpf: string) => (/^\d{11}$/.test(cpf) ? `•••.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-••` : cpf);

export interface UsoIntegrante {
  titular: number;
  suplente: number;
}

/** De quantas demandas em andamento (Status 0 a 3 e 5) cada nome é titular e suplente. */
export function usoDosIntegrantes(fichas: Ficha[]): Map<string, UsoIntegrante> {
  const r = new Map<string, UsoIntegrante>();
  const somar = (nome: string, campo: keyof UsoIntegrante) => {
    if (!nome) return;
    const u = r.get(nome) ?? { titular: 0, suplente: 0 };
    u[campo]++;
    r.set(nome, u);
  };
  for (const f of fichas) {
    if (/^[46]/.test(f.status)) continue;
    somar(f.integrante_titular, 'titular');
    somar(f.integrante_suplente, 'suplente');
  }
  return r;
}

/** Nomes das fichas que não são de nenhum usuário da lista de integrantes, e em quantas fichas estão (de qualquer Status). */
export function nomesSemUsuario(fichas: Ficha[], integrantes: string[]): { nome: string; fichas: number }[] {
  const r = new Map<string, number>();
  for (const f of fichas) {
    for (const nome of new Set([f.integrante_titular, f.integrante_suplente])) {
      if (nome && !integrantes.includes(nome)) r.set(nome, (r.get(nome) ?? 0) + 1);
    }
  }
  return [...r].map(([nome, n]) => ({ nome, fichas: n })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
