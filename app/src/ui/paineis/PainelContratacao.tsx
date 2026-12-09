// Painel lateral de uma contratação: dados do PNCP, situação no PCA atual, itens e histórico.
import { dataBR, descreverEvento, historicoDe, moeda } from '../../dominio/contratacoes';
import { buscar } from '../../dados/repositorio';
import { useConsulta, useEntidade } from '../../dados/ganchos';
import { SeloStatusPca } from '../componentes/SeloStatusPca';

const fmtDataHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function PainelContratacao({ id }: { id: string }) {
  const c = useConsulta(() => buscar('contratacoes', id), undefined, [id]);
  const itens = useEntidade('pncp_itens')
    .filter((i) => i.contratacao === id)
    .sort((a, b) => Number(a.situacao === 'retirado') - Number(b.situacao === 'retirado') || a.numero_item - b.numero_item);
  const eventos = historicoDe(useEntidade('historico'), id);

  if (!c) return <p class="dica">Contratação não encontrada.</p>;
  const noPlano = itens.filter((i) => i.situacao === 'no_plano');

  return (
    <div class="detalhe-contratacao">
      <section>
        <h3 class="detalhe-titulo">{c.objeto}</h3>
        {c.situacao_pncp === 'retirada' && <p class="alerta">Esta contratação foi retirada do plano no PNCP.</p>}
        <dl class="dados">
          <dt>Código no PNCP</dt>
          <dd>{c.parte_de ? `${c.parte_de} (esta é mais uma demanda dentro dela: não aparece à parte no PNCP)` : c.id}</dd>
          <dt>Categoria</dt>
          <dd>{c.categoria || '—'}</dd>
          <dt>Valor estimado</dt>
          <dd>{moeda(c.valor_estimado)}</dd>
          <dt>Previsão de início</dt>
          <dd>{dataBR(c.previsao_inicio)}</dd>
        </dl>
      </section>

      <section>
        <h4>No sistema PCA atual</h4>
        {c.pca_status ? (
          <dl class="dados">
            <dt>Status</dt>
            <dd>
              <SeloStatusPca status={c.pca_status} />
            </dd>
            <dt>UD Centralizadora</dt>
            <dd>{c.pca_ud || '—'}</dd>
            <dt>Integrante</dt>
            <dd>{c.pca_integrante || '—'}</dd>
            <dt>Processo de contratação</dt>
            <dd>{c.pca_processo || '—'}</dd>
            <dt>Modalidade</dt>
            <dd>{c.pca_modalidade || '—'}</dd>
          </dl>
        ) : (
          <p class="dica">Não encontrada na planilha do PCA (nenhuma linha com o PGC {c.pgc}).</p>
        )}
      </section>

      <section>
        <h4>
          Itens no PNCP <span class="contagem">{noPlano.length}</span>
        </h4>
        <ul class="lista-detalhe">
          {itens.map((i) => (
            <li key={i.id} class={i.situacao === 'retirado' ? 'retirado' : ''}>
              <span>
                <strong>
                  Item {i.numero_item} · {i.descricao || '—'}
                </strong>
                <small>
                  {[i.classificacao, i.data_desejada && `desejado para ${dataBR(i.data_desejada)}`, i.situacao === 'retirado' && 'retirado do plano']
                    .filter(Boolean)
                    .join(' · ')}
                </small>
              </span>
              <span class="num">{moeda(i.valor_total)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h4>Histórico de mudanças</h4>
        {eventos.length === 0 ? (
          <p class="dica">Nenhuma mudança registrada.</p>
        ) : (
          <ul class="lista-detalhe historico">
            {eventos.map((e) => (
              <li key={e.id}>
                <span>
                  <strong>{descreverEvento(e)}</strong>
                  <small>{fmtDataHora.format(new Date(e.data))}</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
