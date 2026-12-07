// Quadro "Informações do Sistema" da tela Início (rascunho do usuário, 07/12/2026): conexão com o SEI e com o PNCP
// (F02/F03) e, para quem abre a Agenda, a equipe em atividade hoje (F11).
// "Reconectar" só aparece para o administrador: só ele pode pedir uma nova verificação ao servidor.
import { useEffect, useState } from 'preact/hooks';
import { aniversariantesDoDia, resumoDaEquipe } from '../../dominio/agenda';
import { hojeISO } from '../../dominio/datas';
import { useAgora } from '../../dados/ganchos';
import { ultimaVerificacao, verificarConexoes, type ResultadoConexoes, type ServicoConexao } from '../acoes/conexoes';
import { useAgenda } from '../acoes/agenda';
import { irPara } from '../rotas';
import { useUsuarioReal } from '../sessao';
import { veAgenda } from './AgendaInicio';

const fmtDia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtHora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
/** "06/12/2026 às 18h30" */
const quando = (iso: string) => {
  const d = new Date(iso);
  return `${fmtDia.format(d)} às ${fmtHora.format(d).replace(':', 'h')}`;
};

export function InfoSistema() {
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

  const servico = (nome: string) => r?.servicos.find((s) => s.nome.startsWith(nome));
  const linhaConexao = (rotulo: string, s: ServicoConexao | undefined) => (
    <p class="info-linha">
      <span class="info-rotulo">{rotulo}</span>
      {!r ? (
        <span class="dica">verificando…</span>
      ) : s?.ok ? (
        <>
          <span class="estado-ok">Ativo</span>
          <small class="dica">verificado em {quando(r.verificado_em)}</small>
        </>
      ) : (
        <>
          <span class="estado-falha">Sem conexão</span>
          {s?.erro && <small class="dica">{s.erro}</small>}
          {admin && (
            <button type="button" class="botao pequeno" disabled={verificando} onClick={() => void verificar(true)}>
              {verificando ? 'Verificando…' : 'Reconectar'}
            </button>
          )}
        </>
      )}
    </p>
  );

  return (
    <fieldset class="info-sistema">
      <legend>Informações do Sistema</legend>
      {r?.sem_servidor ? (
        <p class="alerta">{r.resumo}</p>
      ) : (
        <>
          {linhaConexao('Conexão com o SEI:', servico('SEI'))}
          {linhaConexao('Conexão com o PNCP:', servico('PNCP'))}
        </>
      )}
      {veAgenda(eu) && <LinhaEquipe />}
    </fieldset>
  );
}

/** "Equipe em atividade hoje: Toda a equipe" ou "4 de 11"; aniversariante do dia em destaque. */
function LinhaEquipe() {
  const { visao } = useAgenda();
  const hoje = hojeISO(useAgora());
  if (!visao) return null;
  const { membros, emAtividade } = resumoDaEquipe(visao, hoje);
  const aniversariantes = aniversariantesDoDia(visao.pessoas, hoje);
  return (
    <>
      <p class="info-linha">
        <span class="info-rotulo">Equipe em atividade hoje:</span>
        <span>{emAtividade === membros ? 'Toda a equipe' : `${emAtividade} de ${membros}`}</span>
        <button type="button" class="link-inline" onClick={() => irPara('agenda')}>
          Abrir a agenda
        </button>
      </p>
      {aniversariantes.length > 0 && <p class="info-linha festa">Aniversário hoje: {aniversariantes.map((p) => p.nome).join(', ')}.</p>}
    </>
  );
}
