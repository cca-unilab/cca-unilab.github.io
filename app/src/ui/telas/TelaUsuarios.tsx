// Tela Usuários: o administrador cadastra e gerencia; a Coordenação só consulta e encerra sessões.
import { gerenciaUsuarios, rotuloNivel, type Usuario } from '../../dominio/acesso';
import { irPara } from '../rotas';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { carregarUsuarios, useUsuarios } from '../acoes/usuarios';
import { IconeEquipe } from '../icones';

/** Funções temporárias em exercício (aparecem ao lado do nível). */
export function funcoesDe(u: Usuario): string {
  return [u.poderes?.substituto && 'Coordenador substituto', u.poderes?.delegado && 'Administrador delegado'].filter(Boolean).join(' · ');
}

export function situacao(u: Usuario): { texto: string; classe: string } {
  if (!u.ativo) return { texto: 'Desativado', classe: 'inativo' };
  if (u.bloqueado) return { texto: 'Bloqueado (15 min)', classe: 'alerta' };
  if (u.senha_pendente) return { texto: 'Aguardando 1º acesso', classe: 'alerta' };
  return { texto: 'Ativo', classe: 'ok' };
}

export function TelaUsuarios() {
  const eu = useUsuario();
  const { abrirPainel, painel } = useEstado();
  const { usuarios, erro } = useUsuarios();
  const admin = gerenciaUsuarios(eu);

  return (
    <>
      <header class="cabecalho">
        <h1>Usuários</h1>
        <div class="linha">
          <button class="botao" onClick={() => carregarUsuarios()}>
            Atualizar
          </button>
          {admin && (
            <button class="botao primario" onClick={() => abrirPainel({ tipo: 'usuario', id: '' })}>
              Novo usuário
            </button>
          )}
        </div>
      </header>
      <div class="conteudo">
        {erro && <p class="erros">{erro}</p>}
        {!usuarios && !erro && <p class="dica">Carregando…</p>}
        {usuarios && (
          <div class="lista-usuarios">
            {usuarios.map((u) => {
              const s = situacao(u);
              return (
                <button
                  key={u.id}
                  class="linha-usuario"
                  aria-current={painel?.tipo === 'usuario' && painel.id === u.id}
                  onClick={() => abrirPainel({ tipo: 'usuario', id: u.id })}
                >
                  <span class="nome">
                    <strong>{u.nome}</strong>
                    <small>{u.login}</small>
                  </span>
                  <span class="nivel">
                    {rotuloNivel(u.nivel)}
                    {funcoesDe(u) && <small>{funcoesDe(u)}</small>}
                  </span>
                  <span>{u.areas.join(', ') || '—'}</span>
                  <span class={`selo-situacao ${s.classe}`}>{s.texto}</span>
                </button>
              );
            })}
            {!usuarios.length && (
              <div class="vazio">
                <IconeEquipe />
                <p>Nenhum usuário.</p>
              </div>
            )}
          </div>
        )}
        {!admin && eu?.nivel === 'administrador' && (
          <p class="alerta" style={{ marginTop: '16px' }}>
            Para cadastrar, alterar ou gerar senhas, ligue o modo administrador.{' '}
            <button class="link-inline" onClick={() => irPara('modo-admin')}>
              Ligar o modo administrador
            </button>
          </p>
        )}
        <p class="dica" style={{ marginTop: '16px' }}>
          {admin
            ? 'Ao cadastrar alguém, o sistema gera uma senha provisória (vale 48 horas, para um único acesso). Entregue-a pessoalmente.'
            : 'Só o administrador cadastra usuários e gera senhas. A Coordenação pode encerrar as sessões de alguém (desconecta todos os aparelhos).'}
        </p>
      </div>
    </>
  );
}
