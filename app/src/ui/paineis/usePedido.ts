// Pedidos ao servidor feitos por um painel: um de cada vez, com o erro na tela.
import { useState } from 'preact/hooks';
import { useEstado } from '../estado';

export function usePedido() {
  const { avisar } = useEstado();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function executar(pedido: () => Promise<void>, aviso = ''): Promise<boolean> {
    setOcupado(true);
    setErro('');
    try {
      await pedido();
      if (aviso) avisar({ texto: aviso });
      return true;
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }
  return { erro, setErro, ocupado, executar };
}
