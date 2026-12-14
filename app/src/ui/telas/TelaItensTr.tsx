// DAPC > Itens do TR (F20, 14/12/2026): os itens do Termo de Referência de cada demanda. A DAPC gera o link pessoal do demandante,
// confere o que ele preencheu (corrige, devolve ou valida) e baixa a tabela pronta para o TR.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { filtroInicial, passaNoFiltro } from '../../dominio/acompanhamento';
import { anoPadrao, anosDisponiveis, dataBR, normalizar } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { demandasDaTela, type Demanda } from '../../dominio/fichas';
import {
  impedimentos, linkValendo, ordenarItens, PAPEIS_LINK_TR, podeItensTr, situacaoDaListaTr, tabelaDoTr, tabelaEmHtml, tabelaEmTexto, totalDosItens, valorBR, type SituacaoTr,
} from '../../dominio/itensTr';
import { PAPEIS_EQUIPE, type HistoricoTr, type ItemTr, type ListaTr } from '../../dominio/tipos';
import { congelada } from '../../dominio/virada';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import {
  baixarWord, cancelarLink, consultarCatalogo, devolverLista, gerarLink, moverItem, pedirCorrecao, reabrirLista, renovarLink, retirarItem, salvarItem, validarLista,
} from '../acoes/itensTr';
import { copiarTabela, copiarTexto } from '../copiar';
import { useEstado } from '../estado';
import { IconeLista } from '../icones';
import { EditorItensTr } from '../itens/EditorItensTr';
import { BlocoEquipe } from '../paineis/BlocoEquipe';
import { usePedido } from '../paineis/usePedido';
import { useUsuario } from '../sessao';
import { enderecoDoLink } from '../visitante/linkItens';

const SECOES: { id: SituacaoTr; titulo: string; aberta: boolean }[] = [
  { id: 'enviada', titulo: 'Para conferir', aberta: true },
  { id: 'demandante', titulo: 'Com o demandante', aberta: true },
  { id: 'dapc', titulo: 'Em preenchimento, sem link valendo', aberta: true },
  { id: 'nao_iniciada', titulo: 'Não iniciadas', aberta: true },
  { id: 'validada', titulo: 'Validadas', aberta: false },
];

const numeroStatus = (d: Demanda) => Number(d.ficha.status.match(/^(\d)/)?.[1] ?? 0);
const diaLocal = (iso: string) => (iso ? new Date(iso).toLocaleDateString('pt-BR') : '');

export function TelaItensTr() {
  const { fecharPainel } = useEstado();
  const [aberta, setAberta] = useState<string | null>(null);
  useEffect(() => {
    if (aberta) fecharPainel();
  }, [aberta, fecharPainel]);
  return aberta ? <ListaDaDemanda key={aberta} id={aberta} aoVoltar={() => setAberta(null)} /> : <ListaDeDemandas aoAbrir={setAberta} />;
}

/* ---------------- Demandas ---------------- */

function ListaDeDemandas({ aoAbrir }: { aoAbrir: (id: string) => void }) {
  const nome = useUsuario()?.nome ?? '';
  const contratacoes = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const fichas = useEntidade('fichas');
  const viradas = useEntidade('viradas');
  const dapc = useEntidade('dapc');
  const listas = useEntidade('listas_tr');
  const itens = useEntidade('itens_tr');
  const [anoEscolhido, setAno] = useState<number | null>(null);
  const [busca, setBusca] = useState('');
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [abertas, setAbertas] = useState<Partial<Record<SituacaoTr, boolean>>>({});

  const hoje = hojeISO();
  const anos = anosDisponiveis(contratacoes);
  const ano = anoEscolhido ?? anoPadrao(contratacoes, anoUso);
  const listaDe = useMemo(() => new Map(listas.map((l) => [l.id, l])), [listas]);
  const itensDe = useMemo(() => {
    const m = new Map<string, ItemTr[]>();
    for (const i of itens) if (i.situacao !== 'retirado') m.set(i.contratacao, [...(m.get(i.contratacao) ?? []), i]);
    return m;
  }, [itens]);
  const sinteseDe = useMemo(() => new Map(dapc.map((d) => [d.id, d.sintese])), [dapc]);
  // As demandas em andamento (Status 1 a 3) e qualquer uma que já tenha lista
  const daTela = useMemo(
    () => (ano === null ? [] : demandasDaTela(contratacoes, fichas, viradas, ano).filter((d) => (numeroStatus(d) >= 1 && numeroStatus(d) <= 3) || listaDe.has(d.contratacao.id))),
    [contratacoes, fichas, viradas, ano, listaDe],
  );
  const titulares = [...new Set(daTela.map((d) => d.ficha.integrante_titular).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const filtro = escolhido ?? filtroInicial(daTela, nome);
  const termo = normalizar(busca);
  const mostradas = daTela.filter(
    (d) =>
      passaNoFiltro(d, filtro, nome) &&
      (!termo || normalizar([d.contratacao.pgc, d.contratacao.objeto, sinteseDe.get(d.contratacao.id) ?? '', d.ficha.processo_contratacao, d.ficha.processo_origem].join(' ')).includes(termo)),
  );
  const daSecao = (s: SituacaoTr) => mostradas.filter((d) => situacaoDaListaTr(listaDe.get(d.contratacao.id), hoje) === s);

  return (
    <>
      <header class="cabecalho">
        <h1>Itens do TR {ano ?? ''}</h1>
        <span class="sub">
          {daSecao('enviada').length} para conferir · {daSecao('demandante').length} com o demandante
        </span>
      </header>
      <div class="conteudo">
        {daTela.length === 0 ? (
          <div class="vazio grande">
            <IconeLista />
            <strong>Nenhuma demanda em andamento</strong>
            Aparecem aqui as demandas com Status de 1 a 3 e as que já têm lista de itens.
          </div>
        ) : (
          <>
            <div class="filtros">
              {anos.length > 1 && (
                <div class="segmentado" role="radiogroup" aria-label="Ano">
                  {anos.map((a) => (
                    <button key={a} role="radio" aria-checked={a === ano} onClick={() => setAno(a)}>
                      {a}
                    </button>
                  ))}
                </div>
              )}
              <input class="campo busca" type="search" placeholder="Buscar por número, objeto ou processo" value={busca} onInput={(e) => setBusca(e.currentTarget.value)} />
              <select class="campo" aria-label="Integrante" value={filtro} onChange={(e) => setEscolhido(e.currentTarget.value)}>
                <option value="">Todos os integrantes</option>
                <option value="eu">Sou titular</option>
                <option value="eu_suplente">Sou titular ou suplente</option>
                <option value="sem">Sem titular</option>
                {titulares.map((t) => (
                  <option key={t} value={`=${t}`}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {mostradas.length === 0 && <p class="dica">Nenhuma demanda com estes filtros.</p>}
            <div class="tabela-plano demandas">
              <div class="linha-demanda linha-acomp cabeca" aria-hidden="true">
                <span>Nº</span>
                <span>Objeto · titular</span>
                <span class="ultimo">Itens</span>
                <span class="situacao">Situação</span>
              </div>
              {SECOES.map((s) => {
                const daLista = daSecao(s.id);
                const abertaSecao = daLista.length > 0 && (abertas[s.id] ?? (s.aberta || !!termo));
                return (
                  <section key={s.id} class={`secao-demandas itr-sec-${s.id}`} data-aberta={abertaSecao} data-vazia={daLista.length === 0}>
                    <button class="secao-topo" aria-expanded={abertaSecao} disabled={daLista.length === 0} onClick={() => setAbertas({ ...abertas, [s.id]: !abertaSecao })}>
                      <span class="seta" aria-hidden="true">
                        {abertaSecao ? '▾' : '▸'}
                      </span>
                      {s.titulo}
                      <span class="contagem">{daLista.length}</span>
                    </button>
                    {abertaSecao &&
                      daLista.map((d) => (
                        <LinhaDaDemanda
                          key={d.contratacao.id}
                          d={d}
                          l={listaDe.get(d.contratacao.id)}
                          itens={itensDe.get(d.contratacao.id) ?? []}
                          sintese={sinteseDe.get(d.contratacao.id) ?? ''}
                          aoAbrir={() => aoAbrir(d.contratacao.id)}
                        />
                      ))}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function LinhaDaDemanda({ d, l, itens, sintese, aoAbrir }: { d: Demanda; l: ListaTr | undefined; itens: ItemTr[]; sintese: string; aoAbrir: () => void }) {
  const { contratacao: k, ficha: f } = d;
  const processo = f.processo_contratacao || f.processo_origem;
  const s = situacaoDaListaTr(l, hojeISO());
  return (
    <div
      class="linha-demanda linha-acomp"
      role="button"
      tabIndex={0}
      onClick={aoAbrir}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        aoAbrir();
      }}
    >
      <span class="pgc">{k.pgc}</span>
      <span class="objeto">
        <strong title={k.objeto}>{sintese || k.objeto}</strong>
        <small>
          {f.integrante_titular || 'sem titular'}
          {processo && ` · ${processo}`}
        </small>
      </span>
      <span class="ultimo">
        {itens.length ? `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}` : <small>sem itens</small>}
        {itens.length > 0 && <small>R$ {valorBR(totalDosItens(itens))}</small>}
      </span>
      <span class="situacao">
        <small>{l ? textoDaSituacao(l, s) : 'não iniciada'}</small>
      </span>
    </div>
  );
}

function textoDaSituacao(l: ListaTr, s: SituacaoTr): string {
  if (s === 'validada') return `Validada por ${l.validada_por} em ${diaLocal(l.validada_em)}`;
  if (s === 'enviada') return l.enviada_por ? `Enviada por ${l.enviada_por} em ${diaLocal(l.enviada_em)}` : 'Em conferência pela DAPC';
  const devolvida = l.situacao === 'devolvida' ? 'Devolvida. ' : '';
  if (s === 'demandante') return `${devolvida}Com ${l.link_pessoa}; o link vale até ${dataBR(l.link_validade)}`;
  return devolvida + (l.link_hash ? `O link de ${l.link_pessoa} venceu em ${dataBR(l.link_validade)}` : 'Sem link: a DAPC pode preencher ou gerar um link');
}

/* ---------------- Uma demanda ---------------- */

/** Links gerados nesta visita (a chave não fica gravada em lugar nenhum): somem ao recarregar a página. */
const linksDaVisita = new Map<string, string>();

function ListaDaDemanda({ id, aoVoltar }: { id: string; aoVoltar: () => void }) {
  const usuario = useUsuario();
  const { avisar, perguntar } = useEstado();
  const c = useEntidade('contratacoes').find((x) => x.id === id);
  const f = useEntidade('fichas').find((x) => x.id === id);
  const l = useEntidade('listas_tr').find((x) => x.id === id);
  const todos = useEntidade('itens_tr');
  const temQuemPreencha = useEntidade('equipes').some((e) => e.contratacao === id && e.situacao === 'ativo' && PAPEIS_LINK_TR.includes(e.papel));
  const historico = useEntidade('itens_tr_historico').filter((h) => h.contratacao === id);
  const { erro, ocupado, executar } = usePedido();
  const [devolvendo, setDevolvendo] = useState(false);
  const [recado, setRecado] = useState('');
  const [pendente, setPendente] = useState(false);

  const itens = useMemo(() => ordenarItens(todos.filter((i) => i.contratacao === id && i.situacao !== 'retirado')), [todos, id]);
  const situacao = situacaoDaListaTr(l, hojeISO());
  const pode = podeItensTr(usuario) && !!f && !congelada(f) && !f.status.startsWith('6');
  const editavel = pode && situacao !== 'demandante' && situacao !== 'validada';
  const marcados = itens.filter((i) => i.correcao === 'pedida').length;
  const impede = [...impedimentos(itens), ...(marcados ? [`${marcados === 1 ? 'Um item está marcado' : `${marcados} itens estão marcados`} para correção.`] : [])];
  if (!c) return null;

  const nome = usuario?.nome ?? '';
  const tabela = () => tabelaDoTr(itens);

  async function validar() {
    if (!l) return;
    const ok = await perguntar('Validar a lista?', [{ valor: 'sim', rotulo: 'Validar' }], `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}, R$ ${valorBR(totalDosItens(itens))}. Depois de validada, o documento fica liberado e ninguém altera até você reabrir.`);
    if (ok) await executar(() => validarLista(l, nome), 'Lista validada');
  }

  async function devolver() {
    if (!l) return;
    if (await executar(() => devolverLista(l, recado.trim()), `Devolvida. Avise ${l.link_pessoa}: é o mesmo link, que agora vale mais 15 dias`)) {
      setDevolvendo(false);
      setRecado('');
    }
  }

  return (
    <>
      <header class="cabecalho chk-cabecalho">
        <button class="botao fantasma" onClick={aoVoltar}>
          ‹ Voltar
        </button>
        <div>
          <h1>Itens do TR · PGC {c.pgc}</h1>
          <span class="sub" title={c.objeto}>
            {c.objeto}
          </span>
        </div>
      </header>
      <div class="conteudo">
        <div class="itr-pagina">
          <p class={`itr-situacao ${situacao}`}>{l ? textoDaSituacao(l, situacao) : 'Ainda não iniciada. Gere o link do demandante, ou inclua os itens aqui mesmo.'}</p>
          {l?.situacao === 'devolvida' && l.observacao && <p class="itr-correcao pedida"><strong>Recado ao devolver: </strong>{l.observacao}</p>}

          {pode && situacao !== 'validada' && <BlocoLink id={id} l={l} pgc={c.pgc} objeto={c.objeto} />}
          {f && pode && situacao !== 'validada' && <BlocoEquipe id={id} ficha={f} aberta={!temQuemPreencha} />}

          {situacao === 'validada' && l && (
            <section class="cartao">
              <h2>Tabela para o Termo de Referência</h2>
              <p class="dica">Baixe o Word ou copie a tabela e cole no TR: grupos, totais e bordas vão juntos.</p>
              <div class="linha">
                <button class="botao primario" onClick={() => baixarWord(c, f, l, itens)}>
                  Baixar em Word
                </button>
                <button
                  class="botao"
                  onClick={() => void copiarTabela(tabelaEmHtml(tabela()), tabelaEmTexto(tabela())).then((ok) => avisar({ texto: ok ? 'Tabela copiada. Cole no Termo de Referência' : 'Não consegui copiar. Use o Word' }))}
                >
                  Copiar tabela
                </button>
                {pode && (
                  <button class="botao fantasma" disabled={ocupado} onClick={() => void executar(() => reabrirLista(l), 'Lista reaberta')}>
                    Reabrir para alterar
                  </button>
                )}
              </div>
            </section>
          )}

          <section class="cartao">
            <h2>Itens</h2>
            {situacao === 'demandante' && <p class="dica">Enquanto o link vale, só o demandante altera os itens. Aqui você acompanha.</p>}
            <EditorItensTr
              itens={itens}
              editavel={editavel}
              consultar={consultarCatalogo}
              salvar={(d, cat, ordem) => salvarItem(id, nome, todos.find((x) => x.id === d.id), ordem, d, cat)}
              retirar={retirarItem}
              mover={moverItem}
              aoMudarPendencia={setPendente}
              vazia="Nenhum item ainda."
              extra={(i) => <ExtraDaDapc i={i} editavel={editavel && situacao === 'enviada'} />}
            />
          </section>

          {editavel && itens.length > 0 && l && (
            <section class="cartao">
              <h2>Conferência da DAPC</h2>
              {impede.length > 0 && (
                <ul class="itr-impedimentos">
                  {impede.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
              )}
              {devolvendo && (
                <label class="rotulo">
                  Recado para o demandante {marcados > 0 && '(opcional: os itens marcados já vão com a observação)'}
                  <textarea class="campo" maxLength={1000} value={recado} onInput={(e) => setRecado(e.currentTarget.value)} />
                </label>
              )}
              {situacao === 'enviada' && !l.link_hash && <p class="dica">Para devolver, gere um link antes (o anterior foi cancelado).</p>}
              <div class="linha">
                {devolvendo ? (
                  <>
                    <button class="botao primario" disabled={ocupado || pendente || (!marcados && !recado.trim())} onClick={() => void devolver()}>
                      Devolver agora
                    </button>
                    <button class="botao fantasma" onClick={() => setDevolvendo(false)}>
                      Cancelar
                    </button>
                  </>
                ) : (
                  <>
                    <button class="botao primario" disabled={ocupado || pendente || impede.length > 0} onClick={() => void validar()}>
                      Validar a lista
                    </button>
                    {situacao === 'enviada' && !!l.link_hash && (
                      <button class="botao" disabled={ocupado || pendente} onClick={() => setDevolvendo(true)}>
                        Devolver ao demandante…
                      </button>
                    )}
                  </>
                )}
              </div>
            </section>
          )}
          {erro && (
            <p class="erros" role="alert">
              {erro}
            </p>
          )}
          <Historico historico={historico} itens={todos} />
        </div>
      </div>
    </>
  );
}

/** Em cada item, para a DAPC: marcar para correção e quem alterou por último. */
function ExtraDaDapc({ i, editavel }: { i: ItemTr; editavel: boolean }) {
  const { erro, ocupado, executar } = usePedido();
  const [texto, setTexto] = useState<string | null>(null);
  return (
    <>
      {i.alterado_por !== i.criado_por && <small class="itr-quem">Alterado por {i.alterado_por}</small>}
      {editavel && texto === null && (
        <div class="linha">
          <button type="button" class="link-inline" onClick={() => setTexto(i.correcao === 'pedida' ? i.observacao : '')}>
            {i.correcao === 'pedida' ? 'Mudar o pedido' : 'Pedir correção'}
          </button>
          {i.correcao && (
            <button type="button" class="link-inline" disabled={ocupado} onClick={() => void executar(() => pedirCorrecao(i, ''))}>
              Tirar a marca
            </button>
          )}
        </div>
      )}
      {editavel && texto !== null && (
        <div class="itr-pedir">
          <textarea class="campo" maxLength={1000} placeholder="O que o demandante precisa corrigir neste item?" value={texto} onInput={(e) => setTexto(e.currentTarget.value)} />
          <div class="linha">
            <button
              type="button"
              class="botao"
              disabled={ocupado || !texto.trim()}
              onClick={() => {
                const t = texto.trim();
                setTexto(null);
                void executar(() => pedirCorrecao(i, t));
              }}
            >
              Marcar para correção
            </button>
            <button type="button" class="botao fantasma" onClick={() => setTexto(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
    </>
  );
}

/* ---------------- Link do demandante ---------------- */

function BlocoLink({ id, l, pgc, objeto }: { id: string; l: ListaTr | undefined; pgc: string; objeto: string }) {
  const { avisar, perguntar } = useEstado();
  const { erro, ocupado, executar } = usePedido();
  const equipe = useEntidade('equipes').filter((e) => e.contratacao === id && e.situacao === 'ativo' && PAPEIS_LINK_TR.includes(e.papel));
  const pessoas = [...new Map(equipe.map((e) => [e.pessoa, PAPEIS_EQUIPE[e.papel]]))];
  const [escolhida, setEscolhida] = useState('');
  const [endereco, setEndereco] = useState(linksDaVisita.get(id) ?? '');
  const pessoa = escolhida || (l?.link_hash ? l.link_pessoa : '') || (pessoas.length === 1 ? pessoas[0][0] : '');
  const vale = linkValendo(l, hojeISO());

  async function gerar() {
    if (l?.link_hash && vale) {
      const ok = await perguntar('Gerar outro link?', [{ valor: 'sim', rotulo: 'Gerar outro' }], `O link enviado a ${l.link_pessoa} deixa de funcionar. O que já foi preenchido continua.`);
      if (!ok) return;
    }
    await executar(
      async () => {
        const novo = enderecoDoLink((await gerarLink(id, pessoa)).chave);
        linksDaVisita.set(id, novo);
        setEndereco(novo);
      },
      'Link gerado. Copie e envie ao demandante',
    );
  }

  async function cancelar() {
    if (!l) return;
    const ok = await perguntar('Cancelar o link?', [{ valor: 'sim', rotulo: 'Cancelar o link', estilo: 'perigo' }], `${l.link_pessoa} não conseguirá mais abrir a lista. O que já foi preenchido continua.`);
    if (!ok) return;
    linksDaVisita.delete(id);
    setEndereco('');
    await executar(() => cancelarLink(l), 'Link cancelado');
  }

  const mensagem = [
    `Olá, ${l?.link_pessoa ?? pessoa}!`,
    '',
    `Precisamos dos itens do Termo de Referência da demanda PGC ${pgc} (${objeto}).`,
    'Preencha pelo link abaixo: grupos, código CATMAT/CATSER, descrição, unidade, quantidade e valor unitário. Tudo fica gravado a cada item, e você pode parar e continuar depois.',
    '',
    endereco,
    '',
    `O link é pessoal, não pede senha e vale até ${l ? dataBR(l.link_validade) : ''}. Ao terminar, use o botão "Enviar à DAPC".`,
  ].join('\n');
  const copiar = async (texto: string, oque: string) => avisar({ texto: (await copiarTexto(texto)) ? `${oque} copiado` : 'Não consegui copiar. Selecione o link e copie.' });

  return (
    <section class="cartao">
      <h2>Link do demandante</h2>
      {l?.link_hash ? (
        <p class="dica">
          Link de <strong>{l.link_pessoa}</strong>, gerado por {l.link_por} em {diaLocal(l.link_em)}. {vale ? 'Vale' : 'Venceu: valia'} até <strong>{dataBR(l.link_validade)}</strong>.
        </p>
      ) : (
        <p class="dica">O demandante preenche os itens por um link pessoal, sem senha, que abre só esta demanda e vale 15 dias.</p>
      )}
      {endereco && l?.link_hash ? (
        <div class="itr-link">
          <input class="campo" readOnly value={endereco} aria-label="Link do demandante" onFocus={(e) => e.currentTarget.select()} />
          <div class="linha">
            <button class="botao primario" onClick={() => void copiar(endereco, 'Link')}>
              Copiar link
            </button>
            <a class="botao" href={`mailto:?subject=${encodeURIComponent(`Itens do Termo de Referência - PGC ${pgc}`)}&body=${encodeURIComponent(mensagem)}`}>
              Abrir e-mail
            </a>
            <button class="botao fantasma" onClick={() => void copiar(mensagem, 'Texto do e-mail')}>
              Copiar o texto do e-mail
            </button>
          </div>
          <small>Por segurança, o link aparece só agora. Se perder, gere outro.</small>
        </div>
      ) : (
        <>
          {pessoas.length === 0 ? (
            <p class="dica">Inclua o demandante, o técnico ou o requisitante na Equipe de planejamento (logo abaixo) para gerar o link.</p>
          ) : (
            <div class="linha">
              <select class="campo" aria-label="Quem vai preencher" value={pessoa} onChange={(e) => setEscolhida(e.currentTarget.value)}>
                <option value="">Quem vai preencher?</option>
                {pessoas.map(([p, papel]) => (
                  <option key={p} value={p}>
                    {p} ({papel})
                  </option>
                ))}
              </select>
              <button class={`botao${l?.link_hash ? '' : ' primario'}`} disabled={ocupado || !pessoas.some(([p]) => p === pessoa)} onClick={() => void gerar()}>
                {ocupado ? 'Gerando…' : l?.link_hash ? 'Gerar outro link' : 'Gerar link'}
              </button>
            </div>
          )}
        </>
      )}
      {l?.link_hash && (
        <div class="linha">
          <button class="link-inline" disabled={ocupado} onClick={() => void executar(() => renovarLink(id), (r) => ({ texto: `O mesmo link vale até ${dataBR(r.lista.link_validade)}` }))}>
            Renovar por 15 dias
          </button>
          <button class="link-inline" disabled={ocupado} onClick={() => void cancelar()}>
            Cancelar o link
          </button>
        </div>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
    </section>
  );
}

/* ---------------- Histórico ---------------- */

const ACOES: Record<string, string> = {
  link_gerado: 'Link gerado para', link_renovado: 'Link renovado', link_cancelado: 'Link cancelado:', enviada: 'Lista enviada à DAPC:', devolvida: 'Devolvida ao demandante:',
  validada: 'Lista validada:', reaberta: 'Lista reaberta', item_corrigido: 'Item alterado pela DAPC', item_incluido: 'Item incluído pela DAPC:', item_retirado: 'Item excluído pela DAPC:',
};

function Historico({ historico, itens }: { historico: HistoricoTr[]; itens: ItemTr[] }) {
  if (!historico.length) return null;
  const codigoDe = new Map(itens.map((i) => [i.id, i.codigo]));
  return (
    <details class="itr-historico">
      <summary>Histórico ({historico.length})</summary>
      <ul>
        {[...historico]
          .sort((a, b) => b.data.localeCompare(a.data))
          .map((h) => (
            <li key={h.id}>
              {new Date(h.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {h.usuario}: {ACOES[h.acao] ?? h.acao}{' '}
              {h.acao === 'item_corrigido' && `(código ${codigoDe.get(h.item) ?? ''}): `}
              {h.acao === 'link_renovado' ? `até ${dataBR(h.detalhe)}` : h.detalhe}
            </li>
          ))}
      </ul>
    </details>
  );
}
