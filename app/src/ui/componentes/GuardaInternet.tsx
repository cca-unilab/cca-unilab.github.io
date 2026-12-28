// F25 (28/12/2026): uso sem internet.
//  • Ao abrir sem internet, o sistema não abre (vale para todos: equipe, visitante, calendário avulso e link do demandante).
//  • Se ela cair durante o uso: faixa no topo e botões de gravar travados; o que está digitado continua na tela.
//  • Fechar a janela com alteração não enviada: o navegador pergunta antes.
// A trava de verdade fica em dados/repositorio.ts (gravar) e sync/motor.ts (pedidos ao servidor); aqui é o que a pessoa vê.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { APP } from '../../app.config';
import { contarPendentes, MENSAGEM_SEM_INTERNET } from '../../dados/repositorio';
import { useInternet, useSync } from '../../sync/ganchos';
import { conferirInternet } from '../../sync/internet';
import { useEstado } from '../estado';
import { IconeAlerta } from '../icones';
import { useSessao } from '../sessao';

/** Botões que gravam. Os que funcionam sem internet levam data-sem-internet. O login e os diálogos cuidam de si. */
const BOTOES_DE_GRAVAR = '.estrutura :is(button[type="submit"], button.primario, button.perigo):not([data-sem-internet])';

export function GuardaInternet({ children }: { children: ComponentChildren }) {
  const internet = useInternet();
  const sessao = useSessao();
  const { pendentes } = useSync();
  const { avisar } = useEstado();
  const [abriu, setAbriu] = useState(internet === 'com');
  const caiu = internet === 'sem' && abriu;

  useEffect(() => {
    if (internet === 'com') setAbriu(true);
  }, [internet]);

  useEffect(() => {
    if (!caiu) return;
    document.documentElement.classList.add('sem-internet');
    const travar = (e: Event) => {
      const alvo = e.target as Element;
      const grava = e.type === 'submit' ? alvo.closest('.estrutura') : alvo.closest(BOTOES_DE_GRAVAR);
      if (!grava) return;
      e.preventDefault();
      e.stopPropagation();
      avisar({ texto: MENSAGEM_SEM_INTERNET });
    };
    // Na captura: chega antes do botão
    document.addEventListener('click', travar, true);
    document.addEventListener('submit', travar, true);
    return () => {
      document.documentElement.classList.remove('sem-internet');
      document.removeEventListener('click', travar, true);
      document.removeEventListener('submit', travar, true);
    };
  }, [caiu]);

  const avisarAoFechar = !!sessao && pendentes > 0;
  useEffect(() => {
    if (!avisarAoFechar) return;
    const perguntar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', perguntar);
    return () => window.removeEventListener('beforeunload', perguntar);
  }, [avisarAoFechar]);

  if (!abriu && internet !== 'com') return <TelaSemInternet verificando={internet === 'verificando'} />;
  return (
    <>
      {caiu && (
        <div class="faixa-sem-internet" role="alert">
          <IconeAlerta />
          <span>
            <strong>Sem internet: só consulta.</strong> Espere a conexão voltar para salvar.
          </span>
        </div>
      )}
      {children}
    </>
  );
}

function TelaSemInternet({ verificando }: { verificando: boolean }) {
  const [pendentes, setPendentes] = useState(0);
  const [tentando, setTentando] = useState(false);
  useEffect(() => {
    contarPendentes().then(setPendentes, () => undefined);
  }, []);

  async function tentar() {
    setTentando(true);
    await conferirInternet();
    setTentando(false);
  }

  // Ao abrir, a verificação costuma levar um instante: o texto só aparece se demorar (acesso.css)
  if (verificando) return <div class="tela-acesso"><p class="verificando-internet" role="status">Verificando a conexão…</p></div>;
  return (
    <div class="tela-acesso">
      <div class="cartao-acesso formulario" role="alert">
        <div class="marca">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={44} height={44} />
          <div>
            <h1>Sem conexão com a internet</h1>
            <p class="dica">{APP.nome}</p>
          </div>
        </div>
        <p>O sistema só abre com internet. Verifique a conexão deste aparelho; quando ela voltar, o sistema abre sozinho.</p>
        {pendentes > 0 && (
          <p class="alerta">
            {pendentes === 1 ? 'Há 1 alteração guardada neste aparelho que ainda não foi enviada.' : `Há ${pendentes} alterações guardadas neste aparelho que ainda não foram enviadas.`}{' '}
            Para enviar, abra o sistema aqui quando a conexão voltar.
          </p>
        )}
        <button class="botao primario" disabled={tentando} onClick={() => void tentar()}>
          {tentando ? 'Verificando…' : 'Tentar de novo'}
        </button>
      </div>
    </div>
  );
}
