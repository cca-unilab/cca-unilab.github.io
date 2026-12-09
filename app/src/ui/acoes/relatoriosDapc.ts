// Ações da tela DAPC > Relatórios: tudo é pedido ao servidor (ação "relatorio_dapc"), que confere quem pede e grava.
// Sem espera (F09): congelar e corrigir mostram o resultado neste aparelho na hora; se o servidor recusar, volta ao que era.
import type { RelatorioDapc, Registro } from '../../dominio/tipos';
import type { DadosRelatorioDapc, PontoAtencao } from '../../dominio/relatoriosDapc';
import { substituirLocais } from '../../dados/repositorio';
import { chamarComSessao, lerVerComo } from '../../sync/motor';
import { bloquearVerComo, pedirAoServidor } from './servidor';

const pedir = <T extends object>(dados: object) => pedirAoServidor<T>('relatorio_dapc', dados);

async function naHora(antes: RelatorioDapc | undefined, provisorio: RelatorioDapc, pedido: () => Promise<unknown>) {
  bloquearVerComo();
  await substituirLocais([{ entidade: 'relatorios_dapc', id: provisorio.id, registro: provisorio as Registro }]);
  try {
    await pedido();
  } catch (e) {
    await substituirLocais([{ entidade: 'relatorios_dapc', id: provisorio.id, registro: (antes ?? null) as Registro | null }]);
    throw e;
  }
}

/** Congela o relatório do mês (já revisado na tela). */
export function congelarRelatorioDapc(mes: string, dados: DadosRelatorioDapc, usuario: string): Promise<unknown> {
  if (lerVerComo()) return pedir({ op: 'congelar', mes, dados });
  const agora = new Date().toISOString();
  const provisorio: RelatorioDapc = {
    id: mes, mes, dados, origem: 'sistema', congelado_por: usuario, congelado_em: agora, corrigido_por: '', corrigido_em: '', criado_em: agora, atualizado_em: agora,
  };
  return naHora(undefined, provisorio, () => pedir({ op: 'congelar', mes, dados }));
}

/** Corrige só os textos do congelado: a síntese de cada processo (na ordem da lista) e os pontos de atenção. */
export function corrigirRelatorioDapc(r: RelatorioDapc, sinteses: string[], pontos: PontoAtencao[], usuario: string): Promise<unknown> {
  if (lerVerComo()) return pedir({ op: 'corrigir', mes: r.mes, sinteses, pontos });
  const dados = r.dados as DadosRelatorioDapc;
  const agora = new Date().toISOString();
  const provisorio: RelatorioDapc = {
    ...r,
    dados: { ...dados, listaProcessos: dados.listaProcessos.map((p, i) => ({ ...p, sintese: sinteses[i] ?? p.sintese })), pontosAtencao: pontos },
    corrigido_por: usuario,
    corrigido_em: agora,
    atualizado_em: agora,
  };
  return naHora(r, provisorio, () => pedir({ op: 'corrigir', mes: r.mes, sinteses, pontos }));
}

/** Traz os relatórios congelados no PCA antigo (só os meses que faltam). Só a Coordenação. */
export const importarRelatoriosDapc = () => pedir<{ trazidos: number; ja: number; falhas: number }>({ op: 'importar' });

/** PDF do relatório congelado: o servidor monta e devolve o arquivo. Só lê (vale no "Ver como…"). O servidor de teste devolve HTML. */
export async function baixarRelatorioDapc(mes: string): Promise<void> {
  const r = await chamarComSessao<{ nome: string; pdf?: string; html?: string }>('relatorio_dapc_pdf', { mes });
  const arquivo = r.pdf
    ? new Blob([Uint8Array.from(atob(r.pdf), (ch) => ch.charCodeAt(0))], { type: 'application/pdf' })
    : new Blob([r.html ?? ''], { type: 'text/html' });
  const url = URL.createObjectURL(arquivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = r.nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
