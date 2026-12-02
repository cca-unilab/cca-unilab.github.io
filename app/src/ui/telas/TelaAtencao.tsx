// Tela Pontos de atenção (ESPECIFICACAO.md, 5.8, "Tela Pontos de atenção"): alertas por tipo, abrindo na área da pessoa.
// Só lê: tocar abre o painel da tela de origem (Prazos, Linha de produção ou Demandas).
import { useMemo, useState } from 'preact/hooks';
import { normalizar } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { editaTudo } from '../../dominio/acesso';
import { datasDaLista, LIMITE_PROCESSOS } from '../../dominio/prazos';
import { contarDaMinhaArea, ehDaMinhaArea, montarPontosAtencao, SECOES_ATENCAO, type Alerta, type TipoAlerta } from '../../dominio/atencao';
import { rotuloAreas } from '../../dominio/linha';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { IconeAlerta } from '../icones';

/** Todos os alertas (todos os anos), recalculados quando os registros mudam. Usado pela tela e pelo menu. */
export function usePontosAtencao() {
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const linhas = useEntidade('linhas');
  const prazos = useEntidade('prazos');
  const historico = useEntidade('linha_historico');
  const feriados = useEntidade('feriados');
  const hoje = hojeISO(useAgora());
  return useMemo(
    () => montarPontosAtencao(contratacoes, fichas, linhas, prazos, historico, hoje, datasDaLista(feriados)),
    [contratacoes, fichas, linhas, prazos, historico, hoje, feriados],
  );
}

/** O número ao lado de "Pontos de atenção" no menu: os alertas da área da pessoa. */
export function useContagemAtencao(): number {
  const usuario = useUsuario();
  const todos = usePontosAtencao();
  return useMemo(() => contarDaMinhaArea(todos, usuario), [todos, usuario]);
}

export function TelaAtencao() {
  const { abrirPainel, painel } = useEstado();
  const usuario = useUsuario();
  const todos = usePontosAtencao();
  const coordena = editaTudo(usuario);
  const [verTodos, setVerTodos] = useState(false);
  const [busca, setBusca] = useState('');
  const [titular, setTitular] = useState('');
  const [fechadas, setFechadas] = useState<Partial<Record<TipoAlerta, boolean>>>({});

  const soMinha = !coordena && !verTodos;
  const termo = normalizar(busca);
  const visivel = (a: Alerta) => {
    if (soMinha && !ehDaMinhaArea(a, usuario)) return false;
    const demandas = a.demanda ? [a.demanda] : (a.limite?.demandas ?? []);
    if (titular && !(a.limite ? a.limite.servidor === titular : demandas.some((d) => d.ficha.integrante_titular === titular))) return false;
    if (!termo) return true;
    const texto = [a.motivo, ...demandas.flatMap((d) => [d.contratacao.pgc, d.contratacao.objeto, d.ficha.ud, d.ficha.processo_contratacao, d.ficha.integrante_titular])];
    return normalizar(texto.join(' ')).includes(termo);
  };

  const titulares = [...new Set(SECOES_ATENCAO.flatMap((s) => todos[s.id]).flatMap((a) => (a.limite ? [a.limite.servidor] : [a.demanda?.ficha.integrante_titular ?? ''])).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const secoes = SECOES_ATENCAO.map((s) => ({ ...s, itens: todos[s.id].filter(visivel) }));
  const total = secoes.reduce((n, s) => n + s.itens.length, 0);
  const daArea = contarDaMinhaArea(todos, usuario);
  const abrir = (a: Alerta, id: string) => abrirPainel({ tipo: a.destino, id });

  return (
    <>
      <header class="cabecalho cabecalho-acoes">
        <div>
          <h1>Pontos de atenção</h1>
          <span class="sub">
            {total === 0 ? 'Nada pedindo atenção' : `${total} ${total === 1 ? 'ponto' : 'pontos'} de atenção`}
            {soMinha ? ' na sua área' : coordena ? '' : ' em todas as áreas'}
          </span>
        </div>
        {!coordena && (
          <button class="botao" onClick={() => setVerTodos(!verTodos)}>
            {verTodos ? `Só a minha área (${daArea})` : 'Ver todos'}
          </button>
        )}
      </header>
      <div class="conteudo">
        <div class="filtros">
          <input class="campo busca" type="search" placeholder="Buscar por número, objeto, UD ou processo" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
          <select class="campo" aria-label="Titular" value={titular} onChange={(e) => setTitular(e.currentTarget.value)}>
            <option value="">Todos os titulares</option>
            {titulares.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>

        {total === 0 && !termo && !titular ? (
          <div class="vazio grande">
            <IconeAlerta />
            <strong>Nada pedindo atenção{soMinha ? ' na sua área' : ''}</strong>
            {soMinha ? 'Toque em "Ver todos" para ver os das outras áreas.' : 'Prazos em dia, fichas completas e nada parado.'}
          </div>
        ) : (
          <div class="tabela-plano demandas">
            {secoes.map((s) => {
              const aberta = s.itens.length > 0 && !fechadas[s.id];
              return (
                <section key={s.id} class={`secao-demandas sa-${s.id}`} data-aberta={aberta} data-vazia={s.itens.length === 0}>
                  <button class="secao-topo" aria-expanded={aberta} disabled={s.itens.length === 0} onClick={() => setFechadas({ ...fechadas, [s.id]: aberta })}>
                    <span class="seta" aria-hidden="true">
                      {aberta ? '▾' : '▸'}
                    </span>
                    {s.titulo}
                    <span class="contagem">{s.itens.length}</span>
                  </button>
                  {aberta && s.id === 'limite' && <p class="dica nota-atencao">Portaria 811, art. 10: no máximo {LIMITE_PROCESSOS} processos de planejamento ao mesmo tempo por servidor. A distribuição é do gestor da CCA.</p>}
                  {aberta && s.itens.map((a) => (a.limite ? <LinhaLimite key={a.id} a={a} aoAbrir={(id) => abrir(a, id)} /> : <LinhaAlerta key={a.id} a={a} mostrarArea={!soMinha} atual={painel?.tipo === a.destino && painel.id === a.demanda!.contratacao.id} aoAbrir={() => abrir(a, a.demanda!.contratacao.id)} />))}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

const rotuloDoAlerta = (a: Alerta) => (a.areas.length ? rotuloAreas(a.areas) : 'Coordenação');

function LinhaAlerta({ a, mostrarArea, atual, aoAbrir }: { a: Alerta; mostrarArea: boolean; atual: boolean; aoAbrir: () => void }) {
  const { contratacao: c, ficha: f } = a.demanda!;
  return (
    <div
      class="linha-demanda linha-atencao"
      role="button"
      tabIndex={0}
      aria-current={atual}
      onClick={aoAbrir}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        aoAbrir();
      }}
    >
      <span class="pgc">{c.pgc}</span>
      <span class="objeto">
        <strong>{c.objeto}</strong>
        <small>{f.integrante_titular || 'sem titular'} · {f.status}</small>
      </span>
      <span class="motivo-atencao">
        {a.motivo}
        {mostrarArea && <small>{rotuloDoAlerta(a)}</small>}
      </span>
    </div>
  );
}

function LinhaLimite({ a, aoAbrir }: { a: Alerta; aoAbrir: (id: string) => void }) {
  const l = a.limite!;
  return (
    <div class="linha-demanda linha-atencao linha-limite">
      <span class="pgc">{l.pgcs.length}</span>
      <span class="objeto">
        <strong>{l.servidor}</strong>
        <small>processos em planejamento (Status 1), somando todos os anos</small>
      </span>
      <span class="motivo-atencao lista-pgcs">
        {l.demandas.map((d) => (
          <button key={d.contratacao.id} class="chip-pgc" title={d.contratacao.objeto} onClick={() => aoAbrir(d.contratacao.id)}>
            {d.contratacao.pgc}
          </button>
        ))}
      </span>
    </div>
  );
}
