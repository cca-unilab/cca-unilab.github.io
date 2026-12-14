// F20: a lista de itens do Termo de Referência, por grupo, com totais, alertas e edição. Usada pela DAPC e pelo demandante.
// Quem chama grava (e mostra a mudança na hora); se a gravação falhar, o item digitado continua aqui, marcado, para tentar de novo.
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { alertasDaLista, alertasDoItem, nomeDoCodigo, ordenarItens, porGrupo, quantidadeBR, totalDoItem, totalDosItens, valorBR, type CatalogoTr, type DadosItemTr } from '../../dominio/itensTr';
import type { ItemTrBase } from '../../dominio/tipos';
import { useEstado } from '../estado';
import { IconeMais } from '../icones';
import { FormItemTr } from './FormItemTr';

interface Props<T extends ItemTrBase> {
  /** Já em ordem (ordenarItens). */
  itens: T[];
  editavel: boolean;
  consultar: (tipo: string, codigo: string) => Promise<CatalogoTr>;
  salvar: (d: DadosItemTr, c: CatalogoTr, ordem: number) => Promise<unknown>;
  retirar: (i: T) => Promise<unknown>;
  mover: (i: T, posicao: number, ordem: number) => Promise<unknown>;
  /** Conteúdo a mais em cada item (DAPC: pedir correção, quem alterou). */
  extra?: (i: T) => ComponentChildren;
  /** Há item digitado que ainda não foi gravado? (para não enviar a lista antes) */
  aoMudarPendencia?: (pendente: boolean) => void;
  vazia: string;
}

interface Falha {
  dados: DadosItemTr;
  catalogo: CatalogoTr;
  ordem: number;
  erro: string;
}

/** Aqui a gravação não se repete sozinha (há o "Tentar de novo"): tira essa frase, que vem dos avisos da sincronização. */
const motivo = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(' O app tentará de novo sozinho em instantes.', '');

const paraItem = (f: Falha): ItemTrBase => ({
  ...f.dados, ordem: f.ordem, descricao_oficial: f.catalogo.descricao, ncm: f.catalogo.ncm, margem: f.catalogo.margem, catalogo: f.catalogo.situacao, correcao: '', observacao: '',
});

export function EditorItensTr<T extends ItemTrBase>({ itens, editavel, consultar, salvar, retirar, mover, extra, aoMudarPendencia, vazia }: Props<T>) {
  const { perguntar } = useEstado();
  /** '' = novo item; id = alterando; null = formulário fechado. */
  const [aberto, setAberto] = useState<string | null>(null);
  const [rodada, setRodada] = useState(0);
  const [falhas, setFalhas] = useState<Record<string, Falha>>({});
  const [erro, setErro] = useState('');

  const gravados = new Map(itens.map((i) => [i.id, i]));
  const mostrados = ordenarItens([...itens.filter((i) => !falhas[i.id]), ...Object.values(falhas).map(paraItem)]);
  const ultimo = itens.reduce<T | null>((m, i) => (!m || i.ordem > m.ordem ? i : m), null);
  const alertas = alertasDaLista(mostrados);

  function mudarFalhas(id: string, falha: Falha | null) {
    setFalhas((antes) => {
      const { [id]: _sai, ...resto } = antes;
      const novas = falha ? { ...resto, [id]: falha } : resto;
      aoMudarPendencia?.(Object.keys(novas).length > 0);
      return novas;
    });
  }

  async function gravar(dados: DadosItemTr, catalogo: CatalogoTr) {
    const novo = !gravados.has(dados.id);
    const ordem = gravados.get(dados.id)?.ordem ?? falhas[dados.id]?.ordem ?? mostrados.reduce((m, i) => Math.max(m, Math.floor(i.ordem)), 0) + 1;
    mudarFalhas(dados.id, null);
    setErro('');
    // Item novo: o formulário volta limpo, para o próximo
    setAberto(novo && aberto === '' ? '' : null);
    setRodada((r) => r + 1);
    try {
      await salvar(dados, catalogo, ordem);
    } catch (e) {
      mudarFalhas(dados.id, { dados, catalogo, ordem, erro: motivo(e) });
    }
  }

  const tentar = (pedido: Promise<unknown>) => {
    setErro('');
    pedido.catch((e: unknown) => setErro(motivo(e)));
  };

  async function excluir(i: ItemTrBase, n: number) {
    const ok = await perguntar(`Excluir o item ${n}?`, [{ valor: 'sim', rotulo: 'Excluir', estilo: 'perigo' }], i.descricao.slice(0, 160));
    if (!ok) return;
    mudarFalhas(i.id, null);
    const g = gravados.get(i.id);
    if (g) tentar(retirar(g));
  }

  /** Sobe ou desce dentro do grupo: a ordem provisória fica entre a dos novos vizinhos (o servidor faz a mesma conta). */
  function trocarLugar(i: T, passo: -1 | 1) {
    const doGrupo = itens.filter((x) => x.grupo === i.grupo);
    const posicao = doGrupo.indexOf(i) + passo;
    const outros = doGrupo.filter((x) => x !== i);
    const antes = outros[posicao - 1];
    const depois = outros[posicao];
    tentar(mover(i, posicao, antes && depois ? (antes.ordem + depois.ordem) / 2 : depois ? depois.ordem - 1 : antes.ordem + 1));
  }

  const formulario = (inicial: DadosItemTr | null) => (
    <FormItemTr
      key={`${inicial?.id ?? 'novo'}-${rodada}`}
      inicial={inicial}
      sugestao={{ tipo: ultimo?.tipo ?? 'material', grupo: ultimo?.grupo ?? '' }}
      consultar={consultar}
      aoSalvar={(d, c) => void gravar(d, c)}
      aoCancelar={() => setAberto(null)}
    />
  );

  return (
    <div class="itr-lista">
      {alertas.map((a) => (
        <p key={a.texto} class={`itr-alerta ${a.nivel}`}>
          {a.texto}
        </p>
      ))}
      {!mostrados.length && aberto === null && <p class="dica">{vazia}</p>}
      {porGrupo(mostrados).map((g) => (
        <section key={g.grupo || 'sem'} class="itr-secao">
          {(g.grupo || mostrados.some((i) => i.grupo)) && (
            <h3>
              {g.grupo ? `Grupo ${g.grupo}` : 'Itens sem grupo'}
              <span>R$ {valorBR(totalDosItens(g.itens.map((x) => x.item)))}</span>
            </h3>
          )}
          {g.itens.map(({ n, item }, pos) => {
            const gravado = gravados.get(item.id);
            const falha = falhas[item.id];
            if (editavel && aberto === item.id) return <div key={item.id}>{formulario(item)}</div>;
            return (
              <article key={item.id} class="itr-item" data-correcao={item.correcao} data-falha={!!falha}>
                <span class="itr-num">{n}</span>
                <div class="itr-texto">
                  <p class="itr-descricao">{item.descricao}</p>
                  <small>
                    {nomeDoCodigo(item.tipo)} {item.codigo} · {item.unidade}
                  </small>
                  {item.descricao_oficial && item.descricao_oficial !== item.descricao && (
                    <details class="itr-oficial">
                      <summary>Texto oficial do catálogo</summary>
                      <p>{item.descricao_oficial}</p>
                    </details>
                  )}
                  {alertasDoItem(item).map((a) => (
                    <span key={a.texto} class={`itr-selo ${a.nivel}`}>
                      {a.texto}
                    </span>
                  ))}
                  {item.correcao && (
                    <p class={`itr-correcao ${item.correcao}`}>
                      <strong>{item.correcao === 'pedida' ? 'Corrigir: ' : 'Corrigido pelo demandante. Pedido: '}</strong>
                      {item.observacao}
                    </p>
                  )}
                  {falha && (
                    <p class="erros" role="alert">
                      Não gravado: {falha.erro}{' '}
                      <button type="button" class="link-inline" onClick={() => void gravar(falha.dados, falha.catalogo)}>
                        Tentar de novo
                      </button>
                    </p>
                  )}
                  {gravado && extra?.(gravado)}
                </div>
                <div class="itr-valores">
                  <span>
                    {quantidadeBR(item.quantidade)} × {item.valor_unitario ? valorBR(item.valor_unitario) : '—'}
                  </span>
                  <strong>R$ {valorBR(totalDoItem(item))}</strong>
                </div>
                {editavel && (
                  <div class="itr-acoes">
                    <button type="button" class="link-inline" onClick={() => setAberto(item.id)}>
                      Alterar
                    </button>
                    {gravado && !falha && g.itens.length > 1 && (
                      <>
                        <button type="button" class="link-inline" disabled={pos === 0} aria-label={`Subir o item ${n}`} onClick={() => trocarLugar(gravado, -1)}>
                          ↑
                        </button>
                        <button type="button" class="link-inline" disabled={pos === g.itens.length - 1} aria-label={`Descer o item ${n}`} onClick={() => trocarLugar(gravado, 1)}>
                          ↓
                        </button>
                      </>
                    )}
                    <button type="button" class="link-inline" onClick={() => void excluir(item, n)}>
                      Excluir
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      ))}
      {mostrados.length > 0 && (
        <p class="itr-total">
          {mostrados.length} {mostrados.length === 1 ? 'item' : 'itens'} · Valor total <strong>R$ {valorBR(totalDosItens(mostrados))}</strong>
        </p>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {editavel && aberto === '' && formulario(null)}
      {editavel && aberto === null && (
        <button type="button" class="botao itr-incluir" onClick={() => setAberto('')}>
          <IconeMais />
          Incluir item
        </button>
      )}
    </div>
  );
}
