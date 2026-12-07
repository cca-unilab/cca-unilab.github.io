// Tela inicial: resumo do Plano de Contratações e da última sincronização com o PNCP.
import { anoPadrao, moeda, resumirPlano, STATUS_PCA, ultimaSincronizacao } from '../../dominio/contratacoes';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { irPara } from '../rotas';
import { IconeLista, IconeRepetir, IconeTarefas } from '../icones';
import { BotaoSincronizarPncp, InfoUltimaSincronizacao } from '../componentes/SincronizacaoPncp';
import { CartaoMinhaMesa } from '../componentes/CartaoMinhaMesa';
import { SeloStatusPca } from '../componentes/SeloStatusPca';
import { AvisoConexoes } from '../componentes/AvisoConexoes';
import { CartaoMinhasAusencias, FaixaAgenda } from '../componentes/AgendaInicio';

const fmtDataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export function TelaInicio() {
  const todas = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const ultima = ultimaSincronizacao(useEntidade('sincronizacoes'));
  const ano = anoPadrao(todas, anoUso);
  const doAno = todas.filter((c) => c.ano === ano && c.situacao_pncp === 'no_plano');
  const resumo = resumirPlano(doAno);
  const porStatus = [...STATUS_PCA, ''].map((s) => ({ status: s, quantidade: doAno.filter((c) => c.pca_status === s).length })).filter((p) => p.quantidade);

  return (
    <>
      <header class="cabecalho">
        <h1>Sistema CCA</h1>
        <span class="sub">{fmtDataLonga.format(new Date())}</span>
      </header>
      <div class="conteudo">
        <AvisoConexoes />
        <FaixaAgenda />
        <div class="colunas">
          <CartaoMinhaMesa />
          <CartaoMinhasAusencias />
          <section class="cartao">
            <h2>
              <IconeLista /> Plano de Contratações {ano ?? ''}
            </h2>
            {todas.length === 0 ? (
              <p class="dica">Ainda sem dados. Sincronize com o PNCP para começar.</p>
            ) : (
              <>
                <p class="dica">
                  <strong>{resumo.total}</strong> contratações no plano · <strong>{moeda(resumo.valor)}</strong>
                </p>
                <ul class="lista-status" style={{ marginTop: '12px' }}>
                  {resumo.porCategoria
                    .filter((p) => p.quantidade)
                    .map((p) => (
                      <li key={p.categoria}>
                        <span>{p.categoria}</span>
                        <strong>{p.quantidade}</strong>
                      </li>
                    ))}
                </ul>
              </>
            )}
            <button class="link" onClick={() => irPara('plano')}>
              Abrir o plano →
            </button>
          </section>
          <section class="cartao">
            <h2>
              <IconeTarefas /> Situação no PCA atual
            </h2>
            {porStatus.length === 0 ? (
              <p class="dica">Sem dados.</p>
            ) : (
              <ul class="lista-status">
                {porStatus.map((p) => (
                  <li key={p.status}>
                    <SeloStatusPca status={p.status} />
                    <strong>{p.quantidade}</strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section class="cartao">
            <h2>
              <IconeRepetir /> PNCP
            </h2>
            <p class="dica" style={{ marginBottom: '14px' }}>
              <InfoUltimaSincronizacao ultima={ultima} />
            </p>
            <p class="dica" style={{ marginBottom: '14px' }}>
              O plano é buscado sozinho todo dia de manhã.
            </p>
            <BotaoSincronizarPncp />
          </section>
        </div>
      </div>
    </>
  );
}
