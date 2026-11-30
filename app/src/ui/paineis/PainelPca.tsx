// "Atualizar pelo PCA" (aberto em Demandas, só a Coordenação): busca no PCA atual (só leitura), preenche o que está vazio e
// mostra as diferenças, para aceitar ou dispensar uma a uma. ESPECIFICACAO.md, seção 9.
import { useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { numeroPgc } from '../../dominio/contratacoes';
import { useEntidade } from '../../dados/ganchos';
import { aceitarDoPca, atualizarPeloPca, manterDaqui, type Diferenca, type ResultadoPca } from '../acoes/pca';
import { useUsuario } from '../sessao';
import { useEstado } from '../estado';
import { usePedido } from './usePedido';

const ROTULO: Record<Diferenca['campo'], string> = {
  status: 'Status', modalidade: 'Modalidade', integrante_titular: 'Titular', integrante_suplente: 'Suplente', ud: 'UD Centralizadora',
  processo_origem: 'Processo de origem', processo_contratacao: 'Processo de contratação', valor_pesquisa: 'Valor de pesquisa', valor_homologado: 'Valor homologado',
};
const fmtValor = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const mostrar = (v: string | number) => (typeof v === 'number' ? fmtValor.format(v) : v || '—');
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function PainelPca() {
  const coord = editaTudo(useUsuario());
  const { abrirPainel } = useEstado();
  const contratacoes = useEntidade('contratacoes');
  const { erro, ocupado, executar } = usePedido();
  const [resultado, setResultado] = useState<ResultadoPca | null>(null);
  if (!coord) return <p class="dica">Só a Coordenação atualiza pelo PCA.</p>;

  const tirar = (d: Diferenca) => setResultado((r) => r && { ...r, diferencas: r.diferencas.filter((x) => x.contratacao !== d.contratacao || x.campo !== d.campo) });
  const buscar = () => executar(async () => setResultado(await atualizarPeloPca()));
  const porId = new Map(contratacoes.map((c) => [c.id, c]));
  const grupos = new Map<string, Diferenca[]>();
  for (const d of resultado?.diferencas ?? []) grupos.set(d.contratacao, [...(grupos.get(d.contratacao) ?? []), d]);
  const ordenados = [...grupos].sort(([a], [b]) => (porId.get(a)?.ano ?? 0) - (porId.get(b)?.ano ?? 0) || numeroPgc(porId.get(a)?.pgc ?? '') - numeroPgc(porId.get(b)?.pgc ?? ''));

  return (
    <div class="formulario">
      <p class="dica">
        O que está vazio aqui é preenchido com o que está no PCA: campos das fichas, entregas, observações e sínteses da DAPC. O que está diferente não muda
        sozinho. A planilha do PCA só é lida, e a etapa nunca muda.
      </p>
      <button type="button" class="botao primario" disabled={ocupado} onClick={() => void buscar()}>
        {ocupado ? 'Aguarde…' : resultado ? 'Buscar de novo no PCA' : 'Buscar no PCA'}
      </button>
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {resultado && (
        <>
          <p class="info-90">
            {plural(resultado.campos, 'campo preenchido', 'campos preenchidos')} em {plural(resultado.fichas, 'ficha', 'fichas')}. Da DAPC:{' '}
            {plural(resultado.dapc.itens, 'item', 'itens')}, {plural(resultado.dapc.observacoes, 'observação', 'observações')} e{' '}
            {plural(resultado.dapc.sinteses, 'síntese', 'sínteses')}.
            {resultado.dapc.fora > 0 && <small>{plural(resultado.dapc.fora, 'entrega não coube', 'entregas não couberam')}: demanda sem etapa, etapa adiante ou tipo sem item.</small>}
          </p>
          <fieldset>
            <legend>Diferenças ({resultado.diferencas.length})</legend>
            {!resultado.diferencas.length && <p class="dica">Nenhuma diferença a decidir.</p>}
            {ordenados.map(([id, lista]) => (
              <div key={id} class="cartao-prazo">
                <div class="cartao-prazo-topo">
                  <strong>
                    {porId.get(id)?.pgc} · {porId.get(id)?.objeto}
                  </strong>
                  <button type="button" class="link-inline" onClick={() => abrirPainel({ tipo: 'demanda', id })}>
                    Abrir a ficha
                  </button>
                </div>
                {lista.map((d) => (
                  <div key={d.campo} class="diferenca-pca">
                    <strong>{ROTULO[d.campo]}</strong>
                    <span>
                      <small>No PCA</small> {mostrar(d.pca)}
                    </span>
                    <span>
                      <small>Aqui</small> {mostrar(d.aqui)}
                    </span>
                    {!d.aceita && <small>{d.campo === 'status' ? 'Com etapa registrada, este Status só muda pela Linha de produção.' : 'Titular e suplente ficariam iguais.'}</small>}
                    <div class="linha">
                      {d.aceita && (
                        <button type="button" class="botao" disabled={ocupado} onClick={() => void executar(() => aceitarDoPca(d), `${ROTULO[d.campo]}: valor do PCA`).then((ok) => ok && tirar(d))}>
                          Usar o do PCA
                        </button>
                      )}
                      <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => void executar(() => manterDaqui(d)).then((ok) => ok && tirar(d))}>
                        Manter o daqui
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ))}
            {resultado.diferencas.length > 0 && <p class="dica">“Manter o daqui” tira a diferença da lista até o valor mudar no PCA.</p>}
          </fieldset>
        </>
      )}
    </div>
  );
}
