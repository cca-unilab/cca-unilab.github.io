// Tela provisória para os itens do menu que ainda não foram construídos (ESPECIFICACAO.md, seção 6).
import { grupoDaTela, itemDaTela, type Tela } from '../rotas';
import { IconeObras } from '../icones';

const ORIGEM: Record<string, string> = {
  atual: 'Vem do sistema atual do PCA — será refeita aqui, com as melhorias combinadas.',
  linha: 'Depende da definição da linha de produção (seção 5 da especificação): as fases, quem entrega e quem recebe.',
  '2B': 'Faz parte da Etapa 2B (recursos do administrador).',
  '2C': 'Faz parte da Etapa 2C (acesso de fora), junto com os painéis.',
};

export function TelaEmConstrucao({ tela }: { tela: Tela }) {
  const item = itemDaTela(tela);
  const grupo = grupoDaTela(tela);
  const { Icone } = item;
  return (
    <>
      <header class="cabecalho">
        <h1>{item.rotulo}</h1>
        {grupo && <span class="sub">{grupo.rotulo}</span>}
      </header>
      <div class="conteudo">
        <section class="cartao em-construcao">
          <div class="em-construcao-icone">
            <Icone />
          </div>
          <span class="selo-construcao">
            <IconeObras /> Em construção
          </span>
          <p class="em-construcao-descricao">{item.descricao}</p>
          {item.origem && <p class="dica">{ORIGEM[item.origem]}</p>}
        </section>
      </div>
    </>
  );
}
