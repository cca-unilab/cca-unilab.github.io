// Visão de visitante (F14, 07/12/2026): menu com só duas telas — Calendário de Contratações e Painéis externos.
// Os dados vêm do pedido público do servidor (backend/publico.js), sem login e sem a sincronização da equipe: nada da
// equipe fica no aparelho. Tocar numa demanda não abre nada (a ficha é só da equipe).
import { useEffect, useState } from 'preact/hooks';
import { irPara, itemDaTela, useTela, type Tela } from '../rotas';
import { chamarPublico } from '../../sync/motor';
import type { Contratacao, Ficha, LinhaProducao } from '../../dominio/tipos';
import { CalendarioContratacoes } from '../telas/TelaCalendario';
import { IconeCalendario, IconeFechar, IconeMenu, IconeObras, IconeSair } from '../icones';
import { sairDoVisitante, TELAS_VISITANTE, telaDoVisitante } from './visitante';
import { APP } from '../../app.config';

/** Resposta de "publico_calendario" (backend/publico_nucleo.js): só os campos liberados ao visitante. */
interface DadosPublicos {
  ano_em_uso: number;
  contratacoes: Contratacao[];
  fichas: Ficha[];
  linhas: LinhaProducao[];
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

function CalendarioVisitante() {
  const [dados, setDados] = useState<DadosPublicos | null>(null);
  const [erro, setErro] = useState('');
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let vivo = true;
    setErro('');
    chamarPublico<DadosPublicos>('publico_calendario')
      .then((d) => vivo && setDados(d))
      .catch((x: unknown) => vivo && setErro(x instanceof Error ? x.message : String(x)));
    return () => {
      vivo = false;
    };
  }, [tentativa]);

  if (!dados) {
    return (
      <>
        <header class="cabecalho"><h1>Calendário de Contratações</h1></header>
        <div class="conteudo">
          {erro ? (
            <div class="vazio grande">
              <IconeCalendario />
              <strong>Não consegui carregar o calendário</strong>
              {erro}
              <button class="botao" onClick={() => setTentativa(tentativa + 1)}>Tentar de novo</button>
            </div>
          ) : (
            <div class="vazio grande"><IconeCalendario /><strong>Carregando o calendário…</strong></div>
          )}
        </div>
      </>
    );
  }
  return <CalendarioContratacoes contratacoes={dados.contratacoes} fichas={dados.fichas} linhas={dados.linhas} anoUso={dados.ano_em_uso} />;
}

/** O conteúdo dos Painéis externos para o visitante será desenhado depois (decidido em 07/12/2026). */
function PaineisVisitante() {
  return (
    <>
      <header class="cabecalho"><h1>Painéis externos</h1></header>
      <div class="conteudo">
        <section class="cartao em-construcao">
          <span class="selo-construcao">
            <IconeObras /> Em construção
          </span>
          <p class="em-construcao-descricao">Em breve, os números das contratações do ano.</p>
        </section>
      </div>
    </>
  );
}
