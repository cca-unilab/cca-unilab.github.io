// Cópias de segurança da planilha (backend/backup_nucleo.js): nomes, limpeza das antigas, quem pode e o que a restauração faz.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const b = require('../../../backend/backup_nucleo.js');
const PLANILHA = 'Sistema CCA - dados';

describe('nomes das cópias', () => {
  it('segue o padrão do sistema antigo e reconhece cada tipo', () => {
    expect(b.nomeBackupAuto(PLANILHA, '07/12/2026')).toBe('Sistema CCA - dados (bkp-auto 07/12/2026)');
    expect(b.tipoDoBackup(b.nomeBackupAuto(PLANILHA, '07/12/2026'))).toBe('automatica');
    expect(b.tipoDoBackup(b.nomeBackupManual(PLANILHA, '07/12/2026', '14h05'))).toBe('manual');
    expect(b.tipoDoBackup(b.nomeAntesDeRestaurar(PLANILHA, '07/12/2026', '14h05'))).toBe('antes_restaurar');
    expect(b.tipoDoBackup('Cópia de Sistema CCA - dados')).toBe('outra');
  });
});

describe('guarda só as últimas 30 automáticas', () => {
  const dia = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 15)).toISOString();
  const auto = (n: number) => ({ id: 'a' + n, nome: b.nomeBackupAuto(PLANILHA, String(n).padStart(2, '0') + '/01/2026'), criado: dia(n) });

  it('apaga as automáticas mais antigas e nunca as outras', () => {
    const arquivos = [...Array.from({ length: 33 }, (_, i) => auto(i)), { id: 'm', nome: b.nomeBackupManual(PLANILHA, '01/01/2026', '10h00'), criado: dia(-5) }];
    expect(b.automaticasExcedentes(arquivos, 30).sort()).toEqual(['a0', 'a1', 'a2']);
    expect(b.automaticasExcedentes(arquivos.slice(0, 30), 30)).toEqual([]);
    expect(b.automaticasExcedentes(arquivos, 0)).toEqual([]); // 0 = nunca apagar
  });

  it('a lista sai da mais recente para a mais antiga', () => {
    expect(b.listaDeBackups([auto(1), auto(3), auto(2)]).map((a: { id: string }) => a.id)).toEqual(['a3', 'a2', 'a1']);
  });
});

describe('quem pode', () => {
  const adm = { nivel: 'administrador', poderes: { gerencia: true } };

  it('ver e copiar: o Administrador ou o delegado', () => {
    expect(b.podeVerBackups(adm)).toBe(true);
    expect(b.podeVerBackups({ nivel: 'coordenacao', poderes: { delegado: true } })).toBe(true);
    expect(b.podeVerBackups({ nivel: 'coordenacao', poderes: { coordena: true } })).toBe(false);
    expect(b.podeVerBackups(null)).toBe(false);
  });

  it('restaurar: só o Administrador, com o modo administrador ligado e a palavra', () => {
    expect(b.problemaParaRestaurar(adm, ' restaurar ')).toBe('');
    expect(b.problemaParaRestaurar(adm, 'sim')).not.toBe('');
    expect(b.problemaParaRestaurar({ ...adm, poderes: { gerencia: false } }, 'RESTAURAR')).not.toBe('');
    expect(b.problemaParaRestaurar({ nivel: 'coordenacao', poderes: { gerencia: true, delegado: true } }, 'RESTAURAR')).not.toBe(''); // delegado não basta
  });
});

describe('o que a restauração faz em cada aba', () => {
  const preservadas = ['Usuarios', 'Sessoes', 'Auditoria', 'LOG_SYNC'];

  it('usuários, sessões, auditoria e registro de envios nunca voltam no tempo', () => {
    const r = b.abasParaRestaurar(['Fichas', 'Usuarios', 'Auditoria', 'Sessoes', 'LOG_SYNC'], ['Fichas', 'Usuarios', 'Auditoria', 'Sessoes', 'LOG_SYNC'], preservadas);
    expect(r.copiar).toEqual(['Fichas']);
    expect(r.limpar).toEqual([]);
  });

  it('aba criada depois da cópia fica vazia; aba que só existe na cópia volta', () => {
    const r = b.abasParaRestaurar(['Fichas', 'Antiga'], ['Fichas', 'Ausencias', 'Usuarios'], preservadas);
    expect(r.copiar).toEqual(['Fichas', 'Antiga']);
    expect(r.limpar).toEqual(['Ausencias']);
  });
});
