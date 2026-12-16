// 16/12/2026: campo de escolha com busca — a pessoa digita e a lista abaixo vai filtrando (sem diferença de acentos e
// maiúsculas, qualquer trecho do nome). Só aceita um item da lista: enquanto o texto não for uma escolha, o valor é ''.
// Primeiro uso: campo "Pessoa" dos Integrantes de Planejamento (BlocoEquipe.tsx).
import { useEffect, useRef, useState } from 'preact/hooks';
import { normalizar } from '../../dominio/contratacoes';

export interface OpcaoBusca {
  valor: string;
  rotulo: string;
}

/** Itens cujo rótulo contém todas as palavras digitadas, em qualquer ordem ("maria silva" acha "Maria da Silva"). */
export function filtrarOpcoes(opcoes: OpcaoBusca[], texto: string): OpcaoBusca[] {
  const palavras = normalizar(texto).split(/\s+/).filter(Boolean);
  if (!palavras.length) return opcoes;
  return opcoes.filter((o) => {
    const alvo = normalizar(`${o.rotulo} ${o.valor}`);
    return palavras.every((p) => alvo.includes(p));
  });
}

interface Props {
  opcoes: OpcaoBusca[];
  valor: string;
  aoEscolher: (valor: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Texto quando nada combina com o que foi digitado. */
  semResultado?: string;
}

let contador = 0;

export function CampoBusca({ opcoes, valor, aoEscolher, placeholder = 'Digite para buscar…', disabled, semResultado = 'Nenhum nome encontrado.' }: Props) {
  const rotuloDe = (v: string) => opcoes.find((o) => o.valor === v)?.rotulo ?? v;
  const [texto, setTexto] = useState(() => (valor ? rotuloDe(valor) : ''));
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);
  const ultimo = useRef(valor);
  const lista = useRef<HTMLUListElement>(null);
  const [idLista] = useState(() => `campo-busca-${++contador}`);

  // O valor mudou por fora (ex.: "Salvar equipe" limpa a escolha): o texto acompanha.
  useEffect(() => {
    if (valor !== ultimo.current) {
      ultimo.current = valor;
      setTexto(valor ? rotuloDe(valor) : '');
    }
  }, [valor]);

  const escolhido = !!valor && texto === rotuloDe(valor);
  const filtradas = filtrarOpcoes(opcoes, escolhido ? '' : texto);

  useEffect(() => {
    const item = lista.current?.children[destaque] as HTMLElement | undefined;
    item?.scrollIntoView?.({ block: 'nearest' });
  }, [destaque, aberto]);

  function informar(v: string) {
    ultimo.current = v;
    aoEscolher(v);
  }

  function escolher(o: OpcaoBusca) {
    setTexto(o.rotulo);
    setAberto(false);
    informar(o.valor);
  }

  function digitar(t: string) {
    setTexto(t);
    setAberto(true);
    setDestaque(0);
    if (valor) informar('');
  }

  function tecla(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!aberto) return setAberto(true);
      setDestaque((d) => Math.min(d + 1, filtradas.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setDestaque((d) => Math.max(d - 1, 0));
    } else if (e.key === 'Enter') {
      // Enter escolhe o item destacado e nunca envia o formulário da ficha.
      e.preventDefault();
      if (aberto && filtradas[destaque]) escolher(filtradas[destaque]);
    } else if (e.key === 'Escape' && aberto) {
      e.preventDefault();
      e.stopPropagation();
      setAberto(false);
    }
  }

  function sair() {
    setAberto(false);
    // Digitou exatamente um nome da lista (ou só um combina): vale como escolha.
    if (!valor && texto.trim()) {
      const exato = opcoes.find((o) => normalizar(o.rotulo) === normalizar(texto) || normalizar(o.valor) === normalizar(texto));
      const unico = exato ?? (filtradas.length === 1 ? filtradas[0] : undefined);
      if (unico) escolher(unico);
    }
  }

  const mostra = aberto && !disabled;
  return (
    <div class="campo-busca">
      <input
        class="campo"
        type="text"
        role="combobox"
        aria-expanded={mostra}
        aria-controls={idLista}
        aria-autocomplete="list"
        aria-activedescendant={mostra && filtradas[destaque] ? `${idLista}-${destaque}` : undefined}
        autoComplete="off"
        spellcheck={false}
        placeholder={placeholder}
        value={texto}
        disabled={disabled}
        onInput={(e) => digitar(e.currentTarget.value)}
        onFocus={() => setAberto(true)}
        onClick={() => setAberto(true)}
        onBlur={sair}
        onKeyDown={tecla}
      />
      {mostra && (
        <ul class="campo-busca-lista" id={idLista} role="listbox" ref={lista}>
          {filtradas.length ? (
            filtradas.map((o, i) => (
              <li
                key={o.valor}
                id={`${idLista}-${i}`}
                role="option"
                aria-selected={i === destaque}
                class={i === destaque ? 'destaque' : undefined}
                // mousedown: escolhe antes de o campo perder o foco (o blur fecharia a lista)
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(o);
                }}
                // click: sem isso, o <label> em volta devolveria o foco ao campo e reabriria a lista
                onClick={(e) => e.preventDefault()}
                onMouseEnter={() => setDestaque(i)}
              >
                {o.rotulo}
              </li>
            ))
          ) : (
            <li class="vazio" onMouseDown={(e) => e.preventDefault()} onClick={(e) => e.preventDefault()}>
              {semResultado}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
