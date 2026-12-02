// Tela Cadastros (ESPECIFICACAO.md, seção 6): unidades e modalidades. Todos veem; a Coordenação altera.
// F10 (03/12/2026): as pessoas (integrantes, SIAPE, CPF) passaram para a tela Usuários.
import { useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { normalizar } from '../../dominio/contratacoes';
import { CAMINHOS } from '../../dominio/linha';
import type { Cadastro } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { copiarCadastroDoPca } from '../acoes/cadastros';
import { useEstado } from '../estado';
import { usePedido } from '../paineis/usePedido';
import { useUsuario } from '../sessao';

type Aba = Cadastro['tipo'];
const ABAS: { id: Aba; rotulo: string }[] = [
  { id: 'unidade', rotulo: 'Unidades' },
  { id: 'modalidade', rotulo: 'Modalidades' },
];

export function TelaCadastros() {
  const { abrirPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  const [aba, setAba] = useState<Aba>('unidade');
  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Cadastros</h1>
        </div>
        {coord && (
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
        <AbaLista key={aba} tipo={aba} coord={coord} />
      </div>
    </>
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
