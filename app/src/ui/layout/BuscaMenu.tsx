// Busca no topo do menu: acha uma contratação por número do PGC, objeto, UD ou processo e abre a ficha.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { MutableRef } from 'preact/hooks';
import { normalizar } from '../../dominio/contratacoes';
import { useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { IconeBusca } from '../icones';

const LIMITE = 8;

export function BuscaMenu({ focar, aoEscolher }: { focar: MutableRef<boolean>; aoEscolher: () => void }) {
  const { abrirPainel } = useEstado();
  const contratacoes = useEntidade('contratacoes');
  const fichas = useEntidade('fichas');
  const [termo, setTermo] = useState('');
  const [indice, setIndice] = useState(0);
  const campo = useRef<HTMLInputElement>(null);

  // Veio do ícone de busca do menu recolhido: já abre com o cursor no campo
  useEffect(() => {
    if (focar.current) {
      focar.current = false;
      campo.current?.focus();
    }
  }, []);

  const resultados = useMemo(() => {
    const t = normalizar(termo);
    if (t.length < 2) return [];
    const porId = new Map(fichas.map((f) => [f.id, f]));
    return contratacoes
      .filter((c) => {
        const f = porId.get(c.id);
        return normalizar([c.pgc, c.id, c.objeto, f?.ud, f?.processo_origem, f?.processo_contratacao, c.pca_processo].join(' ')).includes(t);
      })
      .sort((a, b) => b.ano - a.ano || a.pgc.localeCompare(b.pgc, 'pt-BR', { numeric: true }))
      .slice(0, LIMITE);
  }, [termo, contratacoes, fichas]);

  const escolher = (id: string) => {
    abrirPainel({ tipo: 'demanda', id });
    setTermo('');
    aoEscolher();
  };

  return (
    <div class="busca-menu">
      <label class="busca-menu-campo">
        <IconeBusca />
        <input
          ref={campo}
          type="search"
          placeholder="Buscar contratação"
          aria-label="Buscar contratação por número, objeto ou processo"
          value={termo}
          onInput={(e) => {
            setTermo(e.currentTarget.value);
            setIndice(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setIndice((i) => Math.min(i + 1, resultados.length - 1));
            else if (e.key === 'ArrowUp') setIndice((i) => Math.max(i - 1, 0));
            else if (e.key === 'Enter' && resultados[indice]) escolher(resultados[indice].id);
            else if (e.key === 'Escape') setTermo('');
            else return;
            e.preventDefault();
          }}
        />
      </label>
      {normalizar(termo).length >= 2 && (
        <div class="busca-menu-resultados" role="listbox">
          {resultados.length ? (
            resultados.map((c, i) => (
              <button key={c.id} role="option" aria-selected={i === indice} onClick={() => escolher(c.id)}>
                <strong>{c.pgc}</strong>
                <span>{c.objeto}</span>
              </button>
            ))
          ) : (
            <p class="dica">Nenhuma contratação encontrada.</p>
          )}
        </div>
      )}
    </div>
  );
}
