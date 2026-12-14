// Banco local (IndexedDB) — a FONTE DA VERDADE do app: tudo é gravado aqui primeiro.
//
// ► Nova entidade? Acrescente a loja em AppDB e crie-a num bloco `if (versaoAntiga < N)`,
//   aumentando VERSAO. Nunca altere blocos antigos (os aparelhos já instalados dependem deles).
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AcaoPrazo, Cadastro, Checklist, Contratacao, DadosDapc, EdicaoLinha, EventoHistorico, Feriado, Ficha, HistoricoLinha, HistoricoPrazo, HistoricoTr, IntegranteEquipe, Item, ItemFila, ItemPncp, ItemTr, LeituraSei, LinhaProducao, ListaTr, Opcoes, PcaMantido, Prazo, RegistroSei, RelatorioDapc, Sincronizacao, Virada } from '../dominio/tipos';

export interface AppDB extends DBSchema {
  itens: { key: string; value: Item };
  contratacoes: { key: string; value: Contratacao };
  pncp_itens: { key: string; value: ItemPncp };
  historico: { key: string; value: EventoHistorico };
  sincronizacoes: { key: string; value: Sincronizacao };
  fichas: { key: string; value: Ficha };
  opcoes: { key: string; value: Opcoes };
  sei: { key: string; value: RegistroSei };
  prazos: { key: string; value: Prazo };
  prazos_historico: { key: string; value: HistoricoPrazo };
  prazos_acoes: { key: string; value: AcaoPrazo };
  feriados: { key: string; value: Feriado };
  linhas: { key: string; value: LinhaProducao };
  linha_historico: { key: string; value: HistoricoLinha };
  sei_leituras: { key: string; value: LeituraSei };
  linha_edicoes: { key: string; value: EdicaoLinha };
  dapc: { key: string; value: DadosDapc };
  cadastros: { key: string; value: Cadastro };
  pca_mantidos: { key: string; value: PcaMantido };
  equipes: { key: string; value: IntegranteEquipe };
  checklists: { key: string; value: Checklist };
  viradas: { key: string; value: Virada };
  relatorios_dapc: { key: string; value: RelatorioDapc };
  listas_tr: { key: string; value: ListaTr };
  itens_tr: { key: string; value: ItemTr };
  itens_tr_historico: { key: string; value: HistoricoTr };
  fila_sync: { key: string; value: ItemFila; indexes: { registro_id: string } };
  config: { key: string; value: { chave: string; valor: unknown } };
}

// Nome PRÓPRIO de cada app: no GitHub Pages todos os apps ficam em iristenio.github.io e dividem o
// mesmo IndexedDB — com nomes iguais, um app leria/apagaria os dados do outro.
// O criar-projeto.ps1 troca 'app' pelo nome da pasta do projeto. Nunca mude depois de publicado.
export const NOME_BANCO = 'sistema cca';
const VERSAO = 15;

let conexao: Promise<IDBPDatabase<AppDB>> | null = null;

export function abrirBanco(): Promise<IDBPDatabase<AppDB>> {
  conexao ??= openDB<AppDB>(NOME_BANCO, VERSAO, {
    upgrade(db, versaoAntiga) {
      if (versaoAntiga < 1) {
        db.createObjectStore('itens', { keyPath: 'id' });
        db.createObjectStore('fila_sync', { keyPath: 'id' }).createIndex('registro_id', 'registro_id');
        db.createObjectStore('config', { keyPath: 'chave' });
      }
      if (versaoAntiga < 2) {
        // Módulo 1 — Plano de Contratações (PNCP)
        db.createObjectStore('contratacoes', { keyPath: 'id' });
        db.createObjectStore('pncp_itens', { keyPath: 'id' });
        db.createObjectStore('historico', { keyPath: 'id' });
        db.createObjectStore('sincronizacoes', { keyPath: 'id' });
      }
      if (versaoAntiga < 3) {
        // Tela da Coordenação — fichas das contratações e listas de opções
        db.createObjectStore('fichas', { keyPath: 'id' });
        db.createObjectStore('opcoes', { keyPath: 'id' });
      }
      if (versaoAntiga < 4) {
        // Link do SEI (pesquisa pública) de cada contratação
        db.createObjectStore('sei', { keyPath: 'id' });
      }
      if (versaoAntiga < 5) {
        // Tela Prazos (Portaria 811)
        db.createObjectStore('prazos', { keyPath: 'id' });
        db.createObjectStore('prazos_historico', { keyPath: 'id' });
        db.createObjectStore('prazos_acoes', { keyPath: 'id' });
        db.createObjectStore('feriados', { keyPath: 'id' });
      }
      if (versaoAntiga < 6) {
        // Linha de produção
        db.createObjectStore('linhas', { keyPath: 'id' });
        db.createObjectStore('linha_historico', { keyPath: 'id' });
      }
      if (versaoAntiga < 7) {
        // Conferir no SEI
        db.createObjectStore('sei_leituras', { keyPath: 'id' });
      }
      if (versaoAntiga < 8) {
        // Histórico editável da linha de produção
        db.createObjectStore('linha_edicoes', { keyPath: 'id' });
      }
      if (versaoAntiga < 9) {
        // Dados da DAPC (síntese do objeto)
        db.createObjectStore('dapc', { keyPath: 'id' });
      }
      if (versaoAntiga < 10) {
        // Tela Cadastros (unidades e modalidades) e Atualizar pelo PCA
        db.createObjectStore('cadastros', { keyPath: 'id' });
        db.createObjectStore('pca_mantidos', { keyPath: 'id' });
      }
      if (versaoAntiga < 11) {
        // F10: equipe de planejamento da demanda
        db.createObjectStore('equipes', { keyPath: 'id' });
      }
      if (versaoAntiga < 12) {
        // CheckList da DAPC
        db.createObjectStore('checklists', { keyPath: 'id' });
      }
      if (versaoAntiga < 13) {
        // Virada do ano
        db.createObjectStore('viradas', { keyPath: 'id' });
      }
      if (versaoAntiga < 14) {
        // Relatórios da DAPC (congelados)
        db.createObjectStore('relatorios_dapc', { keyPath: 'id' });
      }
      if (versaoAntiga < 15) {
        // Itens do Termo de Referência (F20)
        db.createObjectStore('listas_tr', { keyPath: 'id' });
        db.createObjectStore('itens_tr', { keyPath: 'id' });
        db.createObjectStore('itens_tr_historico', { keyPath: 'id' });
      }
      // if (versaoAntiga < 16) { db.createObjectStore('minha_entidade', { keyPath: 'id' }); }
    },
  });
  return conexao;
}

/** Só para testes: fecha e esquece a conexão atual. */
export async function fecharBanco() {
  if (conexao) (await conexao).close();
  conexao = null;
}
