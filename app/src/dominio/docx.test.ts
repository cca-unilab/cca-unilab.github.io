// F20: o .docx montado pelo app (dominio/docx.ts). O arquivo gerado também foi aberto no Word ao construir (14/12/2026).
import { describe, expect, it } from 'vitest';
import { crc32, montarDocx, partesDoDocx, zipar } from './docx';
import { tabelaDoTr } from './itensTr';
import type { ItemTrBase } from './tipos';

const item = (m: Partial<ItemTrBase>): ItemTrBase => ({ id: 'a', ordem: 1, grupo: '1', tipo: 'material', codigo: '445485', descricao_oficial: '', descricao: 'Água', unidade: 'GARRAFA 1 L', quantidade: 2, valor_unitario: 1.5, ncm: '', margem: 'nao', catalogo: 'ativo', correcao: '', observacao: '', ...m });
const documento = { titulo: 'ITENS', identificacao: ['Objeto: A & B <c>'], tabela: tabelaDoTr([item({}), item({ id: 'b', ordem: 2, descricao: 'Linha 1\nLinha 2\u0001' }), item({ id: 'c', ordem: 3, grupo: '' })]), rodape: ['fim'] };

describe('docx', () => {
  it('crc32 de referência', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('ZIP: cada arquivo no lugar que o índice diz', () => {
    const z = zipar({ 'a.txt': 'olá', 'b/c.txt': 'x'.repeat(300) });
    const v = new DataView(z.buffer);
    const fim = z.length - 22;
    expect(v.getUint32(fim, true)).toBe(0x06054b50);
    expect(v.getUint16(fim + 10, true)).toBe(2);
    let p = v.getUint32(fim + 16, true);
    const nomes = [];
    for (let i = 0; i < 2; i++) {
      expect(v.getUint32(p, true)).toBe(0x02014b50);
      const tam = v.getUint32(p + 20, true);
      const n = v.getUint16(p + 28, true);
      const local = v.getUint32(p + 42, true);
      expect(v.getUint32(local, true)).toBe(0x04034b50);
      const inicio = local + 30 + v.getUint16(local + 26, true);
      expect(crc32(z.slice(inicio, inicio + tam))).toBe(v.getUint32(p + 16, true));
      nomes.push(new TextDecoder().decode(z.slice(p + 46, p + 46 + n)));
      p += 46 + n;
    }
    expect(nomes).toEqual(['a.txt', 'b/c.txt']);
  });

  it('XML: texto escapado, sem caractere proibido, quebra de linha e colunas certas', () => {
    const x = partesDoDocx(documento)['word/document.xml'];
    expect(x).toContain('A &amp; B &lt;c&gt;');
    expect(x).not.toContain('\u0001');
    expect(x).toMatch(/Linha 1<\/w:t>.*<w:br\/><w:t xml:space="preserve">Linha 2/);
    expect(x.match(/<w:gridCol /g)).toHaveLength(8);
    expect(x.match(/<w:gridSpan w:val="7"\/>/g)).toHaveLength(2);
    expect(x.match(/<w:tblHeader\/>/g)).toHaveLength(1);
    expect(montarDocx(documento).length).toBeGreaterThan(2000);
  });
});
