import type { JSX } from 'preact';
import { useTela, type Tela } from './rotas';
import { MenuLateral } from './layout/MenuLateral';
import { PainelLateral } from './layout/PainelLateral';
import { AvisoAtualizacao } from './layout/AvisoAtualizacao';
import { AvisoDesfazer } from './componentes/AvisoDesfazer';
import { Dialogo } from './componentes/Dialogo';
import { ProvedorEstado, useEstado, type Painel } from './estado';
import { TelaInicio } from './telas/TelaInicio';
import { TelaPlano } from './telas/TelaPlano';
import { TelaDemandas } from './telas/TelaDemandas';
import { TelaAjustes } from './telas/TelaAjustes';
import { PainelContratacao } from './paineis/PainelContratacao';
import { PainelDemanda } from './paineis/PainelDemanda';
import { buscar } from '../dados/repositorio';
import { useConsulta } from '../dados/ganchos';

/** ► Nova tela: acrescente aqui (e em TELAS/MENU, em rotas.ts). */
const TELA: Record<Tela, () => JSX.Element> = {
  inicio: TelaInicio,
  demandas: TelaDemandas,
  plano: TelaPlano,
  config: TelaAjustes,
};

/** ► Novo painel: título e conteúdo de cada tipo declarado em estado.tsx. */
function TituloPainel({ painel }: { painel: Painel }) {
  const c = useConsulta(() => buscar('contratacoes', painel.id), undefined, [painel.id]);
  return <>{c ? `Contratação ${c.pgc}` : 'Contratação'}</>;
}

function ConteudoPainel({ painel }: { painel: Painel }) {
  switch (painel.tipo) {
    case 'contratacao':
      return <PainelContratacao id={painel.id} />;
    case 'demanda':
      return <PainelDemanda id={painel.id} />;
  }
}

function Estrutura() {
  const tela = useTela();
  const { painel, fecharPainel } = useEstado();
  const Conteudo = TELA[tela];

  return (
    <div class="estrutura">
      <MenuLateral atual={tela} />
      <main class="principal">
        <Conteudo />
      </main>
      {painel && (
        <PainelLateral titulo={<TituloPainel painel={painel} />} aoFechar={fecharPainel}>
          <ConteudoPainel painel={painel} />
        </PainelLateral>
      )}
    </div>
  );
}

export function App() {
  return (
    <ProvedorEstado>
      <Estrutura />
      {/* Fora da Estrutura: continuam funcionando se o app ganhar telas fora dela (ex.: login, tela de bloqueio) */}
      <AvisoDesfazer />
      <AvisoAtualizacao />
      <Dialogo />
    </ProvedorEstado>
  );
}
