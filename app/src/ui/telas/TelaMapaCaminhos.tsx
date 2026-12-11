// Tela "Mapa dos caminhos" (11/12/2026): cada caminho da Linha de produção em uma linha só — as etapas em sequência e,
// embaixo de cada uma, os documentos e marcos, com o nível (essencial, obrigatório, opcional). Só leitura, para todos;
// quem altera é a Coordenação, em Cadastros → Caminhos.
import { useState } from 'preact/hooks';
import { CAMINHOS, COLUNAS, ETAPAS, LISTA_CAMINHOS, itensDaEtapa, rotuloAreas, type ItemEtapa } from '../../dominio/linha';
import { useEntidade } from '../../dados/ganchos';

/** Quantos itens a etapa mostra antes do "+ N itens". */
const VISIVEIS = 4;
const TODOS = '*';

const nivel = (i: ItemEtapa) => (i.essencial ? 'essencial' : i.opcional ? 'opcional' : 'obrigatorio');
const ROTULO_NIVEL = { essencial: 'essencial', obrigatorio: 'obrigatório', opcional: 'opcional' } as const;
const ordemNivel = { essencial: 0, obrigatorio: 1, opcional: 2 } as const;

export function TelaMapaCaminhos() {
  const cadastros = useEntidade('cadastros'); // redesenha quando o catálogo muda
  const caminhos = LISTA_CAMINHOS.filter((c) => CAMINHOS[c]?.ativo);
  const [escolhido, setEscolhido] = useState<string>('');
  const atual = escolhido === TODOS || caminhos.includes(escolhido) ? escolhido : (caminhos[0] ?? '');
  const modalidades = cadastros.filter((c) => c.tipo === 'modalidade' && c.situacao !== 'inativo');
  return (
    <>
      <header class="cabecalho">
        <h1>Mapa dos caminhos</h1>
        <span class="sub">As etapas de cada caminho e o que cada uma confere</span>
      </header>
      <div class="conteudo">
        <div class="chips" role="radiogroup" aria-label="Caminho">
          {caminhos.map((c) => (
            <button key={c} type="button" role="radio" class="chip" aria-checked={atual === c} aria-pressed={atual === c} onClick={() => setEscolhido(c)}>
              {CAMINHOS[c].rotulo}
            </button>
          ))}
          <button type="button" role="radio" class="chip" aria-checked={atual === TODOS} aria-pressed={atual === TODOS} onClick={() => setEscolhido(TODOS)}>
            Comparar todos
          </button>
        </div>
        {atual === TODOS ? (
          <Comparacao caminhos={caminhos} />
        ) : atual ? (
          <MapaDoCaminho key={atual} caminho={atual} modalidades={modalidades.filter((m) => (m.caminhos ?? []).includes(atual)).map((m) => m.nome)} />
        ) : (
          <p class="dica">Nenhum caminho ativo.</p>
        )}
        {atual !== TODOS && <Legenda />}
      </div>
    </>
  );
}

function MapaDoCaminho({ caminho, modalidades }: { caminho: string; modalidades: string[] }) {
  const c = CAMINHOS[caminho];
  const [abertas, setAbertas] = useState<ReadonlySet<number>>(new Set());
  const fora = COLUNAS.filter((e) => !c.etapas.includes(e));
  return (
    <section class="mapa-caminho" aria-label={c.rotulo}>
      {(c.descricao || modalidades.length > 0) && (
        <p class="dica">
          {c.descricao}
          {c.descricao && modalidades.length > 0 ? ' · ' : ''}
          {modalidades.length > 0 && `Modalidades: ${modalidades.join(', ')}`}
        </p>
      )}
      <ol class="trilho-caminho">
        {c.etapas.map((e) => {
          const itens = [...itensDaEtapa(caminho, e)].sort((a, b) => ordemNivel[nivel(a)] - ordemNivel[nivel(b)]);
          const aberta = abertas.has(e) || itens.length <= VISIVEIS + 1;
          const mostrados = aberta ? itens : itens.slice(0, VISIVEIS);
          return (
            <li key={e} class="etapa-mapa">
              <h2>
                {e} · {ETAPAS[e as keyof typeof ETAPAS].rotulo}
              </h2>
              <small>{rotuloAreas(ETAPAS[e as keyof typeof ETAPAS].areas)}</small>
              <ul>
                {mostrados.map((i) => (
                  <li key={i.chave}>
                    <span class={`bolinha ${nivel(i)}`} title={ROTULO_NIVEL[nivel(i)]} aria-label={ROTULO_NIVEL[nivel(i)]} role="img" />
                    {i.rotulo}
                  </li>
                ))}
              </ul>
              {!aberta && (
                <button type="button" class="link" onClick={() => setAbertas(new Set([...abertas, e]))}>
                  + {itens.length - VISIVEIS} itens
                </button>
              )}
            </li>
          );
        })}
      </ol>
      {fora.length > 0 && <p class="dica">Não passa por: {fora.map((e) => `${e} ${ETAPAS[e].rotulo}`).join(' · ')}</p>}
    </section>
  );
}

function Comparacao({ caminhos }: { caminhos: string[] }) {
  return (
    <div class="comparacao-caminhos" role="table" aria-label="Etapas de cada caminho">
      <div class="linha-comparacao cabeca" role="row">
        <span role="columnheader">Caminho</span>
        {COLUNAS.map((e) => (
          <span key={e} role="columnheader" title={ETAPAS[e].rotulo}>
            {e} <small>{ETAPAS[e].rotulo}</small>
          </span>
        ))}
      </div>
      {caminhos.map((k) => (
        <div key={k} class="linha-comparacao" role="row">
          <strong role="rowheader">{CAMINHOS[k].rotulo}</strong>
          {COLUNAS.map((e) => {
            const tem = CAMINHOS[k].etapas.includes(e);
            const n = tem ? itensDaEtapa(k, e).length : 0;
            return (
              <span key={e} role="cell" class={tem ? 'passa' : 'nao-passa'} aria-label={tem ? `${ETAPAS[e].rotulo}: ${n} itens` : `Não passa por ${ETAPAS[e].rotulo}`}>
                {tem ? n : '–'}
              </span>
            );
          })}
        </div>
      ))}
      <p class="dica">O número é quantos documentos e marcos a etapa confere naquele caminho.</p>
    </div>
  );
}

function Legenda() {
  return (
    <p class="legenda-mapa">
      <span><span class="bolinha essencial" aria-hidden="true" /> essencial (não aceita “não se aplica”)</span>
      <span><span class="bolinha obrigatorio" aria-hidden="true" /> obrigatório</span>
      <span><span class="bolinha opcional" aria-hidden="true" /> opcional</span>
    </p>
  );
}
