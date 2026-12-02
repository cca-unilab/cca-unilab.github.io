// Aviso da tela inicial: PNCP e SEI público estão no ar? (F02/F03, 02/12/2026)
// Todos veem a frase; o administrador vê também os detalhes e o botão "Verificar conexões agora".
import { useEffect, useState } from 'preact/hooks';
import { ultimaVerificacao, verificarConexoes, type ResultadoConexoes } from '../acoes/conexoes';
import { useUsuarioReal } from '../sessao';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function AvisoConexoes() {
  const eu = useUsuarioReal();
  const admin = eu?.nivel === 'administrador';
  const [r, setR] = useState<ResultadoConexoes | null>(ultimaVerificacao);
  const [verificando, setVerificando] = useState(false);

  const verificar = async (forcar: boolean) => {
    setVerificando(true);
    const novo = await verificarConexoes(forcar);
    setVerificando(false);
    if (novo) setR(novo);
  };

  useEffect(() => {
    if (!ultimaVerificacao()) void verificar(false); // só na primeira vez que a tela abre
  }, []);

  if (!r && !verificando) return null;
  return (
    <div style={{ display: 'grid', gap: '8px', marginBottom: '16px' }}>
      {!r ? (
        <p class="dica">Verificando as conexões com o PNCP e o SEI…</p>
      ) : (
        <p class={r.tudo_ok ? 'teste-sei ok' : 'alerta'} role="status">
          {r.resumo}
          {r.tudo_ok && ` · verificado às ${hora.format(new Date(r.verificado_em))}`}
        </p>
      )}
      {admin && r && (
        <details>
          <summary class="dica">Detalhes da verificação</summary>
          <ul class="dica">
            {r.servicos.map((s) => (
              <li key={s.nome}>
                {s.nome}: {s.ok ? 'no ar' : s.erro}
              </li>
            ))}
            <li>
              Verificado às {hora.format(new Date(r.verificado_em))}
              {r.duracao_ms ? `, em ${(r.duracao_ms / 1000).toFixed(1).replace('.', ',')} s` : ''}
            </li>
          </ul>
        </details>
      )}
      {admin && (
        <button type="button" class="botao" disabled={verificando} onClick={() => void verificar(true)} style={{ justifySelf: 'start' }}>
          {verificando ? 'Verificando…' : 'Verificar conexões agora'}
        </button>
      )}
    </div>
  );
}
