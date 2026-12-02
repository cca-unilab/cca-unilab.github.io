// Ações do link do SEI (pesquisa pública) no painel da demanda.
import type { LeituraSei, RegistroSei } from '../../dominio/tipos';
import { buscar, listarFila, salvar } from '../../dados/repositorio';
import { ErroApi } from '../../sync/motor';
import { enviarFilaSeHouver, pedirAoServidor } from './servidor';

/** Grava o link (o servidor confere o endereço e, se o link mudou, apaga o resultado do teste anterior). */
export async function salvarLinkSei(registro: RegistroSei, link: string): Promise<void> {
  const mudou = registro.link !== link;
  await salvar('sei', {
    ...registro,
    link,
    ...(mudou ? { teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '' } : {}),
  });
}

/**
 * "Testar link": envia antes o que estiver pendente (o servidor testa o link GRAVADO na planilha),
 * pede o teste e baixa o resultado.
 */
export async function testarLinkSei(id: string): Promise<RegistroSei> {
  await enviarLinkPendente(id);
  const r = await pedirAoServidor<{ sei: RegistroSei }>('testar_sei', { id });
  return (await buscar('sei', id)) ?? r.sei;
}

/** O link digitado precisa ter chegado ao servidor; a fila só vai antes se tiver algo (F09). */
async function enviarLinkPendente(id: string): Promise<void> {
  await enviarFilaSeHouver();
  const pendente = (await listarFila()).some((i) => i.entidade === 'sei' && i.registro_id === id);
  if (pendente) throw new ErroApi('O link ainda não chegou ao servidor. Confira a internet e tente de novo.');
}

/** "Conferir no SEI": o servidor lê a lista de documentos do link gravado e preenche os itens sem
    dúvida. Se a demanda estava sem etapa e quem confere é a Coordenação, registra a etapa. Com todos os itens atendidos,
    a etapa conclui sozinha (F05, 02/12/2026). */
export async function conferirSei(id: string): Promise<{ preenchidos: number; registrada: number; automaticas: { de: number; para: number }[] }> {
  await enviarLinkPendente(id);
  const r = await pedirAoServidor<{ leitura: LeituraSei; preenchidos?: number; registrada?: number; automaticas?: { de: number; para: number }[] }>('conferir_sei', { id });
  return { preenchidos: r.preenchidos ?? 0, registrada: r.registrada ?? 0, automaticas: r.automaticas ?? [] };
}
