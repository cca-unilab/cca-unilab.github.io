// Agenda da equipe no Início (F11): faixa para quem coordena e cartão "Minhas férias e ausências" para quem não abre a Agenda.
import { aniversariantesDoDia, ausentesNoDia, periodoCurto, registrosAtuaisDe, rotuloTipo } from '../../dominio/agenda';
import { editaTudo, type Usuario } from '../../dominio/acesso';
import { hojeISO } from '../../dominio/datas';
import { useAgora } from '../../dados/ganchos';
import { useAgenda } from '../acoes/agenda';
import { useEstado } from '../estado';
import { irPara } from '../rotas';
import { useUsuarioReal } from '../sessao';
import { IconeBolo, IconeCalendario, IconeFerias } from '../icones';

/** Abre a tela Agenda: Coordenação, substituto, Administrador e Chefe de Divisão. */
export const veAgenda = (u: Usuario | null) => editaTudo(u) || u?.nivel === 'chefe';

/** Faixa do Início de quem coordena: lembra de olhar a agenda (destaque quando há aniversariante). */
export function FaixaAgenda() {
  const eu = useUsuarioReal();
  if (!editaTudo(eu)) return null;
  return <FaixaAgendaConteudo />;
}

function FaixaAgendaConteudo() {
  const { visao } = useAgenda();
  const hoje = hojeISO(useAgora());
  if (!visao) return null;
  const aniversariantes = aniversariantesDoDia(visao.pessoas, hoje);
  const ausentes = ausentesNoDia(visao, hoje).length;
  const partes: string[] = [];
  if (aniversariantes.length) {
    partes.push(`Hoje tem aniversariante no setor: ${aniversariantes.map((p) => `${p.nome}${p.areas.length ? ` (${p.areas.join(', ')})` : ''}`).join(', ')}.`);
  }
  partes.push(ausentes ? `${ausentes} ${ausentes === 1 ? 'pessoa ausente' : 'pessoas ausentes'} hoje.` : 'Toda a equipe em atividade hoje.');
  return (
    <div class={`faixa-agenda${aniversariantes.length ? ' festa' : ''}`} role="status">
      {aniversariantes.length ? <IconeBolo /> : <IconeCalendario />}
      <span>{partes.join(' ')}</span>
      <button type="button" class="botao" onClick={() => irPara('agenda')}>
        Abrir a agenda ›
      </button>
    </div>
  );
}

/** Cartão do Início para quem não abre a Agenda (Servidor): registra e acompanha as próprias férias e ausências. */
export function CartaoMinhasAusencias() {
  const eu = useUsuarioReal();
  if (!eu || veAgenda(eu)) return null;
  return <CartaoMinhasAusenciasConteudo id={eu.id} />;
}

function CartaoMinhasAusenciasConteudo({ id }: { id: string }) {
  const { abrirPainel } = useEstado();
  const { visao, erro } = useAgenda();
  const hoje = hojeISO(useAgora());
  const meus = visao ? registrosAtuaisDe(visao, id, hoje) : [];
  return (
    <section class="cartao">
      <h2>
        <IconeFerias /> Minhas férias e ausências
      </h2>
      {!visao ? (
        <p class="dica">{erro ? `Não foi possível carregar: ${erro}` : 'Carregando…'}</p>
      ) : meus.length === 0 ? (
        <p class="dica">Nenhuma férias, recesso ou ausência registrada daqui para a frente.</p>
      ) : (
        <ul class="lista-ausencias">
          {meus.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => abrirPainel({ tipo: 'ausencia', id: a.id })}>
                <span class={`agenda-item tipo-${a.tipo}`}>{rotuloTipo(a.tipo)}</span>
                <span>{periodoCurto(a)}{a.observacao ? ` — ${a.observacao}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {visao && (
        <button type="button" class="link" onClick={() => abrirPainel({ tipo: 'ausencia', id: '' })}>
          Registrar férias, recesso ou ausência →
        </button>
      )}
    </section>
  );
}
