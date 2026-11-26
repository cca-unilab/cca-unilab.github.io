// Botão "Sincronizar agora" e linha "Última sincronização com o PNCP" (Módulo 1).
import { useState } from 'preact/hooks';
import type { Sincronizacao } from '../../dominio/tipos';
import { sincronizarPncpAgora } from '../../sync/motor';
import { descreverUltimaSync, useSync } from '../../sync/ganchos';
import { useAgora } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconeRepetir } from '../icones';

export function BotaoSincronizarPncp() {
  const { avisar } = useEstado();
  const sync = useSync();
  const [ocupado, setOcupado] = useState(false);
  const desconectado = sync.status === 'desconectado';

  async function sincronizar() {
    setOcupado(true);
    try {
      const r = await sincronizarPncpAgora();
      avisar({ texto: r.resultado === 'erro' ? `Falhou: ${r.resumo}` : r.resumo });
    } catch (e) {
      avisar({ texto: e instanceof Error ? e.message : String(e) });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <button
      class="botao primario"
      onClick={sincronizar}
      disabled={ocupado || desconectado}
      title={desconectado ? 'Conecte o app à planilha em Ajustes' : 'Buscar agora o plano no PNCP'}
    >
      <IconeRepetir class={ocupado ? 'girando' : undefined} />
      {ocupado ? 'Buscando no PNCP…' : 'Sincronizar agora'}
    </button>
  );
}

const ROTULO_RESULTADO: Record<Sincronizacao['resultado'], string> = { ok: '', aviso: 'com avisos', erro: 'falhou' };

export function InfoUltimaSincronizacao({ ultima }: { ultima: Sincronizacao | null }) {
  const agora = useAgora();
  if (!ultima) return <span class="sub">Ainda não sincronizado com o PNCP</span>;
  const marca = ROTULO_RESULTADO[ultima.resultado];
  return (
    <span class={`sub info-sync ${ultima.resultado}`} title={[ultima.resumo, ultima.detalhes].filter(Boolean).join('\n')}>
      PNCP: {descreverUltimaSync(ultima.fim, agora)} ({ultima.origem}){marca && ` — ${marca}`} · {ultima.resumo}
    </span>
  );
}
