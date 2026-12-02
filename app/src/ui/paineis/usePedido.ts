// Pedidos ao servidor feitos por um painel: um de cada vez, com o erro na tela.
import { useState } from 'preact/hooks';
import { useEstado, type Aviso } from '../estado';

export function usePedido() {
  const { avisar } = useEstado();
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  /** aviso: texto fixo, ou montado a partir da resposta (texto e, se houver, "Desfazer"). */
  async function executar<T>(pedido: () => Promise<T>, aviso: string | ((r: T) => Aviso | null) = ''): Promise<boolean> {
    setOcupado(true);
    setErro('');
    try {
      const r = await pedido();
      const a = typeof aviso === 'function' ? aviso(r) : aviso ? { texto: aviso } : null;
      if (a) avisar(a);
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
