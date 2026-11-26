// Ações da tela da Coordenação: gravam as fichas e devolvem a função "Desfazer".
import type { Ficha } from '../../dominio/tipos';
import { gravar } from '../../dados/repositorio';

/**
 * Grava várias fichas de uma vez (ex.: mudar a ordem renumera outras).
 * `originais` = as versões de antes, para o Desfazer (inclusive fichas que ainda não existiam).
 */
export async function salvarFichas(fichas: Ficha[], originais: Ficha[]): Promise<() => Promise<void>> {
  if (!fichas.length) return async () => {};
  const agora = new Date().toISOString();
  await gravar(fichas.map((f) => ({ entidade: 'fichas' as const, registro: { ...f, criado_em: f.criado_em || agora } })));
  const antes = new Map(originais.map((f) => [f.id, f]));
  return async () => {
    const volta = fichas.map((f) => antes.get(f.id)).filter((f): f is Ficha => !!f);
    await gravar(volta.map((f) => ({ entidade: 'fichas' as const, registro: { ...f, criado_em: f.criado_em || agora } })));
  };
}
