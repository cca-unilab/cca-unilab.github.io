import { useRegisterSW } from 'virtual:pwa-register/preact';
import { useChaveDoLink } from '../visitante/linkItens';
import { useCalendarioAvulso, useVisitante } from '../visitante/visitante';

/** Mostra "Nova versão disponível" quando uma atualização do app foi baixada. */
export function AvisoAtualizacao() {
  const {
    needRefresh: [precisaAtualizar, setPrecisaAtualizar],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registro) {
      // Verifica novas versões a cada hora enquanto o app estiver aberto
      if (registro) setInterval(() => registro.update(), 60 * 60 * 1000);
    },
  });

  // 11/12/2026: o público (visitante e Calendário avulso) não vê o aviso. A versão nova fica esperando e passa a valer
  // sozinha quando todas as abas do sistema forem fechadas — nunca recarrega a tela, nem outra aba com login.
  const visitante = useVisitante();
  const avulso = useCalendarioAvulso();
  // F20: no link do demandante também não (public/atualiza-link.js cuida da versão)
  const link = useChaveDoLink();

  if (!precisaAtualizar || visitante || avulso || link) return null;

  return (
    <div class="aviso" role="status">
      Nova versão disponível
      <button class="botao" onClick={() => updateServiceWorker(true)}>
        Atualizar
      </button>
      <button class="botao-icone" style={{ color: 'inherit' }} onClick={() => setPrecisaAtualizar(false)} aria-label="Depois">
        ✕
      </button>
    </div>
  );
}
