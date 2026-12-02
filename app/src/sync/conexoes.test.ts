// Testes da verificação de conexões (backend/conexoes_nucleo.js), F02/F03.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const c = require('../../../backend/conexoes_nucleo.js');

describe('verificação das conexões', () => {
  it('PNCP: 200 ou 204 está no ar; outro código ou sem resposta, não', () => {
    expect(c.avaliarConexao('pncp', 200, '[]')).toMatchObject({ nome: 'PNCP', ok: true });
    expect(c.avaliarConexao('pncp', 204, '')).toMatchObject({ ok: true });
    expect(c.avaliarConexao('pncp', 503, '')).toMatchObject({ ok: false, erro: 'Respondeu com o código 503' });
    expect(c.avaliarConexao('pncp', null, '')).toMatchObject({ ok: false, erro: 'Sem resposta' });
  });

  it('SEI: precisa mostrar a página de pesquisa', () => {
    expect(c.avaliarConexao('sei', 200, '<title>SEI - Pesquisa Pública</title>')).toMatchObject({ nome: 'SEI público', ok: true });
    expect(c.avaliarConexao('sei', 200, '<h1>Sistema em manutenção</h1>')).toMatchObject({ ok: false });
    expect(c.avaliarConexao('sei', 500, '')).toMatchObject({ ok: false });
  });

  it('frase da tela inicial', () => {
    const ok = { nome: 'PNCP', ok: true, erro: '' };
    const sei = { nome: 'SEI público', ok: true, erro: '' };
    expect(c.resumoConexoes([ok, sei])).toBe('PNCP e SEI público conectados');
    expect(c.resumoConexoes([{ ...ok, ok: false }, sei])).toBe('Problema de conexão com o PNCP. Verifique novamente mais tarde.');
    expect(c.resumoConexoes([{ ...ok, ok: false }, { ...sei, ok: false }])).toBe('Problema de conexão com o PNCP e com o SEI público. Verifique novamente mais tarde.');
  });

  it('o PNCP conferido é o da UASG da CCA', () => {
    expect(c.ENDERECOS_CONEXOES.pncp).toContain('/12397930000100/pca/158565/');
    expect(c.ENDERECOS_CONEXOES.sei).toMatch(/^https:\/\/sei\.unilab\.edu\.br\//);
  });
});
