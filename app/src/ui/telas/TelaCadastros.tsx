// Tela Cadastros (ESPECIFICACAO.md, seção 6): integrantes (os usuários), unidades e modalidades. Todos veem; a Coordenação
// altera. CPF e SIAPE só aparecem para a Coordenação e o Administrador.
import { useMemo, useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { nomesSemUsuario, ocultarCpf, usoDosIntegrantes } from '../../dominio/cadastros';
import { normalizar } from '../../dominio/contratacoes';
import { CAMINHOS } from '../../dominio/linha';
import type { Cadastro } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { copiarCadastroDoPca, trazerIntegrantesDoPca, trocarNomeNasFichas, useIntegrantes } from '../acoes/cadastros';
import { useEstado } from '../estado';
import { usePedido } from '../paineis/usePedido';
import { useUsuario } from '../sessao';

type Aba = 'integrantes' | Cadastro['tipo'];
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'integrantes', rotulo: 'Integrantes' },
  { id: 'unidade', rotulo: 'Unidades' },
  { id: 'modalidade', rotulo: 'Modalidades' },
];

export function TelaCadastros() {
  const { abrirPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  const [aba, setAba] = useState<Aba>('integrantes');
  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Cadastros</h1>
        </div>
        {coord && aba !== 'integrantes' && (
          <button class="botao primario" onClick={() => abrirPainel({ tipo: aba, id: '' })}>
            {aba === 'unidade' ? 'Nova unidade' : 'Nova modalidade'}
          </button>
        )}
      </header>
      <div class="conteudo">
        <div class="filtros">
          <div class="segmentado" role="radiogroup" aria-label="Cadastro">
            {ABAS.map((a) => (
              <button key={a.id} role="radio" aria-checked={aba === a.id} onClick={() => setAba(a.id)}>
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>
        {aba === 'integrantes' ? <AbaIntegrantes coord={coord} /> : <AbaLista key={aba} tipo={aba} coord={coord} />}
      </div>
    </>
  );
}

function AbaIntegrantes({ coord }: { coord: boolean }) {
  const { abrirPainel, painel, perguntar, avisar } = useEstado();
  const fichas = useEntidade('fichas');
  const nomes = useEntidade('opcoes').find((o) => o.id === 'integrantes')?.valores ?? [];
  const { integrantes, erro: erroLista } = useIntegrantes(coord);
  const { erro, ocupado, executar } = usePedido();
  const uso = useMemo(() => usoDosIntegrantes(fichas), [fichas]);
  const semUsuario = useMemo(() => nomesSemUsuario(fichas, nomes), [fichas, nomes]);
  const linhas = integrantes ?? nomes.map((nome) => ({ id: '', nome, login: '', areas: [], ativo: true, integrante: '' as const, siape: '', cpf: '' }));

  const descreverUso = (nome: string) => {
    const u = uso.get(nome);
    return u ? `titular de ${u.titular} · suplente de ${u.suplente}` : 'em nenhuma demanda';
  };

  async function aoTrazer() {
    const ok = await perguntar('Trazer SIAPE e CPF do PCA?', [{ valor: 'sim', rotulo: 'Trazer', estilo: 'primario' }], 'Só preenche o que está vazio, achando a pessoa pelo e-mail ou pelo vocativo. A planilha do PCA só é lida.');
    if (!ok) return;
    let n = 0;
    if (await executar(async () => void (n = (await trazerIntegrantesDoPca()).quantidade ?? 0))) avisar({ texto: n ? `${n} ${n === 1 ? 'pessoa preenchida' : 'pessoas preenchidas'}` : 'Nada a preencher' });
  }

  return (
    <>
      {coord && nomes.length > 0 && semUsuario.length > 0 && (
        <section class="alerta nomes-sem-usuario">
          <strong>Nomes das fichas que não são de nenhum usuário</strong>
          <p>Quem sai da lista (ou nunca teve usuário) continua na ficha. Troque pelo integrante certo, ou deixe como está.</p>
          {semUsuario.map((s) => (
            <TrocarNome key={s.nome} nome={s.nome} fichas={s.fichas} nomes={nomes} ocupado={ocupado} executar={executar} />
          ))}
        </section>
      )}
      {(erro || erroLista) && (
        <p class="erros" role="alert">
          {erro || erroLista}
        </p>
      )}
      {coord && !integrantes && !erroLista && <p class="dica">Carregando…</p>}
      <div class="lista-usuarios lista-cadastros">
        {linhas.map((i) => {
          const naLista = nomes.includes(i.nome);
          const conteudo = (
            <>
              <span class="nome">
                <strong>{i.nome}</strong>
                <small>{i.login ? `${i.login} · ${i.areas.join(', ') || 'sem área'}` : descreverUso(i.nome)}</small>
              </span>
              <span class="nivel">
                {i.login ? descreverUso(i.nome) : ''}
                {i.login && <small>{[i.siape && `SIAPE ${i.siape}`, i.cpf && `CPF ${ocultarCpf(i.cpf)}`].filter(Boolean).join(' · ') || 'sem SIAPE e CPF'}</small>}
              </span>
              <span class={`selo-situacao ${naLista ? 'ok' : 'inativo'}`}>{naLista ? 'Integrante' : i.ativo ? 'Fora da lista' : 'Desativado'}</span>
            </>
          );
          return i.id ? (
            <button key={i.id} class="linha-usuario" aria-current={painel?.tipo === 'integrante' && painel.id === i.id} onClick={() => abrirPainel({ tipo: 'integrante', id: i.id })}>
              {conteudo}
            </button>
          ) : (
            <div key={i.nome} class="linha-usuario">
              {conteudo}
            </div>
          );
        })}
      </div>
      <p class="dica" style={{ marginTop: '16px' }}>
        Os integrantes são os usuários ativos da CCA e da DAPC. Nome, login e áreas mudam na tela Usuários.
        {coord && ' CPF e SIAPE só aparecem para a Coordenação e o Administrador e não ficam guardados nos aparelhos.'}
      </p>
      {coord && integrantes && (
        <button class="botao" disabled={ocupado} onClick={() => void aoTrazer()}>
          Trazer SIAPE e CPF do PCA
        </button>
      )}
    </>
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

function AbaLista({ tipo, coord }: { tipo: Cadastro['tipo']; coord: boolean }) {
  const { abrirPainel, painel } = useEstado();
  const fichas = useEntidade('fichas');
  const itens = useEntidade('cadastros').filter((c) => c.tipo === tipo);
  const doPca = useEntidade('opcoes').find((o) => o.id === (tipo === 'unidade' ? 'unidades' : 'modalidades'))?.valores ?? [];
  const { erro, ocupado, executar } = usePedido();
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);
  const usos = (nome: string) => fichas.filter((f) => (tipo === 'unidade' ? f.ud : f.modalidade) === nome).length;

  if (!itens.length) {
    return (
      <>
        <p class="dica">
          Este cadastro ainda não foi começado: os formulários usam a lista do PCA ({doPca.length} {doPca.length === 1 ? 'item' : 'itens'}).
          {coord && ' Ao começar, a lista é copiada uma vez e passa a ser mantida aqui; o PCA não a muda mais.'}
        </p>
        {erro && <p class="erros" role="alert">{erro}</p>}
        {coord && (
          <button class="botao primario" disabled={ocupado} onClick={() => void executar(async () => void (await copiarCadastroDoPca(tipo)), 'Cadastro começado')}>
            {ocupado ? 'Copiando…' : 'Começar com a lista do PCA'}
          </button>
        )}
      </>
    );
  }
  const mostrados = itens
    .filter((c) => !termo || normalizar(`${c.nome} ${c.descricao}`).includes(termo))
    .sort((a, b) => Number(a.situacao === 'inativo') - Number(b.situacao === 'inativo') || a.nome.localeCompare(b.nome, 'pt-BR'));
  return (
    <>
      {itens.length > 12 && (
        <div class="filtros">
          <input class="campo busca" type="search" placeholder="Buscar" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
        </div>
      )}
      <div class="lista-usuarios lista-cadastros">
        {mostrados.map((c) => {
          const n = usos(c.nome);
          const conteudo = (
            <>
              <span class="nome">
                <strong>{c.nome}</strong>
                <small>{tipo === 'modalidade' ? c.caminhos.map((k) => CAMINHOS[k]?.rotulo ?? k).join(' ou ') : c.descricao}</small>
              </span>
              <span class="nivel">{n ? `em ${n} ${n === 1 ? 'ficha' : 'fichas'}` : 'sem uso'}</span>
              <span class={`selo-situacao ${c.situacao === 'ativo' ? 'ok' : 'inativo'}`}>{c.situacao === 'ativo' ? 'Ativa' : 'Inativa'}</span>
            </>
          );
          return coord ? (
            <button key={c.id} class="linha-usuario" aria-current={painel?.tipo === tipo && painel.id === c.id} onClick={() => abrirPainel({ tipo, id: c.id })}>
              {conteudo}
            </button>
          ) : (
            <div key={c.id} class="linha-usuario">
              {conteudo}
            </div>
          );
        })}
      </div>
      {!mostrados.length && <p class="dica">Nada encontrado.</p>}
      {!coord && <p class="dica">Quem altera os cadastros é a Coordenação.</p>}
    </>
  );
}
