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
  /**
   * Várias demandas no mesmo PGC (09/12/2026; backend/partes_nucleo.js): código da original ("158565-52/2026"); vazio = veio
   * do PNCP. A parte tem código "158565-52/2026~2", o mesmo PGC, objeto, categoria e valor próprios (o valor sai da original).
   */
  parte_de?: string;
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

/* ---------------- Tela da Coordenação: ficha da contratação (ESPECIFICACAO.md, seção 5B) ----------------
   Dados de trabalho da CCA. id = código da contratação no PNCP. O app grava; o backend só grava na
   cópia do PCA (modo de teste). Campos iguais ao ESQUEMA "fichas" de backend/nucleo.js. */

/** 0 = não classificada · 1 Altíssima · 2 Alta · 3 Média · 4 Baixa · 5 Baixíssima. */
export type Prioridade = 0 | 1 | 2 | 3 | 4 | 5;

export interface Ficha extends Registro {
  ano: number;
  prioridade: Prioridade;
  /** Ordem de processamento no ano (1, 2, 3…); 0 = sem ordem (não classificada). */
  ordem: number;
  status: string; // mesmos textos do sistema PCA ("0 - Sem processo"…)
  modalidade: string;
  integrante_titular: string;
  integrante_suplente: string;
  ud: string;
  processo_origem: string;
  processo_contratacao: string;
  valor_pesquisa: number; // 0 = não informado
  valor_homologado: number; // 0 = não informado
  /** Número do DFD no PGC ("37/2026"); não vem do PNCP. CCA e DAPC preenchem. '' = não informado. */
  numero_dfd: string;
}

/** Listas de opções: "modalidades" e "unidades" (do cadastro; antes dele, do PCA atual) e "integrantes" (usuários ativos da CCA e da DAPC). */
export interface Opcoes extends Registro {
  valores: string[];
}

/* ---------------- Link do SEI (pesquisa pública) — ESPECIFICACAO.md, seção 7 ----------------
   Aba própria "SEI" (separada das fichas). id = código da contratação. O app grava só o link; o resultado do
   teste (teste_*) é gravado pelo servidor ao tocar em "Testar link". Campos iguais ao ESQUEMA "sei". */

export type ResultadoTesteSei = '' | 'abriu' | 'nao_abriu' | 'divergente';

export interface RegistroSei extends Registro {
  ano: number;
  link: string;
  /** Quando o servidor testou o link ('' = nunca). */
  teste_em: string;
  teste_resultado: ResultadoTesteSei;
  /** Número do processo lido no cabeçalho da página do SEI. */
  teste_processo: string;
  /** Aviso curto escrito pelo sistema (nunca texto copiado dos andamentos — LGPD). */
  teste_detalhe: string;
}

/** Pista da etapa: um documento reconhecido na lista do SEI (backend/sei_nucleo.js). */
export interface DocumentoSei {
  pista: string;
  numero: string;
  data: string; // AAAA-MM-DD (data do documento)
  /** Data de Inclusão no SEI (ausente nas leituras antigas). */
  inclusao?: string;
  unidade: string;
  /** Depois do primeiro parecer/atestado na lista. */
  depois: boolean;
  /** Parâmetros do link (o endereço é montado por linkDocumentoSei). '' = o SEI não libera o documento na pesquisa pública. */
  link: string;
  /** Reconhecido por um nome genérico ("Estudo", "Matriz", "Minuta"): só sugestão. */
  generico?: boolean;
  /** Nome do tipo no SEI (nos genéricos e nos não reconhecidos). */
  tipo?: string;
}

/** Última leitura da lista de documentos ("Conferir no SEI"); só o servidor grava. Vale se `link` ainda for o da ficha. */
export interface LeituraSei extends Registro {
  ano: number;
  link: string;
  lido_em: string;
  lido_por: string;
  tipo_processo: string;
  /** Documentos que o SEI diz ter e quantos foram lidos. */
  total: number;
  lidos: number;
  docs: DocumentoSei[];
  /** Quantos documentos vieram sem link público (todos = processo com acesso restrito). Ausente nas leituras antigas. */
  sem_link?: number;
  /** Documentos não reconhecidos, para "Escolher documento do SEI" (sem `pista`). Ausente nas leituras antigas. */
  outros?: DocumentoSei[];
}

/* ---------------- Prazos da Portaria 811 — ESPECIFICACAO.md, seção 5.5 ----------------
   Gravados só pelo servidor (ação "prazo", backend/prazos_nucleo.js). Datas "AAAA-MM-DD"; '' = não tem.
   A data limite não é guardada: é calculada (dominio/prazos.ts). */

export type AtoPrazo =
  | 'abertura' | 'instrucao' | 'etp' | 'tr' | 'complementares' | 'irp' | 'irp_adesao' | 'minuta_edital' | 'minuta_contrato'
  | 'minuta_ata' | 'ajustes' | 'orientacao' | 'fase_externa' | 'outro';

export interface Prazo extends Registro {
  contratacao: string;
  ano: number;
  /** Linha de produção da demanda (1 por enquanto; ver 5.10, itens fracassados). */
  linha: number;
  ato: AtoPrazo;
  /** Só no ato "outro": o que precisa ser feito. */
  descricao: string;
  inicio: string;
  /** Data da última prorrogação; na fase externa (data-limite livre), é a data-limite informada ao iniciar. */
  prorrogado_para: string;
  entregue_em: string;
  /** Justificativa do atraso (sem mudar a data). */
  justificativa: string;
  situacao: 'ativo' | 'excluido';
}

export type TipoHistoricoPrazo = 'inicio' | 'correcao_inicio' | 'entrega' | 'reabertura' | 'prorrogacao' | 'justificativa' | 'exclusao';

export interface HistoricoPrazo extends Registro {
  contratacao: string;
  prazo: string;
  ato: AtoPrazo;
  data: string; // ISO
  usuario: string;
  tipo: TipoHistoricoPrazo;
  de: string;
  para: string;
  motivo: string;
}

/** "Ação / cobrança" da demanda (id = código da contratação). */
export interface AcaoPrazo extends Registro {
  ano: number;
  acao: string;
  usuario: string;
}

/** Feriado da lista da CCA (id = data). Os nacionais são calculados e não ficam aqui. */
export interface Feriado extends Registro {
  nome: string;
  situacao: 'ativo' | 'excluido';
  usuario: string;
}

/* ---------------- Linha de produção — ESPECIFICACAO.md, seção 5 ----------------
   Gravada só pelo servidor (ação "linha", backend/linha_nucleo.js). Uma linha por demanda (id = contratação#linha). */

/** 1 Abertura · 2 Planejamento · 3 Preparação · 4 Análise Jurídica · 5 Ajustes finais · 6 Seleção · 7 Empenho · 8 Formalização · 9 Concluída. */
export type NumeroEtapa = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** Chave do caminho: 'a_definir', os 5 de 5.2 (licitacao, srp, dispensa_eletronica, direta, empenho) ou um cadastrado
 * em Cadastros → Caminhos (11/12/2026). */
export type Caminho = string;

export interface MarcacaoItem {
  situacao: 'feito' | 'na';
  em: string;
  por: string;
  motivo: string;
  /** Número do documento do SEI confirmado ('' ou ausente = nenhum). */
  documento?: string;
  /** Data de Inclusão desse documento no SEI (AAAA-MM-DD); `em` é o dia em que o item foi marcado aqui. */
  incluido_em?: string;
  /** Preenchido ao conferir no SEI. */
  automatico?: boolean;
}

export interface LinhaProducao extends Registro {
  contratacao: string;
  ano: number;
  /** 1 por enquanto (ver 5.10, itens fracassados). Só a linha 1 muda o Status. */
  linha: number;
  caminho: Caminho;
  etapa: NumeroEtapa;
  /** Entrada na etapa atual. */
  desde: string;
  /** Itens marcados (de todas as etapas já feitas), pela chave. */
  itens: Partial<Record<string, MarcacaoItem>>;
  /** Empenho: aguardando limite orçamentário (só aviso). */
  aguardando_limite: boolean;
}

export type TipoHistoricoLinha = 'abertura' | 'anotacao' | 'inicio' | 'reinicio' | 'item' | 'conclusao' | 'volta' | 'pulo' | 'caminho' | 'limite' | 'correcao_data' | 'correcao_etapa' | 'status' | 'desfazer';

export interface HistoricoLinha extends Registro {
  contratacao: string;
  linha: number;
  data: string; // ISO
  usuario: string;
  tipo: TipoHistoricoLinha;
  etapa_de: number;
  etapa_para: number;
  /** Data da passagem (AAAA-MM-DD). */
  dia: string;
  item: string;
  de: string;
  para: string;
  motivo: string;
}

/** Versão anterior de um registro do histórico da linha (editado ou retirado pela Coordenação). */
export interface EdicaoLinha extends Registro {
  contratacao: string;
  historico: string;
  acao: 'edicao' | 'retirada';
  data: string; // ISO
  usuario: string;
  dia_antes: string;
  motivo_antes: string;
  dia: string;
  motivo: string;
  justificativa: string;
}

/** Dados da DAPC que não são da ficha (id = código da contratação). Gravados só pelo servidor (dados_dapc). */
export interface DadosDapc extends Registro {
  ano: number;
  /** Nome curto do objeto, usado nos relatórios. */
  sintese: string;
  usuario: string;
}

/** Tela Cadastros: unidade ou modalidade (gravadas só pelo servidor, ação "cadastro"). Nada é apagado: fica inativo. */
export interface Cadastro extends Registro {
  /** item_linha e caminho_linha (11/12/2026): abas "Documentos e marcos" e "Caminhos" (id "item:chave" e "caminho:chave"). */
  tipo: 'unidade' | 'modalidade' | 'item_linha' | 'caminho_linha';
  nome: string;
  descricao: string;
  /** Só nas modalidades: os caminhos possíveis (com um só, ele vem junto). */
  caminhos: Caminho[];
  situacao: 'ativo' | 'inativo';
  usuario: string;
  /** Só nos itens e caminhos da Linha de produção (dominio/linha.ts, aplicarCatalogo). */
  dados?: unknown;
}

/** "Atualizar pelo PCA": diferença em que se preferiu o valor daqui (id = contratação|campo). Só o servidor grava. */
export interface PcaMantido extends Registro {
  valor_pca: string;
  usuario: string;
}

/**
 * F10: papéis da equipe de planejamento. O Administrativo da CCA/DAPC fica na ficha; 10/12/2026: "Administrativo" também
 * na equipe, para pessoas de fora da CCA (demandas de engenharia, por exemplo).
 */
export const PAPEIS_EQUIPE = { demandante: 'Demandante', tecnico: 'Técnico', requisitante: 'Requisitante', administrativo: 'Administrativo' } as const;
export type PapelEquipe = keyof typeof PAPEIS_EQUIPE;

/** F10: uma pessoa na equipe de planejamento da demanda. Só o servidor grava (equipe_incluir / equipe_retirar). */
export interface IntegranteEquipe extends Registro {
  contratacao: string;
  papel: PapelEquipe;
  funcao: 'titular' | 'suplente';
  pessoa: string;
  situacao: 'ativo' | 'retirado';
  usuario: string;
}

/** CheckList da DAPC (03/12/2026): resposta de um item. r = Sim, Não ou N/A; j = justificativa (só com "Não"). */
export interface RespostaChecklist {
  /** Uma das opções do item (Sim/Não/N/A, Ratifico, Manter/Excluir…); '' no item que só tem campos. */
  r: string;
  j: string;
  /** Campos do item (prazos, incisos, itens…). */
  c?: Record<string, string>;
}

/** Uma entrada do histórico da lista: a última edição de cada pessoa, todas as conclusões e reaberturas. */
export interface EventoChecklist {
  nome: string;
  papel: string;
  acao: 'edição' | 'conclusão' | 'reabertura';
  data: string;
}

/** CheckList da DAPC: uma lista por demanda (id = código da contratação). Só o servidor grava (ação "checklist"). */
export interface Checklist extends Registro {
  ano: number;
  situacao: 'preenchimento' | 'concluido';
  tipo: string;
  contrato: '' | 'sim' | 'nao';
  natureza_tic: '' | 'Compra' | 'Serviço';
  respostas: Record<string, RespostaChecklist>;
  observacoes: string;
  historico: EventoChecklist[];
  concluido_por: string;
  papel_conclusao: string;
  concluido_em: string;
  /** Cópia congelada na conclusão (o futuro PDF sai dela). */
  documento: unknown;
}

/** Virada do ano (07/12/2026, backend/virada_nucleo.js). tipo "demanda": id = código da demanda do ano em uso; tipo "ano": id =
 * "ano|AAAA" (virada feita para AAAA). Só o servidor grava (ação "virada"). */
export interface Virada extends Registro {
  tipo: 'demanda' | 'ano';
  ano: number;
  /** Código da demanda do ano seguinte que continua esta ('' em "não continuar"). */
  destino: string;
  /** terminar (09/12/2026) = termina com o número do ano dela, sem PGC novo; segue ativa. */
  decisao: '' | 'levar' | 'terminar' | 'nao_continuar';
  usuario: string;
  /** Quando a virada foi feita ('' = só anotada). */
  feita_em: string;
  detalhe: string;
}

/** Relatório Mensal de Acompanhamento da DAPC, congelado (id = mês "AAAA-MM"). Só o servidor grava (ação "relatorio_dapc").
 * dados = DadosRelatorioDapc (dominio/relatoriosDapc.ts). origem "pca" = trazido do sistema antigo (só leitura). */
export interface RelatorioDapc extends Registro {
  mes: string;
  dados: unknown;
  origem: 'sistema' | 'pca';
  congelado_por: string;
  congelado_em: string;
  corrigido_por: string;
  corrigido_em: string;
}

/** Itens do Termo de Referência (F20): a lista de uma demanda (id = código) e o link pessoal do demandante. Só o servidor grava
 * (ação "itens_tr", backend/itens_tr_nucleo.js). link_hash não abre o link: a chave só aparece ao gerar. */
export interface ListaTr extends Registro {
  ano: number;
  situacao: 'preenchimento' | 'enviada' | 'devolvida' | 'validada';
  /** Recado da DAPC ao devolver. */
  observacao: string;
  enviada_por: string;
  enviada_em: string;
  validada_por: string;
  validada_em: string;
  link_hash: string;
  link_pessoa: string;
  /** Último dia em que o link vale (AAAA-MM-DD). */
  link_validade: string;
  link_por: string;
  link_em: string;
}

export type TipoItemTr = 'material' | 'servico';

/** Um item da lista, como o demandante também o recebe (sem os campos internos de ItemTr). */
export interface ItemTrBase {
  id: string;
  ordem: number;
  /** '' = sem grupo. */
  grupo: string;
  tipo: TipoItemTr;
  /** CATMAT ou CATSER. */
  codigo: string;
  descricao_oficial: string;
  descricao: string;
  unidade: string;
  quantidade: number;
  /** 0 = ainda sem valor. */
  valor_unitario: number;
  ncm: string;
  margem: 'sim' | 'nao' | 'sem_informacao';
  catalogo: 'ativo' | 'inativo' | 'nao_conferido' | 'nao_encontrado';
  correcao: '' | 'pedida' | 'feita';
  observacao: string;
}

export interface ItemTr extends Registro, ItemTrBase {
  contratacao: string;
  situacao: 'ativo' | 'retirado';
  criado_por: string;
  alterado_por: string;
}

export interface HistoricoTr extends Registro {
  contratacao: string;
  item: string;
  data: string;
  usuario: string;
  acao: string;
  detalhe: string;
}

/** Nomes das entidades sincronizadas (cada uma vira uma loja local e uma aba na planilha). */
export const ENTIDADES = ['itens', 'contratacoes', 'pncp_itens', 'historico', 'sincronizacoes', 'fichas', 'opcoes', 'sei', 'prazos', 'prazos_historico', 'prazos_acoes', 'feriados', 'linhas', 'linha_historico', 'sei_leituras', 'linha_edicoes', 'dapc', 'cadastros', 'pca_mantidos', 'equipes', 'checklists', 'viradas', 'relatorios_dapc', 'listas_tr', 'itens_tr', 'itens_tr_historico'] as const;
export type Entidade = (typeof ENTIDADES)[number];

/** Entidades que só o backend grava (dados importados do PNCP). */
export const ENTIDADES_PNCP = ['contratacoes', 'pncp_itens', 'historico', 'sincronizacoes'] as const satisfies readonly Entidade[];

/** "Recomeçar dados de trabalho" (modo de teste): o que se apaga. Usuários, cadastros, feriados, SEI e PNCP ficam. */
export const ENTIDADES_TRABALHO = ['fichas', 'linhas', 'linha_historico', 'linha_edicoes', 'prazos', 'prazos_historico', 'prazos_acoes', 'dapc', 'pca_mantidos', 'equipes', 'checklists', 'viradas', 'relatorios_dapc', 'listas_tr', 'itens_tr', 'itens_tr_historico'] as const satisfies readonly Entidade[];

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
  tema: 'claro',
  primeiro_dia_semana: 0,
};
