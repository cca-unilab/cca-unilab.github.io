// Botão Sair (menu lateral e Ajustes): confirma, avisando se há alterações ainda não enviadas.
import { listarFila } from '../../dados/repositorio';
import { sair } from '../../sync/motor';
import { useEstado } from '../estado';

export function useSair(): () => Promise<void> {
  const { perguntar } = useEstado();
  return async () => {
    const pendentes = (await listarFila()).length;
    const r = await perguntar(
      'Sair do sistema?',
      [{ valor: 'sim', rotulo: 'Sair', estilo: pendentes ? 'perigo' : 'primario' }],
      pendentes
        ? `Atenção: ${pendentes} alteraç${pendentes > 1 ? 'ões ainda não foram enviadas' : 'ão ainda não foi enviada'} e ${pendentes > 1 ? 'serão perdidas' : 'será perdida'}. Se puder, conecte-se à internet e espere sincronizar antes de sair.`
        : 'Os dados guardados neste aparelho são apagados (eles continuam na planilha e voltam no próximo login).',
    );
    if (r) await sair();
  };
}
