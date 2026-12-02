// Atalho do CheckList da DAPC no painel da Linha de produção (e do Acompanhamento da DAPC): a situação da lista da
// demanda e o botão "Abrir CheckList" (a lista é preenchida na tela própria, que cabe melhor; decidido em 03/12/2026).
import { diaLocal, progresso } from '../../dominio/checklist';
import { useEntidade } from '../../dados/ganchos';
import { abrirNoChecklist } from '../telas/TelaChecklist';

export function BlocoChecklist({ id, categoria }: { id: string; categoria: string }) {
  const c = useEntidade('checklists').find((x) => x.id === id);
  const p = c ? progresso(categoria, c) : null;
  const situacao = !c
    ? 'não iniciada'
    : c.situacao === 'concluido'
      ? `concluída em ${diaLocal(c.concluido_em)}${c.concluido_por ? ` por ${c.concluido_por}` : ''}`
      : `${p?.feitos ?? 0} de ${p?.total ?? 0} respondidos`;
  return (
    <div class="chk-atalho">
      <span>
        CheckList <small>{situacao}</small>
      </span>
      <button type="button" class="botao fantasma" onClick={() => abrirNoChecklist(id)}>
        Abrir CheckList
      </button>
    </div>
  );
}
