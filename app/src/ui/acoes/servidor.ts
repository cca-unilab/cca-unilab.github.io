// Pedido de uma ação ao servidor, sem fazer a pessoa esperar mais de uma ida (F09, 03/12/2026).
//
// Regra para toda ação nova (ver FUNCIONALIDADES.md, F09):
//  1. a fila de alterações só vai antes se tiver algo nela;
//  2. o servidor devolve o que gravou ("alterados") e isso entra na tela na hora;
//  3. a sincronização geral (o que outras pessoas mudaram) vai em segundo plano.
// Se o servidor ainda não devolver "alterados" (versão antiga publicada), espera a sincronização, como antes.
import type { Entidade, Registro } from '../../dominio/tipos';
import { aplicarRemotos, ErroSomenteLeitura, listarFila } from '../../dados/repositorio';
import { chamarComSessao, lerVerComo, sincronizar } from '../../sync/motor';

export interface ComAlterados {
  alterados?: Partial<Record<Entidade, Registro[]>>;
}

export function bloquearVerComo(): void {
  if (lerVerComo()) throw new ErroSomenteLeitura('Modo “Ver como…”: nada é gravado. Use “Voltar” na faixa azul para sair dele.');
}

/** Envia a fila só se houver algo nela (ex.: o link do SEI ou o valor homologado acabados de digitar). */
export async function enviarFilaSeHouver(): Promise<void> {
  if ((await listarFila()).length) await sincronizar();
}

export async function pedirAoServidor<T extends object>(acao: string, dados: object): Promise<T & ComAlterados> {
  bloquearVerComo();
  await enviarFilaSeHouver();
  const r = await chamarComSessao<T & ComAlterados>(acao, dados);
  if (r.alterados) {
    await aplicarRemotos(r.alterados);
    void sincronizar();
  } else {
    await sincronizar();
  }
  return r;
}
