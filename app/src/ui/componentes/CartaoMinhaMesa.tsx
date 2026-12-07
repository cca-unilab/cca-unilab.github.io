// Tela Início: "Com a sua área" e "A caminho" — dois quadros do mesmo tamanho, com lista curta e rolagem
// (rascunho do usuário, 07/12/2026). Dados da linha de produção (ESPECIFICACAO.md, 5.4).
import { useMemo } from 'preact/hooks';
import { dataBR } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { editaTudo } from '../../dominio/acesso';
import { acabouDeChegar, areasQueFaltam, ETAPAS, minhaMesa, rotuloAreas, type Cartao } from '../../dominio/linha';
import { datasDaLista } from '../../dominio/prazos';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';

/** Mesa da pessoa (o que está com a área, esperando outra área e a caminho) + nome curto da DAPC. */
function useMesa() {
  const usuario = useUsuario();
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const linhas = useEntidade('linhas');
  const dapc = useEntidade('dapc');
  const mesa = useMemo(() => minhaMesa(contratacoes, fichas, linhas, usuario), [contratacoes, fichas, linhas, usuario]);
  const sinteseDe = useMemo(() => new Map(dapc.map((d) => [d.id, d.sintese])), [dapc]);
  const temMesa = !!usuario && (usuario.areas.length > 0 || editaTudo(usuario));
  return { mesa, sinteseDe, temMesa };
}

export function CartaoComSuaArea() {
  const { mesa, sinteseDe, temMesa } = useMesa();
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);
  if (!temMesa) return null;
  const nada = !mesa.comigo.length && !mesa.aguardando.length;
  return (
    <section class="cartao quadro-inicio">
      <h2>Com a sua área</h2>
      <div class="rolagem-inicio">
        {mesa.sem_etapa > 0 && (
          <p class="alerta">
            {mesa.sem_etapa} {mesa.sem_etapa === 1 ? 'processo sem etapa' : 'processos sem etapa'}.
          </p>
        )}
        {nada && <p class="dica">Nenhuma demanda com a sua área.</p>}
        <Grupo
          titulo={mesa.aguardando.length ? 'Para fazer' : ''}
          itens={mesa.comigo}
          sinteseDe={sinteseDe}
          detalhe={(c) =>
            `${ETAPAS[c.linha.etapa].rotulo}${areasQueFaltam(c.linha).length ? '' : ' · pronto para concluir'}${acabouDeChegar(c.linha, hoje, lista) ? ` · chegou ${dataBR(c.linha.desde).slice(0, 5)}` : ''}`
          }
        />
        <Grupo titulo="Esperando outra área" itens={mesa.aguardando} sinteseDe={sinteseDe} detalhe={(c) => `${ETAPAS[c.linha.etapa].rotulo} · falta ${rotuloAreas(areasQueFaltam(c.linha))}`} />
      </div>
    </section>
  );
}

export function CartaoACaminho() {
  const { mesa, sinteseDe, temMesa } = useMesa();
  if (!temMesa) return null;
  return (
    <section class="cartao quadro-inicio">
      <h2>A caminho</h2>
      <div class="rolagem-inicio">
        {mesa.a_caminho.length === 0 ? (
          <p class="dica">Nenhuma demanda próxima.</p>
        ) : (
          <Grupo titulo="" itens={mesa.a_caminho} sinteseDe={sinteseDe} detalhe={(c) => ETAPAS[c.linha.etapa].rotulo} />
        )}
      </div>
    </section>
  );
}

/** Lista curta: uma linha por demanda (número e nome); a etapa aparece ao parar o mouse. */
function Grupo({ titulo, itens, sinteseDe, detalhe }: { titulo: string; itens: Cartao[]; sinteseDe: Map<string, string>; detalhe: (c: Cartao) => string }) {
  const { abrirPainel } = useEstado();
  if (!itens.length) return null;
  return (
    <>
      {titulo && (
        <h3>
          {titulo} <span class="contagem">{itens.length}</span>
        </h3>
      )}
      <ul class="lista-curta">
        {itens.map((c) => {
          const { contratacao } = c.demanda;
          const nome = sinteseDe.get(contratacao.id) || contratacao.objeto;
          return (
            <li key={c.linha.id}>
              <button type="button" title={`${nome} — ${detalhe(c)}`} onClick={() => abrirPainel({ tipo: 'linha', id: contratacao.id })}>
                <strong>{contratacao.pgc}</strong>
                <span>{nome}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
