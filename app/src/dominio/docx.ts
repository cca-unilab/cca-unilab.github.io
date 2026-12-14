// Documento do Word (.docx) com a tabela dos itens do TR (F20), montado no próprio aparelho e sem biblioteca: um .docx é um
// arquivo ZIP com poucos textos XML dentro. Funções puras (docx.test.ts).
import type { CelulaTr, TabelaTr } from './itensTr';

/** Largura útil da folha A4 em pé, com margens de 2 cm, em vigésimos de ponto. */
const LARGURA_UTIL = 9638;

const xml = (t: string) =>
  t
    // Caracteres que o XML não aceita (o Word recusaria o arquivo)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const trecho = (texto: string, forte = false, tamanho = 18) => {
  const formato = `<w:rPr>${forte ? '<w:b/>' : ''}<w:sz w:val="${tamanho}"/><w:szCs w:val="${tamanho}"/></w:rPr>`;
  return texto
    .split('\n')
    .map((l, i) => `<w:r>${formato}${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(l)}</w:t></w:r>`)
    .join('');
};

const paragrafo = (texto: string, alinhar: 'left' | 'center' | 'right' = 'left', forte = false, tamanho = 18, depois = 0) =>
  `<w:p><w:pPr><w:spacing w:before="0" w:after="${depois}"/><w:jc w:val="${alinhar}"/></w:pPr>${trecho(texto, forte, tamanho)}</w:p>`;

function celula(c: CelulaTr, largura: number, sombreada: boolean): string {
  const alinhar = c.alinhar === 'centro' ? 'center' : c.alinhar === 'direita' ? 'right' : 'left';
  return (
    `<w:tc><w:tcPr><w:tcW w:w="${largura}" w:type="dxa"/>${c.colunas ? `<w:gridSpan w:val="${c.colunas}"/>` : ''}` +
    `${sombreada ? '<w:shd w:val="clear" w:color="auto" w:fill="E7E6E6"/>' : ''}<w:vAlign w:val="center"/></w:tcPr>${paragrafo(c.texto, alinhar, c.forte)}</w:tc>`
  );
}

function tabelaXml(t: TabelaTr): string {
  const larguras = t.larguras.map((p) => Math.round((LARGURA_UTIL * p) / 100));
  const borda = (lado: string) => `<w:${lado} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`;
  const linhas = t.linhas.map((l) => {
    let col = 0;
    const celulas = l.celulas.map((c) => {
      const ocupa = c.colunas ?? 1;
      const largura = larguras.slice(col, col + ocupa).reduce((a, b) => a + b, 0);
      col += ocupa;
      return celula(c, largura, l.tipo !== 'item');
    });
    // O cabeçalho se repete em cada página, e nenhuma linha se parte entre duas
    return `<w:tr><w:trPr><w:cantSplit/>${l.tipo === 'cabecalho' ? '<w:tblHeader/>' : ''}</w:trPr>${celulas.join('')}</w:tr>`;
  });
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${larguras.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(borda).join('')}</w:tblBorders>` +
    `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${larguras.map((l) => `<w:gridCol w:w="${l}"/>`).join('')}</w:tblGrid>${linhas.join('')}</w:tbl>`
  );
}

const CABECA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

export interface DocumentoTr {
  titulo: string;
  /** Linhas acima da tabela (demanda, objeto, processo). */
  identificacao: string[];
  tabela: TabelaTr;
  /** Linhas abaixo da tabela. */
  rodape: string[];
}

/** Os arquivos de dentro do .docx. */
export function partesDoDocx(d: DocumentoTr): Record<string, string> {
  const corpo = [
    paragrafo(d.titulo, 'center', true, 24, 160),
    ...d.identificacao.map((t) => paragrafo(t, 'left', false, 20, 40)),
    paragrafo('', 'left', false, 12),
    tabelaXml(d.tabela),
    paragrafo('', 'left', false, 12),
    ...d.rodape.map((t) => paragrafo(t, 'left', false, 16, 20)),
  ].join('');
  return {
    '[Content_Types].xml':
      `${CABECA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      '<Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
    '_rels/.rels':
      `${CABECA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels':
      `${CABECA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml':
      `${CABECA}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults>` +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>',
    'word/document.xml':
      `${CABECA}<w:document ${W}><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
}

/* ---------------- ZIP (sem compressão) ---------------- */

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Junta os textos num arquivo ZIP simples (método "guardado"). */
export function zipar(arquivos: Record<string, string>): Uint8Array<ArrayBuffer> {
  const codificar = new TextEncoder();
  const DATA = 0x21; // 01/01/1980: a data de dentro do ZIP não importa
  const pedacos: Uint8Array[] = [];
  const indice: Uint8Array[] = [];
  let posicao = 0;
  const campos = (valores: [tamanho: 2 | 4, valor: number][]) => {
    const v = new DataView(new ArrayBuffer(valores.reduce((s, [t]) => s + t, 0)));
    let o = 0;
    for (const [t, x] of valores) {
      if (t === 2) v.setUint16(o, x, true);
      else v.setUint32(o, x, true);
      o += t;
    }
    return new Uint8Array(v.buffer);
  };
  for (const [nome, texto] of Object.entries(arquivos)) {
    const n = codificar.encode(nome);
    const dados = codificar.encode(texto);
    const comum: [2 | 4, number][] = [[2, 20], [2, 0x0800], [2, 0], [2, 0], [2, DATA], [4, crc32(dados)], [4, dados.length], [4, dados.length], [2, n.length], [2, 0]];
    const local = campos([[4, 0x04034b50], ...comum]);
    pedacos.push(local, n, dados);
    indice.push(campos([[4, 0x02014b50], [2, 20], ...comum, [2, 0], [2, 0], [2, 0], [4, 0], [4, posicao]]), n);
    posicao += local.length + n.length + dados.length;
  }
  const tamanhoIndice = indice.reduce((s, p) => s + p.length, 0);
  const total = Object.keys(arquivos).length;
  const fim = campos([[4, 0x06054b50], [2, 0], [2, 0], [2, total], [2, total], [4, tamanhoIndice], [4, posicao], [2, 0]]);
  const todos = [...pedacos, ...indice, fim];
  const saida = new Uint8Array(todos.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of todos) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

export const TIPO_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const montarDocx = (d: DocumentoTr) => zipar(partesDoDocx(d));
