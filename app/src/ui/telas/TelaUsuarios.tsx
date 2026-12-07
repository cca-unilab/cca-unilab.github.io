// Tela Usuários (pessoas): o administrador cadastra e gerencia; a Coordenação só consulta e encerra sessões.
// F10 (03/12/2026): pessoas de qualquer unidade, com ou sem acesso ao sistema; SIAPE visível; CPF só para o administrador.
// Os nomes das fichas que não são de ninguém (antes na tela Cadastros) também ficam aqui.
import { useMemo, useState } from 'preact/hooks';
import { editaTudo, gerenciaUsuarios, rotuloNivel, separarPorAcesso, type Usuario } from '../../dominio/acesso';
import { nomesSemUsuario, usoDosIntegrantes } from '../../dominio/cadastros';
import { normalizar } from '../../dominio/contratacoes';
import { useEntidade } from '../../dados/ganchos';
import { irPara } from '../rotas';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { carregarUsuarios, useUsuarios } from '../acoes/usuarios';
import { trocarNomeNasFichas } from '../acoes/cadastros';
import { usePedido } from '../paineis/usePedido';
import { IconeEquipe } from '../icones';

/** Funções temporárias em exercício (aparecem ao lado do nível). */
export function funcoesDe(u: Usuario): string {
  return [u.poderes?.substituto && 'Coordenador substituto', u.poderes?.delegado && 'Administrador delegado'].filter(Boolean).join(' · ');
}

export function situacao(u: Usuario): { texto: string; classe: string } {
  if (!u.ativo) return { texto: 'Desativado', classe: 'inativo' };
  if (u.sem_acesso) return { texto: 'Sem acesso (só cadastro)', classe: 'inativo' };
  if (u.bloqueado) return { texto: 'Bloqueado (15 min)', classe: 'alerta' };
  if (u.senha_pendente) return { texto: 'Aguardando 1º acesso', classe: 'alerta' };
  return { texto: 'Ativo', classe: 'ok' };
}

const TODAS = '';
const SEM_UNIDADE = '—';

export function TelaUsuarios() {
  const eu = useUsuario();
  const { abrirPainel, painel } = useEstado();
  const { usuarios, erro } = useUsuarios();
  const admin = gerenciaUsuarios(eu);
  const fichas = useEntidade('fichas');
  const integrantes = useEntidade('opcoes').find((o) => o.id === 'integrantes')?.valores ?? [];
  const uso = useMemo(() => usoDosIntegrantes(fichas), [fichas]);
  const [unidade, setUnidade] = useState(TODAS);
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);

  const unidades = useMemo(() => [...new Set((usuarios ?? []).map((u) => u.unidade || SEM_UNIDADE))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [usuarios]);
  const mostrados = (usuarios ?? []).filter(
    (u) =>
      (unidade === TODAS || (u.unidade || SEM_UNIDADE) === unidade) &&
      (!termo || normalizar(`${u.nome} ${u.nome_completo ?? ''} ${u.login} ${u.email ?? ''} ${u.siape ?? ''}`).includes(termo)),
  );
  const descreverUso = (nome: string) => {
    const x = uso.get(nome);
    return x ? `titular de ${x.titular} · suplente de ${x.suplente}` : '';
  };
  const secoes = separarPorAcesso(mostrados);

  const lista = (pessoas: Usuario[], vazia: string) =>
    pessoas.length ? (
      <div class="lista-usuarios">
        {pessoas.map((u) => {
          const s = situacao(u);
          const usoDele = descreverUso(u.nome);
          return (
            <button key={u.id} class="linha-usuario" aria-current={painel?.tipo === 'usuario' && painel.id === u.id} onClick={() => abrirPainel({ tipo: 'usuario', id: u.id })}>
              <span class="nome">
                <strong>{u.nome}</strong>
                <small>{[u.sem_acesso ? '' : u.login, u.siape && `SIAPE ${u.siape}`].filter(Boolean).join(' · ') || u.nome_completo || '—'}</small>
              </span>
              <span class="nivel">
                {u.sem_acesso ? 'Integrante' : rotuloNivel(u.nivel)}
                {funcoesDe(u) ? <small>{funcoesDe(u)}</small> : usoDele && <small class="uso">{usoDele}</small>}
              </span>
              <span>{[u.unidade, u.areas.join(', ')].filter(Boolean).join(' · ') || '—'}</span>
              <span class={`selo-situacao ${s.classe}`}>{s.texto}</span>
            </button>
          );
        })}
      </div>
    ) : (
      vazia && <p class="dica">{vazia}</p>
    );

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
              Nova pessoa
            </button>
          )}
        </div>
      </header>
      <div class="conteudo">
        {editaTudo(eu) && <NomesSemUsuario integrantes={integrantes} />}
        {erro && <p class="erros">{erro}</p>}
        {!usuarios && !erro && <p class="dica">Carregando…</p>}
        {usuarios && usuarios.length > 0 && (
          <div class="filtros">
            <input class="campo busca" type="search" placeholder="Buscar por nome, e-mail ou SIAPE" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
            <select class="campo" aria-label="Unidade" value={unidade} onChange={(e) => setUnidade(e.currentTarget.value)}>
              <option value={TODAS}>Todas as unidades</option>
              {unidades.map((u) => (
                <option key={u} value={u}>
                  {u === SEM_UNIDADE ? 'Sem unidade' : u}
                </option>
              ))}
            </select>
          </div>
        )}
        {usuarios && !mostrados.length && (
          <div class="vazio">
            <IconeEquipe />
            <p>{usuarios.length ? 'Ninguém encontrado.' : 'Nenhuma pessoa.'}</p>
          </div>
        )}
        {usuarios && mostrados.length > 0 && (
          <>
            <h2 class="secao-usuarios">
              Com acesso ao sistema <small>{secoes.comAcesso.length}</small>
            </h2>
            {lista(secoes.comAcesso, 'Ninguém com acesso nesta busca.')}
            <h2 class="secao-usuarios">
              Sem acesso ao sistema <small>{secoes.semAcesso.length}</small>
            </h2>
            <p class="dica">Só cadastro, sem usuário nem senha (ex.: integrantes de outras unidades, escolhidos nas equipes de planejamento).</p>
            {lista(secoes.semAcesso, 'Ninguém sem acesso nesta busca.')}
            {secoes.desativados.length > 0 && (
              <details class="secao-usuarios-desativados">
                <summary>
                  Desativados <small>{secoes.desativados.length}</small>
                </summary>
                {lista(secoes.desativados, '')}
              </details>
            )}
          </>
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
            ? 'Cadastre aqui todas as pessoas, de qualquer unidade. Quem tem acesso recebe uma senha provisória (vale 48 horas, para um único acesso): entregue-a pessoalmente. Quem não tem acesso é só cadastro, para ser escolhido como integrante das equipes.'
            : 'Só o administrador cadastra pessoas e gera senhas. A Coordenação pode encerrar as sessões de alguém (desconecta todos os aparelhos).'}
        </p>
      </div>
    </>
  );
}

/** Nomes das fichas (titular ou suplente) que não são de nenhuma pessoa da lista de integrantes. Só quem coordena troca. */
function NomesSemUsuario({ integrantes }: { integrantes: string[] }) {
  const fichas = useEntidade('fichas');
  const { erro, ocupado, executar } = usePedido();
  const semUsuario = useMemo(() => nomesSemUsuario(fichas, integrantes), [fichas, integrantes]);
  if (!integrantes.length || !semUsuario.length) return null;
  return (
    <section class="alerta nomes-sem-usuario">
      <strong>Nomes das fichas que não são de nenhuma pessoa cadastrada</strong>
      <p>Quem sai da lista (ou nunca foi cadastrado) continua na ficha. Troque pelo integrante certo, ou deixe como está.</p>
      {semUsuario.map((s) => (
        <TrocarNome key={s.nome} nome={s.nome} fichas={s.fichas} nomes={integrantes} ocupado={ocupado} executar={executar} />
      ))}
      {erro && <p class="erros" role="alert">{erro}</p>}
    </section>
  );
}

function TrocarNome({ nome, fichas, nomes, ocupado, executar }: { nome: string; fichas: number; nomes: string[]; ocupado: boolean; executar: ReturnType<typeof usePedido>['executar'] }) {
  const { perguntar } = useEstado();
  const [para, setPara] = useState('');
  async function trocar() {
    const ok = await perguntar(`Trocar ${nome} por ${para}?`, [{ valor: 'sim', rotulo: 'Trocar', estilo: 'primario' }], `Muda o titular ou suplente em ${fichas} ${fichas === 1 ? 'ficha' : 'fichas'}, inclusive concluídas.`);
    if (ok) await executar(async () => void (await trocarNomeNasFichas(nome, para)), 'Nome trocado nas fichas');
  }
  return (
    <div class="linha">
      <span>
        <strong>{nome}</strong> em {fichas} {fichas === 1 ? 'ficha' : 'fichas'}
      </span>
      <select class="campo" aria-label={`Trocar ${nome} por`} value={para} disabled={ocupado} onChange={(e) => setPara(e.currentTarget.value)}>
        <option value="">Trocar por…</option>
        {nomes.map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      <button type="button" class="botao" disabled={ocupado || !para} onClick={() => void trocar()}>
        Trocar
      </button>
    </div>
  );
}
