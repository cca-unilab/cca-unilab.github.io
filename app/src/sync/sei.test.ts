// Testes do link do SEI (pesquisa pública): backend/sei_nucleo.js, permissões e regras da tela (dominio/sei.ts).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { camposEditaveis } from '../dominio/acesso';
import { problemaDoLinkSei } from '../dominio/sei';

const require = createRequire(import.meta.url);
const sei = require('../../../backend/sei_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');
const nucleo = require('../../../backend/nucleo.js');

const LINK = sei.PREFIXO_LINK_SEI + 'iI3OtHvPArITY997V09rhsSkbDKb-T4nm-SuOYTnI5Rzk_68AlIfW4EJuCVbe8qyH1nH';

/** Página sintética no formato do SEI (sem dados reais). */
const pagina = (processo: string) => `<html><body>
<table id="tblCabecalho" width="99.3%" class="infraTable" summary="Cabeçalho de Processo" >
<tr><td width="20%"><b>Processo:</b></td><td>${processo}</td></tr>
<tr><td width="20%"><b>Tipo:</b></td><td>Licitação: Pregão Eletrônico</td></tr>
</table>
<table id="tblDocumentos"><caption>Lista de Protocolos (2 registros):</caption><tr><td>99999.999999/2099-99</td></tr></table>
<table id="tblHistorico"><caption>Lista de Andamentos (1 registro):</caption></table>
</body></html>`;

describe('link do SEI aceito', () => {
  const casos = [
    ['', true],
    [LINK, true],
    ['  ' + LINK + '  ', true],
    [LINK + '&infra_hash=abc123', true],
    ['http://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?abc', false],
    ['https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?', false],
    ['https://sei.unilab.edu.br/sei/controlador.php?acao=procedimento_trabalhar', false],
    ['https://sei.unilab.edu.br.evil.com/sei/modulos/pesquisa/md_pesq_processo_exibir.php?abc', false],
    ['https://outro.gov.br/?u=' + LINK, false],
    [LINK + '"><script>', false],
    [LINK + ' espaco', false],
    [LINK + '#ancora', false],
    [LINK + 'x'.repeat(1000), false],
  ] as const;

  it.each(casos)('%s → aceito: %s', (link, aceito) => {
    expect(sei.problemaDoLinkSei(link) === '').toBe(aceito);
    // A tela e o servidor dão a mesma resposta
    expect(problemaDoLinkSei(link)).toBe(sei.problemaDoLinkSei(link));
  });
});

describe('teste do link (análise da página)', () => {
  it('abriu e o número bate (com ou sem pontuação)', () => {
    expect(sei.analisarPaginaSei(200, pagina('23282.007674/2026-69'), '23282.007674/2026-69')).toEqual({ resultado: 'abriu', processo: '23282.007674/2026-69', detalhe: '' });
    expect(sei.analisarPaginaSei(200, pagina('23282.007674/2026-69'), ' 23282007674202669 ').resultado).toBe('abriu');
  });

  it('lê o número só no cabeçalho, não na lista de protocolos', () => {
    expect(sei.processoDaPaginaSei(pagina('23282.007674/2026-69'))).toBe('23282.007674/2026-69');
    expect(sei.processoDaPaginaSei('<table id="tblDocumentos"><tr><td>23282.007674/2026-69</td></tr></table>')).toBe('');
  });

  it('número diferente do "Processo de contratação" da ficha → divergente', () => {
    const r = sei.analisarPaginaSei(200, pagina('23282.009890/2026-49'), '23282.007674/2026-69');
    expect(r.resultado).toBe('divergente');
    expect(r.processo).toBe('23282.009890/2026-49');
  });

  it('ficha sem processo: abriu, com aviso', () => {
    const r = sei.analisarPaginaSei(200, pagina('23282.007674/2026-69'), '');
    expect(r.resultado).toBe('abriu');
    expect(r.detalhe).toMatch(/não tem/);
  });

  it('erro HTTP ou página sem "Lista de Andamentos" → não abriu', () => {
    expect(sei.analisarPaginaSei(403, '', 'x').resultado).toBe('nao_abriu');
    expect(sei.analisarPaginaSei(200, '<html>Digite o código da imagem</html>', 'x').resultado).toBe('nao_abriu');
  });

  it('guarda só data, resultado, número e aviso (nada da página)', () => {
    const r = sei.seiComTeste(sei.seiVazio('c1', 2026), sei.analisarPaginaSei(200, pagina('23282.007674/2026-69'), ''), 'T9');
    expect(Object.keys(r).sort()).toEqual(nucleo.ESQUEMA.sei.campos.map((c: string[]) => c[0]).sort());
    expect(JSON.stringify(r)).not.toMatch(/Protocolos|Andamentos|99999/);
  });
});

describe('quem grava o link do SEI', () => {
  const perfis = [
    { nivel: 'administrador', areas: [] }, { nivel: 'coordenacao', areas: [] }, { nivel: 'chefe', areas: ['DILIC'] },
    { nivel: 'servidor', areas: ['DAPC'] }, { nivel: 'servidor', areas: ['DCCA'] }, { nivel: 'servidor', areas: [] },
  ];

  it('todas as unidades gravam só o link; sem área, ninguém', () => {
    for (const p of perfis) {
      const esperado = p.nivel === 'servidor' && !p.areas.length ? [] : ['link'];
      expect(acesso.camposPermitidos(p, 'sei'), `${p.nivel} ${p.areas}`).toEqual(esperado);
      expect(camposEditaveis(p as never, 'sei')).toEqual(acesso.camposPermitidos(p, 'sei'));
    }
  });

  const vazio = (_e: string, novo: { id: string; ano: number }) => sei.seiVazio(novo.id, novo.ano);
  const validar = (e: string, r: { link: string }) => (e === 'sei' ? sei.problemaDoLinkSei(r.link) : '');
  const filtro = (u: object) => acesso.filtroDePermissao(u, vazio, validar);
  const testado = { ...sei.seiVazio('c1', 2026), link: LINK, teste_em: 'T1', teste_resultado: 'abriu', teste_processo: '23282.007674/2026-69', criado_em: 'T0', atualizado_em: 'T1' };

  it('o aparelho não consegue gravar um resultado de teste falso', () => {
    const r = filtro({ nivel: 'coordenacao', areas: [] })('sei', { ...sei.seiVazio('c1', 2026), link: LINK, teste_resultado: 'abriu', teste_em: 'T5', criado_em: 'T5', atualizado_em: 'T5' }, null);
    expect(r.registro.link).toBe(LINK);
    expect(r.registro.teste_resultado).toBe('');
    expect(r.registro.teste_em).toBe('');
  });

  it('trocar o link apaga o resultado do teste anterior; manter, conserva', () => {
    const outro = LINK + 'Z';
    const trocado = filtro({ nivel: 'servidor', areas: ['DAPC'] })('sei', { ...testado, link: outro, atualizado_em: 'T2' }, testado);
    expect(trocado.registro.link).toBe(outro);
    expect(trocado.registro.teste_resultado).toBe('');
    const igual = filtro({ nivel: 'servidor', areas: ['DAPC'] })('sei', { ...testado, atualizado_em: 'T2' }, testado);
    expect(igual.registro.teste_resultado).toBe('abriu');
  });

  it('link fora do padrão é recusado pelo servidor', () => {
    const r = filtro({ nivel: 'coordenacao', areas: [] })('sei', { ...testado, link: 'https://exemplo.com/', atualizado_em: 'T2' }, testado);
    expect(r.erro).toMatch(/pesquisa pública/);
  });

  it('as fichas continuam com as mesmas regras (o validar não atrapalha)', () => {
    const r = filtro({ nivel: 'servidor', areas: ['DAPC'] })('fichas', { id: 'c1', ano: 2026, valor_pesquisa: 10, prioridade: 1, criado_em: 'T', atualizado_em: 'T' }, null);
    expect(r.erro).toBeUndefined();
  });
});
