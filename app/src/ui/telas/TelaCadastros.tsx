// Tela Cadastros (ESPECIFICACAO.md, seção 6): unidades, modalidades e, desde 11/12/2026, os documentos e marcos e os
// caminhos da Linha de produção. Todos veem; a Coordenação altera.
// F10 (03/12/2026): as pessoas (integrantes, SIAPE, CPF) passaram para a tela Usuários.
import { useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { normalizar } from '../../dominio/contratacoes';
import { CAMINHOS, ETAPAS, ITENS, rotuloAreas } from '../../dominio/linha';
import { caminhosDoItem } from '../paineis/PainelCaminhos';
import type { Cadastro } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { copiarCadastroDoPca } from '../acoes/cadastros';
import { useEstado } from '../estado';
import { usePedido } from '../paineis/usePedido';
import { useUsuario } from '../sessao';

type Aba = Cadastro['tipo'];
const ABAS: { id: Aba; rotulo: string; novo: string }[] = [
  { id: 'unidade', rotulo: 'Unidades', novo: 'Nova unidade' },
  { id: 'modalidade', rotulo: 'Modalidades', novo: 'Nova modalidade' },
  { id: 'item_linha', rotulo: 'Documentos e marcos', novo: 'Novo documento ou marco' },
  { id: 'caminho_linha', rotulo: 'Caminhos', novo: 'Novo caminho' },
];

export function TelaCadastros() {
  const { abrirPainel, fecharPainel } = useEstado();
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
            {ABAS.find((a) => a.id === aba)!.novo}
          </button>
        )}
      </header>
      <div class="conteudo">
        <div class="filtros">
          <div class="segmentado" role="radiogroup" aria-label="Cadastro">
            {ABAS.map((a) => (
              <button key={a.id} role="radio" aria-checked={aba === a.id} onClick={() => { if (a.id !== aba) fecharPainel(); setAba(a.id); }}>
                {a.rotulo}
              </button>
            ))}
          </div>
        </div>
        {aba === 'item_linha' ? <AbaItens coord={coord} /> : aba === 'caminho_linha' ? <AbaCaminhos coord={coord} /> : <AbaLista key={aba} tipo={aba} coord={coord} />}
      </div>
    </>
  );
}

/** Aba "Documentos e marcos" (11/12/2026): os itens da Linha de produção, os do sistema e os cadastrados. */
function AbaItens({ coord }: { coord: boolean }) {
  const { abrirPainel, painel } = useEstado();
  useEntidade('cadastros'); // redesenha quando o catálogo muda
  const [busca, setBusca] = useState('');
  const termo = normalizar(busca);
  const mostrados = Object.entries(ITENS)
    .filter(([, d]) => !termo || normalizar(d.rotulo).includes(termo))
    .sort((a, b) => Number(!a[1].ativo) - Number(!b[1].ativo) || a[1].rotulo.localeCompare(b[1].rotulo, 'pt-BR'));
  return (
    <>
      <p class="dica">O que a Linha de produção confere em cada etapa: documentos (ETP, minutas, parecer…) e marcos (modalidade definida, sessão realizada…). Os itens do sistema são usados por outras telas: mudam de nome, mas não se desativam.</p>
      <div class="filtros">
        <input class="campo busca" type="search" placeholder="Buscar" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
      </div>
      <div class="lista-usuarios lista-cadastros">
        {mostrados.map(([k, d]) => {
          const usado = caminhosDoItem(k).length;
          return (
            <button key={k} class="linha-usuario" aria-current={painel?.tipo === 'item_linha' && painel.id === `item:${k}`} onClick={() => abrirPainel({ tipo: 'item_linha', id: `item:${k}` })}>
              <span class="nome">
                <strong>{d.rotulo}</strong>
                <small>{rotuloAreas(d.areas)}{d.tambem.length ? ` (também ${rotuloAreas(d.tambem)})` : ''}{d.pistas.length ? ' · reconhecido no SEI' : ''}</small>
              </span>
              <span class="nivel">{usado ? `em ${usado} ${usado === 1 ? 'caminho' : 'caminhos'}` : 'sem uso'}</span>
              <span class={`selo-situacao ${d.ativo ? 'ok' : 'inativo'}`}>{!d.ativo ? 'Inativo' : d.sistema ? 'Do sistema' : 'Ativo'}</span>
            </button>
          );
        })}
      </div>
      {!mostrados.length && <p class="dica">Nada encontrado.</p>}
      {!coord && <p class="dica">Quem altera os cadastros é a Coordenação.</p>}
    </>
  );
}

/** Aba "Caminhos" (11/12/2026): as etapas e os itens de cada tipo de contratação. As modalidades apontam para eles. */
function AbaCaminhos({ coord }: { coord: boolean }) {
  const { abrirPainel, painel } = useEstado();
  const cadastros = useEntidade('cadastros');
  const linhas = useEntidade('linhas');
  const modalidades = cadastros.filter((c) => c.tipo === 'modalidade');
  const mostrados = Object.entries(CAMINHOS)
    .filter(([k]) => k !== 'a_definir')
    .sort((a, b) => Number(!a[1].ativo) - Number(!b[1].ativo));
  return (
    <>
      <p class="dica">Cada caminho diz por quais etapas o processo passa e o que cada etapa confere. Em Modalidades, cada modalidade aponta para um ou mais caminhos. A mudança num caminho vale na hora para os processos que o seguem.</p>
      <div class="lista-usuarios lista-cadastros">
        {mostrados.map(([k, c]) => {
          const processos = linhas.filter((l) => l.caminho === k && l.etapa !== 9).length;
          const mods = modalidades.filter((m) => m.caminhos.includes(k)).length;
          return (
            <button key={k} class="linha-usuario" aria-current={painel?.tipo === 'caminho_linha' && painel.id === `caminho:${k}`} onClick={() => abrirPainel({ tipo: 'caminho_linha', id: `caminho:${k}` })}>
              <span class="nome">
                <strong>{c.rotulo}</strong>
                <small>{c.etapas.map((e) => ETAPAS[e as 1].rotulo).join(' → ')}</small>
              </span>
              <span class="nivel">
                {processos ? `${processos} ${processos === 1 ? 'processo' : 'processos'}` : 'sem processos'}
                {mods ? ` · ${mods} ${mods === 1 ? 'modalidade' : 'modalidades'}` : ''}
              </span>
              <span class={`selo-situacao ${c.ativo ? 'ok' : 'inativo'}`}>{c.ativo ? 'Ativo' : 'Inativo'}</span>
            </button>
          );
        })}
      </div>
      {!coord && <p class="dica">Quem altera os cadastros é a Coordenação.</p>}
    </>
  );
}

function AbaLista({ tipo, coord }: { tipo: 'unidade' | 'modalidade'; coord: boolean }) {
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
