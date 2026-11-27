// Gancho da sessão: quem está conectado (ou null = tela de login; undefined = carregando).
import { useEffect, useState } from 'preact/hooks';
import { aoMudarSessao, lerSessao, type Sessao } from '../sync/motor';
import type { Usuario } from '../dominio/acesso';

export function useSessao(): Sessao | null | undefined {
  const [s, setS] = useState(lerSessao);
  useEffect(() => {
    setS(lerSessao()); // pode ter mudado entre a montagem e a inscrição
    return aoMudarSessao(() => setS(lerSessao()));
  }, []);
  return s;
}

export function useUsuario(): Usuario | null {
  return useSessao()?.usuario ?? null;
}
