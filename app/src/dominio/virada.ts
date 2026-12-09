// Virada do ano no app (as regras que gravam ficam no servidor: backend/virada_nucleo.js). Funções puras, com testes (virada.test.ts).
import type { Ficha, Virada } from './tipos';

/** Primeiro ano do sistema novo: antes da primeira virada, as telas abrem nele. */
export const ANO_INICIAL_SISTEMA = 2026;
export const STATUS_NAO_CONTINUADA = '7 - Não continuada';
export const STATUS_LEVADA = '8 - Levada para o ano seguinte';

const numeroStatus = (status: string) => Number(String(status).match(/^(\d)/)?.[1] ?? 0);

/** Demanda encerrada pela virada do ano (Status 7 ou 8): só consulta, e fora das contagens (limite de 4, alertas, Início). */
export const congelada = (f: Pick<Ficha, 'status'> | undefined | null): boolean => !!f && [7, 8].includes(numeroStatus(f.status));

/** Ano em que as telas abrem: o da última virada feita (antes da primeira, 2026). Igual a anoEmUsoVirada no servidor. */
export function anoEmUso(viradas: Virada[]): number {
  return viradas.reduce((ano, v) => (v.tipo === 'ano' && v.feita_em && v.ano > ano ? v.ano : ano), ANO_INICIAL_SISTEMA);
}

/** "158565-57/2027" → "57/2027". */
export function pgcDoCodigo(codigo: string): string {
  const semParte = codigo.split('~')[0]; // parte (várias demandas no mesmo PGC): "158565-52/2026~2" → 52/2026
  const i = semParte.indexOf('-');
  return i === -1 ? semParte : semParte.slice(i + 1);
}

/** A anotação feita (ou aplicada) para uma demanda; undefined = nenhuma. */
export function viradaDe(viradas: Virada[], id: string): Virada | undefined {
  return viradas.find((v) => v.tipo === 'demanda' && v.id === id && v.decisao);
}

/** Frase curta para a demanda encerrada: "Levada para 57/2027" ou "Não continuada em 2027". '' se não foi encerrada. */
export function rotuloVirada(f: Ficha | undefined, viradas: Virada[]): string {
  if (!f || !congelada(f)) return '';
  const v = viradaDe(viradas, f.id);
  if (numeroStatus(f.status) === 8) return v?.destino ? `Levada para ${pgcDoCodigo(v.destino)}` : 'Levada para o ano seguinte';
  return `Não continuada em ${f.ano + 1}`;
}
