// Navegação por "#/tela" — funciona offline e no GitHub Pages sem configuração extra.
//
// ► Nova tela: acrescente em TELAS e em MENU (e o componente em App.tsx).
import type { ComponentType, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { IconeConfig, IconeEquipe, IconeHoje, IconeLista, IconeTarefas } from './icones';
import { editaTudo, type Usuario } from '../dominio/acesso';

export const TELAS = ['inicio', 'demandas', 'plano', 'usuarios', 'config'] as const;
export type Tela = (typeof TELAS)[number];

/** Itens do menu (lateral em telas largas, rodapé no celular). "config" fica sempre por último. */
export const MENU: {
  tela: Tela;
  rotulo: string;
  Icone: ComponentType<JSX.SVGAttributes<SVGSVGElement>>;
  /** Quem vê o item (omitido = todos). */
  visivel?: (u: Usuario | null) => boolean;
}[] = [
  { tela: 'inicio', rotulo: 'Início', Icone: IconeHoje },
  { tela: 'demandas', rotulo: 'Demandas', Icone: IconeTarefas },
  { tela: 'plano', rotulo: 'Plano', Icone: IconeLista },
  { tela: 'usuarios', rotulo: 'Usuários', Icone: IconeEquipe, visivel: editaTudo },
  { tela: 'config', rotulo: 'Ajustes', Icone: IconeConfig },
];

/** A tela pode ser aberta por este usuário? (quem digitar o endereço de outra cai no Início) */
export const telaPermitida = (t: Tela, u: Usuario | null) => MENU.find((m) => m.tela === t)?.visivel?.(u) ?? true;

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
