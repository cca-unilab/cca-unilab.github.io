// Agenda da equipe (F11): só com internet — estes dados nunca ficam guardados nos aparelhos (aba só do servidor).
// Cada clique é uma ida ao servidor: a tela muda na hora e depois troca pela visão que o servidor devolve.
import { useEffect, useState } from 'preact/hooks';
import type { Ausencia, VisaoAgenda } from '../../dominio/agenda';
import { aoMudarSessao, chamarComSessao, lerSessao, lerVerComo } from '../../sync/motor';
import { bloquearVerComo } from './servidor';

let visao: VisaoAgenda | null = null;
let erro = '';
let carregando = false;
const ouvintes = new Set<() => void>();
const avisarOuvintes = () => ouvintes.forEach((fn) => fn());

// Só vale para quem a carregou: ao sair, trocar de pessoa ou entrar/sair do "Ver como…", é esquecida
let dono: string | null = null;
aoMudarSessao(() => {
  const atual = `${lerSessao()?.usuario.id ?? ''}|${lerVerComo()?.id ?? ''}`;
  if (atual !== dono) {
    dono = atual;
    visao = null;
    erro = '';
    carregadaEm = 0;
    // Tela aberta (ex.: entrou no "Ver como…" com a Agenda na frente): busca de novo
    if (ouvintes.size && lerSessao()) setTimeout(() => void carregarAgenda(), 0);
  }
});

export async function carregarAgenda(): Promise<void> {
  if (carregando) return;
  carregando = true;
  try {
    // F13: no "Ver como…", o servidor devolve a agenda como a pessoa escolhida a veria (só leitura)
    const como = lerVerComo()?.id;
    visao = await chamarComSessao<VisaoAgenda>('agenda', como ? { op: 'ver', ver_como: como } : { op: 'ver' });
    erro = '';
  } catch (e) {
    erro = e instanceof Error ? e.message : String(e);
  } finally {
    carregando = false;
  }
  avisarOuvintes();
}

/** Visão da agenda (null = carregando) e o erro da última tentativa. Recarrega ao abrir se a cópia tiver mais de 5 min. */
let carregadaEm = 0;
export function useAgenda(): { visao: VisaoAgenda | null; erro: string } {
  const [, forcar] = useState(0);
  useEffect(() => {
    const fn = () => forcar((n) => n + 1);
    ouvintes.add(fn);
    if (visao === null || Date.now() - carregadaEm > 5 * 60_000) {
      carregadaEm = Date.now();
      void carregarAgenda();
    }
    return () => void ouvintes.delete(fn);
  }, []);
  return { visao, erro };
}

async function pedir(dados: object, provisoria: (v: VisaoAgenda) => VisaoAgenda): Promise<void> {
  bloquearVerComo();
  const antes = visao;
  if (visao) {
    visao = provisoria(visao);
    avisarOuvintes();
  }
  try {
    visao = await chamarComSessao<VisaoAgenda>('agenda', dados);
    avisarOuvintes();
  } catch (e) {
    visao = antes; // não gravou: a tela volta ao que era
    avisarOuvintes();
    throw e;
  }
}

export type DadosAusencia = Pick<Ausencia, 'pessoa' | 'tipo' | 'inicio' | 'fim' | 'observacao'> & { id?: string };

export function salvarAusencia(dados: DadosAusencia): Promise<void> {
  const provisorio: Ausencia = { ...dados, id: dados.id || `novo-${Date.now()}` };
  return pedir({ op: 'salvar', registro: dados }, (v) => ({ ...v, ausencias: [...v.ausencias.filter((a) => a.id !== provisorio.id), provisorio] }));
}

export function excluirAusencia(id: string): Promise<void> {
  return pedir({ op: 'excluir', id }, (v) => ({ ...v, ausencias: v.ausencias.filter((a) => a.id !== id) }));
}

export function restaurarAusencia(a: Ausencia): Promise<void> {
  return pedir({ op: 'restaurar', id: a.id }, (v) => ({ ...v, ausencias: [...v.ausencias, a] }));
}
