import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { telaPermitida, useTela, type Tela } from './rotas';
import { MenuLateral } from './layout/MenuLateral';
import { PainelLateral } from './layout/PainelLateral';
import { AvisoAtualizacao } from './layout/AvisoAtualizacao';
import { AvisoDesfazer } from './componentes/AvisoDesfazer';
import { Dialogo } from './componentes/Dialogo';
import { GuardaInternet } from './componentes/GuardaInternet';
import { LimiteDeErro } from './componentes/LimiteDeErro';
import { ProvedorEstado, useEstado, type Painel } from './estado';
import { TelaInicio } from './telas/TelaInicio';
import { TelaPlano } from './telas/TelaPlano';
import { TelaDemandas } from './telas/TelaDemandas';
import { TelaPrazos } from './telas/TelaPrazos';
import { TelaLinha } from './telas/TelaLinha';
import { TelaMapaCaminhos } from './telas/TelaMapaCaminhos';
import { TelaAtencao } from './telas/TelaAtencao';
import { TelaAcompanhamento } from './telas/TelaAcompanhamento';
import { TelaChecklist } from './telas/TelaChecklist';
import { TelaItensTr } from './telas/TelaItensTr';
import { TelaRelatoriosDapc } from './telas/TelaRelatoriosDapc';
import { TelaCadastros } from './telas/TelaCadastros';
import { TelaAgenda } from './telas/TelaAgenda';
import { TelaCalendario } from './telas/TelaCalendario';
import { TelaPaineis } from './telas/TelaPaineis';
import { PainelAusencia } from './paineis/PainelAusencia';
import { PainelCadastro } from './paineis/PainelCadastros';
import { PainelCaminhoLinha, PainelItemLinha } from './paineis/PainelCaminhos';
import { TelaAjustes } from './telas/TelaAjustes';
import { TelaManuais } from './telas/TelaManuais';
import { TelaUsuarios } from './telas/TelaUsuarios';
import { TelaEmConstrucao } from './telas/TelaEmConstrucao';
import { TelaModoAdmin } from './telas/TelaModoAdmin';
import { TelaFuncoes } from './telas/TelaFuncoes';
import { TelaAuditoria } from './telas/TelaAuditoria';
import { TelaVerComo } from './telas/TelaVerComo';
import { TelaPlanilha } from './telas/TelaPlanilha';
import { TelaVirada } from './telas/TelaVirada';
import { FaixasTopo } from './layout/FaixasTopo';
import { TelaCriarSenha, TelaLogin } from './telas/TelaLogin';
import { CalendarioAvulso, EstruturaVisitante } from './visitante/EstruturaVisitante';
import { useChaveDoLink } from './visitante/linkItens';
import { TelaLinkItens } from './visitante/TelaLinkItens';
import { desligarVisitante, useCalendarioAvulso, useVisitante } from './visitante/visitante';
import { PainelUsuario } from './paineis/PainelUsuario';
import { useSessao, useUsuario } from './sessao';
import { ajudaDaTela } from './manuais';
import { useUsuarios } from './acoes/usuarios';
import { copiarTexto } from './copiar';
import { PainelContratacao } from './paineis/PainelContratacao';
import { PainelDemanda } from './paineis/PainelDemanda';
import { PainelPrazos } from './paineis/PainelPrazos';
import { PainelLinha } from './paineis/PainelLinha';
import { PainelFeriados } from './paineis/PainelFeriados';
import { buscar } from '../dados/repositorio';
import { useCatalogoLinha, useConsulta } from '../dados/ganchos';

/** ► Nova tela: acrescente aqui (e em TELAS/GRUPOS, em rotas.ts). As que faltam mostram "Em construção". */
const TELA: Partial<Record<Tela, () => JSX.Element>> = {
  inicio: TelaInicio,
  demandas: TelaDemandas,
  plano: TelaPlano,
  prazos: TelaPrazos,
  linha: TelaLinha,
  caminhos: TelaMapaCaminhos,
  atencao: TelaAtencao,
  cadastros: TelaCadastros,
  virada: TelaVirada,
  agenda: TelaAgenda,
  calendario: TelaCalendario,
  externos: TelaPaineis,
  'dapc-acompanhamento': TelaAcompanhamento,
  'dapc-checklist': TelaChecklist,
  'dapc-itens': TelaItensTr,
  'dapc-relatorios': TelaRelatoriosDapc,
  usuarios: TelaUsuarios,
  funcoes: TelaFuncoes,
  auditoria: TelaAuditoria,
  'ver-como': TelaVerComo,
  'modo-admin': TelaModoAdmin,
  planilha: TelaPlanilha,
  manuais: TelaManuais,
  config: TelaAjustes,
};
const PRONTAS: ReadonlySet<Tela> = new Set(Object.keys(TELA) as Tela[]);

/** ► Novo painel: título e conteúdo de cada tipo declarado em estado.tsx. */
function TituloPainel({ painel }: { painel: Painel }) {
  if (painel.tipo === 'usuario') return <TituloUsuario id={painel.id} />;
  if (painel.tipo === 'feriados') return <>Feriados</>;
  if (painel.tipo === 'ausencia') return <>{painel.id ? 'Férias, recesso ou ausência' : 'Registrar férias, recesso ou ausência'}</>;
  if (painel.tipo === 'item_linha') return <>{painel.id ? 'Documento ou marco' : 'Novo documento ou marco'}</>;
  if (painel.tipo === 'caminho_linha') return <>{painel.id ? 'Caminho' : painel.copia ? 'Cópia de caminho' : 'Novo caminho'}</>;
  if (painel.tipo === 'unidade' || painel.tipo === 'modalidade') return <>{painel.id ? '' : 'Nova '}{painel.tipo === 'unidade' ? (painel.id ? 'Unidade' : 'unidade') : painel.id ? 'Modalidade' : 'modalidade'}</>;
  return <TituloContratacao id={painel.id} />;
}

function TituloUsuario({ id }: { id: string }) {
  const { usuarios } = useUsuarios();
  return <>{id ? (usuarios?.find((u) => u.id === id)?.nome ?? 'Usuário') : 'Novo usuário'}</>;
}

/** Número do processo, que se seleciona com o mouse ou se copia com um toque (para buscar no SEI). */
function CopiarProcesso({ numero }: { numero: string }) {
  const { avisar } = useEstado();
  if (!numero) return null;
  async function copiar() {
    const copiou = await copiarTexto(numero);
    avisar({ texto: copiou ? `Processo ${numero} copiado` : 'Não consegui copiar. Selecione o número e copie.' });
  }
  return (
    <>
      <span class="numero-processo">{numero}</span>
      <button type="button" class="link-inline" aria-label={`Copiar o número do processo ${numero}`} onClick={() => void copiar()}>
        Copiar
      </button>
    </>
  );
}

function TituloContratacao({ id }: { id: string }) {
  const c = useConsulta(() => buscar('contratacoes', id), undefined, [id]);
  const f = useConsulta(() => buscar('fichas', id), undefined, [id]);
  if (!c) return <>Contratação</>;
  return (
    <>
      PGC {c.pgc}
      {f?.numero_dfd && <> · DFD {f.numero_dfd}</>}
      <small class="painel-processo">
        {f?.processo_contratacao ? 'Processo ' : f?.processo_origem ? 'Processo de origem ' : 'Sem número de processo'}
        <CopiarProcesso numero={f?.processo_contratacao || f?.processo_origem || ''} />
      </small>
      <small class="painel-subtitulo">{c.objeto}</small>
    </>
  );
}

function ConteudoPainel({ painel }: { painel: Painel }) {
  switch (painel.tipo) {
    case 'contratacao':
      return <PainelContratacao id={painel.id} />;
    case 'demanda':
      return <PainelDemanda id={painel.id} />;
    case 'prazos':
      return <PainelPrazos key={painel.id} id={painel.id} />;
    case 'linha':
      return <PainelLinha key={painel.id} id={painel.id} />;
    case 'unidade':
    case 'modalidade':
      return <PainelCadastro key={painel.tipo + painel.id} tipo={painel.tipo} id={painel.id} />;
    case 'item_linha':
      return <PainelItemLinha key={painel.id} id={painel.id} />;
    case 'caminho_linha':
      return <PainelCaminhoLinha key={painel.id + (painel.copia ?? '')} id={painel.id} copia={painel.copia} />;
    case 'feriados':
      return <PainelFeriados />;
    case 'usuario':
      return <PainelUsuario key={painel.id} id={painel.id} />;
    case 'ausencia':
      return <PainelAusencia key={painel.id + (painel.dia ?? '')} id={painel.id} dia={painel.dia} />;
  }
}

function Estrutura() {
  useCatalogoLinha();
  const tela = useTela();
  const usuario = useUsuario();
  const { painel, fecharPainel } = useEstado();
  const telaVisivel: Tela = telaPermitida(tela, usuario) ? tela : 'inicio';
  const Pronta = TELA[telaVisivel];
  const ajuda = ajudaDaTela(telaVisivel, usuario);
  // Trocou de tela pelo menu: o painel da tela anterior fecha sozinho (pedido de 02/12/2026)
  useEffect(() => fecharPainel(), [telaVisivel]);

  return (
    <div class="estrutura">
      <MenuLateral atual={telaVisivel} prontas={PRONTAS} />
      <main class="principal">
        <FaixasTopo />
        <div class={`tela-atual${ajuda ? ' com-ajuda' : ''}`}>
          <LimiteDeErro key={telaVisivel}>{Pronta ? <Pronta /> : <TelaEmConstrucao tela={telaVisivel} />}</LimiteDeErro>
          {ajuda && (
            <a class="botao-icone botao-ajuda" href={ajuda} target="_blank" rel="noopener" title="Ajuda desta tela (abre o manual)" aria-label="Ajuda desta tela (abre o manual em outra aba)">
              ?
            </a>
          )}
        </div>
      </main>
      {painel && (
        <PainelLateral titulo={<TituloPainel painel={painel} />} aoFechar={fecharPainel}>
          <LimiteDeErro key={painel.tipo + painel.id}>
            <ConteudoPainel painel={painel} />
          </LimiteDeErro>
        </PainelLateral>
      )}
    </div>
  );
}

/** Sem sessão → login; com senha provisória → criar a senha; senão, o app. */
function Portaria() {
  const sessao = useSessao();
  const visitante = useVisitante();
  const avulso = useCalendarioAvulso();
  const chaveDoLink = useChaveDoLink();
  const { fecharPainel } = useEstado();
  // Trocou a pessoa (ou saiu): nada da tela anterior pode continuar aberto
  useEffect(() => fecharPainel(), [sessao?.usuario.id]);
  useEffect(() => {
    if (sessao) desligarVisitante();
  }, [sessao]);
  // 09/12/2026: link do Calendário de Contratações para a página da Unilab — sem login e sem menu, para todos
  if (avulso) return <CalendarioAvulso />;
  // F20: link pessoal do demandante (itens do Termo de Referência) — sem login e sem menu, só a demanda do link
  if (chaveDoLink) return <TelaLinkItens key={chaveDoLink} chave={chaveDoLink} />;
  if (sessao === undefined) return null;
  if (!sessao) return visitante ? <EstruturaVisitante /> : <TelaLogin />;
  if (sessao.trocar_senha) return <TelaCriarSenha />;
  return <Estrutura key={sessao.usuario.id} />;
}

export function App() {
  return (
    <ProvedorEstado>
      <GuardaInternet>
        <Portaria />
      </GuardaInternet>
      {/* Fora da Estrutura: continuam funcionando se o app ganhar telas fora dela (ex.: login, tela de bloqueio) */}
      <AvisoDesfazer />
      <AvisoAtualizacao />
      <Dialogo />
    </ProvedorEstado>
  );
}
