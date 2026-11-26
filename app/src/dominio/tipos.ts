// Entidades do app.
// Datas: "AAAA-MM-DD" (data), "HH:mm" (hora) e ISO completo (carimbos de data-hora).
//
// ► Para criar uma entidade nova, siga o roteiro em ARQUITETURA.md ("Adicionar uma entidade").

export type Id = string;

/** Campos que TODA entidade sincronizada precisa ter. */
export interface Registro {
  id: Id;
  criado_em: string;
  atualizado_em: string;
}

/* ---------------- Entidade de exemplo: Item ----------------
   Serve de modelo. Renomeie/adapte ou apague quando criar as entidades do seu projeto. */

export type StatusItem = 'ativo' | 'concluido' | 'excluido';

export interface Item extends Registro {
  titulo: string;
  descricao: string;
  data: string | null; // AAAA-MM-DD
  hora: string | null; // HH:mm
  status: StatusItem;
}

/* ---------------- Módulo 1: Plano de Contratações (PNCP) ----------------
   Gravadas SÓ pelo backend (backend/pncp.js); o app apenas lê. Campos iguais ao ESQUEMA de backend/nucleo.js. */

/** Situação da contratação no PNCP: ainda no plano ou retirada dele (nunca é apagada). */
export type SituacaoPncp = 'no_plano' | 'retirada';

export interface Contratacao extends Registro {
  /** id = código completo do PNCP, ex.: "158565-29/2026". */
  pgc: string; // "29/2026" — mesmo formato do sistema PCA atual
  ano: number;
  objeto: string;
  categoria: string; // Aquisição | Serviços | TIC | Engenharia
  valor_estimado: number;
  previsao_inicio: string | null; // AAAA-MM-DD
  qtd_itens: number;
  situacao_pncp: SituacaoPncp;
  // Ponte só de leitura com a planilha do PCA atual (vazios se não houver a linha lá)
  pca_status: string;
  pca_ud: string;
  pca_integrante: string;
  pca_processo: string;
  pca_modalidade: string;
  pca_id: string;
}

export interface ItemPncp extends Registro {
  contratacao: string;
  ano: number;
  numero_item: number;
  descricao: string;
  classificacao: string;
  categoria_pncp: string;
  quantidade: number;
  valor_unitario: number;
  valor_total: number;
  data_desejada: string | null;
  situacao: 'no_plano' | 'retirado';
}

export interface EventoHistorico extends Registro {
  contratacao: string;
  data: string; // ISO
  tipo: 'nova' | 'alterada' | 'retirada' | 'voltou';
  campo: string;
  de: string;
  para: string;
}

export interface Sincronizacao extends Registro {
  inicio: string;
  fim: string;
  origem: string;
  resultado: 'ok' | 'aviso' | 'erro';
  resumo: string;
  detalhes: string;
}

/** Nomes das entidades sincronizadas (cada uma vira uma loja local e uma aba na planilha). */
export const ENTIDADES = ['itens', 'contratacoes', 'pncp_itens', 'historico', 'sincronizacoes'] as const;
export type Entidade = (typeof ENTIDADES)[number];

/** Entidades que só o backend grava (dados importados do PNCP). */
export const ENTIDADES_PNCP = ['contratacoes', 'pncp_itens', 'historico', 'sincronizacoes'] as const satisfies readonly Entidade[];

/* ---------------- Infraestrutura ---------------- */

export interface ItemFila {
  id: Id;
  entidade: Entidade;
  registro_id: Id;
  operacao: 'criar' | 'alterar' | 'excluir';
  payload: Registro;
  tentativas: number;
  ultimo_erro: string | null;
  criado_em: string;
}

/** Aparência: seguir o sistema do aparelho ou fixar claro/escuro. */
export type Tema = 'sistema' | 'claro' | 'escuro';

/** Preferências do usuário (valem por aparelho). */
export interface Config {
  tema: Tema;
  primeiro_dia_semana: 0 | 1; // 0 = domingo, 1 = segunda
}

export const CONFIG_PADRAO: Config = {
  tema: 'sistema',
  primeiro_dia_semana: 0,
};
