// Faixas no topo da tela (Etapa 2B): amarela = modo administrador ligado; azul = "Ver como…".
import { useEffect, useState } from 'preact/hooks';
import { rotuloNivel } from '../../dominio/acesso';
import { useUsuarioReal, useVerComo } from '../sessao';
import { atualizarEu, desligarModoAdmin, pararVerComo } from '../acoes/administrador';
import { IconeCadeado, IconeOlho } from '../icones';
import { irPara } from '../rotas';

export function FaixasTopo() {
  const eu = useUsuarioReal();
  const vendo = useVerComo();
  const ate = eu?.poderes?.modo_admin_ate || '';
  const [agora, setAgora] = useState(Date.now());

  // Relógio da faixa; quando o prazo acaba, pergunta ao servidor (que já desligou o modo)
  useEffect(() => {
    if (!ate) return;
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 15_000);
    const fim = setTimeout(() => void atualizarEu().catch(() => undefined), Math.max(0, new Date(ate).getTime() - Date.now()) + 1500);
    return () => {
      clearInterval(id);
      clearTimeout(fim);
    };
  }, [ate]);

  const minutos = ate ? Math.max(0, Math.ceil((new Date(ate).getTime() - agora) / 60_000)) : 0;
  return (
    <>
      {vendo && (
        <div class="faixa-topo faixa-ver-como" role="status">
          <IconeOlho />
          <span>
            Vendo como <strong>{vendo.nome}</strong> ({rotuloNivel(vendo.nivel)}
            {vendo.areas.length ? ` · ${vendo.areas.join(', ')}` : ''}) — nada é gravado
          </span>
          <button
            class="botao"
            onClick={() => {
              pararVerComo();
              irPara('ver-como');
            }}
          >
            Voltar
          </button>
        </div>
      )}
      {ate && (
        <div class="faixa-topo faixa-admin" role="status">
          <IconeCadeado />
          <span>
            Modo administrador · {minutos} min
          </span>
          <button class="botao" onClick={() => desligarModoAdmin()}>
            Voltar ao normal
          </button>
        </div>
      )}
    </>
  );
}
