// Navegação por "#/tela" — funciona offline e no GitHub Pages sem configuração extra.
// Mapa do menu lateral (ESPECIFICACAO.md, seção 6): grupos por unidade, recolhíveis.
//
// ► Nova tela: acrescente o id em TELAS e o item no grupo certo de GRUPOS. Enquanto o componente não
//   existir em App.tsx, ela aparece como "Em construção" com a descrição do item.
import type { ComponentType, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  IconeAlerta, IconeBanco, IconeCadeado, IconeCalendario, IconeConfig, IconeContrato, IconeDocumento, IconeEquipe,
  IconeEscudo, IconeFluxo, IconeGrafico, IconeHoje, IconeLista, IconeLivro, IconeMartelo, IconeOlho, IconePrancheta,
  IconePredio, IconeRelogio, IconeRepetir, IconeTarefas,
} from './icones';
import { defineSubstituto, editaTudo, ehAdministrador, type Usuario } from '../dominio/acesso';
import { manuaisDoUsuario } from './manuais';

const veAdministracao = (u: Usuario | null) => editaTudo(u) || ehAdministrador(u);
const soAdministrador = (u: Usuario | null) => ehAdministrador(u);

export const TELAS = [
  'inicio',
  'linha', 'caminhos', 'calendario', 'atencao',
  'demandas', 'plano', 'prazos', 'agenda', 'cadastros', 'virada', 'externos',
  'dapc-acompanhamento', 'dapc-checklist', 'dapc-itens', 'dapc-relatorios', 'dapc-painel',
  'dilic-licitacoes', 'dilic-editais', 'dilic-resultados',
  'dcca-formalizacao', 'dcca-vigencias',
  'usuarios', 'funcoes', 'auditoria', 'ver-como', 'modo-admin', 'planilha',
  'manuais', 'config',
] as const;
export type Tela = (typeof TELAS)[number];

type Icone = ComponentType<JSX.SVGAttributes<SVGSVGElement>>;

export interface ItemMenu {
  tela: Tela;
  rotulo: string;
  Icone: Icone;
  /** O que a tela faz (aparece na tela "Em construção"). */
  descricao: string;
  /** De onde vem: 'atual' = herdada do sistema atual; 'linha' = depende da linha de produção (seção 5). */
  origem?: 'atual' | 'linha' | '2B' | '2C';
  /** Quem vê o item (omitido = todos). */
  visivel?: (u: Usuario | null) => boolean;
}

export interface GrupoMenu {
  id: 'acompanhamento' | 'cca' | 'dapc' | 'dilic' | 'dcca' | 'admin';
  rotulo: string;
  Icone: Icone;
  itens: ItemMenu[];
  visivel?: (u: Usuario | null) => boolean;
  /** F13: grupo de outra área (ou o da CCA, para quem não coordena): aparece recolhido, com cadeado, e não abre. */
  trancado?: boolean;
}

export const INICIO: ItemMenu = {
  tela: 'inicio', rotulo: 'Início', Icone: IconeHoje,
  descricao: 'Minha mesa: pendências da minha área, meus prazos e avisos.',
};

/** F26: no rodapé do menu, acima de Ajustes; só para quem tem algum manual. */
export const ITEM_MANUAIS: ItemMenu = {
  tela: 'manuais', rotulo: 'Manuais', Icone: IconeLivro, descricao: 'Os manuais do sistema.',
  visivel: (u) => manuaisDoUsuario(u).length > 0,
};

export const AJUSTES: ItemMenu = {
  tela: 'config', rotulo: 'Ajustes', Icone: IconeConfig, descricao: 'Sua conta, sincronização e preferências.',
};

export const GRUPOS: GrupoMenu[] = [
  {
    id: 'acompanhamento', rotulo: 'Acompanhamento', Icone: IconeGrafico,
    itens: [
      // Ordem pedida pelo usuário (07/12/2026): Demandas, Calendário, Linha, Agenda, painéis e Pontos de atenção por último.
      // F13 (07/12/2026): Demandas, Agenda e Painéis externos vieram do grupo CCA (todos veem)
      { tela: 'demandas', rotulo: 'Demandas', Icone: IconeTarefas,
        descricao: 'Prioridade, ordem de processamento, status, integrantes, modalidade e processos de cada demanda do ano.' },
      { tela: 'calendario', rotulo: 'Calendário de Contratações', Icone: IconeCalendario, origem: 'atual',
        descricao: 'Calendário de Contratações do ano: demandas em andamento (com a etapa), previstas (na ordem de processamento) e concluídas.' },
      { tela: 'linha', rotulo: 'Linha de produção', Icone: IconeFluxo, origem: 'linha',
        descricao: 'Os processos em colunas, uma por etapa (da Abertura à Formalização), com o que falta, de qual área e o prazo de cada um.' },
      // 11/12/2026: só leitura, para todos; os caminhos se alteram em Cadastros → Caminhos
      { tela: 'caminhos', rotulo: 'Mapa dos caminhos', Icone: IconeFluxo, origem: 'linha',
        descricao: 'Cada caminho da Linha de produção numa linha só: as etapas e os documentos e marcos de cada uma, com o nível.' },
      { tela: 'agenda', rotulo: 'Agenda', Icone: IconeCalendario,
        descricao: 'Férias, recessos, ausências e aniversários. Cada pessoa registra os seus; o Chefe de Divisão, os da sua área; a Coordenação, todos.' },
      // 09/12/2026: a tela "Painel" saiu; ficou só esta, renomeada de "Painéis externos" (equipe e visitante)
      { tela: 'externos', rotulo: 'Painéis CCA', Icone: IconeGrafico, origem: 'atual',
        descricao: 'Números e gráficos do ano (o Dashboard do sistema antigo): situação, categoria, unidade, modalidade e valores estimado, pesquisado e homologado.' },
      { tela: 'atencao', rotulo: 'Pontos de atenção', Icone: IconeAlerta, origem: 'atual',
        descricao: 'O que precisa de cuidado: prazos atrasados, servidor acima do limite de 4 processos, divergências PNCP × ficha, cadastro incompleto e planejamento parado.' },
    ],
  },
  {
    id: 'cca', rotulo: 'CCA · Coordenação', Icone: IconePredio,
    itens: [
      { tela: 'plano', rotulo: 'Plano (PNCP)', Icone: IconeLista,
        descricao: 'O Plano de Contratações importado do PNCP, com o histórico de mudanças.' },
      { tela: 'prazos', rotulo: 'Prazos', Icone: IconeRelogio, origem: 'atual',
        descricao: 'Prazos da Portaria 811, prorrogações com justificativa, cobranças e o limite de 4 processos por servidor.' },
      { tela: 'cadastros', rotulo: 'Cadastros', Icone: IconeDocumento, origem: 'atual',
        descricao: 'As listas usadas nos formulários: unidades e modalidades.' },
      { tela: 'virada', rotulo: 'Virada do ano', Icone: IconeRepetir,
        descricao: 'Levar as demandas não concluídas para o plano do ano seguinte (ex.: 105/2026 → 57/2027) ou descontinuá-las.' },
    ],
  },
  {
    id: 'dapc', rotulo: 'DAPC', Icone: IconePrancheta,
    itens: [
      { tela: 'dapc-acompanhamento', rotulo: 'Acompanhamento', Icone: IconePrancheta, origem: 'atual',
        descricao: 'Os processos em planejamento, por integrante: documentos, observações, valor de pesquisa e o que falta (os mesmos registros da Linha de produção).' },
      { tela: 'dapc-checklist', rotulo: 'CheckList', Icone: IconeTarefas, origem: 'atual',
        descricao: 'Lista de verificação do planejamento de cada demanda, preenchida pelo titular ou suplente (a CCA também edita). Concluir marca a "Lista de verificação" na Linha de produção.' },
      { tela: 'dapc-itens', rotulo: 'Itens do TR', Icone: IconeLista,
        descricao: 'Os itens do Termo de Referência (CATMAT/CATSER): o demandante preenche por um link pessoal, sem login; a DAPC confere, corrige, devolve ou valida e baixa a tabela em Word.' },
      { tela: 'dapc-relatorios', rotulo: 'Relatórios', Icone: IconeDocumento, origem: 'atual',
        descricao: 'Relatório Mensal de Acompanhamento: prévia calculada com os registros da Linha de produção; a Coordenação e o Chefe da DAPC congelam e baixam o PDF.' },
      { tela: 'dapc-painel', rotulo: 'Painel DAPC', Icone: IconeGrafico, origem: 'atual',
        descricao: 'Os números do planejamento (o atual Dash da DAPC).' },
    ],
  },
  {
    id: 'dilic', rotulo: 'DILIC / SAD', Icone: IconeMartelo,
    itens: [
      { tela: 'dilic-licitacoes', rotulo: 'Licitações', Icone: IconeMartelo, origem: 'linha',
        descricao: 'Pregões e dispensas em andamento, com a situação de cada item vinda do PNCP (em andamento, homologado, fracassado, deserto).' },
      { tela: 'dilic-editais', rotulo: 'Editais e avisos', Icone: IconeDocumento, origem: 'linha',
        descricao: 'Controle das minutas de editais e avisos de dispensa, recebendo o processo vindo da DAPC.' },
      { tela: 'dilic-resultados', rotulo: 'Resultados', Icone: IconeTarefas, origem: 'linha',
        descricao: 'Homologação e valor homologado; encaminhamento para a DCCA (contrato) ou para o empenho.' },
    ],
  },
  {
    id: 'dcca', rotulo: 'DCCA', Icone: IconeContrato,
    itens: [
      { tela: 'dcca-formalizacao', rotulo: 'Formalização', Icone: IconeContrato, origem: 'linha',
        descricao: 'Contratos aguardando assinatura e empenhos emitidos.' },
      { tela: 'dcca-vigencias', rotulo: 'Vigências', Icone: IconeRelogio, origem: 'linha',
        descricao: 'Alertas de fim de vigência, prorrogações e repactuações (dados do PNCP e do Compras.gov).' },
    ],
  },
  {
    id: 'admin', rotulo: 'Administração', Icone: IconeEscudo, visivel: veAdministracao,
    itens: [
      { tela: 'usuarios', rotulo: 'Usuários', Icone: IconeEquipe, visivel: veAdministracao,
        descricao: 'Cadastro de usuários, níveis, áreas e senhas.' },
      { tela: 'funcoes', rotulo: 'Funções temporárias', Icone: IconeRepetir, visivel: (u) => defineSubstituto(u) || ehAdministrador(u),
        descricao: 'Coordenador substituto e delegação de administrador, com datas de término.' },
      { tela: 'auditoria', rotulo: 'Auditoria', Icone: IconeDocumento, visivel: soAdministrador,
        descricao: 'Quem fez o quê: logins, alterações de usuários e usos do modo administrador.' },
      { tela: 'ver-como', rotulo: 'Ver como…', Icone: IconeOlho, visivel: soAdministrador,
        descricao: 'Enxergar o sistema exatamente como outra pessoa o vê, sem poder gravar nada.' },
      { tela: 'modo-admin', rotulo: 'Modo administrador', Icone: IconeCadeado, visivel: (u) => u?.nivel === 'administrador',
        descricao: 'Liga as ações de gestão com a senha de administrador (separada da senha do dia a dia); desliga sozinho em 15 minutos.' },
      { tela: 'planilha', rotulo: 'Planilha e backups', Icone: IconeBanco, origem: 'atual', visivel: soAdministrador,
        descricao: 'Abrir a planilha de dados, ver as cópias de segurança (automáticas, de segunda a sexta ao meio-dia), fazer uma cópia agora e restaurar uma cópia.' },
    ],
  },
];

/** Todos os itens (para achar a descrição de uma tela). */
export const TODOS_ITENS: ItemMenu[] = [INICIO, ...GRUPOS.flatMap((g) => g.itens), ITEM_MANUAIS, AJUSTES];
export const itemDaTela = (t: Tela) => TODOS_ITENS.find((i) => i.tela === t) ?? INICIO;
export const grupoDaTela = (t: Tela) => GRUPOS.find((g) => g.itens.some((i) => i.tela === t));

/** Grupos da área da pessoa: abrem sozinhos (Coordenação e Administrador: CCA). F13: o grupo CCA é só de quem coordena. */
export function gruposDaArea(u: Usuario | null): GrupoMenu['id'][] {
  if (!u) return [];
  const ids: GrupoMenu['id'][] = [];
  if (editaTudo(u)) ids.push('cca');
  if (u.areas.includes('DAPC')) ids.push('dapc');
  if (u.areas.includes('DILIC') || u.areas.includes('SAD')) ids.push('dilic');
  if (u.areas.includes('DCCA')) ids.push('dcca');
  return ids;
}

/** Grupos das áreas (F13): quem não é da área (e não coordena) vê o grupo trancado. */
const GRUPOS_DE_AREA: GrupoMenu['id'][] = ['cca', 'dapc', 'dilic', 'dcca'];

/**
 * Grupos e itens que a pessoa vê — os grupos da sua área primeiro, Administração por último.
 * F13 (07/12/2026): os grupos das outras áreas (e o da CCA, para quem não coordena) vêm trancados: aparecem, mas não abrem.
 */
export function gruposDoUsuario(u: Usuario | null): GrupoMenu[] {
  const meus = new Set(gruposDaArea(u));
  const trancado = (g: GrupoMenu) => GRUPOS_DE_AREA.includes(g.id) && !editaTudo(u) && !meus.has(g.id);
  const peso = (g: GrupoMenu) => (g.id === 'admin' ? 4 : trancado(g) ? 3 : meus.has(g.id) ? 0 : g.id === 'acompanhamento' ? 1 : 2);
  return GRUPOS.filter((g) => !g.visivel || g.visivel(u))
    .map((g) => ({ ...g, itens: g.itens.filter((i) => !i.visivel || i.visivel(u)), trancado: trancado(g) }))
    .filter((g) => g.itens.length)
    .sort((a, b) => peso(a) - peso(b));
}

/** A tela pode ser aberta por este usuário? (quem digitar o endereço de outra cai no Início) */
export function telaPermitida(t: Tela, u: Usuario | null): boolean {
  if (t === 'inicio' || t === 'config') return true;
  if (t === 'manuais') return !!ITEM_MANUAIS.visivel?.(u);
  return gruposDoUsuario(u).some((g) => !g.trancado && g.itens.some((i) => i.tela === t));
}

function lerTela(): Tela {
  const nome = location.hash.replace(/^#\/?/, '') as Tela;
  return TELAS.includes(nome) ? nome : TELAS[0];
}

export function irPara(tela: Tela) {
  location.hash = `/${tela}`;
}

export function useTela(): Tela {
  const [tela, setTela] = useState<Tela>(lerTela);
  useEffect(() => {
    const aoMudar = () => setTela(lerTela());
    window.addEventListener('hashchange', aoMudar);
    return () => window.removeEventListener('hashchange', aoMudar);
  }, []);
  return tela;
}
