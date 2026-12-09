// Rodapé "Uso do sistema" (09/12/2026): conta feita pelo servidor em backend/uso_nucleo.js.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const uso = require('../../../backend/uso_nucleo.js');

// Fuso fixo de -3 h, como o do servidor (America/Sao_Paulo, sem horário de verão)
const diaDe = (iso: string) => new Date(Date.parse(iso) - 3 * 3600 * 1000).toISOString().slice(0, 10);
const login = (data: string, usuario = 'fulano', acao = 'login') => ({ data, usuario, acao });
const DESDE = '2026-11-30T12:00:00.000Z'; // segunda, 30/11, 9h
const HOJE = '2026-12-09'; // quarta

describe('uso do sistema', () => {
  it('conta os logins de hoje, dos últimos 7 dias e o total, desde o início da contagem', () => {
    const r = uso.estatisticasDeUso(
      [
        login('2026-11-30T11:00:00.000Z'), // antes do início (teste): fora
        login('2026-11-30T13:00:00.000Z'),
        login('2026-12-02T13:00:00.000Z'),
        login('2026-12-03T13:00:00.000Z', 'fulano', 'sair'), // não é login
        login('2026-12-08T14:00:00.000Z'),
        login('2026-12-09T02:00:00.000Z'), // 23h de 08/12 no horário local
        login('2026-12-09T12:00:00.000Z'),
        login('2026-12-09T13:00:00.000Z', 'Admin'), // administrador: fora
      ],
      ['admin'], {}, DESDE, HOJE, diaDe, '2026-12-09T15:00:00.000Z',
    );
    expect(r.hoje).toBe(1);
    expect(r.semana).toBe(3); // 03/12 a 09/12: dois em 08/12 e um hoje
    expect(r.total).toBe(5);
    expect(r.atualizado_em).toBe('2026-12-09T15:00:00.000Z');
  });

  it('média por dia útil: só de segunda a sexta, sem hoje e sem os dias antes do início', () => {
    const r = uso.estatisticasDeUso(
      [login('2026-12-05T13:00:00.000Z'), login('2026-12-07T13:00:00.000Z'), login('2026-12-07T14:00:00.000Z'), login('2026-12-09T13:00:00.000Z')],
      [], {}, DESDE, HOJE, diaDe, '',
    );
    // Dias úteis de 30/11 a 08/12: 30/11, 1, 2, 3, 4, 7, 8 = 7 dias; 2 acessos (o de sábado 05/12 e o de hoje ficam fora)
    expect(r.media_dia_util).toBe(0.3);
  });

  it('no primeiro dia ainda não há média', () => {
    const r = uso.estatisticasDeUso([], [], {}, '2026-12-09T12:00:00.000Z', HOJE, diaDe, '');
    expect(r.media_dia_util).toBeNull();
    expect(r.total).toBe(0);
  });

  it('visitantes: soma os últimos 30 dias, sem identificar ninguém', () => {
    const r = uso.estatisticasDeUso([], [], { '2026-11-09': 50, '2026-11-10': 2, '2026-12-09': 3 }, DESDE, HOJE, diaDe, '');
    expect(r.visitantes_30).toBe(5);
  });

  it('cada visita soma 1 ao dia e os dias antigos são apagados', () => {
    let v = uso.somarVisitaDoDia({ '2026-10-01': 9, '2026-12-08': 4 }, HOJE);
    v = uso.somarVisitaDoDia(v, HOJE);
    expect(v).toEqual({ '2026-12-08': 4, '2026-12-09': 2 });
  });

  it('contas de datas', () => {
    expect(uso.somarDiasUso('2026-12-01', -1)).toBe('2026-11-30');
    expect(uso.somarDiasUso('2026-12-31', 1)).toBe('2027-01-01');
    expect(uso.diaDaSemanaUso('2026-12-09')).toBe(3);
  });
});
