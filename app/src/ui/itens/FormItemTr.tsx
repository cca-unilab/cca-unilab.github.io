// F20: formulário de um item do Termo de Referência. É o mesmo na tela da DAPC e na do demandante (link pessoal).
// O código é conferido no catálogo do Compras.gov.br (pelo servidor): traz o texto oficial, que pode ser editado, e as unidades.
import { useEffect, useRef, useState } from 'preact/hooks';
import { lerQuantidade, lerValor, nomeDoCodigo, quantidadeBR, totalDoItem, URL_CATALOGO, valorBR, type CatalogoTr, type DadosItemTr } from '../../dominio/itensTr';
import type { TipoItemTr } from '../../dominio/tipos';

interface Props {
  inicial: DadosItemTr | null;
  /** Tipo e grupo do último item: o próximo costuma ser igual. */
  sugestao: { tipo: TipoItemTr; grupo: string };
  consultar: (tipo: string, codigo: string) => Promise<CatalogoTr>;
  aoSalvar: (d: DadosItemTr, c: CatalogoTr) => void;
  aoCancelar: () => void;
}

const TIPOS: { valor: TipoItemTr; rotulo: string }[] = [
  { valor: 'material', rotulo: 'Material' },
  { valor: 'servico', rotulo: 'Serviço' },
];

export function FormItemTr({ inicial, sugestao, consultar, aoSalvar, aoCancelar }: Props) {
  const [id] = useState(() => inicial?.id ?? crypto.randomUUID());
  const [tipo, setTipo] = useState<TipoItemTr>(inicial?.tipo ?? sugestao.tipo);
  const [codigo, setCodigo] = useState(inicial?.codigo ?? '');
  const [grupo, setGrupo] = useState(inicial?.grupo ?? sugestao.grupo);
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '');
  const [unidade, setUnidade] = useState(inicial?.unidade ?? '');
  const [quantidade, setQuantidade] = useState(inicial ? quantidadeBR(inicial.quantidade) : '');
  const [valor, setValor] = useState(inicial?.valor_unitario ? valorBR(inicial.valor_unitario) : '');
  const [catalogo, setCatalogo] = useState<(CatalogoTr & { de: string }) | null>(null);
  const [buscando, setBuscando] = useState('');
  const [erro, setErro] = useState('');
  const caixa = useRef<HTMLFormElement>(null);
  const pedido = useRef('');

  const rotulo = nomeDoCodigo(tipo);
  const chave = `${tipo}|${codigo.trim()}`;
  const doCodigo = catalogo?.de === chave ? catalogo : null;
  const q = lerQuantidade(quantidade);
  const v = lerValor(valor);
  const total = 'valor' in q && 'valor' in v ? totalDoItem({ quantidade: q.valor, valor_unitario: v.valor }) : null;

  async function buscar() {
    const cod = codigo.trim();
    if (!cod || doCodigo || buscando === chave) return;
    if (!/^\d{1,9}$/.test(cod)) return setErro(`Informe o código do ${rotulo} (só números).`);
    const textoOficialAnterior = catalogo?.descricao ?? '';
    pedido.current = chave;
    setBuscando(chave);
    setErro('');
    try {
      const c = await consultar(tipo, cod);
      if (pedido.current !== chave) return; // trocou o código enquanto buscava
      setCatalogo({ ...c, de: chave });
      // O texto que a pessoa já escreveu nunca é trocado; o oficial do código anterior, sim
      setDescricao((d) => (!d.trim() || d === textoOficialAnterior ? c.descricao : d));
      if (c.unidades.length) setUnidade((u) => (c.unidades.includes(u) ? u : c.unidades.length === 1 ? c.unidades[0] : ''));
      if (c.situacao === 'nao_encontrado') setErro(`O código ${cod} não existe no catálogo de ${tipo === 'servico' ? 'serviços' : 'materiais'} do Compras.gov.br.`);
    } catch (e) {
      if (pedido.current === chave) setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setBuscando((b) => (b === chave ? '' : b));
    }
  }

  // Ao abrir um item já gravado, confere o código de novo (a situação e as unidades podem ter mudado)
  useEffect(() => {
    if (inicial) void buscar();
    caixa.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  function salvar(e: Event) {
    e.preventDefault();
    if (!doCodigo) return void buscar();
    const falta =
      doCodigo.situacao === 'nao_encontrado' ? `O código ${codigo} não existe no catálogo.`
      : !descricao.trim() ? 'Informe a descrição do item.'
      : !unidade.trim() ? 'Escolha a unidade.'
      : 'erro' in q ? q.erro
      : 'erro' in v ? v.erro
      : grupo && !/^[1-9]\d?$/.test(grupo) ? 'O grupo é um número de 1 a 99 (ou vazio, para item sem grupo).'
      : '';
    if (falta || 'erro' in q || 'erro' in v) return setErro(falta);
    const { de: _de, ...c } = doCodigo;
    aoSalvar({ id, tipo, codigo: codigo.trim(), grupo, descricao: descricao.trim(), unidade, quantidade: q.valor, valor_unitario: v.valor }, c);
  }

  return (
    <form class="itr-form" ref={caixa} onSubmit={salvar} aria-label={inicial ? 'Alterar item' : 'Novo item'}>
      <div class="itr-campos">
        <div class="rotulo itr-tipo">
          Tipo
          <div class="segmentado" role="radiogroup" aria-label="Tipo do item">
            {TIPOS.map((t) => (
              <button key={t.valor} type="button" role="radio" aria-checked={tipo === t.valor} onClick={() => setTipo(t.valor)}>
                {t.rotulo}
              </button>
            ))}
          </div>
        </div>
        <label class="rotulo itr-codigo">
          Código {rotulo}
          <span class="itr-com-botao">
            <input
              class="campo"
              inputMode="numeric"
              autoComplete="off"
              maxLength={9}
              value={codigo}
              onInput={(e) => setCodigo(e.currentTarget.value.replace(/\D/g, ''))}
              onBlur={() => void buscar()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !doCodigo) {
                  e.preventDefault();
                  void buscar();
                }
              }}
            />
            <button type="button" class="botao" disabled={!codigo || !!doCodigo || buscando === chave} onClick={() => void buscar()}>
              {buscando === chave ? 'Buscando…' : 'Buscar'}
            </button>
          </span>
          <small>
            Não sabe o código?{' '}
            <a href={URL_CATALOGO} target="_blank" rel="noopener noreferrer">
              Procurar no catálogo do Compras.gov.br
            </a>
          </small>
        </label>
        <label class="rotulo itr-grupo">
          Grupo (opcional)
          <input class="campo" inputMode="numeric" autoComplete="off" maxLength={2} placeholder="Sem grupo" value={grupo} onInput={(e) => setGrupo(e.currentTarget.value.replace(/\D/g, ''))} />
          <small>Cada grupo precisa de 2 ou mais itens.</small>
        </label>
      </div>

      {buscando === chave && <p class="dica" role="status">Consultando o catálogo do Compras.gov.br…</p>}
      {doCodigo && doCodigo.situacao !== 'nao_encontrado' && (
        <div class="itr-catalogo" data-situacao={doCodigo.situacao}>
          {doCodigo.situacao === 'nao_conferido' ? (
            <p>O catálogo do Compras.gov.br não respondeu agora. Você pode preencher assim mesmo: o código fica marcado para conferir depois.</p>
          ) : (
            <p>
              <strong>{doCodigo.situacao === 'ativo' ? 'Código ativo no catálogo.' : 'Código INATIVO no catálogo: escolha outro para poder enviar a lista.'}</strong>{' '}
              {doCodigo.margem === 'sim' && 'Este item pode ter margem de preferência. '}
              Texto oficial: {doCodigo.descricao}
            </p>
          )}
        </div>
      )}

      <label class="rotulo">
        Descrição
        <textarea class="campo" rows={4} maxLength={5000} value={descricao} onInput={(e) => setDescricao(e.currentTarget.value)} />
        <small>
          O texto oficial vem do catálogo e pode ser complementado.{' '}
          {doCodigo?.descricao && descricao !== doCodigo.descricao && (
            <button type="button" class="link-inline" onClick={() => setDescricao(doCodigo.descricao)}>
              Voltar ao texto oficial
            </button>
          )}
        </small>
      </label>

      <div class="itr-campos">
        <label class="rotulo itr-unidade">
          Unidade
          {doCodigo?.unidades.length ? (
            <select class="campo" value={unidade} onChange={(e) => setUnidade(e.currentTarget.value)}>
              <option value="">Escolha…</option>
              {doCodigo.unidades.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          ) : (
            <input class="campo" maxLength={80} value={unidade} disabled={!doCodigo} placeholder={doCodigo ? 'Ex.: UNIDADE' : 'Busque o código antes'} onInput={(e) => setUnidade(e.currentTarget.value)} />
          )}
        </label>
        <label class="rotulo itr-numero">
          Quantidade
          <input class="campo" inputMode="numeric" autoComplete="off" value={quantidade} onInput={(e) => setQuantidade(e.currentTarget.value)} />
        </label>
        <label class="rotulo itr-numero">
          Valor unitário (R$)
          <input class="campo" inputMode="decimal" autoComplete="off" placeholder="0,00" value={valor} onInput={(e) => setValor(e.currentTarget.value)} />
        </label>
        <div class="rotulo itr-numero">
          Valor total (R$)
          <output class="itr-total-item">{total === null ? '—' : valorBR(total)}</output>
        </div>
      </div>
      {valor && 'erro' in v && <p class="dica itr-impede">{v.erro}</p>}

      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      <div class="linha itr-botoes">
        <button type="button" class="botao fantasma" onClick={aoCancelar}>
          Cancelar
        </button>
        <button type="submit" class="botao primario" disabled={buscando === chave}>
          {inicial ? 'Salvar alterações' : 'Incluir na lista'}
        </button>
      </div>
    </form>
  );
}
