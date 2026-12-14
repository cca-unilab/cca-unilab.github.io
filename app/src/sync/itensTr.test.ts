// F20 (14/12/2026): Itens do Termo de Referência — regras do servidor (backend/itens_tr_nucleo.js) e da tela (dominio/itensTr.ts).
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { beforeEach, describe, expect, it } from 'vitest';
import { fichaPadrao } from '../dominio/fichas';
import { alertasDaLista, alertasDoItem, impedimentos, lerQuantidade, lerValor, ordenarItens, quemPreenche, SEM_NOME_TR, situacaoDaListaTr, tabelaDoTr, tabelaEmHtml, tabelaEmTexto, totalDoItem, totalDosItens } from '../dominio/itensTr';
import type { Contratacao, HistoricoTr, ItemTr, ItemTrBase, ListaTr } from '../dominio/tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const tr = require('../../../backend/itens_tr_nucleo.js');

const ATIVO = { situacao: 'ativo', descricao: 'ÁGUA MINERAL NATURAL, TIPO: SEM GÁS', ncm: '2201', margem: 'nao', unidades: ['GARRAFA 1 L', 'GARRAFÃO 20 L'] };
const DAPC = { usuario: 'Ana', areas: ['DAPC'] };
const naoCongelada = () => '';
const item = (m: object = {}) => ({ id: randomUUID(), tipo: 'material', codigo: '445485', grupo: '', descricao: 'Água mineral sem gás', unidade: 'GARRAFA 1 L', quantidade: 10, valor_unitario: 2.5, ...m });

function ambiente() {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R1');
  for (const id of ['c1', 'c2']) {
    const c = { id, pgc: `${id}/2026`, ano: 2026, objeto: 'Água', categoria: 'Material', situacao_pncp: 'no_plano' } as Contratacao;
    banco.gravar('contratacoes', { ...c, criado_em: 'T', atualizado_em: 'T' });
    banco.gravar('fichas', { ...fichaPadrao(c), criado_em: 'T', atualizado_em: 'T', status: '1 - Em planejamento', integrante_titular: 'Ana', valor_pesquisa: 987654, processo_contratacao: '23282.1/2026-11' });
  }
  banco.gravar('equipes', { id: 'e1', contratacao: 'c1', papel: 'demandante', funcao: 'titular', pessoa: 'Dora', situacao: 'ativo', usuario: 'x', criado_em: 'T', atualizado_em: 'T' });
  banco.gravar('equipes', { id: 'e2', contratacao: 'c1', papel: 'administrativo', funcao: 'titular', pessoa: 'Adão', situacao: 'ativo', usuario: 'x', criado_em: 'T', atualizado_em: 'T' });
  const relogio = { hoje: '2026-12-14' };
  const ctx = (q: object = {}) => ({
    banco, coordena: false, areas: [], usuario: '', agora: `${relogio.hoje}T12:00:00.000Z`, hoje: relogio.hoje, novoId: () => randomUUID(),
    sha256: (t: string) => createHash('sha256').update(t).digest('hex'), aleatorio: (n: number) => randomBytes(n).toString('hex').slice(0, n), ...q,
  });
  const dapc = (op: string, dados: object = {}, catalogo: object | null = ATIVO, quem: object = DAPC) => tr.executarItensTr(ctx(quem), { op, contratacao: 'c1', ...dados }, catalogo);
  const link = (chave: string, op: string, dados: object = {}, catalogo: object | null = ATIVO) => tr.executarLinkTr(ctx(), { op, chave, ...dados }, catalogo, naoCongelada);
  const lista = (): ListaTr => banco.listar('listas_tr')[0];
  const itens = (): ItemTr[] => banco.listar('itens_tr');
  const historico = (): HistoricoTr[] => banco.listar('itens_tr_historico');
  return { banco, dapc, link, lista, itens, historico, relogio, ctx };
}

let a: ReturnType<typeof ambiente>;
let chave: string;
beforeEach(() => {
  a = ambiente();
  chave = a.dapc('gerar_link', { pessoa: 'Dora' }).chave;
});

describe('link pessoal do demandante', () => {
  it('vale 15 dias; a planilha guarda só o hash, nunca a chave', () => {
    expect(chave).toMatch(/^[0-9a-f]{40}$/);
    expect(a.lista()).toMatchObject({ id: 'c1', situacao: 'preenchimento', link_pessoa: 'Dora', link_validade: '2026-12-29', link_por: 'Ana' });
    expect(JSON.stringify([a.lista(), a.historico()])).not.toContain(chave);
    a.relogio.hoje = '2026-12-29';
    expect(a.link(chave, 'abrir').ok).toBe(true);
    a.relogio.hoje = '2026-12-30';
    expect(a.link(chave, 'abrir')).toEqual({ ok: false, erro: tr.ERRO_LINK_TR, codigo: 410 });
    // Renovar vale para o mesmo link
    expect(a.dapc('renovar_link').lista.link_validade).toBe('2027-01-14');
    expect(a.link(chave, 'abrir').ok).toBe(true);
  });

  it('cancelar e gerar outro derrubam o anterior; todas as recusas são iguais', () => {
    const outra = a.dapc('gerar_link', { pessoa: 'Dora' }).chave;
    expect(a.link(chave, 'abrir').codigo).toBe(410);
    expect(a.link(outra, 'abrir').ok).toBe(true);
    a.dapc('cancelar_link');
    const recusas = [outra, '', 'x', null, '0'.repeat(40), { a: 1 }].map((c) => a.link(c as string, 'abrir'));
    for (const r of recusas) expect(r).toEqual({ ok: false, erro: tr.ERRO_LINK_TR, codigo: 410 });
  });

  it('depois da virada do ano, vale só na demanda nova: cancelado nela, não volta a valer na encerrada', () => {
    a.banco.gravar('listas_tr', { ...a.lista(), id: 'c2', ano: 2027 });
    a.banco.gravar('fichas', { ...a.banco.listar('fichas').find((f: { id: string }) => f.id === 'c1'), status: '7 - Levada' });
    expect(a.link(chave, 'abrir').pgc).toBe('c2/2026');
    expect(a.dapc('cancelar_link', { contratacao: 'c2' }).ok).toBe(true);
    expect(a.link(chave, 'abrir').codigo).toBe(410);
  });

  it('incluir e excluir sem parar não enche a planilha', () => {
    for (let i = 0; i < 1000; i++) a.banco.gravar('itens_tr', { ...item(), id: `x${i}`, contratacao: 'c1', situacao: 'excluido', criado_em: 'T', atualizado_em: 'T' });
    expect(a.link(chave, 'salvar_item', { item: item() }).erro).toMatch(/limite/);
  });

  it('não depende da equipe cadastrada: qualquer nome, ou nenhum', () => {
    expect(tr.SEM_NOME_TR).toBe(SEM_NOME_TR);
    expect(a.dapc('gerar_link', { pessoa: 'Zé' }).lista.link_pessoa).toBe('Zé');
    const r = a.dapc('gerar_link', { contratacao: 'c2', pessoa: '  ' });
    expect(r.lista.link_pessoa).toBe('Demandante');
    expect(a.link(r.chave, 'abrir').pessoa).toBe('Demandante');
    expect([quemPreenche('Demandante'), quemPreenche('Zé')]).toEqual(['o demandante', 'Zé']);
  });

  it('entrega só a demanda dele, sem dados da equipe', () => {
    a.link(chave, 'salvar_item', { item: item() });
    const r = a.link(chave, 'abrir');
    expect(Object.keys(r).sort()).toEqual(['enviada_em', 'itens', 'objeto', 'observacao', 'ok', 'pessoa', 'pgc', 'processo', 'situacao', 'validade']);
    expect(Object.keys(r.itens[0]).sort()).toEqual([...tr.CAMPOS_ITEM_LINK_TR].sort());
    const texto = JSON.stringify(r);
    for (const proibido of ['Ana', 'Adão', '987654', 'link_hash', 'c2/2026', a.lista().link_hash]) expect(texto).not.toContain(proibido);
  });

  it('não faz nada além do preenchimento, nem em item de outra demanda', () => {
    for (const op of ['validar', 'devolver', 'gerar_link', 'renovar_link', 'pedir_correcao', 'constructor', '__proto__', undefined]) expect(a.link(chave, op as string).ok).toBe(false);
    const alheio = a.dapc('salvar_item', { contratacao: 'c2', item: item() }).item;
    expect(a.link(chave, 'salvar_item', { item: item({ id: alheio.id }) }).ok).toBe(false);
    expect(a.link(chave, 'retirar_item', { item: alheio.id }).ok).toBe(false);
    // O nome de quem alterou vem do link, não do pedido; e campos do catálogo não são aceitos do aparelho
    a.link(chave, 'salvar_item', { usuario: 'Reitor', contratacao: 'c2', item: item({ catalogo: 'inativo', margem: 'sim', contratacao: 'c2', alterado_por: 'Reitor' }) });
    expect(a.itens().find((i) => i.contratacao === 'c1')).toMatchObject({ alterado_por: 'Dora', catalogo: 'ativo', margem: 'nao' });
  });
});

describe('itens', () => {
  it('repetir o pedido não duplica; excluir guarda o registro', () => {
    const i = item();
    a.link(chave, 'salvar_item', { item: i });
    expect(a.link(chave, 'salvar_item', { item: { ...i, quantidade: 12 } }).itens).toHaveLength(1);
    expect(a.link(chave, 'retirar_item', { item: i.id }).itens).toHaveLength(0);
    expect(a.itens()[0]).toMatchObject({ situacao: 'retirado', quantidade: 12 });
    expect(a.link(chave, 'salvar_item', { item: i }).ok).toBe(false);
  });

  it('confere código, unidade, quantidade inteira e duas casas decimais', () => {
    const recusa = (m: object, catalogo: object = ATIVO) => a.link(chave, 'salvar_item', { item: item(m) }, catalogo).erro;
    expect(recusa({}, { ...ATIVO, situacao: 'nao_encontrado' })).toContain('não existe');
    expect(recusa({ codigo: "1'" })).toContain('CATMAT');
    expect(recusa({ tipo: 'x' })).toBeTruthy();
    expect(recusa({ unidade: 'CAIXA' })).toContain('unidades do catálogo');
    expect(recusa({ quantidade: 1.5 })).toContain('inteiro');
    expect(recusa({ quantidade: 0 })).toContain('inteiro');
    expect(recusa({ valor_unitario: 1.234 })).toContain('duas casas');
    expect(recusa({ valor_unitario: -1 })).toBeTruthy();
    expect(recusa({ descricao: ' ' })).toContain('descrição');
    expect(recusa({ grupo: '0' })).toContain('grupo');
    expect(recusa({ id: 'abc' })).toBeTruthy();
    expect(recusa({ valor_unitario: 1234.56, grupo: '2' })).toBeUndefined();
    // Catálogo fora do ar: aceita, marcado como não conferido
    expect(recusa({ unidade: 'CAIXA' }, tr.CATALOGO_NAO_CONFERIDO)).toBeUndefined();
  });

  it('muda de lugar dentro do grupo, gravando só o item', () => {
    const [x, y, z, g] = ['x', 'y', 'z', 'g'].map((descricao) => item({ descricao, grupo: descricao === 'g' ? '1' : '' }));
    for (const i of [x, y, z, g]) a.link(chave, 'salvar_item', { item: i });
    const ordem = (r: { itens: ItemTrBase[] }) => r.itens.map((i) => i.descricao).join('');
    expect(ordem(a.link(chave, 'abrir'))).toBe('gxyz');
    expect(ordem(a.link(chave, 'mover_item', { item: z.id, posicao: 0 }))).toBe('gzxy');
    expect(ordem(a.link(chave, 'mover_item', { item: z.id, posicao: 1 }))).toBe('gxzy');
    expect(ordem(a.link(chave, 'mover_item', { item: x.id, posicao: 2 }))).toBe('gzyx');
  });
});

describe('envio, devolução e validação', () => {
  it('enviada, fica bloqueada para o demandante; a DAPC corrige com registro de quem mudou', () => {
    const i = item();
    a.link(chave, 'salvar_item', { item: i });
    expect(a.dapc('salvar_item', { item: i }).erro).toContain('com o demandante');
    expect(a.dapc('validar').erro).toContain('com o demandante');
    expect(a.link(chave, 'enviar')).toMatchObject({ ok: true, situacao: 'enviada' });
    expect(a.link(chave, 'enviar').ok).toBe(true); // repetido por falha de internet
    expect(a.historico().filter((h) => h.acao === 'enviada')).toHaveLength(1);
    for (const [op, d] of [['salvar_item', { item: i }], ['retirar_item', { item: i.id }], ['mover_item', { item: i.id, posicao: 0 }]] as const) expect(a.link(chave, op, d).erro).toContain('já foi enviada');
    a.dapc('salvar_item', { item: { ...i, valor_unitario: 3 } });
    expect(a.itens()[0]).toMatchObject({ valor_unitario: 3, alterado_por: 'Ana', criado_por: 'Dora' });
    expect(a.historico().find((h) => h.acao === 'item_corrigido')).toMatchObject({ usuario: 'Ana', item: i.id, detalhe: 'valor unitário: 2.5 → 3' });
  });

  it('devolvida com o item marcado: ele corrige, reenvia, e a DAPC valida', () => {
    const i = item();
    a.link(chave, 'salvar_item', { item: i });
    expect(a.dapc('devolver', { observacao: 'x' }).ok).toBe(false);
    a.link(chave, 'enviar');
    expect(a.dapc('devolver').erro).toContain('marque os itens');
    a.dapc('pedir_correcao', { item: i.id, observacao: 'Conferir o valor' });
    expect(a.dapc('validar').erro).toContain('marcado para correção');
    a.relogio.hoje = '2026-12-20';
    expect(a.dapc('devolver').lista).toMatchObject({ situacao: 'devolvida', link_validade: '2027-01-04' });
    expect(a.link(chave, 'abrir').itens[0]).toMatchObject({ correcao: 'pedida', observacao: 'Conferir o valor' });
    expect(a.link(chave, 'enviar').erro).toContain('Falta corrigir 1 item');
    expect(a.link(chave, 'salvar_item', { item: { ...i, valor_unitario: 4 } }).itens[0].correcao).toBe('feita');
    a.link(chave, 'enviar');
    expect(a.dapc('validar').lista).toMatchObject({ situacao: 'validada', validada_por: 'Ana' });
    expect(a.dapc('salvar_item', { item: i }).erro).toContain('Reabra');
    expect(a.dapc('reabrir').lista).toMatchObject({ situacao: 'enviada', validada_por: '' });
    expect(a.dapc('salvar_item', { item: i }).ok).toBe(true);
  });

  it('não envia nem valida com impedimento', () => {
    expect(a.link(chave, 'enviar').erro).toContain('não tem itens');
    a.link(chave, 'salvar_item', { item: item({ valor_unitario: '' }) });
    expect(a.link(chave, 'enviar').erro).toContain('falta o valor');
    a.dapc('cancelar_link');
    expect(a.dapc('validar').erro).toContain('falta o valor');
  });

  it('a DAPC preenche sozinha, sem link; e só a DAPC e a Coordenação entram', () => {
    expect(a.dapc('salvar_item', { contratacao: 'c2', item: item() }).ok).toBe(true);
    expect(a.dapc('validar', { contratacao: 'c2' }).ok).toBe(true);
    expect(a.dapc('validar', {}, ATIVO, { usuario: 'Zé', areas: ['DILIC'] }).codigo).toBe(403);
    expect(a.dapc('gerar_link', { pessoa: 'Dora' }, ATIVO, { usuario: 'Coord', coordena: true }).ok).toBe(true);
    expect(a.dapc('toString').ok).toBe(false);
  });

  it('demanda cancelada ou encerrada na virada: só consulta', () => {
    const r = tr.executarLinkTr(a.ctx(), { op: 'salvar_item', chave, item: item() }, ATIVO, () => 'Encerrada.');
    expect(r).toEqual({ ok: false, erro: 'Encerrada.' });
    a.banco.gravar('fichas', { ...a.banco.listar('fichas')[0], status: '6 - Cancelado' });
    expect(a.link(chave, 'salvar_item', { item: item() }).erro).toContain('cancelada');
    expect(a.dapc('cancelar_link').ok).toBe(true);
  });
});

describe('catálogo do Compras.gov.br', () => {
  it('material: situação, margem (vazia = sem informação) e várias unidades', () => {
    const json = (m: object) => ({ resultado: [{ codigoItem: 445485, codigoPdm: 99, descricaoItem: 'ÁGUA , TIPO: SEM GÁS ', statusItem: true, codigo_ncm: null, aplica_margem_preferencia: null, ...m }] });
    expect(tr.lerItemCatalogoTr('material', '445485', json({}))).toMatchObject({ situacao: 'ativo', descricao: 'ÁGUA, TIPO: SEM GÁS', margem: 'sem_informacao', pdm: '99' });
    expect(tr.lerItemCatalogoTr('material', '445485', json({ statusItem: false, aplica_margem_preferencia: true }))).toMatchObject({ situacao: 'inativo', margem: 'sim' });
    expect(tr.lerItemCatalogoTr('material', '445485', { resultado: [] }).situacao).toBe('nao_encontrado');
    expect(tr.lerItemCatalogoTr('material', '445485', null).situacao).toBe('nao_conferido');
    const u = (nome: string, cap: number, medida: string | null, ok = true) => ({ nomeUnidadeFornecimento: nome, capacidadeUnidadeFornecimento: cap, siglaUnidadeMedida: medida, statusUnidadeFornecimentoPdm: ok });
    expect(tr.lerUnidadesCatalogoTr('material', { resultado: [u('LITRO', 0, ''), u('FRASCO', 1.7, 'KG'), u('LITRO', 0, ''), u('CAIXA', 2, 'L', false)] })).toEqual(['LITRO', 'FRASCO 1,7 KG']);
  });

  it('serviço: unidade de medida e margem sempre a conferir', () => {
    expect(tr.lerItemCatalogoTr('servico', '3417', { resultado: [{ codigoServico: 3417, nomeServico: 'Limpeza', statusServico: true }] })).toMatchObject({ situacao: 'ativo', descricao: 'Limpeza', margem: 'sem_informacao' });
    expect(tr.lerUnidadesCatalogoTr('servico', { resultado: [{ siglaUnidadeMedida: 'M2', nomeUnidadeMedida: 'METRO QUADRADO', statusUnidadeMedida: true }] })).toEqual(['METRO QUADRADO']);
  });
});

describe('contas, alertas e tabela (tela)', () => {
  const base = (m: Partial<ItemTrBase>): ItemTrBase => ({ id: randomUUID(), ordem: 1, grupo: '', tipo: 'material', codigo: '1', descricao_oficial: '', descricao: 'Item', unidade: 'UNIDADE', quantidade: 1, valor_unitario: 1, ncm: '', margem: 'nao', catalogo: 'ativo', correcao: '', observacao: '', ...m });

  it('valores digitados', () => {
    const v = (t: string) => { const r = lerValor(t); return 'valor' in r ? r.valor : r.erro.slice(0, 14); };
    expect(['1.234,56', '1234,5', 'R$ 10', '12.5', '1.234', '1.234.567,80', '0,10', '', '2,500'].map(v)).toEqual([1234.56, 1234.5, 10, 12.5, 1234, 1234567.8, 0.1, 0, 2.5]);
    for (const ruim of ['1,234', '12.345.6', '1,2,3', 'abc', '1,2.3', '-5', '12.3456']) expect(typeof v(ruim), ruim).toBe('string');
    expect(lerQuantidade('1.000')).toEqual({ valor: 1000 });
    for (const ruim of ['', '0', '1,5', '1.5', '-1']) expect('erro' in lerQuantidade(ruim), ruim).toBe(true);
  });

  it('somas exatas nos centavos', () => {
    expect(totalDoItem({ quantidade: 3, valor_unitario: 1.1 })).toBe(3.3);
    expect(totalDosItens([{ quantidade: 1, valor_unitario: 0.1 }, { quantidade: 1, valor_unitario: 0.2 }])).toBe(0.3);
    expect(totalDoItem({ quantidade: 7, valor_unitario: 4.35 })).toBe(30.45);
  });

  it('ordem e impedimentos iguais aos do servidor', () => {
    const itens = [base({ ordem: 2, grupo: '10' }), base({ ordem: 3, grupo: '2', catalogo: 'inativo' }), base({ ordem: 1, valor_unitario: 0 }), base({ ordem: 5, grupo: '2' })];
    const o = ordenarItens(itens);
    expect(o.map((i) => i.grupo)).toEqual(['2', '2', '10', '']);
    expect(tr.ordenarItensTr(itens)).toEqual(o);
    expect(impedimentos(o)).toEqual(['Item 1: o código 1 está inativo no catálogo.', 'Item 4: falta o valor unitário.', 'Grupo 10: um grupo precisa de pelo menos 2 itens.']);
    expect(tr.impedimentosTr(o)).toEqual(impedimentos(o));
    expect(tr.impedimentosTr([])).toEqual(impedimentos([]));
  });

  it('alertas de margem', () => {
    expect(alertasDoItem(base({ margem: 'sim' })).map((x) => x.texto)).toEqual(['Possível margem de preferência']);
    const textos = alertasDaLista([base({ grupo: '1', margem: 'sim' }), base({ grupo: '1' }), base({ margem: 'sem_informacao' })]).map((x) => x.texto);
    expect(textos[0]).toContain('só parte dos itens');
    expect(textos[1]).toContain('O item 3 não tem');
  });

  it('situação da lista', () => {
    const l = { situacao: 'preenchimento', link_hash: 'h', link_validade: '2026-12-29' } as ListaTr;
    expect(situacaoDaListaTr(undefined, '2026-12-14')).toBe('nao_iniciada');
    expect(situacaoDaListaTr(l, '2026-12-29')).toBe('demandante');
    expect(situacaoDaListaTr(l, '2026-12-30')).toBe('dapc');
    expect(situacaoDaListaTr({ ...l, situacao: 'enviada' }, '2026-12-30')).toBe('enviada');
  });

  it('tabela com grupo, subtotal e total; HTML escapado', () => {
    const t = tabelaDoTr([base({ grupo: '1', quantidade: 1000, valor_unitario: 1.5, descricao: 'A <b> & "c"\nlinha 2' }), base({ grupo: '1', valor_unitario: 2 }), base({ tipo: 'servico', valor_unitario: 3 })]);
    expect(t.larguras.reduce((x, y) => x + y)).toBe(100);
    expect(t.linhas.map((l) => l.tipo)).toEqual(['cabecalho', 'item', 'item', 'total', 'item', 'total']);
    for (const l of t.linhas) expect(l.celulas.reduce((s, c) => s + (c.colunas ?? 1), 0)).toBe(t.larguras.length);
    expect(t.linhas[1].celulas.map((c) => c.texto)).toEqual(['1', '1', '1', 'A <b> & "c"\nlinha 2', 'UNIDADE', '1.000', '1,50', '1.500,00']);
    expect(t.linhas[3].celulas[1].texto).toBe('1.502,00');
    expect(t.linhas[5].celulas[1].texto).toBe('1.505,00');
    expect(tabelaEmHtml(t)).toContain('A &lt;b&gt; &amp; &quot;c&quot;<br>linha 2');
    for (const l of tabelaEmTexto(t).split('\n')) expect(l.split('\t')).toHaveLength(8);
    const semGrupo = tabelaDoTr([base({})]);
    expect(semGrupo.larguras.reduce((x, y) => x + y)).toBe(100);
    expect(semGrupo.linhas[0].celulas.map((c) => c.texto)).not.toContain('Grupo');
  });
});
