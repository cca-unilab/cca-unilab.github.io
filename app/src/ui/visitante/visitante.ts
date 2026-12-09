// Visão de visitante (F14, 07/12/2026): quem não tem usuário entra sem senha e vê só o Calendário de Contratações e os
// Painéis CCA (antes "Painéis externos"). Entra pelo link direto (…/#/visitante) ou pelo botão "Entrar como visitante" da tela de login.
// O aparelho lembra a escolha (localStorage) até a pessoa tocar em "Entrar com usuário e senha".
import { useEffect, useState } from 'preact/hooks';
import type { Tela } from '../rotas';

const CHAVE_VISITANTE = 'cca_visitante';

/** As únicas telas do visitante (todas as outras ficam invisíveis). A primeira é a que abre. */
export const TELAS_VISITANTE: readonly Tela[] = ['calendario', 'externos'];

const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((fn) => fn());

function lerModo(): boolean {
  try {
    return localStorage.getItem(CHAVE_VISITANTE) === '1';
  } catch {
    return false;
  }
}

function gravarModo(ligado: boolean) {
  try {
    if (ligado) localStorage.setItem(CHAVE_VISITANTE, '1');
    else localStorage.removeItem(CHAVE_VISITANTE);
  } catch {
    /* navegação privada: vale só enquanto a página estiver aberta */
  }
  modo = ligado;
  avisar();
}

let modo = lerModo();

/** O endereço …/#/visitante liga o modo visitante e abre o Calendário de Contratações. */
function verificarLink() {
  if (/^#\/?visitante$/.test(location.hash)) {
    location.hash = `/${TELAS_VISITANTE[0]}`;
    gravarModo(true);
  }
}
verificarLink();
window.addEventListener('hashchange', verificarLink);

export function entrarComoVisitante() {
  location.hash = `/${TELAS_VISITANTE[0]}`;
  gravarModo(true);
}

/** Volta para a tela de login. */
export function sairDoVisitante() {
  location.hash = '/inicio';
  gravarModo(false);
}

/** Quem entrou com usuário e senha deixa de ser visitante (ao sair, volta para a tela de login). */
export function desligarVisitante() {
  if (modo) gravarModo(false);
}

/** A tela pedida no endereço, se for uma das do visitante; senão, a primeira. */
export function telaDoVisitante(tela: Tela): Tela {
  return TELAS_VISITANTE.includes(tela) ? tela : TELAS_VISITANTE[0];
}

/**
 * Calendário de Contratações avulso (09/12/2026): o endereço …/#/calendario-de-contratacoes abre só o calendário, sem menu
 * e sem login (é o link da página da Unilab e do botão dos Painéis CCA). NÃO liga o modo visitante: quem é da equipe
 * continua normal nas outras abas.
 */
const ehAvulso = () => /^#\/?calendario-de-contratacoes\/?$/.test(location.hash);

export function useCalendarioAvulso(): boolean {
  const [v, setV] = useState(ehAvulso);
  useEffect(() => {
    const fn = () => setV(ehAvulso());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  return v;
}

export function useVisitante(): boolean {
  const [v, setV] = useState(modo);
  useEffect(() => {
    const fn = () => setV(modo);
    ouvintes.add(fn);
    fn();
    return () => void ouvintes.delete(fn);
  }, []);
  return v;
}
