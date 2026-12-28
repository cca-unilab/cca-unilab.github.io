// F26 (28/12/2026): manuais do sistema (menu Manuais) e o botão "?" de cada tela, que abre o manual na página dela.
// Os arquivos ficam em public/manuais (cópia feita por "npm run manuais"); só abrem com internet.
// ► Novo manual: acrescente em MANUAIS (e em scripts/atualizar-manuais.mjs). Vale para o "?" o primeiro que a pessoa vê.
import { editaTudo, type Usuario } from '../dominio/acesso';
import type { Tela } from './rotas';

export interface Manual {
  arquivo: string;
  titulo: string;
  descricao: string;
  /** Quem vê o manual. */
  visivel: (u: Usuario | null) => boolean;
  /** Página do manual que explica cada tela (sem página = sem "?"). "pagina/2" abre a 3ª aba dela. */
  paginas: Partial<Record<Tela, string>>;
}

export const MANUAIS: Manual[] = [
  {
    arquivo: 'coordenador.html',
    titulo: 'Manual do Coordenador',
    descricao: 'As telas que a Coordenação usa, o passo a passo de cada tarefa e as perguntas frequentes.',
    visivel: editaTudo,
    // Auditoria, Ver como…, Modo administrador e Planilha são só do Administrador: não estão neste manual
    paginas: {
      inicio: 'inicio', demandas: 'demandas', calendario: 'calendario', linha: 'linha', caminhos: 'caminhos', agenda: 'agenda',
      externos: 'paineis', atencao: 'atencao', plano: 'plano', prazos: 'prazos', cadastros: 'cadastros', virada: 'virada',
      'dapc-acompanhamento': 'dapc-acompanhamento', 'dapc-checklist': 'dapc-checklist', 'dapc-itens': 'dapc-itens',
      'dapc-relatorios': 'dapc-relatorios', usuarios: 'usuarios', funcoes: 'funcoes', config: 'ajustes',
      // Telas em construção: página "O que vem por aí"
      'dapc-painel': 'futuro', 'dilic-licitacoes': 'futuro', 'dilic-editais': 'futuro', 'dilic-resultados': 'futuro',
      'dcca-formalizacao': 'futuro', 'dcca-vigencias': 'futuro',
    },
  },
  {
    arquivo: 'dapc.html',
    titulo: 'Manual da DAPC',
    descricao: 'As telas que a DAPC usa, o passo a passo de cada tarefa e as perguntas frequentes.',
    // A Coordenação vê os dois; o "?" dela abre o do Coordenador, que vem antes na lista
    visivel: (u) => editaTudo(u) || !!u?.areas.includes('DAPC'),
    paginas: {
      inicio: 'inicio', demandas: 'demandas', calendario: 'calendario', linha: 'linha', caminhos: 'caminhos', agenda: 'agenda',
      externos: 'paineis', atencao: 'atencao', 'dapc-acompanhamento': 'dapc-acompanhamento', 'dapc-checklist': 'dapc-checklist',
      'dapc-itens': 'dapc-itens', 'dapc-relatorios': 'dapc-relatorios', config: 'acesso/2',
      'dapc-painel': 'papel/2', // em construção: citado em "O que a DAPC faz"
    },
  },
];

export const manuaisDoUsuario = (u: Usuario | null) => MANUAIS.filter((m) => m.visivel(u));

export const enderecoManual = (m: Manual, pagina = '') => `${import.meta.env.BASE_URL}manuais/${m.arquivo}${pagina ? '#' + pagina : ''}`;

/** Endereço da ajuda da tela, ou null quando nenhum manual da pessoa explica essa tela. */
export function ajudaDaTela(t: Tela, u: Usuario | null): string | null {
  const m = manuaisDoUsuario(u).find((x) => x.paginas[t]);
  return m ? enderecoManual(m, m.paginas[t]) : null;
}
