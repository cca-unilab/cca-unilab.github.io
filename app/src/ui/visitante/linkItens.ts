// F20: endereço do link pessoal do demandante (…/#/itens-do-tr/<chave>). A chave vai depois do "#": essa parte do endereço nunca
// é enviada ao servidor da página nem aparece em registros de acesso.
import { useEffect, useState } from 'preact/hooks';

const PARTE = 'itens-do-tr';

export const enderecoDoLink = (chave: string) => `${location.origin}${location.pathname}#/${PARTE}/${chave}`;

/** A chave do endereço atual; '' se este endereço não é o de um link de itens. Link cortado ao copiar também abre a tela (e o aviso). */
function lerChave(): string {
  const m = location.hash.match(new RegExp(`^#/?${PARTE}(?:/(.*))?$`));
  return m ? m[1]?.trim() || '-' : '';
}

export function useChaveDoLink(): string {
  const [v, setV] = useState(lerChave);
  useEffect(() => {
    const fn = () => setV(lerChave());
    window.addEventListener('hashchange', fn);
    return () => window.removeEventListener('hashchange', fn);
  }, []);
  return v;
}
