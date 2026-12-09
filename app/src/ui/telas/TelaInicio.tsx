// Tela inicial (rascunho do usuário, 07/12/2026): nome oficial do sistema, informações do sistema, "Com a sua área" e
// "A caminho" lado a lado, e a situação no PCA atual. O resumo do plano e a sincronização com o PNCP ficam na tela Plano.
import { anoPadrao, STATUS_PCA } from '../../dominio/contratacoes';
import { useAnoEmUso, useEntidade } from '../../dados/ganchos';
import { CartaoACaminho, CartaoComSuaArea } from '../componentes/CartaoMinhaMesa';
import { InfoSistema } from '../componentes/AvisoConexoes';
import { CartaoMinhasAusencias } from '../componentes/AgendaInicio';
import { RodapeUso } from '../componentes/RodapeUso';

const fmtDataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
/** "segunda, 7 de dezembro de 2026" */
const dataDeHoje = () => fmtDataLonga.format(new Date()).replace('-feira', '');
/** "1 - Em planejamento" → "Em planejamento" */
const semNumero = (status: string) => (status ? status.replace(/^\d+\s*-\s*/, '') : 'Sem status');

export function TelaInicio() {
  const todas = useEntidade('contratacoes');
  const anoUso = useAnoEmUso();
  const ano = anoPadrao(todas, anoUso);
  const doAno = todas.filter((c) => c.ano === ano && c.situacao_pncp === 'no_plano');
  const porStatus = [...STATUS_PCA, ''].map((s) => ({ status: s, quantidade: doAno.filter((c) => c.pca_status === s).length })).filter((p) => p.quantidade);

  return (
    <>
      <header class="inicio-topo">
        <h1>SISTEMA DE ACOMPANHAMENTO DO PCA{ano ? ` - ${ano}` : ''}</h1>
        <p class="inicio-coordenacao">Coordenação de Contratações e Aquisições - CCA</p>
        <p class="inicio-data">{dataDeHoje()}</p>
      </header>
      <div class="conteudo inicio">
        <InfoSistema />
        <div class="inicio-dupla">
          <CartaoComSuaArea />
          <CartaoACaminho />
        </div>
        <section class="cartao">
          <h2>Situação no PCA atual</h2>
          {porStatus.length === 0 ? (
            <p class="dica">Sem dados.</p>
          ) : (
            <ul class="situacao-pca">
              {porStatus.map((p) => (
                <li key={p.status}>
                  {semNumero(p.status)}: <strong>{p.quantidade}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
        <CartaoMinhasAusencias />
        <RodapeUso />
      </div>
    </>
  );
}
