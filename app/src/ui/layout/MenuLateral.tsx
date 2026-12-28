// Menu lateral agrupado por unidade (ESPECIFICACAO.md, seção 6).
//  • Aberto (PC): busca, Início, grupos recolhíveis (os da área da pessoa abertos e no topo), rodapé.
//  • Recolhido: faixa de ícones, um por grupo; tocar num grupo abre a lista dele ao lado.
//  • Tablet em pé / tela estreita: gaveta aberta pelo botão ☰.
import { useEffect, useRef, useState } from 'preact/hooks';
import { AJUSTES, gruposDaArea, gruposDoUsuario, grupoDaTela, INICIO, irPara, ITEM_MANUAIS, type GrupoMenu, type ItemMenu, type Tela } from '../rotas';
import { ROTULO_STATUS, useSync } from '../../sync/ganchos';
import { useUsuario, useUsuarioReal } from '../sessao';
import { useSair } from '../acoes/sair';
import { IconeBusca, IconeCadeado, IconeFechar, IconeMenu, IconeRecolher, IconeSair, IconeSeta } from '../icones';
import { BuscaMenu } from './BuscaMenu';
import { useContagemAtencao } from '../telas/TelaAtencao';

const CHAVE_GRUPOS = 'cca_menu_grupos';
const CHAVE_RECOLHIDO = 'cca_menu_recolhido';

function lerLocal<T>(chave: string, padrao: T): T {
  try {
    const v = localStorage.getItem(chave);
    return v === null ? padrao : (JSON.parse(v) as T);
  } catch {
    return padrao;
  }
}
function gravarLocal(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    /* navegação privada: só não lembra */
  }
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const atualizar = () => setOnline(navigator.onLine);
    window.addEventListener('online', atualizar);
    window.addEventListener('offline', atualizar);
    return () => {
      window.removeEventListener('online', atualizar);
      window.removeEventListener('offline', atualizar);
    };
  }, []);
  return online;
}

/** `prontas` = telas que já existem (as demais aparecem com a marca "em construção"). */
export function MenuLateral({ atual, prontas }: { atual: Tela; prontas: ReadonlySet<Tela> }) {
  const online = useOnline();
  const sync = useSync();
  const usuario = useUsuario(); // no "Ver como…", o menu é o da pessoa vista
  const real = useUsuarioReal();
  const aoSair = useSair();
  const status = !online && sync.status !== 'desconectado' ? 'offline' : sync.status;
  const grupos = gruposDoUsuario(usuario);
  const meus = gruposDaArea(usuario);
  const atencao = useContagemAtencao();

  const [recolhido, setRecolhido] = useState(() => lerLocal(CHAVE_RECOLHIDO, false));
  const [gaveta, setGaveta] = useState(false);
  const [flutuante, setFlutuante] = useState<GrupoMenu['id'] | null>(null);
  const [alturaFlutuante, setAlturaFlutuante] = useState(0);
  // Aberto/fechado escolhido pela pessoa; sem escolha, abrem os da sua área, o Acompanhamento e o da tela atual
  const [escolhas, setEscolhas] = useState<Record<string, boolean>>(() => lerLocal(CHAVE_GRUPOS, {}));
  const focarBusca = useRef(false);

  const aberto = (g: GrupoMenu) => !g.trancado && (escolhas[g.id] ?? (meus.includes(g.id) || g.id === 'acompanhamento' || grupoDaTela(atual)?.id === g.id));
  const alternarGrupo = (g: GrupoMenu) => {
    const novo = { ...escolhas, [g.id]: !aberto(g) };
    setEscolhas(novo);
    gravarLocal(CHAVE_GRUPOS, novo);
  };
  const alternarRecolhido = () => {
    setRecolhido(!recolhido);
    gravarLocal(CHAVE_RECOLHIDO, !recolhido);
    setFlutuante(null);
  };
  const ir = (t: Tela) => {
    irPara(t);
    setGaveta(false);
    setFlutuante(null);
  };

  // Fecha a lista flutuante ao clicar fora dela
  useEffect(() => {
    if (!flutuante) return;
    const fechar = (e: Event) => !(e.target as HTMLElement).closest('.menu-flutuante, .menu-grupo-icone') && setFlutuante(null);
    document.addEventListener('pointerdown', fechar);
    return () => document.removeEventListener('pointerdown', fechar);
  }, [flutuante]);

  const Item = ({ item }: { item: ItemMenu }) => (
    <button class="menu-link" aria-current={item.tela === atual ? 'page' : undefined} onClick={() => ir(item.tela)} title={item.rotulo}>
      <item.Icone />
      <span class="menu-rotulo">{item.rotulo}</span>
      {!prontas.has(item.tela) && <span class="menu-obra" title="Em construção" />}
      {item.tela === 'atencao' && atencao > 0 && (
        <span class="menu-contagem" title={`${atencao} ${atencao === 1 ? 'ponto' : 'pontos'} de atenção na sua área`}>
          {atencao}
        </span>
      )}
    </button>
  );

  const compacto = recolhido && !gaveta;
  const grupoFlutuante = grupos.find((g) => g.id === flutuante);

  return (
    <>
      <button class="botao-gaveta" aria-label="Abrir o menu" onClick={() => setGaveta(true)}>
        <IconeMenu />
      </button>
      {gaveta && <div class="menu-veu" onClick={() => setGaveta(false)} />}
      <nav class={`menu${compacto ? ' recolhido' : ''}${gaveta ? ' gaveta-aberta' : ''}`} aria-label="Navegação principal">
        <div class="menu-topo">
          {compacto ? (
            <button
              class="menu-link"
              title="Buscar contratação"
              onClick={() => {
                focarBusca.current = true;
                alternarRecolhido();
              }}
            >
              <IconeBusca />
            </button>
          ) : (
            <BuscaMenu focar={focarBusca} aoEscolher={() => setGaveta(false)} />
          )}
          <button class="botao-icone so-gaveta" aria-label="Fechar o menu" onClick={() => setGaveta(false)}>
            <IconeFechar />
          </button>
        </div>

        <div class="menu-rolagem">
          <Item item={INICIO} />
          {grupos.map((g) =>
            g.trancado ? (
              // F13: grupo de outra área — aparece, mas não abre
              <div key={g.id} class="menu-grupo menu-grupo-trancado">
                <button class={compacto ? 'menu-link menu-grupo-icone' : 'menu-grupo-titulo'} disabled title={`${g.rotulo}: só para quem é da área`}>
                  {compacto ? <g.Icone /> : <span>{g.rotulo}</span>}
                  <IconeCadeado />
                </button>
              </div>
            ) : compacto ? (
              <button
                key={g.id}
                class="menu-link menu-grupo-icone"
                aria-current={grupoDaTela(atual)?.id === g.id ? 'page' : undefined}
                aria-expanded={flutuante === g.id}
                title={g.rotulo}
                onClick={(e) => {
                  // A lista abre na altura do ícone clicado
                  const menu = e.currentTarget.closest('.menu')!.getBoundingClientRect();
                  setAlturaFlutuante(e.currentTarget.getBoundingClientRect().top - menu.top);
                  setFlutuante(flutuante === g.id ? null : g.id);
                }}
              >
                <g.Icone />
              </button>
            ) : (
              <div key={g.id} class="menu-grupo">
                <button class="menu-grupo-titulo" aria-expanded={aberto(g)} onClick={() => alternarGrupo(g)}>
                  <span>{g.rotulo}</span>
                  <IconeSeta />
                </button>
                {aberto(g) && g.itens.map((i) => <Item key={i.tela} item={i} />)}
              </div>
            ),
          )}
        </div>

        <div class="menu-rodape">
          <button class="menu-link status-sync" onClick={() => ir('config')} title={sync.erro ?? ROTULO_STATUS[status]}>
            <span class={`status-ponto ${status}`} />
            <span class="menu-rotulo">
              {ROTULO_STATUS[status]}
              {status === 'pendente' && ` (${sync.pendentes})`}
            </span>
          </button>
          {ITEM_MANUAIS.visivel?.(usuario) && <Item item={ITEM_MANUAIS} />}
          <Item item={AJUSTES} />
          {real && (
            <button class="menu-link menu-sair" onClick={aoSair} title={`Sair (${real.nome})`}>
              <IconeSair />
              <span class="menu-rotulo">
                <strong>{real.nome.split(' ')[0]}</strong> · Sair
              </span>
            </button>
          )}
          <button class="menu-link botao-recolher" onClick={alternarRecolhido} title={recolhido ? 'Abrir o menu' : 'Recolher o menu'}>
            <IconeRecolher class={recolhido ? 'virado' : ''} />
            <span class="menu-rotulo">Recolher menu</span>
          </button>
        </div>

        {compacto && grupoFlutuante && (
          <div class="menu-flutuante" role="menu" style={{ top: `${alturaFlutuante}px` }}>
            <p class="menu-flutuante-titulo">{grupoFlutuante.rotulo}</p>
            {grupoFlutuante.itens.map((i) => (
              <Item key={i.tela} item={i} />
            ))}
          </div>
        )}
      </nav>
    </>
  );
}
