// Link do SEI (pesquisa pública) na ficha — regras da tela (ESPECIFICACAO.md, seção 7).
// A conferência que vale é a do servidor (backend/sei_nucleo.js, problemaDoLinkSei); um teste garante
// que as duas aceitam e recusam os mesmos links (sei.test.ts).
import type { RegistroSei, ResultadoTesteSei } from './tipos';

export const PREFIXO_LINK_SEI = 'https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?';
const MAX_LINK_SEI = 1000;
const PARAMETROS_SEI = /^[A-Za-z0-9_\-.~=&%]+$/;

/** '' = válido (vazio também vale: campo não preenchido); senão, o motivo. */
export function problemaDoLinkSei(link: string): string {
  const t = String(link || '').trim();
  if (!t) return '';
  if (t.length > MAX_LINK_SEI) return 'Link longo demais.';
  if (!t.startsWith(PREFIXO_LINK_SEI)) {
    return 'Use o link da página do processo na pesquisa pública do SEI da Unilab (começa com https://sei.unilab.edu.br/sei/modulos/pesquisa/…).';
  }
  const parametros = t.slice(PREFIXO_LINK_SEI.length);
  if (!parametros || !PARAMETROS_SEI.test(parametros)) return 'O link tem caracteres que não são aceitos. Copie de novo da barra de endereços.';
  return '';
}

/** Registro em branco (mesmos valores de seiVazio no backend). */
export function seiPadrao(id: string, ano: number): RegistroSei {
  return { id, ano, link: '', teste_em: '', teste_resultado: '', teste_processo: '', teste_detalhe: '', criado_em: '', atualizado_em: '' };
}

export const ROTULO_TESTE_SEI: Record<Exclude<ResultadoTesteSei, ''>, string> = {
  abriu: 'Abriu',
  nao_abriu: 'Não abriu',
  divergente: 'Abriu, mas o número do processo é diferente',
};

const fmtData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** "Abriu — testado em 28/11/2026 10:15" (ou '' se nunca testado). */
export function descreverTesteSei(r: Pick<RegistroSei, 'teste_em' | 'teste_resultado'>): string {
  if (!r.teste_em || !r.teste_resultado) return '';
  const data = new Date(r.teste_em);
  const quando = isNaN(data.getTime()) ? r.teste_em : fmtData.format(data);
  return `${ROTULO_TESTE_SEI[r.teste_resultado]} — testado em ${quando}`;
}
