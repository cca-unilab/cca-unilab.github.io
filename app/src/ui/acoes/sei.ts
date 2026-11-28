// Ações do link do SEI (pesquisa pública) no painel da demanda.
import type { RegistroSei } from '../../dominio/tipos';
import { buscar, listarFila, salvar } from '../../dados/repositorio';
import { chamarComSessao, ErroApi, sincronizar } from '../../sync/motor';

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
  await sincronizar();
  const pendente = (await listarFila()).some((i) => i.entidade === 'sei' && i.registro_id === id);
  if (pendente) throw new ErroApi('O link ainda não chegou ao servidor. Confira a internet e tente de novo.');
  const r = await chamarComSessao<{ sei: RegistroSei }>('testar_sei', { id });
  await sincronizar();
  return (await buscar('sei', id)) ?? r.sei;
}
