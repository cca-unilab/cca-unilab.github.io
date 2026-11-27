// Gancho da sessão: quem está conectado (ou null = tela de login; undefined = carregando).
import { useEffect, useState } from 'preact/hooks';
import { aoMudarSessao, lerSessao, lerVerComo, type Sessao } from '../sync/motor';
import type { Usuario } from '../dominio/acesso';

export function useSessao(): Sessao | null | undefined {
  const [s, setS] = useState(lerSessao);
  useEffect(() => {
    setS(lerSessao()); // pode ter mudado entre a montagem e a inscrição
    return aoMudarSessao(() => setS(lerSessao()));
  }, []);
  return s;
}

/** Pessoa vista no "Ver como…" (null = ninguém). */
export function useVerComo(): Usuario | null {
  const [v, setV] = useState(lerVerComo);
  useEffect(() => {
    setV(lerVerComo());
    return aoMudarSessao(() => setV(lerVerComo()));
  }, []);
  return v;
}

/** Quem a tela deve considerar: a pessoa do "Ver como…", se houver; senão, quem está conectado. */
export function useUsuario(): Usuario | null {
  const real = useSessao()?.usuario ?? null;
  return useVerComo() ?? real;
}

/** Sempre quem está conectado (ignora o "Ver como…"): modo administrador, funções, Sair. */
export function useUsuarioReal(): Usuario | null {
  return useSessao()?.usuario ?? null;
}
