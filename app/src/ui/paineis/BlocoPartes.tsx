// "Demandas deste PGC" no painel da demanda (09/12/2026): no PNCP há uma contratação por PGC, mas a CCA pode tocar várias
// demandas dentro dela, cada uma com o seu processo (ex.: 52/2026). Todos veem; só a Coordenação divide e altera.
import { useState } from 'preact/hooks';
import { moeda } from '../../dominio/contratacoes';
import type { Contratacao } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { dividirDemanda, editarParte } from '../acoes/partes';
import { useEstado } from '../estado';
import { textoParaValor } from './PainelDemanda';
import { usePedido } from './usePedido';

const CATEGORIAS = ['Aquisição', 'Serviços', 'TIC', 'Engenharia'];
const fmtValor = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function BlocoPartes({ c, coord }: { c: Contratacao; coord: boolean }) {
  const { abrirPainel } = useEstado();
  const todas = useEntidade('contratacoes');
  const itens = useEntidade('pncp_itens');
  const { erro, setErro, ocupado, executar } = usePedido();
  const originalId = c.parte_de || c.id;
  const original = todas.find((x) => x.id === originalId);
  const partes = todas.filter((x) => x.parte_de === originalId).sort((a, b) => a.id.localeCompare(b.id, 'pt-BR', { numeric: true }));
  // Formulário: 'nova' = dividir; 'editar' = esta parte
  const [modo, setModo] = useState<'' | 'nova' | 'editar'>('');
  const [objeto, setObjeto] = useState('');
  const [categoria, setCategoria] = useState('');
  const [valor, setValor] = useState('');

  if (!original) return null;
  const grupo = [original, ...partes];
  const total = grupo.reduce((s, x) => s + (x.valor_estimado || 0), 0);
  // Valor do PNCP = soma dos itens no plano (as partes do PCA antigo podem passar dele; a original nunca fica negativa)
  const noPncp = itens.filter((i) => i.contratacao === originalId && i.situacao === 'no_plano').reduce((s, i) => s + (i.valor_total || 0), 0);
  const passa = noPncp > 0 ? Math.round((total - noPncp) * 100) / 100 : 0;
  if (!partes.length && !coord) return null;

  function abrir(m: 'nova' | 'editar') {
    setModo(m);
    setErro('');
    setObjeto(m === 'editar' ? c.objeto : '');
    setCategoria(m === 'editar' ? c.categoria : original!.categoria);
    setValor(m === 'editar' ? fmtValor.format(c.valor_estimado) : '');
  }

  async function salvar() {
    const v = textoParaValor(valor);
    if (!objeto.trim()) return setErro('Informe o objeto da demanda.');
    if (v === null || !v) return setErro('Informe o valor estimado (formato 1.234,56).');
    const dados = { objeto: objeto.trim(), categoria, valor_estimado: v };
    if (modo === 'nova') {
      let nova = '';
      const ok = await executar(async () => (nova = await dividirDemanda(originalId, dados)), `Mais uma demanda na ${original!.pgc}: ${dados.objeto}`);
      if (ok) {
        setModo('');
        abrirPainel({ tipo: 'demanda', id: nova });
      }
    } else if (await executar(() => editarParte(c.id, dados), 'Demanda alterada')) setModo('');
  }

  return (
    <details class="outra-etapa bloco-partes" open={partes.length > 0}>
      <summary>
        Demandas deste PGC ({original.pgc}){partes.length ? ` · ${grupo.length}` : ''}
      </summary>
      <p class="dica">
        No PNCP a {original.pgc} é uma contratação só ({moeda(noPncp || total)}). Quando ela vira mais de um processo, cada um é uma demanda própria aqui, com o mesmo
        número: a sua ficha, etapa, prazos, equipe, CheckList, DAPC e SEI. O valor de cada uma sai do valor do PNCP.
      </p>
      {passa > 0.005 && (
        <p class="alerta">
          As demandas deste PGC somam {moeda(total)}: passam do valor do PNCP em {moeda(passa)} (valores vindos do sistema antigo).
        </p>
      )}
      {partes.length > 0 && (
        <ul class="lista-partes">
          {grupo.map((x) => (
            <li key={x.id} data-atual={x.id === c.id}>
              {x.id === c.id ? (
                <strong>{x.objeto}</strong>
              ) : (
                <button class="link-inline" onClick={() => abrirPainel({ tipo: 'demanda', id: x.id })}>
                  {x.objeto}
                </button>
              )}
              <span class="valor-parte">{moeda(x.valor_estimado)}</span>
            </li>
          ))}
        </ul>
      )}
      {coord && !modo && (
        <div class="linha">
          <button class="botao" onClick={() => abrir('nova')}>
            Dividir em mais uma demanda
          </button>
          {c.parte_de && (
            <button class="botao" onClick={() => abrir('editar')}>
              Alterar esta demanda
            </button>
          )}
        </div>
      )}
      {coord && modo && (
        <div class="grade-campos">
          <label class="rotulo inteira">
            Objeto
            <input class="campo" maxLength={200} disabled={ocupado} value={objeto} onInput={(e) => setObjeto(e.currentTarget.value)} />
          </label>
          <label class="rotulo">
            Categoria
            <select class="campo" disabled={ocupado} value={categoria} onChange={(e) => setCategoria(e.currentTarget.value)}>
              {CATEGORIAS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label class="rotulo">
            Valor estimado <small>(sai do valor da {original.pgc})</small>
            <input class="campo" inputMode="decimal" placeholder="0,00" disabled={ocupado} value={valor} onInput={(e) => setValor(e.currentTarget.value)} />
          </label>
          <div class="linha inteira">
            <button type="button" class="botao" disabled={ocupado} onClick={() => setModo('')}>
              Cancelar
            </button>
            <button type="button" class="botao primario" disabled={ocupado} onClick={() => void salvar()}>
              {ocupado ? 'Salvando…' : modo === 'nova' ? 'Criar demanda' : 'Salvar'}
            </button>
          </div>
        </div>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
    </details>
  );
}
