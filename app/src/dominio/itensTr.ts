// F20 (14/12/2026): Itens do Termo de Referência — contas, alertas e a tabela do documento. Funções puras (itensTr.test.ts).
// As regras que gravam ficam no servidor (backend/itens_tr_nucleo.js); um teste garante que ordem e impedimentos são iguais.
import type { Usuario } from './acesso';
import { atua } from './linha';
import type { ItemTrBase, ListaTr, PapelEquipe, TipoItemTr } from './tipos';

/** Resposta da consulta ao Compras.gov.br (pelo servidor). */
export interface CatalogoTr {
  situacao: ItemTrBase['catalogo'];
  descricao: string;
  ncm: string;
  margem: ItemTrBase['margem'];
  unidades: string[];
}

/** O que se preenche em cada item (o resto vem do catálogo). */
export type DadosItemTr = Pick<ItemTrBase, 'id' | 'grupo' | 'tipo' | 'codigo' | 'descricao' | 'unidade' | 'quantidade' | 'valor_unitario'>;

/** Nome guardado quando o link é gerado sem dizer quem vai preencher (igual a SEM_NOME_TR, no servidor). */
export const SEM_NOME_TR = 'Demandante';
/** Para o meio de uma frase: "o demandante" ou o nome. */
export const quemPreenche = (pessoa: string) => (!pessoa || pessoa === SEM_NOME_TR ? 'o demandante' : pessoa);
/** Papéis da equipe sugeridos como quem vai preencher (só sugestão: 14/12/2026, o link não depende mais da equipe). */
export const PAPEIS_LINK_TR: readonly PapelEquipe[] = ['demandante', 'tecnico', 'requisitante'];
export const URL_CATALOGO = 'https://catalogo.compras.gov.br/cnbs-web/busca';
export const nomeDoCodigo = (tipo: TipoItemTr) => (tipo === 'servico' ? 'CATSER' : 'CATMAT');
/** Cuidam dos itens a Coordenação e a DAPC (o servidor confere: podeItensTr). */
export const podeItensTr = (u: Usuario | null) => atua(u, ['DAPC']);

/* ---------------- Contas (em centavos, para não errar na soma) ---------------- */

const centavos = (v: number) => Math.round(v * 100);
export const totalDoItem = (i: Pick<ItemTrBase, 'quantidade' | 'valor_unitario'>) => (centavos(i.valor_unitario) * i.quantidade) / 100;
export const totalDosItens = (itens: readonly Pick<ItemTrBase, 'quantidade' | 'valor_unitario'>[]) =>
  itens.reduce((s, i) => s + centavos(i.valor_unitario) * i.quantidade, 0) / 100;

const fmtValor = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtQuantidade = new Intl.NumberFormat('pt-BR');
export const valorBR = (v: number) => fmtValor.format(v);
export const quantidadeBR = (v: number) => fmtQuantidade.format(v);

/**
 * Valor digitado ("1.234,56", "1234,5", "R$ 10") → número, ou o motivo da recusa. Sem vírgula, o ponto seguido de 3 algarismos é
 * de milhar ("1.234" = mil duzentos e trinta e quatro); seguido de 1 ou 2, é decimal ("12.5").
 */
export function lerValor(texto: string): { valor: number } | { erro: string } {
  const t = texto.replace(/R\$|\s/g, '');
  if (!t) return { valor: 0 };
  if (!/^[\d.,]+$/.test(t) || (t.match(/,/g) ?? []).length > 1) return { erro: 'Valor unitário inválido. Use, por exemplo, 1.234,56.' };
  let [inteiro, decimais = ''] = t.split(',');
  if (!t.includes(',') && /^\d+\.\d+$/.test(t) && !/^\d{1,3}\.\d{3}$/.test(t)) [inteiro, decimais] = t.split('.');
  else if (inteiro.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(inteiro)) return { erro: 'Valor unitário inválido. Use, por exemplo, 1.234,56.' };
  if (decimais.includes('.')) return { erro: 'Valor unitário inválido. Use, por exemplo, 1.234,56.' };
  if (decimais.replace(/0+$/, '').length > 2) return { erro: 'O valor unitário aceita no máximo duas casas decimais. Arredonde antes de multiplicar pela quantidade.' };
  return { valor: Number(`${inteiro.replace(/\./g, '') || '0'}.${decimais || '0'}`) };
}

/** Quantidade digitada ("1.000") → número inteiro, ou o motivo da recusa. */
export function lerQuantidade(texto: string): { valor: number } | { erro: string } {
  const t = texto.replace(/\s/g, '');
  const ok = /^\d+$/.test(t) || /^\d{1,3}(\.\d{3})+$/.test(t);
  const valor = Number(t.replace(/\./g, ''));
  return ok && valor >= 1 ? { valor } : { erro: 'A quantidade é um número inteiro, a partir de 1 (o Compras.gov.br não aceita fração).' };
}

/* ---------------- Ordem, grupos e conferência ---------------- */

/** Os grupos (1, 2, 3…) e depois os itens sem grupo. Igual a ordenarItensTr, no servidor. */
export function ordenarItens<T extends Pick<ItemTrBase, 'id' | 'grupo' | 'ordem'>>(itens: readonly T[]): T[] {
  return [...itens].sort((a, b) => (Number(a.grupo) || 1e9) - (Number(b.grupo) || 1e9) || a.ordem - b.ordem || (a.id < b.id ? -1 : 1));
}

/** Itens (já em ordem) separados por grupo, com a numeração da tabela: a numeração é corrida, sem recomeçar em cada grupo. */
export function porGrupo<T extends ItemTrBase>(itens: readonly T[]): { grupo: string; itens: { n: number; item: T }[] }[] {
  const partes: { grupo: string; itens: { n: number; item: T }[] }[] = [];
  itens.forEach((item, i) => {
    const ultima = partes[partes.length - 1];
    if (ultima?.grupo === item.grupo) ultima.itens.push({ n: i + 1, item });
    else partes.push({ grupo: item.grupo, itens: [{ n: i + 1, item }] });
  });
  return partes;
}

/** O que impede enviar ou validar (igual a impedimentosTr, no servidor). itens: já em ordem. */
export function impedimentos(itens: readonly ItemTrBase[]): string[] {
  if (!itens.length) return ['A lista ainda não tem itens.'];
  const r: string[] = [];
  itens.forEach((i, n) => {
    if (i.catalogo === 'inativo') r.push(`Item ${n + 1}: o código ${i.codigo} está inativo no catálogo.`);
    if (!(i.valor_unitario > 0)) r.push(`Item ${n + 1}: falta o valor unitário.`);
  });
  for (const g of porGrupo(itens)) if (g.grupo && g.itens.length === 1) r.push(`Grupo ${g.grupo}: um grupo precisa de pelo menos 2 itens.`);
  return r;
}

export interface AlertaTr {
  nivel: 'impede' | 'atencao';
  texto: string;
}

/** Alertas de um item, para a linha dele na tabela. */
export function alertasDoItem(i: ItemTrBase): AlertaTr[] {
  const r: AlertaTr[] = [];
  if (i.catalogo === 'inativo') r.push({ nivel: 'impede', texto: 'Código inativo no catálogo' });
  if (i.catalogo === 'nao_conferido') r.push({ nivel: 'atencao', texto: 'Código ainda não conferido no catálogo' });
  if (!(i.valor_unitario > 0)) r.push({ nivel: 'impede', texto: 'Falta o valor unitário' });
  if (i.margem === 'sim') r.push({ nivel: 'atencao', texto: 'Possível margem de preferência' });
  return r;
}

/** Pontos de atenção da lista inteira (o que impede o envio está em impedimentos). itens: já em ordem. */
export function alertasDaLista(itens: readonly ItemTrBase[]): AlertaTr[] {
  const r: AlertaTr[] = [];
  for (const g of porGrupo(itens)) {
    if (!g.grupo) continue;
    const com = g.itens.filter((x) => x.item.margem === 'sim').length;
    if (com && com < g.itens.length) {
      r.push({ nivel: 'atencao', texto: `Grupo ${g.grupo}: só parte dos itens tem indicação de margem de preferência. No menor preço por grupo, a margem pode não ser aplicada (Resolução SEGES-CICS/MGI nº 6/2024): confira.` });
    }
  }
  const semInfo = itens.map((i, n) => ({ i, n: n + 1 })).filter((x) => x.i.margem === 'sem_informacao').map((x) => x.n);
  if (semInfo.length) {
    const quais = semInfo.length === itens.length ? 'Nenhum item tem' : `${semInfo.length === 1 ? 'O item' : 'Os itens'} ${semInfo.join(', ')} não ${semInfo.length === 1 ? 'tem' : 'têm'}`;
    r.push({ nivel: 'atencao', texto: `${quais} informação de margem de preferência no catálogo: confira nas resoluções vigentes.` });
  }
  return r;
}

/* ---------------- Situação da lista ---------------- */

export type SituacaoTr = 'nao_iniciada' | 'dapc' | 'demandante' | 'enviada' | 'validada';

/**
 * Onde a lista está: com o demandante (link valendo), enviada (a DAPC confere), validada, ou com a DAPC (sem link valendo: nunca
 * gerado, cancelado ou vencido). hoje = AAAA-MM-DD.
 */
export function situacaoDaListaTr(l: ListaTr | undefined, hoje: string): SituacaoTr {
  if (!l) return 'nao_iniciada';
  if (l.situacao === 'enviada' || l.situacao === 'validada') return l.situacao;
  return linkValendo(l, hoje) ? 'demandante' : 'dapc';
}

export const linkValendo = (l: Pick<ListaTr, 'link_hash' | 'link_validade'> | undefined, hoje: string) => !!l?.link_hash && l.link_validade >= hoje;

/* ---------------- Tabela do documento (Word e "Copiar tabela") ---------------- */

export interface CelulaTr {
  texto: string;
  alinhar?: 'centro' | 'direita';
  forte?: boolean;
  /** Quantas colunas ocupa. */
  colunas?: number;
}
export interface LinhaTr {
  celulas: CelulaTr[];
  tipo: 'cabecalho' | 'item' | 'total';
}
export interface TabelaTr {
  /** Largura de cada coluna, em % (soma 100). */
  larguras: number[];
  linhas: LinhaTr[];
}

/** A tabela para colar no TR. Com grupos: coluna "Grupo" e o subtotal de cada um. itens: já em ordem. */
export function tabelaDoTr(itens: readonly ItemTrBase[]): TabelaTr {
  const comGrupo = itens.some((i) => i.grupo);
  const tipos = new Set(itens.map((i) => i.tipo));
  const codigo = tipos.size === 2 ? 'CATMAT/ CATSER' : nomeDoCodigo(itens[0]?.tipo ?? 'material');
  const larguras = comGrupo ? [8, 6, 10, 28, 12, 8, 13, 15] : [6, 10, 34, 12, 9, 14, 15];
  const antesDoTotal = larguras.length - 1;
  const linhas: LinhaTr[] = [
    {
      tipo: 'cabecalho',
      celulas: [...(comGrupo ? ['Grupo'] : []), 'Item', codigo, 'Descrição', 'Unidade', 'Qtd.', 'Valor unitário (R$)', 'Valor total (R$)'].map((texto) => ({ texto, alinhar: 'centro', forte: true })),
    },
  ];
  for (const g of porGrupo(itens)) {
    for (const { n, item } of g.itens) {
      linhas.push({
        tipo: 'item',
        celulas: [
          ...(comGrupo ? [{ texto: g.grupo || '—', alinhar: 'centro' as const }] : []),
          { texto: String(n), alinhar: 'centro' },
          { texto: item.codigo, alinhar: 'centro' },
          { texto: item.descricao },
          { texto: item.unidade, alinhar: 'centro' },
          { texto: quantidadeBR(item.quantidade), alinhar: 'centro' },
          { texto: valorBR(item.valor_unitario), alinhar: 'direita' },
          { texto: valorBR(totalDoItem(item)), alinhar: 'direita' },
        ],
      });
    }
    if (g.grupo) {
      linhas.push({
        tipo: 'total',
        celulas: [
          { texto: `Total do grupo ${g.grupo}`, alinhar: 'direita', forte: true, colunas: antesDoTotal },
          { texto: valorBR(totalDosItens(g.itens.map((x) => x.item))), alinhar: 'direita', forte: true },
        ],
      });
    }
  }
  linhas.push({
    tipo: 'total',
    celulas: [
      { texto: 'VALOR TOTAL', alinhar: 'direita', forte: true, colunas: antesDoTotal },
      { texto: valorBR(totalDosItens(itens)), alinhar: 'direita', forte: true },
    ],
  });
  return { larguras, linhas };
}

const escapar = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A tabela em HTML, com as bordas em cada célula: é assim que o Word, o LibreOffice e o SEI a recebem ao colar. */
export function tabelaEmHtml(t: TabelaTr): string {
  const linhas = t.linhas.map((l) => {
    const celulas = l.celulas.map((c) => {
      const alinhar = c.alinhar === 'centro' ? 'center' : c.alinhar === 'direita' ? 'right' : 'left';
      const texto = escapar(c.texto).replace(/\n/g, '<br>');
      const largura = c.colunas ? '' : `width:${t.larguras[l.celulas.indexOf(c)]}%;`;
      const fundo = l.tipo === 'item' ? '' : 'background-color:#e7e6e6;';
      return `<td${c.colunas ? ` colspan="${c.colunas}"` : ''} style="border:0.5pt solid #000;padding:3px 5px;vertical-align:middle;${largura}${fundo}text-align:${alinhar}"><p style="margin:0;text-align:${alinhar}">${c.forte ? `<b>${texto}</b>` : texto}</p></td>`;
    });
    return `<tr>${celulas.join('')}</tr>`;
  });
  return `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;width:100%;font-family:Arial,sans-serif;font-size:9pt">${linhas.join('')}</table>`;
}

/** A mesma tabela em texto (colunas separadas por tabulação), para onde não se cola tabela. */
export const tabelaEmTexto = (t: TabelaTr) =>
  t.linhas.map((l) => l.celulas.flatMap((c) => [c.texto.replace(/\s+/g, ' '), ...Array<string>((c.colunas ?? 1) - 1).fill('')]).join('\t')).join('\n');
