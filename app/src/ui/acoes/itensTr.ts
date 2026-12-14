// Ações da tela DAPC > Itens do TR (F20): tudo é pedido ao servidor (ação "itens_tr"), que confere quem pede e grava.
// Sem espera (F09): a mudança aparece neste aparelho na hora; se o servidor recusar, volta ao que era.
import { montarDocx, TIPO_DOCX } from '../../dominio/docx';
import { quemPreenche, tabelaDoTr, type CatalogoTr, type DadosItemTr } from '../../dominio/itensTr';
import type { Contratacao, Ficha, ItemTr, ListaTr, Registro } from '../../dominio/tipos';
import { substituirLocais } from '../../dados/repositorio';
import { chamarComSessao } from '../../sync/motor';
import { bloquearVerComo, pedirAoServidor } from './servidor';

const pedir = <T extends object = object>(op: string, contratacao: string, dados: object = {}) => pedirAoServidor<T>('itens_tr', { op, contratacao, ...dados });

type Troca = { entidade: 'listas_tr' | 'itens_tr'; id: string; antes: Registro | undefined; depois: Registro | null };

async function naHora<T>(troca: Troca, pedido: () => Promise<T>): Promise<T> {
  bloquearVerComo();
  await substituirLocais([{ entidade: troca.entidade, id: troca.id, registro: troca.depois }]);
  try {
    return await pedido();
  } catch (e) {
    await substituirLocais([{ entidade: troca.entidade, id: troca.id, registro: troca.antes ?? null }]);
    throw e;
  }
}

/* ---------------- Link do demandante ---------------- */

/** A chave só existe nesta resposta (a planilha guarda o hash): por isso o link aparece uma vez só. */
export const gerarLink = (contratacao: string, pessoa: string) => pedir<{ chave: string; lista: ListaTr }>('gerar_link', contratacao, { pessoa });
export const renovarLink = (contratacao: string) => pedir<{ lista: ListaTr }>('renovar_link', contratacao);
export const cancelarLink = (l: ListaTr) =>
  naHora({ entidade: 'listas_tr', id: l.id, antes: l, depois: { ...l, link_hash: '', link_validade: '' } as Registro }, () => pedir('cancelar_link', l.id));

/* ---------------- Itens ---------------- */

export async function consultarCatalogo(tipo: string, codigo: string): Promise<CatalogoTr> {
  return (await chamarComSessao<{ catalogo: CatalogoTr }>('itens_tr', { op: 'catalogo', tipo, codigo })).catalogo;
}

export function salvarItem(contratacao: string, usuario: string, antes: ItemTr | undefined, ordem: number, d: DadosItemTr, c: CatalogoTr) {
  const agora = new Date().toISOString();
  const depois: ItemTr = {
    contratacao, ordem, situacao: 'ativo', criado_por: usuario, criado_em: agora, ...antes, ...d,
    descricao_oficial: c.descricao, ncm: c.ncm, margem: c.margem, catalogo: c.situacao, correcao: '', observacao: '', alterado_por: usuario, atualizado_em: agora,
  };
  return naHora({ entidade: 'itens_tr', id: d.id, antes, depois: depois as Registro }, () => pedir('salvar_item', contratacao, { item: d }));
}

export const retirarItem = (i: ItemTr) =>
  naHora({ entidade: 'itens_tr', id: i.id, antes: i, depois: { ...i, situacao: 'retirado' } as Registro }, () => pedir('retirar_item', i.contratacao, { item: i.id }));

/** posicao: lugar dentro do grupo (0 = primeiro). ordem: a provisória, entre os novos vizinhos. */
export const moverItem = (i: ItemTr, posicao: number, ordem: number) =>
  naHora({ entidade: 'itens_tr', id: i.id, antes: i, depois: { ...i, ordem } as Registro }, () => pedir('mover_item', i.contratacao, { item: i.id, posicao }));

/** Marca o item para o demandante corrigir; observação vazia tira a marca. */
export const pedirCorrecao = (i: ItemTr, observacao: string) =>
  naHora({ entidade: 'itens_tr', id: i.id, antes: i, depois: { ...i, correcao: observacao ? 'pedida' : '', observacao } as Registro }, () => pedir('pedir_correcao', i.contratacao, { item: i.id, observacao }));

/* ---------------- Situação da lista ---------------- */

export const devolverLista = (l: ListaTr, observacao: string) =>
  naHora({ entidade: 'listas_tr', id: l.id, antes: l, depois: { ...l, situacao: 'devolvida', observacao } as Registro }, () => pedir('devolver', l.id, { observacao }));

export const validarLista = (l: ListaTr, usuario: string) =>
  naHora(
    { entidade: 'listas_tr', id: l.id, antes: l, depois: { ...l, situacao: 'validada', observacao: '', validada_por: usuario, validada_em: new Date().toISOString() } as Registro },
    () => pedir('validar', l.id),
  );

export const reabrirLista = (l: ListaTr) =>
  naHora({ entidade: 'listas_tr', id: l.id, antes: l, depois: { ...l, situacao: 'enviada', validada_por: '', validada_em: '' } as Registro }, () => pedir('reabrir', l.id));

/* ---------------- Documento ---------------- */

const diaHora = (iso: string) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

/** Baixa o Word com a tabela (montado neste aparelho; nada é gravado). itens: já em ordem. */
export function baixarWord(c: Contratacao, f: Ficha | undefined, l: ListaTr, itens: ItemTr[]): void {
  const processo = f?.processo_contratacao || f?.processo_origem || '';
  const bytes = montarDocx({
    titulo: 'ITENS DO TERMO DE REFERÊNCIA',
    identificacao: [`Demanda: PGC ${c.pgc}`, `Objeto: ${c.objeto}`, ...(processo ? [`Processo: ${processo}`] : [])],
    tabela: tabelaDoTr(itens),
    rodape: [`${l.enviada_por ? `Preenchido por ${quemPreenche(l.enviada_por)} em ${diaHora(l.enviada_em)}. ` : ''}Validado por ${l.validada_por} em ${diaHora(l.validada_em)}. Sistema CCA.`],
  });
  const url = URL.createObjectURL(new Blob([bytes], { type: TIPO_DOCX }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Itens do TR - PGC ${c.pgc.replace(/\//g, '-')}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
