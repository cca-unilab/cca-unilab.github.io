// F20 (14/12/2026): tela do demandante, aberta pelo link pessoal — sem menu e sem login, só com a demanda do link.
// Tudo passa pelo pedido público "publico_tr" (backend/itens_tr.js). Nada fica guardado neste aparelho.
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { dataBR } from '../../dominio/contratacoes';
import { impedimentos, ordenarItens, totalDosItens, valorBR, type CatalogoTr } from '../../dominio/itensTr';
import type { ItemTrBase, ListaTr } from '../../dominio/tipos';
import { chamarPublico } from '../../sync/motor';
import { useEstado } from '../estado';
import { IconeCadeado, IconeLista } from '../icones';
import { EditorItensTr } from '../itens/EditorItensTr';

/** Resposta de "publico_tr" (respostaDoLinkTr, em backend/itens_tr_nucleo.js). */
interface DadosDoLink {
  pgc: string;
  objeto: string;
  processo: string;
  pessoa: string;
  validade: string;
  situacao: ListaTr['situacao'];
  observacao: string;
  enviada_em: string;
  itens: ItemTrBase[];
}

const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));
const codigoDe = (e: unknown) => (e as { codigo?: number } | null)?.codigo;

export function TelaLinkItens({ chave }: { chave: string }) {
  const { avisar, perguntar } = useEstado();
  const [dados, setDados] = useState<DadosDoLink | null>(null);
  /** Link sem validade: a tela inteira vira o aviso. */
  const [fim, setFim] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [pendente, setPendente] = useState(false);
  const [gravando, setGravando] = useState(0);
  // Um pedido por vez, na ordem em que a pessoa fez; a resposta só entra na tela quando não há outro esperando
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const esperando = useRef(0);

  function abrir() {
    setErro('');
    chamarPublico<DadosDoLink>('publico_tr', { op: 'abrir', chave })
      .then(setDados)
      .catch((e: unknown) => (codigoDe(e) === 410 ? setFim(mensagemDe(e)) : setErro(mensagemDe(e))));
  }
  useEffect(abrir, [chave]);

  // Fechar a página com algo ainda sendo gravado (ou que não foi gravado): o navegador pergunta antes
  useEffect(() => {
    if (!gravando && !pendente) return;
    const avisarAoSair = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', avisarAoSair);
    return () => window.removeEventListener('beforeunload', avisarAoSair);
  }, [gravando > 0, pendente]);

  /** mudar: como a lista fica enquanto o servidor não responde. Se ele recusar, a tela volta ao que está gravado. */
  async function pedir(op: string, extra: object, mudar?: (itens: ItemTrBase[]) => ItemTrBase[]): Promise<void> {
    if (mudar) setDados((d) => d && { ...d, itens: mudar(d.itens) });
    esperando.current++;
    setGravando((n) => n + 1);
    const pedido = fila.current.then(() => chamarPublico<DadosDoLink>('publico_tr', { op, chave, ...extra }));
    fila.current = pedido.catch(() => undefined);
    try {
      const r = await pedido;
      if (esperando.current === 1) setDados(r);
    } catch (e) {
      if (codigoDe(e) === 410) setFim(mensagemDe(e));
      else if (esperando.current === 1) {
        // Sem internet, a releitura também falha: fica o que está na tela, com o item marcado "Não gravado"
        void chamarPublico<DadosDoLink>('publico_tr', { op: 'abrir', chave }).then((r) => esperando.current === 0 && setDados(r)).catch(() => undefined);
      }
      throw e;
    } finally {
      esperando.current--;
      setGravando((n) => n - 1);
    }
  }

  if (fim || (!dados && erro)) {
    return (
      <Moldura>
        <div class="vazio grande">
          {fim ? <IconeCadeado /> : <IconeLista />}
          <strong>{fim ? 'Link sem validade' : 'Não consegui abrir a lista'}</strong>
          {fim || erro}
          {!fim && (
            <button class="botao" onClick={abrir}>
              Tentar de novo
            </button>
          )}
        </div>
      </Moldura>
    );
  }
  if (!dados) {
    return (
      <Moldura>
        <div class="vazio grande">
          <IconeLista />
          <strong>Abrindo a lista…</strong>
        </div>
      </Moldura>
    );
  }

  const itens = ordenarItens(dados.itens);
  const bloqueada = dados.situacao === 'enviada' || dados.situacao === 'validada';
  const aCorrigir = itens.filter((i) => i.correcao === 'pedida').length;
  const impede = [...(itens.length ? impedimentos(itens) : []), ...(aCorrigir ? [`${aCorrigir === 1 ? 'Falta corrigir 1 item' : `Faltam corrigir ${aCorrigir} itens`} que a DAPC devolveu.`] : [])];

  async function enviar() {
    const ok = await perguntar('Enviar a lista à DAPC?', [{ valor: 'sim', rotulo: 'Enviar' }], `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}, R$ ${valorBR(totalDosItens(itens))}. Depois de enviada, você só altera se a DAPC devolver.`);
    if (!ok) return;
    setErro('');
    setEnviando(true);
    try {
      await pedir('enviar', {});
      avisar({ texto: 'Lista enviada à DAPC. Obrigado!' });
    } catch (e) {
      setErro(mensagemDe(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Moldura>
      <header class="itr-topo">
        <h1>Itens do Termo de Referência</h1>
        <p>
          <strong>PGC {dados.pgc}</strong> · {dados.objeto}
        </p>
        <small>
          {dados.processo && `Processo ${dados.processo} · `}
          {dados.pessoa} · link pessoal, válido até {dataBR(dados.validade)}
        </small>
      </header>

      {bloqueada ? (
        <p class="itr-situacao enviada">
          {dados.situacao === 'validada' ? 'A DAPC já validou esta lista.' : `Lista enviada à DAPC em ${new Date(dados.enviada_em).toLocaleDateString('pt-BR')}.`} Se precisar mudar algo, peça à DAPC que a devolva para você.
        </p>
      ) : dados.situacao === 'devolvida' ? (
        <p class="itr-correcao pedida">
          <strong>A DAPC devolveu a lista para correção. </strong>
          {dados.observacao || 'Veja os itens marcados com "Corrigir".'}
        </p>
      ) : (
        <p class="dica">
          Inclua cada item com o código do catálogo (CATMAT para material, CATSER para serviço). Cada item fica gravado ao incluir: você pode fechar e continuar depois pelo mesmo link. Ao terminar, envie à DAPC.
        </p>
      )}

      <section class="cartao">
        <EditorItensTr
          itens={itens}
          editavel={!bloqueada && !enviando}
          consultar={async (tipo, codigo) => (await chamarPublico<{ catalogo: CatalogoTr }>('publico_tr', { op: 'catalogo', chave, tipo, codigo })).catalogo}
          salvar={(d, c, ordem) =>
            pedir('salvar_item', { item: d }, (lista) => {
              const antes = lista.find((i) => i.id === d.id);
              const novo: ItemTrBase = {
                ordem, observacao: '', ...antes, ...d, descricao_oficial: c.descricao, ncm: c.ncm, margem: c.margem, catalogo: c.situacao,
                correcao: antes?.correcao ? 'feita' : '',
              };
              return antes ? lista.map((i) => (i.id === d.id ? novo : i)) : [...lista, novo];
            })
          }
          retirar={(i) => pedir('retirar_item', { item: i.id }, (lista) => lista.filter((x) => x.id !== i.id))}
          mover={(i, posicao, ordem) => pedir('mover_item', { item: i.id, posicao }, (lista) => lista.map((x) => (x.id === i.id ? { ...x, ordem } : x)))}
          aoMudarPendencia={setPendente}
          vazia={bloqueada ? 'Nenhum item.' : 'Nenhum item ainda. Comece por "Incluir item".'}
        />
      </section>

      {!bloqueada && itens.length > 0 && (
        <section class="cartao itr-enviar">
          {impede.length > 0 && (
            <>
              <strong>Antes de enviar:</strong>
              <ul class="itr-impedimentos">
                {impede.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </>
          )}
          <button class="botao primario" disabled={enviando || pendente || impede.length > 0} onClick={() => void enviar()}>
            {enviando ? 'Enviando…' : 'Enviar à DAPC'}
          </button>
        </section>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      <p class="itr-gravacao" role="status">
        {pendente ? 'Há item que não foi gravado.' : gravando ? 'Gravando…' : bloqueada ? '' : 'Tudo gravado.'}
      </p>
    </Moldura>
  );
}

function Moldura({ children }: { children: ComponentChildren }) {
  return (
    <div class="estrutura calendario-avulso">
      <main class="principal">
        <div class="conteudo">
          <div class="itr-pagina itr-externa">{children}</div>
        </div>
      </main>
    </div>
  );
}
