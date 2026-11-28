// Tela Início: "Com a sua área" — o que chegou e o que está a caminho na linha de produção (ESPECIFICACAO.md, 5.4).
import { useMemo } from 'preact/hooks';
import { dataBR } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { editaTudo } from '../../dominio/acesso';
import { acabouDeChegar, areasQueFaltam, ETAPAS, minhaMesa, rotuloAreas, type Cartao } from '../../dominio/linha';
import { datasDaLista } from '../../dominio/prazos';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { irPara } from '../rotas';
import { IconeFluxo } from '../icones';

const MAXIMO = 8;

export function CartaoMinhaMesa() {
  const usuario = useUsuario();
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const linhas = useEntidade('linhas');
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  const lista = useMemo(() => datasDaLista(feriados), [feriados]);
  const mesa = useMemo(() => minhaMesa(contratacoes, fichas, linhas, usuario), [contratacoes, fichas, linhas, usuario]);
  if (!usuario || (!usuario.areas.length && !editaTudo(usuario))) return null;
  const nada = !mesa.comigo.length && !mesa.aguardando.length && !mesa.a_caminho.length;

  return (
    <section class="cartao cartao-mesa">
      <h2>
        <IconeFluxo /> Com a sua área
      </h2>
      {mesa.sem_etapa > 0 && (
        <p class="alerta">
          {mesa.sem_etapa} {mesa.sem_etapa === 1 ? 'processo em andamento ainda sem etapa' : 'processos em andamento ainda sem etapa'}.
        </p>
      )}
      {nada && <p class="dica">Nada com a sua área na linha de produção.</p>}
      <Grupo
        titulo="Para fazer"
        itens={mesa.comigo}
        detalhe={(c) => (
          <>
            {ETAPAS[c.linha.etapa].rotulo}
            {!areasQueFaltam(c.linha).length && ' · pronto para concluir'}
            {acabouDeChegar(c.linha, hoje, lista) && <span class="selo-prazo chegou">chegou {dataBR(c.linha.desde).slice(0, 5)}</span>}
          </>
        )}
      />
      <Grupo titulo="Esperando outra área" itens={mesa.aguardando} detalhe={(c) => `${ETAPAS[c.linha.etapa].rotulo} · falta ${rotuloAreas(areasQueFaltam(c.linha))}`} />
      <Grupo titulo="A caminho (etapa anterior à sua)" itens={mesa.a_caminho} detalhe={(c) => ETAPAS[c.linha.etapa].rotulo} />
      <button class="link" onClick={() => irPara('linha')}>
        Abrir a linha de produção →
      </button>
    </section>
  );
}

function Grupo({ titulo, itens, detalhe }: { titulo: string; itens: Cartao[]; detalhe: (c: Cartao) => preact.ComponentChildren }) {
  const { abrirPainel } = useEstado();
  if (!itens.length) return null;
  return (
    <>
      <h3>
        {titulo} <span class="contagem">{itens.length}</span>
      </h3>
      <ul class="lista-mesa">
        {itens.slice(0, MAXIMO).map((c) => (
          <li key={c.linha.id}>
            <button onClick={() => abrirPainel({ tipo: 'linha', id: c.demanda.contratacao.id })}>
              <strong>{c.demanda.contratacao.pgc}</strong>
              <span class="objeto">{c.demanda.contratacao.objeto}</span>
              <small>{detalhe(c)}</small>
            </button>
          </li>
        ))}
      </ul>
      {itens.length > MAXIMO && <p class="dica">e mais {itens.length - MAXIMO}.</p>}
    </>
  );
}
