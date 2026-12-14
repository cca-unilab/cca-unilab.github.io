// Tela "Auditoria" (Etapa 2B): quem fez o quê nos acessos e na gestão de usuários. Exige o modo administrador.
import { useEffect, useState } from 'preact/hooks';
import { gerenciaUsuarios } from '../../dominio/acesso';
import { normalizar } from '../../dominio/contratacoes';
import { useUsuarioReal } from '../sessao';
import { carregarAuditoria, type RegistroAuditoria } from '../acoes/administrador';
import { irPara } from '../rotas';

/** Códigos gravados pelo servidor (acesso_nucleo.js) → texto para pessoas. */
const ACOES: Record<string, string> = {
  login: 'Entrou',
  login_recusado: 'Login recusado',
  sair: 'Saiu',
  troca_senha: 'Trocou a senha',
  troca_senha_recusada: 'Troca de senha recusada',
  usuario_criado: 'Cadastrou usuário',
  usuario_alterado: 'Alterou usuário',
  senha_resetada: 'Gerou nova senha provisória',
  sessoes_encerradas: 'Encerrou sessões',
  administrador_criado: 'Administrador criado',
  administrador_recuperado: 'Administrador recuperado',
  senha_admin_criada: 'Criou a senha de administrador',
  senha_admin_trocada: 'Trocou a senha de administrador',
  senha_admin_recusada: 'Senha de administrador recusada',
  modo_admin_ligado: 'Ligou o modo administrador',
  modo_admin_desligado: 'Desligou o modo administrador',
  modo_admin_recusado: 'Modo administrador recusado',
  substituto_ligado: 'Definiu coordenador substituto',
  substituto_desligado: 'Desligou coordenador substituto',
  delegacao_ligada: 'Delegou a função de administrador',
  delegacao_desligada: 'Desligou a delegação',
  ver_como: 'Usou o “Ver como…”',
  itens_tr_gerar_link: 'Gerou link externo (itens do TR)',
  itens_tr_renovar_link: 'Renovou link externo (itens do TR)',
  itens_tr_cancelar_link: 'Cancelou link externo (itens do TR)',
  backup_criado: 'Fez uma cópia da planilha',
  backup_restaurado: 'Restaurou uma cópia da planilha',
};
const ALERTAS = new Set(['login_recusado', 'troca_senha_recusada', 'senha_admin_recusada', 'modo_admin_recusado']);
const fmt = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Datas técnicas no detalhe ("2026-11-27T20:13:06.763Z", "2026-11-30") → formato brasileiro. */
const legivel = (t: string) =>
  t
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z/g, (iso) => fmt.format(new Date(iso)))
    .replace(/(\d{4})-(\d{2})-(\d{2})/g, '$3/$2/$1');

export function TelaAuditoria() {
  const eu = useUsuarioReal();
  const pode = gerenciaUsuarios(eu);
  const [registros, setRegistros] = useState<RegistroAuditoria[] | null>(null);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');

  const carregar = () => {
    setErro('');
    carregarAuditoria()
      .then(setRegistros)
      .catch((e) => setErro(e instanceof Error ? e.message : String(e)));
  };
  useEffect(() => {
    if (pode) carregar();
  }, [pode]);

  const termo = normalizar(busca);
  const visiveis = (registros ?? []).filter(
    (r) => !termo || normalizar([r.usuario, ACOES[r.acao] ?? r.acao, r.alvo, r.detalhe].join(' ')).includes(termo),
  );

  return (
    <>
      <header class="cabecalho">
        <h1>Auditoria</h1>
        {pode && (
          <button class="botao" onClick={carregar}>
            Atualizar
          </button>
        )}
      </header>
      <div class="conteudo">
        {!pode ? (
          <p class="alerta">
            Ligue o modo administrador para ver a auditoria.{' '}
            {eu?.nivel === 'administrador' && (
              <button class="link-inline" onClick={() => irPara('modo-admin')}>
                Ligar o modo administrador
              </button>
            )}
          </p>
        ) : (
          <>
            <input class="campo busca" type="search" placeholder="Filtrar por pessoa, ação ou detalhe" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
            {erro && <p class="erros">{erro}</p>}
            {!registros && !erro && <p class="dica">Carregando…</p>}
            {registros && (
              <div class="tabela-auditoria">
                {visiveis.map((r, i) => (
                  <div key={i} class={`linha-auditoria${ALERTAS.has(r.acao) ? ' alerta-linha' : ''}`}>
                    <span class="quando">{r.data ? fmt.format(new Date(r.data)) : ''}</span>
                    <span class="quem">{r.usuario || '—'}</span>
                    <span class="oque">
                      <strong>{ACOES[r.acao] ?? r.acao}</strong>
                      {(r.alvo || r.detalhe) && <small>{legivel([r.alvo, r.detalhe].filter(Boolean).join(' · '))}</small>}
                    </span>
                  </div>
                ))}
                {!visiveis.length && <p class="dica" style={{ padding: '14px' }}>Nenhum registro.</p>}
              </div>
            )}
            <p class="dica" style={{ marginTop: '12px' }}>
              Mostra os últimos 500 registros. Senhas nunca são registradas.
            </p>
          </>
        )}
      </div>
    </>
  );
}
