// Testes da tela Cadastros: backend/cadastros_nucleo.js (regras no servidor) e dominio/cadastros.ts.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { formatarCpf, nomesSemUsuario, ocultarCpf, usoDosIntegrantes } from './cadastros';
import { fichaPadrao } from './fichas';
import { caminhoInicial, caminhosCadastrados } from './linha';
import type { Cadastro, Contratacao, Ficha, HistoricoLinha } from './tipos';

const require = createRequire(import.meta.url);
const nucleo = require('../../../backend/nucleo.js');
const cad = require('../../../backend/cadastros_nucleo.js');
const linha = require('../../../backend/linha_nucleo.js');
const acesso = require('../../../backend/acesso_nucleo.js');

const ficha = (id: string, f: Partial<Ficha> = {}): Ficha => ({ ...fichaPadrao({ id, ano: 2026 } as Contratacao), criado_em: 'T', atualizado_em: 'T', ...f });
const VALIDOS = ['licitacao', 'srp', 'dispensa_eletronica', 'direta', 'empenho'];

function ambiente(doPca: object[] = [{ nome: 'PROAD', descricao: 'Pró-Reitoria' }, { nome: ' proad ' }, { nome: 'SGP' }, { nome: '' }]) {
  const tabelas = Object.fromEntries(Object.keys(nucleo.ESQUEMA).map((e) => [e, nucleo.tabelaEmMemoria()]));
  const banco = nucleo.bancoDeTabelas(tabelas, 'R');
  let n = 0;
  const pedir = (op: string, dados: object = {}, coordena = true) =>
    cad.executarCadastro(
      { banco, coordena, usuario: 'Coord', agora: 'T2', novoId: () => `k${++n}`, lerPca: () => doPca, caminhosValidos: VALIDOS, caminhosPadrao: linha.caminhosDaModalidade },
      { op, ...dados },
    );
  const opcoes = (id: string): string[] => banco.listar('opcoes').find((o: { id: string }) => o.id === id)?.valores;
  const f = (id: string): Ficha => banco.listar('fichas').find((x: Ficha) => x.id === id);
  return { tabelas, banco, pedir, opcoes, f, itens: (): Cadastro[] => banco.listar('cadastros') };
}

describe('unidades e modalidades', () => {
  it('só a Coordenação; operação estranha não quebra', () => {
    const a = ambiente();
    expect(a.pedir('copiar', { tipo: 'unidade' }, false).codigo).toBe(403);
    for (const op of ['x', 'constructor', '__proto__']) expect(a.pedir(op).ok).toBe(false);
    for (const tipo of ['x', 'constructor', 'integrante']) expect(a.pedir('salvar', { tipo, nome: 'Abc' }).ok).toBe(false);
  });

  it('o aparelho não grava cadastros pela sincronização', () => {
    const a = ambiente();
    const r = nucleo.aplicarOperacoes(a.tabelas, [{ id: 'o', entidade: 'cadastros', registro_id: 'x', operacao: 'criar', payload: { id: 'x' } }], 'T');
    expect(r.resultados[0].ok).toBe(false);
  });

  it('começa com a lista do PCA, uma vez, sem repetidos', () => {
    const a = ambiente();
    expect(a.pedir('copiar', { tipo: 'unidade' })).toMatchObject({ ok: true, quantidade: 2 });
    expect(a.itens()[0]).toMatchObject({ tipo: 'unidade', nome: 'PROAD', descricao: 'Pró-Reitoria', situacao: 'ativo', caminhos: [] });
    expect(a.opcoes('unidades')).toEqual(['PROAD', 'SGP']);
    expect(a.pedir('copiar', { tipo: 'unidade' }).ok).toBe(false);
    expect(ambiente([]).pedir('copiar', { tipo: 'unidade' }).ok).toBe(false);
    const m = ambiente([{ nome: 'Pregão (SRP)' }, { nome: 'Inexigibilidade' }]);
    m.pedir('copiar', { tipo: 'modalidade' });
    expect(m.itens().map((c) => c.caminhos)).toEqual([['srp'], ['direta', 'empenho']]);
  });

  it('incluir, repetir e recusar; inativo sai da lista e continua na ficha', () => {
    const a = ambiente();
    a.banco.gravar('fichas', ficha('c1', { ud: 'SGP' }));
    a.pedir('copiar', { tipo: 'unidade' });
    expect(a.pedir('salvar', { tipo: 'unidade', nome: 'DTI' }).ok).toBe(true);
    expect(a.pedir('salvar', { tipo: 'unidade', nome: ' dti' }).ok).toBe(false);
    expect(a.pedir('salvar', { tipo: 'unidade', nome: 'X' }).ok).toBe(false);
    expect(a.pedir('salvar', { tipo: 'unidade', nome: 'Y'.repeat(81) }).ok).toBe(false);
    expect(a.pedir('salvar', { tipo: 'unidade', id: 'nao', nome: 'Abc' }).ok).toBe(false);
    const sgp = a.itens().find((c) => c.nome === 'SGP')!;
    a.pedir('salvar', { tipo: 'unidade', id: sgp.id, nome: 'SGP', situacao: 'inativo' });
    expect(a.opcoes('unidades')).toEqual(['DTI', 'PROAD']);
    expect(a.f('c1').ud).toBe('SGP');
    expect(a.pedir('salvar', { tipo: 'unidade', nome: 'SGP' }).erro).toContain('inativa');
  });

  it('renomear atualiza só as fichas que usam o nome', () => {
    const a = ambiente();
    a.banco.gravar('fichas', ficha('c1', { ud: 'SGP', status: '1 - Em planejamento', ordem: 3 }));
    a.banco.gravar('fichas', ficha('c2', { ud: 'PROAD', modalidade: 'SGP' }));
    a.pedir('copiar', { tipo: 'unidade' });
    const sgp = a.itens().find((c) => c.nome === 'SGP')!;
    expect(a.pedir('salvar', { tipo: 'unidade', id: sgp.id, nome: 'SUGEP' })).toMatchObject({ ok: true, fichas: 1 });
    expect(a.f('c1')).toMatchObject({ ud: 'SUGEP', status: '1 - Em planejamento', ordem: 3 });
    expect(a.f('c2')).toMatchObject({ ud: 'PROAD', modalidade: 'SGP' });
  });

  it('modalidade precisa de caminho válido; o cadastro vale no servidor e na tela', () => {
    const a = ambiente();
    expect(a.pedir('salvar', { tipo: 'modalidade', nome: 'Leilão', caminhos: [] }).ok).toBe(false);
    expect(a.pedir('salvar', { tipo: 'modalidade', nome: 'Leilão', caminhos: ['a_definir', 'x'] }).ok).toBe(false);
    expect(a.pedir('salvar', { tipo: 'modalidade', nome: 'Leilão', caminhos: ['licitacao', 'licitacao', 'x'] }).ok).toBe(true);
    expect(a.itens()[0].caminhos).toEqual(['licitacao']);
    expect(caminhosCadastrados(a.itens(), 'Leilão')).toEqual(['licitacao']);
    expect(caminhosCadastrados(a.itens(), 'Pregão (SRP)')).toEqual(['srp']); // fora do cadastro: pelo texto
    expect(caminhoInicial(a.itens(), 'Leilão')).toBe('licitacao');
    expect(caminhoInicial(a.itens(), '')).toBe('');
    expect(caminhoInicial([], 'Inexigibilidade')).toBe('direta');
    // No servidor, ao definir a modalidade
    const c = { id: 'p1', pgc: '1/2026', ano: 2026, objeto: '', situacao_pncp: 'no_plano' } as Contratacao;
    a.banco.gravar('contratacoes', { ...c, criado_em: 'T', atualizado_em: 'T' });
    a.banco.gravar('fichas', ficha('p1', { status: '1 - Em planejamento' }));
    let k = 0;
    const l = (op: string, d: object) =>
      linha.executarLinha({ banco: a.banco, coordena: true, areas: [], usuario: 'x', agora: 'T', hoje: '2026-11-30', novoId: () => `h${++k}`, reposicionar: () => [] }, { op, id: 'p1#1', etapa: 2, ...d });
    l('registrar', { contratacao: 'p1', caminho: 'a_definir', etapa: 2, desde: '2026-11-01' });
    l('marcar', { item: 'etp', situacao: 'feito' });
    expect(l('modalidade', { modalidade: 'Leilão', caminho: 'srp' }).ok).toBe(false);
    expect(l('modalidade', { modalidade: 'Leilão', caminho: 'licitacao' }).ok).toBe(true);
  });
});

describe('nomes das fichas e usuários', () => {
  it('mudou o nome do usuário: fichas e observações dele acompanham; o resto do histórico fica', () => {
    const a = ambiente();
    a.banco.gravar('fichas', ficha('c1', { integrante_titular: 'Ana', integrante_suplente: 'Bruno' }));
    a.banco.gravar('fichas', ficha('c2', { integrante_titular: 'Bruno', integrante_suplente: 'Ana' }));
    const h = { contratacao: 'c1', linha: 1, data: 'T', etapa_de: 0, etapa_para: 0, dia: '', item: '', de: '', para: '', motivo: 'x', criado_em: 'T', atualizado_em: 'T' };
    a.banco.gravar('linha_historico', { ...h, id: 'h1', tipo: 'anotacao', usuario: 'Ana' });
    a.banco.gravar('linha_historico', { ...h, id: 'h2', tipo: 'conclusao', usuario: 'Ana' });
    expect(cad.renomearIntegrante({ banco: a.banco, agora: 'T2' }, 'Ana', 'Aninha')).toBe(2);
    expect(a.f('c1')).toMatchObject({ integrante_titular: 'Aninha', integrante_suplente: 'Bruno' });
    expect(a.f('c2')).toMatchObject({ integrante_titular: 'Bruno', integrante_suplente: 'Aninha' });
    expect(a.banco.listar('linha_historico').map((x: HistoricoLinha) => x.usuario)).toEqual(['Aninha', 'Ana']);
  });

  it('trocar nome sem usuário por um da lista; nunca titular e suplente iguais', () => {
    const a = ambiente();
    a.banco.gravar('opcoes', { id: 'integrantes', valores: ['Ana', 'Bruno'], criado_em: 'T', atualizado_em: 'T' });
    a.banco.gravar('fichas', ficha('c1', { integrante_titular: 'Aninha' }));
    expect(a.pedir('trocar_nome', { de: 'Aninha', para: 'Zé' }).ok).toBe(false);
    expect(a.pedir('trocar_nome', { de: 'Bruno', para: 'Ana' }).ok).toBe(false);
    expect(a.pedir('trocar_nome', { de: '', para: 'Ana' }).ok).toBe(false);
    expect(a.pedir('trocar_nome', { de: 'Aninha', para: 'Ana' }, false).codigo).toBe(403);
    expect(a.pedir('trocar_nome', { de: 'Aninha', para: 'Ana' })).toMatchObject({ ok: true, fichas: 1 });
    a.banco.gravar('fichas', ficha('c2', { integrante_titular: 'Ana', integrante_suplente: 'Aninha' }));
    expect(a.pedir('trocar_nome', { de: 'Aninha', para: 'Ana' }).ok).toBe(false);
  });

  it('contas da tela', () => {
    const fs = [
      ficha('1', { status: '1 - Em planejamento', integrante_titular: 'Ana', integrante_suplente: 'Bruno' }),
      ficha('2', { status: '4 - Concluído', integrante_titular: 'Ana' }),
      ficha('3', { status: '5 - Suspenso', integrante_titular: 'Zé', integrante_suplente: 'Zé' }),
    ];
    expect(usoDosIntegrantes(fs).get('Ana')).toEqual({ titular: 1, suplente: 0 });
    expect(nomesSemUsuario(fs, ['Ana', 'Bruno'])).toEqual([{ nome: 'Zé', fichas: 1 }]);
  });
});

describe('pessoas (F10): CPF e SIAPE na tela Usuários', () => {
  const CPF = '52998224725'; // número de exemplo, com dígitos válidos
  const ctx = () => {
    const auditoria: string[][] = [];
    return {
      auditoria, usuarios: nucleo.tabelaEmMemoria(), sessoes: nucleo.tabelaEmMemoria(), auditar: (l: string[]) => void auditoria.push(l), agora: '2026-11-30T12:00:00.000Z', hoje: '2026-11-30',
      cripto: { sha256: (t: string) => t, aleatorioHex: (k: number) => Math.random().toString(16).slice(2).padEnd(k, '0').slice(0, k) },
    };
  };
  const admin = { id: 'a', login: 'admin', poderes: { coordena: true, gerencia: true } };
  const coord = { id: 'c', login: 'coord', poderes: { coordena: true, gerencia: false } };
  const preparar = () => {
    const x = ctx();
    const criar = (nome: string, login: string, areas: string[]) => acesso.salvarUsuario(x, admin, { nome, login, nivel: 'servidor', areas });
    const ana = criar('Ana', 'ana', ['DAPC']);
    const davi = criar('Davi', 'davi', ['DILIC']).usuario;
    const salvar = (dados: object, quem: object = admin) => acesso.salvarUsuario(x, quem, dados);
    return { x, ana: ana.usuario, senha: ana.senha_provisoria, davi, salvar };
  };

  it('só o Administrador vê o CPF; a Coordenação vê o SIAPE; nada vaza no login nem na auditoria', () => {
    const { x, ana, senha, salvar } = preparar();
    expect(salvar({ ...ana, cpf: '529.982.247-25', siape: '1234567' }, coord).codigo).toBe(403);
    expect(salvar({ ...ana, cpf: '529.982.247-25', siape: '1234567' }).usuario).toMatchObject({ cpf: CPF, siape: '1234567', tem_cpf: true });
    const daCoordenacao = acesso.listarUsuarios(x, coord).usuarios.find((u: { id: string }) => u.id === ana.id);
    expect(daCoordenacao.siape).toBe('1234567');
    expect(daCoordenacao.cpf).toBeUndefined();
    expect(JSON.stringify(acesso.listarUsuarios(x, coord))).not.toContain(CPF);
    expect(acesso.listarUsuarios(x, admin).usuarios.find((u: { id: string }) => u.id === ana.id).cpf).toBe(CPF);
    expect(JSON.stringify([acesso.entrar(x, 'ana', senha), x.auditoria])).not.toContain(CPF);
    // Salvar sem mandar o CPF (ex.: só desativar) não apaga o número
    salvar({ id: ana.id, nome: 'Ana', login: 'ana', nivel: 'servidor', areas: ['DAPC'] });
    expect(acesso.listarUsuarios(x, admin).usuarios.find((u: { id: string }) => u.id === ana.id).cpf).toBe(CPF);
    expect(x.auditoria.some((l) => l.join(' ').includes('CPF'))).toBe(true); // diz QUE mudou, nunca o número
  });

  it('não são dados que o aparelho baixa', () => {
    const campos = Object.values(nucleo.ESQUEMA as Record<string, { campos: string[][] }>).flatMap((e) => e.campos.map((c) => c[0]));
    expect(campos).not.toContain('cpf');
    expect(campos).not.toContain('siape');
  });

  it('confere os números, o e-mail, e não repete', () => {
    const { ana, davi, salvar } = preparar();
    const s = (d: object) => salvar({ ...ana, ...d });
    expect(s({ cpf: '52998224724' }).ok).toBe(false);
    expect(s({ cpf: '111.111.111-11' }).ok).toBe(false);
    expect(s({ cpf: '123' }).ok).toBe(false);
    expect(s({ siape: '12' }).ok).toBe(false);
    expect(s({ email: 'sem-arroba' }).ok).toBe(false);
    expect(s({ integrante: 'x' }).ok).toBe(false);
    expect(s({ cpf: CPF, siape: '1234567', email: 'Ana@Unilab.edu.br' }).usuario).toMatchObject({ email: 'ana@unilab.edu.br' });
    expect(salvar({ ...davi, cpf: CPF }).erro).toContain('Ana');
    expect(salvar({ ...davi, siape: '1234567' }).erro).toContain('Ana');
    expect(s({ cpf: '', siape: '' }).usuario).toMatchObject({ cpf: '', siape: '', tem_cpf: false });
  });

  it('pessoa de outra unidade: sem acesso, sem senha, não entra; está na lista de pessoas', () => {
    const { x, salvar } = preparar();
    expect(salvar({ nome: 'Beto', sem_acesso: true, nivel: '', areas: [] }).erro).toMatch(/unidade/);
    const r = salvar({ nome: 'Beto', nome_completo: 'Roberto Lima', sem_acesso: true, nivel: '', areas: [], unidade: 'PROAD' });
    expect(r.ok).toBe(true);
    expect(r.senha_provisoria).toBeUndefined();
    expect(r.usuario).toMatchObject({ sem_acesso: true, unidade: 'PROAD', nome_completo: 'Roberto Lima' });
    expect(acesso.entrar(x, 'beto', 'x').ok).toBe(false);
    expect(acesso.resetarSenha(x, admin, r.usuario.id).ok).toBe(false);
    expect(acesso.registrarVerComo(x, admin, r.usuario.id).erro).toMatch(/não tem acesso/); // 07/12/2026: fora do "Ver como…"
    expect(acesso.opcoesPessoas(x).valores).toEqual(['Ana', 'Beto', 'Davi']);
    // 10/12/2026: nome completo ao lado do vocativo (só de quem tem)
    expect(acesso.opcoesPessoasNomes(x).valores).toContain('Beto\tRoberto Lima');
    expect(acesso.opcoesIntegrantes(x).valores).toEqual(['Ana']); // administrativo: CCA e DAPC
    // Dar acesso depois: precisa de usuário e gera a provisória
    expect(salvar({ ...r.usuario, sem_acesso: false, login: '', nivel: 'servidor' }).ok).toBe(false);
    const comAcesso = salvar({ ...r.usuario, sem_acesso: false, login: 'beto', nivel: 'servidor' });
    expect(comAcesso.senha_provisoria).toBeTruthy();
    expect(acesso.entrar(x, 'beto', comAcesso.senha_provisoria).ok).toBe(true);
    // Tirar o acesso apaga a senha e derruba as sessões
    salvar({ ...comAcesso.usuario, sem_acesso: true });
    expect(acesso.entrar(x, 'beto', comAcesso.senha_provisoria).ok).toBe(false);
  });

  it('"pode ser integrante" muda a lista dos formulários', () => {
    const { x, ana, davi, salvar } = preparar();
    expect(acesso.opcoesIntegrantes(x).valores).toEqual(['Ana']);
    salvar({ ...davi, integrante: 'SIM' });
    salvar({ ...ana, integrante: 'NAO' });
    expect(acesso.opcoesIntegrantes(x).valores).toEqual(['Davi']);
  });

  it('na tela, a lista esconde parte do CPF', () => {
    expect(formatarCpf(CPF)).toBe('529.982.247-25');
    expect(ocultarCpf(CPF)).toBe('•••.982.247-••');
    expect(formatarCpf('')).toBe('');
  });
});
