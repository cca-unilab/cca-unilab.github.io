// Tela "Ver como…" (Etapa 2B): o administrador escolhe uma pessoa e passa a ver o sistema como ela o vê,
// sem poder gravar nada. Cada uso fica registrado na auditoria.
import { useState } from 'preact/hooks';
import { gerenciaUsuarios, rotuloNivel } from '../../dominio/acesso';
import { useUsuarioReal } from '../sessao';
import { useUsuarios } from '../acoes/usuarios';
import { verComo } from '../acoes/administrador';
import { irPara } from '../rotas';

export function TelaVerComo() {
  const eu = useUsuarioReal();
  const pode = gerenciaUsuarios(eu);
  const { usuarios, erro } = useUsuarios();
  const [falha, setFalha] = useState('');

  async function aoEscolher(id: string) {
    setFalha('');
    try {
      await verComo(id);
      irPara('inicio');
    } catch (e) {
      setFalha(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <header class="cabecalho">
        <h1>Ver como…</h1>
      </header>
      <div class="conteudo">
        {!pode ? (
          <p class="alerta">
            Ligue o modo administrador para usar o “Ver como…”.{' '}
            {eu?.nivel === 'administrador' && (
              <button class="link-inline" onClick={() => irPara('modo-admin')}>
                Ligar o modo administrador
              </button>
            )}
          </p>
        ) : (
          <>
            <p class="dica" style={{ marginBottom: '14px' }}>
              Escolha uma pessoa para ver o menu, as telas e os campos liberados exatamente como ela vê. Nada é gravado enquanto isso; uma faixa
              azul no topo mostra o modo e o botão para voltar.
            </p>
            {(erro || falha) && <p class="erros">{erro || falha}</p>}
            {!usuarios && !erro && <p class="dica">Carregando…</p>}
            {usuarios && (
              <div class="lista-usuarios">
                {usuarios
                  .filter((u) => u.id !== eu?.id && u.ativo && !u.sem_acesso) // quem não tem acesso não entra no sistema: não há o que ver
                  .map((u) => (
                    <button key={u.id} class="linha-usuario" onClick={() => aoEscolher(u.id)}>
                      <span class="nome">
                        <strong>{u.nome}</strong>
                        <small>{u.login}</small>
                      </span>
                      <span>{rotuloNivel(u.nivel)}</span>
                      <span>{u.areas.join(', ') || '—'}</span>
                      <span class="selo-situacao ok">Ver como</span>
                    </button>
                  ))}
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
