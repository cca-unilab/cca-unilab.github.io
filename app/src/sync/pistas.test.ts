// Testes do "Conferir no SEI": leitura da lista (backend/sei_nucleo.js), sugestões (dominio/pistas.ts) e confirmação no servidor.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { aberturaDoProcesso, caminhoDaLeitura, docsDoItem, etapaSugerida, linkDocumentoSei, nomeDocumento, regraDoItem, ROTULO_PISTA } from '../dominio/pistas';
import { CAMINHOS, COLUNAS, itensDaEtapa } from '../dominio/linha';
import type { Caminho, HistoricoLinha, LeituraSei, LinhaProducao } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const sei = require('../../../backend/sei_nucleo.js');
const nucleo = require('../../../backend/nucleo.js');
const servidor = require('../../../backend/linha_nucleo.js');
const fichas = require('../../../backend/fichas_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

type Doc = [tipo: string, unidade: string, data?: string, inclusao?: string];

/** Página sintética no formato do SEI (colunas: marca, número, tipo, data, inclusão, unidade, ações). */
function pagina(docs: Doc[], tipo = 'Licitação: Pregão Eletrônico', total = docs.length) {
  const linhas = docs.map(([t, u, d = '01/06/2026', inc = d], i) => {
    const link = t.startsWith('!') ? '' : ` onclick="window.open('md_pesq_documento_consulta_externa.php?abc-_${i}');"`;
    return `<tr class="infraTrClara"><td><input id="chk${i}"/></td><td align="center"><a href="javascript:void(0);"${link}>${1400000 + i}</a></td><td>${t.replace('!', '')}</td><td>${d}</td><td>${inc}</td><td><a alt="x" title="NOME COMPRIDO">${u}</a></td><td></td></tr>`;
  });
  return `<style>#tblDocumentos {margin-top:1.5em;}</style><table id="tblCabecalho" class="x"><tr><td>Processo:</td><td>23282.007674/2026-69</td></tr><tr><td>Tipo:</td><td>${tipo}</td></tr><tr><td>Data de Geração:</td><td>27/05/2026</td></tr></table>
<table id="tblDocumentos"><caption>Lista de Protocolos (${total} registros):</caption><tr><th>Processo</th></tr>${linhas.join('')}</table><table><caption>Lista de Andamentos</caption><tr><td>João da Silva joao@x.com</td></tr></table>`;
}
const ler = (docs: Doc[], tipo?: string): LeituraSei => sei.lerDocumentosSei(pagina(docs, tipo));

/** A sequência real do processo 23282.007674/2026-69 (só tipo, unidade e data). */
const REAL: Doc[] = [
  ['Ofício 13', 'CCA', '01/06/2026'], ['Portaria 706', 'UIS', '08/06/2026'], ['Portaria 717', 'UIS', '11/06/2026'],
  ['Documento de Formalização de Demanda _DFD', 'CCA', '02/07/2026'], ['Estudo Técnico Preliminar', 'SEACAD-ICEN', '09/07/2026'],
  ['Mapa de Riscos - Fase: Gestão da Contratação', 'SEACAD-ICEN', '09/07/2026'], ['Portaria 897', 'UIS', '13/07/2026'], ['Manifestação Técnica', 'CCA', '14/07/2026'],
  ['Mapa', 'DAPC', '14/08/2026'], ['Termo de Responsabilidade sobre Pesquisa de Preço', 'DAPC', '14/08/2026'], ['Comprovante', 'DAPC', '14/08/2026'],
  ['Solicitação de Dotação Orçamentária', 'SEACAD-ICEN', '14/08/2026'], ['Indicação de dotação orçamentária', 'COOR', '18/08/2026'],
  ['Termo de Referência', 'DAPC', '25/08/2026'], ['Lista de Verificação - Aquisições/contratações', 'DAPC', '25/08/2026'],
  ['Autorização do ETP e/ou do TR', 'SEACAD-ICEN', '28/08/2026'], ['Aprovação Motivada da Autoridade Competente', 'PROADI', '28/08/2026'],
  ['Portaria', 'DILIC', '01/09/2026'], ['Termo de Referência', 'DAPC', '04/09/2026'], ['Despacho Comum', 'CCA', '09/09/2026'],
  ['Minuta - Contrato (Pregão) Serv. SEM MOE - 14.133', 'DCCA', '15/09/2026'], ['Minuta - Edital Licitação', 'SAD', '18/09/2026'],
  ['Lista de Verificação - Aquisições/contratações', 'SAD', '18/09/2026'], ['Manifestação Técnica', 'CCA', '28/09/2026'],
  ['Parecer Nº 03312/2026/NLC/ELIC/PGF/AGU', 'PJ', '14/10/2026'], ['Despacho (AGU) Nº 00186/2026/GAB/PFUNILAB/PGF/AGU', 'PJ', '19/10/2026'],
  ['Manifestação Técnica', 'CCA', '26/10/2026'], ['Termo de Responsabilidade sobre Pesquisa de Preço', 'DAPC', '05/11/2026'],
  ['Estudo Técnico Preliminar', 'DAPC', '04/11/2026'], ['Minuta - Contrato (Pregão) Serv. SEM MOE - 14.133', 'DCCA', '09/11/2026'],
  ['Publicação Diário Oficial da União - DOU', 'SAD', '18/11/2026'], ['Publicação PNCP', 'SAD', '18/11/2026'], ['Portaria', 'SAD', '19/11/2026'],
];
const ate = (tipo: string) => REAL.slice(0, REAL.findIndex(([t]) => t.startsWith(tipo)) + 1);

describe('leitura da lista', () => {
  it('lê número, data, unidade, link e o tipo do processo', () => {
    const l = ler([['Estudo Técnico Preliminar', 'DAPC', '09/07/2026', '11/07/2026']]);
    expect(l).toEqual({
      tipo_processo: 'Licitação: Pregão Eletrônico', total: 1, lidos: 1, sem_link: 0, outros: [],
      docs: [{ pista: 'etp', numero: '1400000', data: '2026-07-09', inclusao: '2026-07-11', unidade: 'DAPC', depois: false, link: 'abc-_0', tipo: 'Estudo Técnico Preliminar' },
        { pista: 'geracao', numero: '', data: '2026-05-27', inclusao: '2026-05-27', unidade: '', depois: false, link: '' }],
    });
    expect(linkDocumentoSei(l.docs[0])).toBe('https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_documento_consulta_externa.php?abc-_0');
    expect(linkDocumentoSei({ ...l.docs[0], link: 'a"><script>' })).toBe('');
  });

  it('não guarda texto da página: nem andamentos, nem documentos não reconhecidos, nem o tipo por extenso', () => {
    const texto = JSON.stringify(ler([['Proposta Fulano de Tal ME', 'DILIC'], ['Contrato Fulano de Tal', 'DCCA'], ['E-mail joao@x.com', 'CCA']]));
    expect(texto).not.toMatch(/Fulano|João|joao|@/);
    expect(texto).toContain('"contrato"');
  });

  it('documento sem link (restrito) é lido, mas contado e sem link; a página que mudou de formato dá erro', () => {
    const l = ler([['!Estudo Técnico Preliminar', 'DAPC'], ['Relatório de viagem', 'CCA']]);
    expect(l).toMatchObject({ lidos: 2, sem_link: 1 });
    expect(l.docs.find((d) => d.pista === 'etp')).toMatchObject({ link: '' });
    expect(l.outros).toMatchObject([{ pista: '', tipo: 'Relatório', unidade: 'CCA' }]);
    expect(sei.lerDocumentosSei('<html>Lista de Andamentos</html>').erro).toMatch(/formato/);
    expect(sei.lerDocumentosSei(pagina([['ETP', 'DAPC']], 'x', 5))).toMatchObject({ total: 5, lidos: 1 });
  });

  it('de cada pista, os 2 mais recentes e o primeiro; e cabe numa célula da planilha', () => {
    const l = ler(Array.from({ length: 300 }, (_, i): Doc => [i % 2 ? 'Termo de Referência' : 'Minuta - Contrato', 'DCCA']));
    expect(l.lidos).toBe(300);
    expect(l.docs.filter((d) => d.pista === 'tr').map((d) => d.numero)).toEqual(['1400299', '1400297', '1400001']);
    expect(JSON.stringify(l.docs).length).toBeLessThan(45000);
  });

  it('data de abertura do processo: lida do cabeçalho, sem virar documento nem mudar a etapa sugerida', () => {
    const l = ler([['Despacho Comum', 'CCA']]);
    expect(aberturaDoProcesso(l)).toBe('2026-05-27');
    expect(etapaSugerida(l, 'licitacao')).toBeNull();
    expect(aberturaDoProcesso({ ...l, docs: [] })).toBe('');
    expect(aberturaDoProcesso(undefined)).toBe('');
  });

  it('armadilhas de 5.6', () => {
    const p = sei.pistaDoDocumentoSei;
    expect(p('Mapa', 'DAPC')).toBe(''); // mapa de preços, não de riscos
    // Nomes confirmados pelo usuário em 28/11/2026 (teste com a 7/2026)
    expect(p('Mapa de Riscos', 'DAPC')).toBe('mapa');
    expect(p('Matriz de Gerenciamento de Riscos', 'DAPC')).toBe('mapa');
    expect(p('Matriz de Gerenciamento de Riscos - Fase: Planejamento', 'SEACAD-ICEN')).toBe('mapa');
    expect(p('Mapa de Preços', 'DAPC')).not.toBe('mapa');
    expect(p('Solicitação de Dotação Orçamentária', 'CFC')).toBe('');
    expect(p('Decisão da Autoridade Competente', 'PROADI')).toBe('');
    expect(p('Despacho (AGU) Nº 1', 'PJ')).toBe('');
    expect(p('Parecer Referencial nº 2', 'PJ')).toBe('');
    expect(p('Parecer Nº 1/AGU', 'PJ')).toBe('parecer');
    expect(p('Parecer', 'DAPC')).toBe('');
    expect(p('Atestado de Conformidade com Parecer Referencial', 'CCA')).toBe('parecer');
    expect(p('Portaria', 'DILIC')).toBe('');
    expect(p('Lista de Verificação - Modelo AGU', 'CCA')).toBe('');
    expect(p('Minuta - Ata de Registro de Preços', 'DCCA')).toBe('minuta_ata');
    expect(p('Ata de Registro de Preços', 'DCCA')).toBe('ata');
    expect(p('Contrato', 'SEACAD')).toBe('');
    expect(p('Publicação PNCP', 'DCCA')).toBe('extrato');
    expect(p('Publicação PNCP', 'SAD')).toBe('publicado');
  });

  it('toda pista tem nome na tela', () => {
    const l = ler([...REAL, ['Nota de Empenho', 'DCONFE'], ['Contrato', 'DCCA'], ['Ato', 'CCA'], ['Termo de Homologação', 'PROADI'], ['Relatório', 'DILIC'], ['Extrato', 'DCCA'], ['Ata', 'DCCA'], ['Minuta Ata', 'DCCA']]);
    l.docs.filter((d) => d.numero).forEach((d) => expect(ROTULO_PISTA[d.pista], d.pista).toBeTruthy());
  });
});

describe('sugestões', () => {
  const real = ler(REAL);
  const datas = (chave: string, l = real, c: Caminho = 'licitacao') => docsDoItem(l, chave, c).docs.map((d) => d.data);

  it('separa a 1ª versão dos Ajustes finais pelo parecer', () => {
    expect(datas('etp')).toEqual(['2026-07-09']);
    expect(datas('minuta_contrato')).toEqual(['2026-09-15']);
    expect(datas('minutas_revistas')).toEqual(['2026-11-09']);
    expect(datas('manifestacao')).toEqual(['2026-10-26']);
    expect(datas('tr')).toEqual(['2026-09-04', '2026-08-25']);
    expect(datas('tr_final')).toEqual([]); // este processo não tem TR novo na lista
  });

  it('cuidados: portaria, aprovação motivada e homologação', () => {
    expect(docsDoItem(real, 'portaria', 'licitacao')).toMatchObject({ confira: expect.stringMatching(/outros assuntos/) });
    expect(datas('portaria')).toEqual(['2026-07-13', '2026-06-11', '2026-06-08']);
    expect(docsDoItem(real, 'autoriza_contratacao', 'licitacao').confira).toMatch(/texto/);
    expect(docsDoItem(real, 'valor', 'licitacao').docs).toEqual([]);
  });

  it('etapa sugerida ao longo do processo real', () => {
    const etapa = (docs: Doc[], c: Caminho = 'licitacao') => etapaSugerida(ler(docs), c)?.etapa ?? null;
    expect(etapa([['Despacho Comum', 'CCA']])).toBeNull();
    expect(etapa(ate('Ofício'))).toBe(1);
    expect(etapa(ate('Estudo'))).toBe(2);
    expect(etapa(ate('Aprovação Motivada'))).toBe(3);
    expect(etapa(ate('Minuta - Contrato'))).toBe(3);
    expect(etapa(ate('Minuta - Edital'))).toBe(4);
    expect(etapa(ate('Parecer'))).toBe(5);
    expect(etapa(ate('Despacho (AGU)'))).toBe(5);
    expect(etapa(REAL)).toBe(6);
    expect(etapaSugerida(real, 'licitacao')?.doc.data).toBe('2026-11-18');
    expect(etapa([...REAL, ['Nota de Empenho', 'DCONFE']])).toBe(8);
    expect(etapa([...REAL, ['Contrato', 'DCCA']])).toBe(8); // nunca sugere a conclusão
  });

  it('respeita o caminho: sem análise jurídica, sem antes e depois', () => {
    const docs: Doc[] = [['Estudo Técnico Preliminar', 'DAPC'], ['Atestado de Conformidade', 'CCA'], ['Termo de Referência', 'DAPC'], ['Ato', 'CCA']];
    expect(etapaSugerida(ler(docs), 'empenho')?.etapa).toBe(7); // publicação completa a Seleção sem disputa
    expect(docsDoItem(ler(docs), 'tr', 'empenho').docs).toHaveLength(1);
    expect(docsDoItem(ler(docs), 'tr', 'direta').docs).toHaveLength(0);
  });

  it('caminho pelo tipo do processo', () => {
    expect(caminhoDaLeitura(real)).toBe('licitacao');
    expect(caminhoDaLeitura(ler([['Minuta - Ata de Registro de Preços', 'DCCA']]))).toBe('srp');
    expect(caminhoDaLeitura(ler([['Despacho Comum', 'CCA']], 'Licitação: Inexigibilidade'))).toBe('');
    expect(caminhoDaLeitura(ler([['Minuta - Contrato', 'DCCA']], 'Licitação: Inexigibilidade'))).toBe('direta');
  });
});

describe('nomes genéricos e documentos sem link (F06)', () => {
  it('nome genérico (Estudo, Matriz, Minuta) vira sugestão, nunca preenchimento automático', () => {
    const l = ler([['Estudo', 'DAPC'], ['Matriz', 'DAPC'], ['Minuta', 'DAPC']]);
    expect(l.docs.filter((d) => d.generico).map((d) => d.pista).sort()).toEqual(['etp', 'mapa', 'tr']);
    expect(docsDoItem(l, 'etp', 'licitacao').docs).toHaveLength(1);
  });

  it('o nome do SEI é guardado até a primeira palavra desconhecida (sem nomes de pessoas nem CPF)', () => {
    const nome = sei.nomeDoTipoSei;
    expect(nome('Anexo 47/2026')).toBe('Anexo 47/2026');
    expect(nome('Manifestação Técnica')).toBe('Manifestação Técnica');
    expect(nome('Parecer Nº 03312/2026/NLC/ELIC/PGF/AGU')).toBe('Parecer Nº 03312/2026/NLC/ELIC/PGF/AGU');
    expect(nome('Termo de Referência - Elevadores')).toBe('Termo de Referência');
    expect(nome('Proposta Fulano de Tal ME')).toBe('Proposta');
    expect(nome('Anexo CPF 123.456.789-00')).toBe('Anexo');
    expect(nome('Contrato 12/2026 EMPRESA XYZ LTDA')).toBe('Contrato 12/2026');
    expect(nome('Fulano de Tal')).toBe('Outro documento');
    const l = ler([['Anexo 47/2026', 'DAPC'], ['Manifestação Técnica', 'CCA']]);
    expect(nomeDocumento(l.outros![0])).toBe('Anexo 47/2026');
    expect(nomeDocumento(l.docs.find((d) => d.pista === 'manifestacao')!)).toBe('Manifestação Técnica');
    expect(nomeDocumento({ ...l.docs.find((d) => d.pista === 'manifestacao')!, tipo: undefined })).toBe(ROTULO_PISTA.manifestacao); // leitura antiga
  });

  it('os não reconhecidos guardam só a categoria (sem nomes) e cabem na planilha', () => {
    const l = ler(Array.from({ length: 400 }, (_, i): Doc => [i % 2 ? 'Ofício Fulano de Tal' : 'Proposta joao@x.com', 'CCA']));
    expect(JSON.stringify(l.outros)).not.toMatch(/Fulano|joao|@/);
    expect(l.outros!.length).toBeLessThanOrEqual(150);
    expect(JSON.stringify(l.outros).length).toBeLessThan(40000);
  });
});

describe('confirmar um documento (servidor)', () => {
  function ambiente(docs: Doc[] = REAL) {
    const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
    const banco = nucleo.bancoDeTabelas(tabelas, 'R');
    banco.gravar('contratacoes', { id: 'c1', pgc: '1/2026', ano: 2026, situacao_pncp: 'no_plano' });
    banco.gravar('fichas', { ...fichas.fichaVazia('c1', 2026), status: '1 - Em planejamento' });
    const registro = { ...sei.seiVazio('c1', 2026), link: 'L1' };
    banco.gravar('sei', registro);
    banco.gravar('sei_leituras', sei.leituraSei(registro, ler(docs), 'Fulano', 'T', null));
    const ctx = { banco, coordena: true, areas: [], usuario: 'Coordenação', agora: 'T', hoje: '2026-11-28', novoId: () => String(Math.random()), reposicionar: fichas.reposicionarFichas };
    const pedir = (op: string, d: object) => servidor.executarLinha(ctx, { op, id: 'c1#1', etapa: 2, ...d });
    pedir('registrar', { contratacao: 'c1', caminho: 'licitacao', etapa: 2, desde: '2026-11-01' });
    return { tabelas, banco, pedir, numero: docsDoItem(ler(docs), 'etp', 'licitacao').docs[0].numero };
  }

  it('guarda o número do documento lido; recusa número que não está na leitura', () => {
    const a = ambiente();
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: '9999999' }).erro).toMatch(/leitura/);
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: a.numero }).ok).toBe(true);
    expect(a.banco.listar('linhas')[0].itens.etp).toMatchObject({ situacao: 'feito', documento: a.numero, em: '2026-11-28', incluido_em: '2026-07-09' });
    expect(a.banco.listar('linha_historico').at(-1).motivo).toBe(`SEI nº ${a.numero}`);
    expect(a.banco.listar('linha_historico').at(-1).dia).toBe('2026-07-09');
    expect(a.banco.listar('linhas')[0].etapa).toBe(2);
  });

  it('a data do item é a de inclusão no SEI, não a do documento nem a de hoje; sem documento, não há data de inclusão', () => {
    const a = ambiente([['Estudo Técnico Preliminar', 'DAPC', '04/11/2026', '05/11/2026']]);
    a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: a.numero });
    expect(a.banco.listar('linhas')[0].itens.etp.incluido_em).toBe('2026-11-05');
    a.pedir('marcar', { item: 'mapa', situacao: 'feito' });
    expect(a.banco.listar('linhas')[0].itens.mapa).toMatchObject({ em: '2026-11-28', documento: '', incluido_em: '' });
  });

  it('leitura antiga (sem data de inclusão): pede para conferir de novo', () => {
    const a = ambiente();
    const l = a.banco.listar('sei_leituras')[0];
    a.banco.gravar('sei_leituras', { ...l, docs: l.docs.map(({ inclusao: _, ...d }: { inclusao?: string }) => d) });
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: a.numero }).erro).toMatch(/Conferir de novo/);
  });

  it('se o link da ficha mudou, a leitura antiga não vale', () => {
    const a = ambiente();
    a.banco.gravar('sei', { ...sei.seiVazio('c1', 2026), link: 'L2' });
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: a.numero }).ok).toBe(false);
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito' }).ok).toBe(true);
  });

  it('o aparelho não grava leituras', () => {
    const a = ambiente();
    const r = nucleo.aplicarOperacoes(a.tabelas, [{ id: 'o', entidade: 'sei_leituras', registro_id: 'x', operacao: 'criar', payload: { id: 'x', atualizado_em: 'T' } }], 'T',
      acesso.filtroDePermissao({ nivel: 'coordenacao', areas: [] }, null, null));
    expect(r.resultados[0].ok).toBe(false);
  });
});

/* ---------------- Preenchimento automático ao conferir (29/11/2026) ---------------- */

describe('preencher ao conferir no SEI', () => {
  function ambiente(docs: Doc[], opcoes: { caminho?: string; etapa?: number; modalidade?: string; registrar?: boolean; tipo?: string } = {}) {
    const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
    const banco = nucleo.bancoDeTabelas(tabelas, 'R');
    banco.gravar('contratacoes', { id: 'c1', pgc: '1/2026', ano: 2026, situacao_pncp: 'no_plano' });
    banco.gravar('fichas', { ...fichas.fichaVazia('c1', 2026), status: '1 - Em planejamento', modalidade: opcoes.modalidade ?? '' });
    const registro = { ...sei.seiVazio('c1', 2026), link: 'L1' };
    banco.gravar('sei', registro);
    let n = 0;
    const ctx = { banco, coordena: true, areas: [], usuario: 'Fulano', agora: '2026-11-28T12:00:00.000Z', hoje: '2026-11-28', novoId: () => `h${++n}`, reposicionar: fichas.reposicionarFichas };
    const l = (): LinhaProducao => banco.listar('linhas')[0];
    const historico = (): HistoricoLinha[] => banco.listar('linha_historico');
    const conferir = (d: Doc[] = docs): number => {
      banco.gravar('sei_leituras', sei.leituraSei(registro, ler(d, opcoes.tipo), 'Fulano', 'T', null));
      return servidor.aplicarLeituraSei(ctx, 'c1', '23282.007674/2026-69').preenchidos;
    };
    const pedir = (op: string, d: object = {}) => servidor.executarLinha(ctx, { op, id: 'c1#1', etapa: l()?.etapa, ...d });
    const registrar = () => pedir('registrar', { contratacao: 'c1', caminho: opcoes.caminho ?? 'licitacao', etapa: opcoes.etapa ?? 2, desde: '2026-11-01' });
    if (opcoes.registrar !== false) registrar();
    const marcados = () => Object.keys(l().itens).sort();
    return { banco, ctx, l, historico, conferir, pedir, registrar, marcados };
  }

  it('processo real: preenche o que não tem dúvida, na etapa certa, com a data de inclusão da 1ª versão', () => {
    const a = ambiente(REAL);
    const n = a.conferir();
    expect(a.marcados()).toEqual(['autoriza_etp_tr', 'dfd', 'dotacao', 'etp', 'manifestacao', 'mapa', 'minuta_contrato', 'minuta_edital', 'minutas_revistas', 'parecer', 'pesquisa', 'tr']);
    expect(n).toBe(12);
    expect(a.l().itens.tr).toMatchObject({ situacao: 'feito', incluido_em: '2026-08-25', automatico: true, por: 'Fulano' });
    expect(a.l().itens.minutas_revistas!.incluido_em).toBe('2026-11-09');
    // A etapa e o Status não mudam
    expect(a.l()).toMatchObject({ etapa: 2, desde: '2026-11-01' });
    expect(a.banco.listar('fichas')[0].status).toBe('1 - Em planejamento');
    expect(a.historico().find((h) => h.item === 'etp')).toMatchObject({ dia: '2026-07-09', etapa_para: 2 });
  });

  it('não preenche o que tem dúvida: portaria, aprovação motivada, publicação, contrato', () => {
    const a = ambiente([...REAL, ['Contrato', 'DCCA'], ['Termo de Homologação', 'PROADI']]);
    a.conferir();
    for (const chave of ['portaria', 'autoriza_contratacao', 'publicado', 'sessao', 'homologacao', 'fecho', 'valor', 'tr_final']) expect(a.l().itens[chave], chave).toBeUndefined();
  });

  it('a abertura entra no histórico uma vez, mesmo sem etapa (conferido por outra área: não registra a etapa)', () => {
    const a = ambiente(REAL, { registrar: false });
    a.ctx.coordena = false;
    expect(a.conferir()).toBe(0);
    a.conferir();
    expect(a.historico()).toMatchObject([{ tipo: 'abertura', dia: '2026-05-27', para: '23282.007674/2026-69', usuario: 'Fulano' }]);
    // Ao registrar a etapa, os itens já vêm da leitura
    a.ctx.coordena = true;
    a.registrar();
    expect(a.l().itens.etp).toBeTruthy();
  });

  it('conferir de novo não repete nem troca o que já está marcado', () => {
    const a = ambiente(REAL);
    a.conferir();
    const antes = a.historico().length;
    expect(a.conferir()).toBe(0);
    expect(a.historico()).toHaveLength(antes);
  });

  it('não remarca o que uma pessoa desmarcou nem troca um "não se aplica"', () => {
    const a = ambiente(REAL);
    a.pedir('marcar', { item: 'mapa', situacao: 'na', motivo: 'dispensado neste caso' });
    a.conferir();
    a.pedir('marcar', { item: 'etp', situacao: '' });
    expect(a.conferir()).toBe(0);
    expect(a.l().itens.etp).toBeUndefined();
    expect(a.l().itens.mapa!.situacao).toBe('na');
  });

  it('depois de voltar a etapa, só vale documento incluído depois da volta', () => {
    const a = ambiente(REAL, { etapa: 5 });
    a.conferir();
    a.pedir('voltar', { para: 3, motivo: 'minuta refeita por completo' });
    expect(a.conferir()).toBe(0);
    expect(a.l().itens.minuta_contrato).toBeUndefined();
    expect(a.l().itens.etp).toBeTruthy();
  });

  it('documento sem link ou de nome genérico não é preenchido sozinho', () => {
    const a = ambiente([['!Estudo Técnico Preliminar', 'DAPC'], ['Matriz', 'DAPC']]);
    expect(a.conferir()).toBe(0);
    expect(a.l().itens).toEqual({});
    // mas a pessoa pode escolher um deles
    const numero = a.banco.listar('sei_leituras')[0].docs.find((d: { pista: string }) => d.pista === 'etp').numero;
    expect(a.pedir('marcar', { item: 'etp', situacao: 'feito', documento: numero }).ok).toBe(true);
  });

  it('suspensa ou cancelada: não preenche', () => {
    const a = ambiente(REAL);
    a.banco.gravar('fichas', { ...a.banco.listar('fichas')[0], status: '5 - Suspenso' });
    expect(a.conferir()).toBe(0);
    expect(a.l().itens).toEqual({});
  });

  it('caminho a definir: vem da modalidade da ficha ou do tipo do processo com a minuta; com dúvida, fica a definir', () => {
    const caminho = (docs: Doc[], o: object) => {
      const a = ambiente(docs, { caminho: 'a_definir', ...o });
      a.conferir();
      return a.l().caminho;
    };
    const etp: Doc = ['Estudo Técnico Preliminar', 'DAPC'];
    expect(caminho([etp], { modalidade: 'Pregão (SRP)' })).toBe('srp');
    expect(caminho([['Ofício 1', 'CCA']], { modalidade: 'Pregão (SRP)' })).toBe('a_definir'); // sem ETP
    expect(caminho([etp], {})).toBe('a_definir'); // pregão pode ser SRP
    expect(caminho(REAL, {})).toBe('licitacao');
    expect(caminho([etp, ['Minuta - Ata de Registro de Preços', 'DCCA']], {})).toBe('srp');
    expect(caminho([etp], { modalidade: 'Inexigibilidade' })).toBe('a_definir');
    expect(caminho([etp, ['Minuta - Contrato', 'DCCA']], { modalidade: 'Inexigibilidade' })).toBe('direta');
  });

  it('modalidade desfeita por uma pessoa não volta sozinha', () => {
    const a = ambiente(REAL, { caminho: 'a_definir' });
    a.conferir();
    a.pedir('marcar', { item: 'modalidade', situacao: '' });
    a.conferir();
    expect(a.l().caminho).toBe('a_definir');
  });

  it('as regras dos itens são iguais no servidor e na tela', () => {
    for (const c of Object.keys(CAMINHOS) as Caminho[]) {
      for (const e of COLUNAS) for (const i of itensDaEtapa(c, e)) expect(servidor.regraDoItemSei(i.chave, c), `${c} ${i.chave}`).toEqual(regraDoItem(i.chave, c));
    }
  });

  it('sem etapa: a Coordenação confere e a demanda é registrada na etapa sugerida', () => {
    const casos: [Doc[], string, number, string, string][] = [
      // documentos, modalidade, etapa, desde, caminho
      [[['Despacho Comum', 'CCA']], '', 1, '2026-05-27', 'a_definir'], // só a abertura
      [[['Ofício 13', 'CCA', '01/06/2026']], '', 1, '2026-05-27', 'a_definir'],
      [ate('Estudo'), '', 2, '2026-07-09', 'a_definir'],
      [REAL, '', 6, '2026-11-18', 'licitacao'],
      [ate('Estudo'), 'Pregão (SRP)', 2, '2026-07-09', 'srp'], // a modalidade da ficha define o caminho
    ];
    for (const [docs, modalidade, etapa, desde, caminho] of casos) {
      const a = ambiente(docs, { registrar: false, modalidade });
      a.conferir();
      expect(a.l(), `${docs.length} ${modalidade}`).toMatchObject({ etapa, desde, caminho });
      expect(a.historico().find((h) => h.tipo === 'inicio')).toMatchObject({ motivo: 'registrado ao conferir no SEI', dia: desde });
      expect(a.historico().find((h) => h.tipo === 'abertura')!.dia).toBe('2026-05-27');
    }
    const a = ambiente(REAL, { registrar: false });
    a.conferir();
    expect(a.banco.listar('fichas')[0].status).toBe('3 - Seleção de fornecedor');
    expect(a.l().itens.etp).toMatchObject({ automatico: true });
  });

  it('Status 0 com o número do processo na ficha: o processo já foi aberto, entra na linha (16/12/2026)', () => {
    const a = ambiente(REAL, { registrar: false });
    a.banco.gravar('fichas', { ...a.banco.listar('fichas')[0], status: '0 - Sem processo', processo_contratacao: '23282.007674/2026-69' });
    a.conferir();
    expect(a.l()).toMatchObject({ etapa: 6, caminho: 'licitacao' });
    expect(a.banco.listar('fichas')[0].status).toBe('3 - Seleção de fornecedor');
  });

  it('não registra: caminho com dúvida em etapa adiantada, Status 0 sem processo, suspensa, ou já com etapa', () => {
    const duvida = ambiente([['Estudo Técnico Preliminar', 'DAPC'], ['Ato', 'CCA']], { registrar: false, modalidade: 'Inexigibilidade' });
    duvida.conferir();
    expect(duvida.l()).toMatchObject({ etapa: 2, caminho: 'a_definir' }); // o Ato só conta no caminho sem disputa
    const semCaminho = ambiente([['Edital', 'SAD']], { registrar: false });
    expect(semCaminho.conferir()).toBe(0);
    expect(semCaminho.l()).toBeUndefined();
    for (const status of ['0 - Sem processo', '4 - Concluído', '5 - Suspenso']) {
      const a = ambiente(REAL, { registrar: false });
      a.banco.gravar('fichas', { ...a.banco.listar('fichas')[0], status, processo_contratacao: '' });
      a.conferir();
      expect(a.l(), status).toBeUndefined();
    }
    const ja = ambiente(REAL);
    ja.conferir();
    expect(ja.l().etapa).toBe(2);
  });

  it('corrigir a etapa registrada errada mantém os itens e acerta o Status', () => {
    const a = ambiente(REAL, { registrar: false });
    a.conferir();
    const itens = Object.keys(a.l().itens).length;
    expect(a.pedir('corrigir_etapa', { para: 6, desde: '2026-11-01' }).ok).toBe(false);
    expect(a.pedir('corrigir_etapa', { para: 5, desde: '2026-12-31' }).ok).toBe(false);
    expect(a.pedir('corrigir_etapa', { para: 5, desde: '2026-10-26' }).ok).toBe(true);
    expect(a.l()).toMatchObject({ etapa: 5, desde: '2026-10-26' });
    expect(Object.keys(a.l().itens)).toHaveLength(itens);
    expect(a.banco.listar('fichas')[0].status).toBe('2 - Preparação');
    a.ctx.coordena = false;
    expect(a.pedir('corrigir_etapa', { para: 4, desde: '2026-10-26' }).ok).toBe(false);
  });

  it('a etapa sugerida é igual no servidor e na tela', () => {
    for (const c of Object.keys(CAMINHOS).filter((x) => x !== 'a_definir') as Caminho[]) {
      for (let n = 1; n <= REAL.length; n++) {
        const l = ler(REAL.slice(0, n));
        const doServidor = servidor.etapaPelaLeitura(l, c);
        const daTela = etapaSugerida(l, c);
        // A tela sugere a Abertura pelo ofício/DFD; o servidor, pela própria abertura do processo
        expect(doServidor?.etapa ?? 1, `${c} ${n}`).toBe(daTela?.etapa ?? 1);
      }
    }
  });
});
