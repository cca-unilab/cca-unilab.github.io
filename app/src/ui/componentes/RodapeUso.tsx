// Rodapé "Uso do sistema" da tela Início (09/12/2026). Os números vêm da ação uso_sistema (backend/uso.js), que o
// servidor recalcula a cada 6 horas. Este aparelho pede de novo no máximo uma vez por hora (guardado no localStorage),
// para não ocupar o servidor a cada visita à tela Início. Sem internet ou com erro: mostra o último guardado, ou nada.
import { useEffect, useState } from 'preact/hooks';
import { chamarComSessao } from '../../sync/motor';

export interface UsoSistema {
  hoje: number;
  semana: number;
  media_dia_util: number | null;
  total: number;
  visitantes_30: number;
  desde: string;
  atualizado_em: string;
}

const CHAVE = 'cca_uso_sistema';
const UMA_HORA = 60 * 60 * 1000;

function lerGuardado(): { dados: UsoSistema; buscado_em: number } | null {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) || 'null');
    return v && v.dados ? v : null;
  } catch {
    return null;
  }
}

const fmtHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fmtNumero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function RodapeUso() {
  const guardado = lerGuardado();
  const [dados, setDados] = useState<UsoSistema | null>(guardado?.dados ?? null);

  useEffect(() => {
    if (guardado && Date.now() - guardado.buscado_em < UMA_HORA) return;
    let vivo = true;
    chamarComSessao<UsoSistema & { ok: boolean }>('uso_sistema')
      .then((r) => {
        if (!r || !r.ok) return;
        localStorage.setItem(CHAVE, JSON.stringify({ dados: r, buscado_em: Date.now() }));
        if (vivo) setDados(r);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  if (!dados) return null;
  const acessos = (n: number) => `${fmtNumero.format(n)} ${n === 1 ? 'acesso' : 'acessos'}`;
  return (
    <footer class="rodape-uso" aria-label="Uso do sistema">
      <strong>Uso do sistema</strong>
      <span>Hoje: {acessos(dados.hoje)}</span>
      <span>Últimos 7 dias: {fmtNumero.format(dados.semana)}</span>
      <span>Média por dia útil: {dados.media_dia_util === null ? '—' : fmtNumero.format(dados.media_dia_util)}</span>
      <span>Total: {fmtNumero.format(dados.total)}</span>
      <span>Visitantes (30 dias): {fmtNumero.format(dados.visitantes_30)}</span>
      <em title={`Contagem desde ${fmtHora.format(new Date(dados.desde))}. Os números são recalculados a cada 6 horas.`}>
        atualizado em {fmtHora.format(new Date(dados.atualizado_em))}
      </em>
    </footer>
  );
}
