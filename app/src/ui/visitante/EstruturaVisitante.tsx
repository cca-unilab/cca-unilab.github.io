// Visão de visitante (F14, 07/12/2026): menu com só duas telas — Calendário de Contratações e Painéis CCA (antes "Painéis externos").
// Os dados vêm do pedido público do servidor (backend/publico.js), sem login e sem a sincronização da equipe: nada da
// equipe fica no aparelho. Tocar numa demanda não abre nada (a ficha é só da equipe).
import { useEffect, useState } from 'preact/hooks';
import { irPara, itemDaTela, useTela, type Tela } from '../rotas';
import { chamarPublico } from '../../sync/motor';
import type { Contratacao, Ficha, LinhaProducao, Virada } from '../../dominio/tipos';
import { CalendarioContratacoes } from '../telas/TelaCalendario';
import { PaineisCca } from '../telas/TelaPaineis';
import { IconeCalendario, IconeFechar, IconeGrafico, IconeMenu, IconeSair } from '../icones';
import { sairDoVisitante, TELAS_VISITANTE, telaDoVisitante } from './visitante';
import { APP } from '../../app.config';

/** Resposta de "publico_paineis" (backend/publico_nucleo.js): sem o valor pesquisado, sem nomes. */
interface DadosPaineis {
  ano_em_uso: number;
  contratacoes: Contratacao[];
  fichas: Ficha[];
}

/** Resposta de "publico_calendario" (backend/publico_nucleo.js): só os campos liberados ao visitante. */
interface DadosPublicos {
  ano_em_uso: number;
  contratacoes: Contratacao[];
  fichas: Ficha[];
  linhas: LinhaProducao[];
  /** Só as anotações "Continua em…" ainda não viradas (prévia do calendário do ano seguinte, 09/12/2026). */
  viradas?: Virada[];
}

export function EstruturaVisitante() {
  const tela = telaDoVisitante(useTela());
  const [gaveta, setGaveta] = useState(false);
  const ir = (t: Tela) => {
    irPara(t);
    setGaveta(false);
  };

  return (
    <div class="estrutura visitante">
      <button class="botao-gaveta" aria-label="Abrir o menu" onClick={() => setGaveta(true)}>
        <IconeMenu />
      </button>
      {gaveta && <div class="menu-veu" onClick={() => setGaveta(false)} />}
      <nav class={`menu${gaveta ? ' gaveta-aberta' : ''}`} aria-label="Navegação do visitante">
        <div class="menu-topo visitante-marca">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={28} height={28} />
          <span>{APP.nome}</span>
          <button class="botao-icone so-gaveta" aria-label="Fechar o menu" onClick={() => setGaveta(false)}>
            <IconeFechar />
          </button>
        </div>
        <div class="menu-rolagem">
          {TELAS_VISITANTE.map((t) => {
            const item = itemDaTela(t);
            return (
              <button key={t} class="menu-link" aria-current={t === tela ? 'page' : undefined} onClick={() => ir(t)} title={item.rotulo}>
                <item.Icone />
                <span class="menu-rotulo">{item.rotulo}</span>
              </button>
            );
          })}
        </div>
        <div class="menu-rodape">
          <p class="dica visitante-selo">Você está como visitante</p>
          <button class="menu-link" onClick={sairDoVisitante} title="Entrar com usuário e senha">
            <IconeSair />
            <span class="menu-rotulo">Entrar com usuário e senha</span>
          </button>
        </div>
      </nav>
      <main class="principal">{tela === 'calendario' ? <CalendarioVisitante /> : <PaineisVisitante />}</main>
    </div>
  );
}

/** Calendário de Contratações avulso (link da página da Unilab): só o calendário, sem menu e sem login. */
export function CalendarioAvulso() {
  return (
    <div class="estrutura calendario-avulso">
      <main class="principal">
        <CalendarioVisitante />
      </main>
    </div>
  );
}

/** Carrega um pedido público; enquanto não chega, mostra "Carregando…" ou o erro com "Tentar de novo". */
function usePublico<T>(acao: string): { dados: T | null; erro: string; tentar: () => void } {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let vivo = true;
    setErro('');
    chamarPublico<T>(acao)
      .then((d) => vivo && setDados(d))
      .catch((x: unknown) => vivo && setErro(x instanceof Error ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [acao, tentativa]);
  return { dados, erro, tentar: () => setTentativa((t) => t + 1) };
}

function Carregando({ titulo, oque, erro, tentar, Icone }: { titulo: string; oque: string; erro: string; tentar: () => void; Icone: typeof IconeCalendario }) {
  return (
    <>
      <header class="cabecalho"><h1>{titulo}</h1></header>
      <div class="conteudo">
        {erro ? (
          <div class="vazio grande">
            <Icone />
            <strong>Não consegui carregar {oque}</strong>
            {erro}
            <button class="botao" onClick={tentar}>Tentar de novo</button>
          </div>
        ) : (
          <div class="vazio grande"><Icone /><strong>Carregando {oque}…</strong></div>
        )}
      </div>
    </>
  );
}

function CalendarioVisitante() {
  const { dados, erro, tentar } = usePublico<DadosPublicos>('publico_calendario');
  if (!dados) return <Carregando titulo="Calendário de Contratações" oque="o calendário" erro={erro} tentar={tentar} Icone={IconeCalendario} />;
  return <CalendarioContratacoes contratacoes={dados.contratacoes} fichas={dados.fichas} linhas={dados.linhas} viradas={dados.viradas ?? []} anoUso={dados.ano_em_uso} />;
}

/** Painéis CCA do visitante (09/12/2026): a mesma tela da equipe, sem o valor pesquisado. */
function PaineisVisitante() {
  const { dados, erro, tentar } = usePublico<DadosPaineis>('publico_paineis');
  if (!dados) return <Carregando titulo="Painéis CCA" oque="os painéis" erro={erro} tentar={tentar} Icone={IconeGrafico} />;
  return <PaineisCca contratacoes={dados.contratacoes} fichas={dados.fichas} anoUso={dados.ano_em_uso} comPesquisa={false} />;
}
