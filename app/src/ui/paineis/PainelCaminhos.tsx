// Painéis da tela Cadastros para a Linha de produção (11/12/2026): um documento ou marco (PainelItemLinha) e um caminho
// (PainelCaminhoLinha). Todos veem; só a Coordenação altera. O servidor confere tudo (backend/linha_nucleo.js).
import { useEffect, useMemo, useState } from 'preact/hooks';
import { editaTudo, type Area } from '../../dominio/acesso';
import {
  AREAS_LINHA, CAMINHOS, COLUNAS, ETAPAS, ITENS, NIVEIS, PISTAS_LINHA, rotuloAreas, type EntradaCaminho, type NivelItem,
} from '../../dominio/linha';
import { ROTULO_PISTA } from '../../dominio/pistas';
import { useEntidade } from '../../dados/ganchos';
import { salvarCaminhoLinha, salvarItemLinha } from '../acoes/cadastros';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { usePedido } from './usePedido';

/** Etapas por onde todo caminho passa (regra fixa, conferida no servidor). */
const ETAPAS_FIXAS = [1, 2, 8];

/** Os caminhos (ativos) que usam o item. */
export function caminhosDoItem(chave: string): string[] {
  return Object.entries(CAMINHOS)
    .filter(([k, c]) => k !== 'a_definir' && c.ativo && c.etapas.some((e) => c.itens[e].some((x) => x.chave === chave)))
    .map(([, c]) => c.rotulo);
}

function alternar<T>(lista: T[], valor: T): T[] {
  return lista.includes(valor) ? lista.filter((x) => x !== valor) : [...lista, valor];
}

/* ---------------- Documento ou marco ---------------- */

export function PainelItemLinha({ id }: { id: string }) {
  const { fecharPainel } = useEstado();
  const coord = editaTudo(useUsuario());
  useEntidade('cadastros'); // redesenha quando o catálogo muda
  const chave = id.replace(/^item:/, '');
  const salvo = id ? ITENS[chave] : undefined;
  const { erro, ocupado, executar } = usePedido();
  const [nome, setNome] = useState('');
  const [areas, setAreas] = useState<Area[]>([]);
  const [tambem, setTambem] = useState<Area[]>([]);
  const [pistas, setPistas] = useState<string[]>([]);
  const [quando, setQuando] = useState<'' | 'antes' | 'depois'>('');
  const [sozinho, setSozinho] = useState(false);
  const [ativo, setAtivo] = useState(true);
  useEffect(() => {
    setNome(salvo?.rotulo ?? '');
    setAreas(salvo?.areas ?? []);
    setTambem(salvo?.tambem ?? []);
    setPistas(salvo?.pistas ?? []);
    setQuando(salvo?.quando ?? '');
    setSozinho(salvo ? !salvo.duvida : false);
    setAtivo(salvo?.ativo ?? true);
  }, [id, salvo?.rotulo, salvo?.ativo]);
  if (id && !salvo) return <p class="dica">Item não encontrado.</p>;
  const usado = chave ? caminhosDoItem(chave) : [];
  const travado = !coord || ocupado;

  async function salvar(e: Event) {
    e.preventDefault();
    const ok = await executar(
      () => salvarItemLinha({ ...(id ? { id } : {}), nome, areas, tambem, pistas, quando: pistas.length ? quando : '', duvida: !sozinho, situacao: ativo ? 'ativo' : 'inativo' }),
      `${nome.trim()}: salvo`,
    );
    if (ok) fecharPainel();
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      {salvo?.sistema && <p class="dica">Item do sistema: outras telas (DAPC, Relatórios, CheckList, Prazos, SEI) usam este item. Ele pode mudar de nome e de etapa, mas não pode ser desativado.</p>}
      <label class="rotulo">
        Nome
        <input class="campo" maxLength={120} value={nome} disabled={travado} onInput={(e) => setNome(e.currentTarget.value)} required />
      </label>
      <div class="rotulo">
        Área responsável
        <div class="chips">
          {AREAS_LINHA.map((a) => (
            <button key={a} type="button" class="chip" aria-pressed={areas.includes(a)} disabled={travado} onClick={() => setAreas(alternar(areas, a))}>
              {a}
            </button>
          ))}
        </div>
      </div>
      <div class="rotulo">
        Também podem marcar <small>(opcional)</small>
        <div class="chips">
          {AREAS_LINHA.filter((a) => !areas.includes(a)).map((a) => (
            <button key={a} type="button" class="chip" aria-pressed={tambem.includes(a)} disabled={travado} onClick={() => setTambem(alternar(tambem, a))}>
              {a}
            </button>
          ))}
        </div>
      </div>
      <div class="rotulo">
        Documentos do SEI que o reconhecem <small>(opcional)</small>
        <div class="chips">
          {PISTAS_LINHA.map((p) => (
            <button key={p} type="button" class="chip" aria-pressed={pistas.includes(p)} disabled={travado} onClick={() => setPistas(alternar(pistas, p))}>
              {ROTULO_PISTA[p] ?? p}
            </button>
          ))}
        </div>
        <small>Sem nenhum, o item é marcado só à mão (como “Modalidade definida” e “Sessão realizada”).</small>
      </div>
      {pistas.length > 0 && (
        <>
          <label class="rotulo">
            Quais documentos valem
            <select class="campo" value={quando} disabled={travado} onChange={(e) => setQuando(e.currentTarget.value as '' | 'antes' | 'depois')}>
              <option value="">Em qualquer momento</option>
              <option value="antes">Só os de antes do parecer jurídico</option>
              <option value="depois">Só os de depois do parecer jurídico</option>
            </select>
          </label>
          <label class="interruptor">
            <span>
              Preencher sozinho ao conferir no SEI <small> — desligado, o sistema só sugere e uma pessoa confirma</small>
            </span>
            <input type="checkbox" checked={sozinho} disabled={travado} onChange={(e) => setSozinho(e.currentTarget.checked)} />
          </label>
        </>
      )}
      {id && (
        <label class="interruptor">
          <span>
            Ativo <small> — {salvo?.sistema ? 'item do sistema: fica sempre ativo' : 'desativado, sai das listas; as marcações já feitas ficam guardadas'}</small>
          </span>
          <input type="checkbox" checked={ativo} disabled={travado || !!salvo?.sistema} onChange={(e) => setAtivo(e.currentTarget.checked)} />
        </label>
      )}
      <p class="dica">{usado.length ? `Usado em: ${usado.join('; ')}.` : 'Ainda não está em nenhum caminho. Inclua-o na aba Caminhos.'}</p>
      {erro && <p class="erros" role="alert">{erro}</p>}
      <div class="acoes-form">
        <button type="button" class="botao" onClick={fecharPainel}>
          {coord ? 'Cancelar' : 'Fechar'}
        </button>
        {coord && (
          <button type="submit" class="botao primario" disabled={ocupado || nome.trim().length < 2 || !areas.length}>
            {ocupado ? 'Salvando…' : 'Salvar'}
          </button>
        )}
      </div>
    </form>
  );
}

/* ---------------- Caminho ---------------- */

type Etapas = Record<number, EntradaCaminho[]>;

const copiaDasEtapas = (chave: string): Etapas => {
  const c = CAMINHOS[chave];
  return c ? Object.fromEntries(c.etapas.map((e) => [e, c.itens[e].map((x) => ({ ...x }))])) : {};
};

/** Etapas de um caminho novo: só o mínimo (Abertura, Planejamento e Formalização), como no padrão. */
const etapasMinimas = (): Etapas => {
  const base = copiaDasEtapas('licitacao');
  return { 1: base[1], 2: base[2], 8: [{ chave: 'fecho', nivel: 'essencial', rotulo: 'Contrato assinado' }] };
};

export function PainelCaminhoLinha({ id, copia }: { id: string; copia?: string }) {
  const { fecharPainel, abrirPainel, perguntar } = useEstado();
  const coord = editaTudo(useUsuario());
  useEntidade('cadastros');
  const linhas = useEntidade('linhas');
  const modalidades = useEntidade('cadastros').filter((c) => c.tipo === 'modalidade');
  const chave = id.replace(/^caminho:/, '');
  const salvo = id ? CAMINHOS[chave] : undefined;
  const origem = copia ? CAMINHOS[copia] : undefined;
  const { erro, ocupado, executar } = usePedido();
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [etapas, setEtapas] = useState<Etapas>({});
  const [ativo, setAtivo] = useState(true);
  /** Etapas abertas no painel: começam todas recolhidas, só com o interruptor à vista (pedido de 11/12/2026). */
  const [abertas, setAbertas] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    setNome(salvo?.rotulo ?? (origem ? `${origem.rotulo} (cópia)` : ''));
    setDescricao(salvo?.descricao ?? origem?.descricao ?? '');
    setEtapas(id ? copiaDasEtapas(chave) : copia ? copiaDasEtapas(copia) : etapasMinimas());
    setAtivo(salvo?.ativo ?? true);
  }, [id, copia, salvo?.rotulo, salvo?.ativo]);
  useEffect(() => setAbertas(new Set()), [id, copia]);
  const usados = useMemo(() => new Set(Object.values(etapas).flat().map((x) => x.chave)), [etapas]);
  if (id && !salvo) return <p class="dica">Caminho não encontrado.</p>;
  if (chave === 'a_definir') return <p class="dica">O caminho “A definir” vale só até a modalidade ser definida e não se altera.</p>;
  const travado = !coord || ocupado;
  const emAndamento = id ? linhas.filter((l) => l.caminho === chave && l.etapa !== 9) : [];
  const usadoPor = id ? modalidades.filter((m) => m.caminhos.includes(chave)).map((m) => m.nome) : [];
  const disponiveis = Object.entries(ITENS)
    .filter(([k, d]) => d.ativo && !usados.has(k))
    .sort((a, b) => a[1].rotulo.localeCompare(b[1].rotulo, 'pt-BR'));

  const mudarEtapa = (e: number, lista: EntradaCaminho[]) => setEtapas({ ...etapas, [e]: lista });
  const ligarEtapa = (e: number, ligar: boolean) => {
    const r = { ...etapas };
    if (ligar) r[e] = [];
    else delete r[e];
    setEtapas(r);
    abrirEtapa(e, ligar);
  };
  const abrirEtapa = (e: number, abrir: boolean) => {
    const n = new Set(abertas);
    if (abrir) n.add(e);
    else n.delete(e);
    setAbertas(n);
  };
  const mover = (e: number, i: number, d: -1 | 1) => {
    const lista = [...etapas[e]];
    [lista[i], lista[i + d]] = [lista[i + d], lista[i]];
    mudarEtapa(e, lista);
  };

  async function salvar(ev: Event) {
    ev.preventDefault();
    const saem = emAndamento.filter((l) => !(l.etapa in etapas));
    if (saem.length) {
      const ok = await perguntar(
        `${saem.length} ${saem.length === 1 ? 'processo está' : 'processos estão'} numa etapa que sai deste caminho`,
        [{ valor: 'sim', rotulo: 'Salvar mesmo assim', estilo: 'primario' }],
        'Ao salvar, cada um vai para a etapa seguinte do caminho. As marcações já feitas ficam guardadas.',
      );
      if (!ok) return;
    }
    const ok = await executar(
      () => salvarCaminhoLinha({ ...(id ? { id } : {}), nome, descricao, etapas, situacao: ativo ? 'ativo' : 'inativo' }),
      (r) => ({ texto: `${nome.trim()}: salvo${r.movidos ? ` · ${r.movidos} ${r.movidos === 1 ? 'processo mudou' : 'processos mudaram'} de etapa` : ''}` }),
    );
    if (ok) fecharPainel();
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Nome
        <input class="campo" maxLength={80} value={nome} disabled={travado} onInput={(e) => setNome(e.currentTarget.value)} required />
      </label>
      <label class="rotulo">
        Descrição <small>(opcional)</small>
        <input class="campo" maxLength={160} value={descricao} disabled={travado} onInput={(e) => setDescricao(e.currentTarget.value)} />
      </label>
      {id && (
        <p class="dica">
          {emAndamento.length ? `${emAndamento.length} ${emAndamento.length === 1 ? 'processo segue' : 'processos seguem'} este caminho: a mudança vale na hora para ${emAndamento.length === 1 ? 'ele' : 'eles'}.` : 'Nenhum processo em andamento neste caminho.'}
          {usadoPor.length ? ` Modalidades: ${usadoPor.join('; ')}.` : ''}
        </p>
      )}
      <p class="dica">
        Essencial: não aceita “não se aplica”. Obrigatório: feito ou “não se aplica”, com motivo. Opcional: não faz falta para concluir. A etapa só conclui com ao menos um item feito.
      </p>
      {COLUNAS.map((e) => {
        const ligada = e in etapas;
        const fixa = ETAPAS_FIXAS.includes(e);
        const aberta = abertas.has(e);
        return (
          <section key={e} class={`etapa-caminho${ligada ? '' : ' desligada'}`} aria-label={ETAPAS[e].rotulo}>
            <div class="cabeca-etapa">
              <button type="button" class="abrir-etapa" aria-expanded={ligada && aberta} disabled={!ligada} onClick={() => abrirEtapa(e, !aberta)}>
                <span class="seta" aria-hidden="true">{ligada ? (aberta ? '▾' : '▸') : ''}</span>
                <span>
                  {e} · {ETAPAS[e].rotulo}
                  <small> {ligada ? `· ${etapas[e].length} ${etapas[e].length === 1 ? 'item' : 'itens'}` : '· não passa por ela'}</small>
                </span>
              </button>
              <label class="interruptor" title={fixa ? 'Todo caminho passa por ela' : undefined}>
                <input type="checkbox" aria-label={`${ETAPAS[e].rotulo} neste caminho`} checked={ligada} disabled={travado || fixa} onChange={(ev) => ligarEtapa(e, ev.currentTarget.checked)} />
              </label>
            </div>
            {ligada && aberta && (
              <>
                <ul class="itens-caminho">
                  {etapas[e].map((x, i) => {
                    const d = ITENS[x.chave];
                    return (
                      <li key={x.chave}>
                        <span class="nome-item">
                          <strong>{x.rotulo || d?.rotulo || x.chave}</strong>
                          <small>{d ? rotuloAreas(d.areas) : 'item desconhecido'}</small>
                        </span>
                        <select class="campo" aria-label={`Nível de ${d?.rotulo ?? x.chave}`} value={x.nivel} disabled={travado} onChange={(ev) => mudarEtapa(e, etapas[e].map((y, j) => (j === i ? { ...y, nivel: ev.currentTarget.value as NivelItem } : y)))}>
                          {NIVEIS.map((n) => (
                            <option key={n.id} value={n.id}>{n.rotulo}</option>
                          ))}
                        </select>
                        {coord && (
                          <span class="botoes-item">
                            <button type="button" class="botao-icone" aria-label="Subir" disabled={travado || i === 0} onClick={() => mover(e, i, -1)}>↑</button>
                            <button type="button" class="botao-icone" aria-label="Descer" disabled={travado || i === etapas[e].length - 1} onClick={() => mover(e, i, 1)}>↓</button>
                            <button type="button" class="botao-icone" aria-label={`Tirar ${d?.rotulo ?? x.chave}`} disabled={travado} onClick={() => mudarEtapa(e, etapas[e].filter((_, j) => j !== i))}>✕</button>
                          </span>
                        )}
                        {x.chave === 'fecho' && (
                          <input class="campo" maxLength={120} placeholder="Nome do fecho neste caminho" aria-label="Nome do fecho neste caminho" value={x.rotulo ?? ''} disabled={travado} onInput={(ev) => mudarEtapa(e, etapas[e].map((y, j) => (j === i ? { ...y, rotulo: ev.currentTarget.value } : y)))} />
                        )}
                      </li>
                    );
                  })}
                </ul>
                {!etapas[e].length && <p class="dica">Inclua pelo menos um item.</p>}
                {coord && disponiveis.length > 0 && (
                  <select class="campo" aria-label={`Incluir item em ${ETAPAS[e].rotulo}`} value="" disabled={travado} onChange={(ev) => { const k = ev.currentTarget.value; if (k) mudarEtapa(e, [...etapas[e], { chave: k, nivel: 'obrigatorio' }]); }}>
                    <option value="">+ Incluir item…</option>
                    {disponiveis.map(([k, d]) => (
                      <option key={k} value={k}>{d.rotulo}</option>
                    ))}
                  </select>
                )}
              </>
            )}
          </section>
        );
      })}
      {!usados.has('tr_final') && (
        <p class="dica">Sem o “{ITENS.tr_final?.rotulo ?? 'TR final'}”, o planejamento deste caminho não tem o TR final, que os Relatórios da DAPC contam. Nos caminhos sem Ajustes finais, ele fica no Planejamento.</p>
      )}
      {id && (
        <label class="interruptor">
          <span>
            Ativo <small> — desativado, sai das escolhas; os processos que já o seguem continuam nele</small>
          </span>
          <input type="checkbox" checked={ativo} disabled={travado} onChange={(e) => setAtivo(e.currentTarget.checked)} />
        </label>
      )}
      {erro && <p class="erros" role="alert">{erro}</p>}
      <div class="acoes-form">
        <button type="button" class="botao" onClick={fecharPainel}>
          {coord ? 'Cancelar' : 'Fechar'}
        </button>
        {coord && id && (
          <button type="button" class="botao" disabled={ocupado} onClick={() => abrirPainel({ tipo: 'caminho_linha', id: '', copia: chave })}>
            Duplicar
          </button>
        )}
        {coord && (
          <button type="submit" class="botao primario" disabled={ocupado || nome.trim().length < 3}>
            {ocupado ? 'Salvando…' : 'Salvar'}
          </button>
        )}
      </div>
    </form>
  );
}
