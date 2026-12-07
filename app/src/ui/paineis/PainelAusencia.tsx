// Painel da Agenda da equipe (F11): registrar ou alterar férias, recesso ou ausência. O servidor confere quem pode.
// Sem espera (F09): o painel fecha e a agenda muda na hora; se o servidor recusar, a agenda volta e aparece o motivo.
import { useState } from 'preact/hooks';
import { problemaDaAusencia, rotuloTipo, TIPOS_AUSENCIA, type TipoAusencia } from '../../dominio/agenda';
import { hojeISO } from '../../dominio/datas';
import { excluirAusencia, restaurarAusencia, salvarAusencia, useAgenda } from '../acoes/agenda';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function PainelAusencia({ id, dia }: { id: string; dia?: string }) {
  const { fecharPainel, avisar, perguntar } = useEstado();
  const eu = useUsuario(); // no "Ver como…", a pessoa vista (F13)
  const { visao } = useAgenda();
  const salvo = id ? visao?.ausencias.find((a) => a.id === id) : undefined;
  const pessoas = visao?.pessoas ?? [];
  const inicial = dia || hojeISO();
  const [pessoa, setPessoa] = useState(salvo?.pessoa ?? (pessoas.length === 1 ? pessoas[0].id : (pessoas.find((p) => p.id === eu?.id)?.id ?? '')));
  const [tipo, setTipo] = useState<TipoAusencia>(salvo?.tipo ?? 'ferias');
  const [inicio, setInicio] = useState(salvo?.inicio ?? inicial);
  const [fim, setFim] = useState(salvo?.fim ?? inicial);
  const [observacao, setObservacao] = useState(salvo?.observacao ?? '');
  const [erro, setErro] = useState('');

  if (!visao) return <p class="dica">Carregando a agenda…</p>;
  if (id && !salvo) return <p class="dica">Registro não encontrado (pode ter sido excluído).</p>;
  const nomeDe = (pid: string) => pessoas.find((p) => p.id === pid)?.nome ?? '';

  function salvar(e: Event) {
    e.preventDefault();
    const dados = { ...(id ? { id } : {}), pessoa, tipo, inicio, fim, observacao: observacao.trim() };
    const problema = problemaDaAusencia(dados);
    if (problema) return setErro(problema);
    fecharPainel();
    avisar({ texto: `${rotuloTipo(tipo)} de ${nomeDe(pessoa)}: salvo` });
    salvarAusencia(dados).catch((x) => avisar({ texto: `Não foi salvo: ${mensagem(x)}` }));
  }

  async function excluir() {
    if (!salvo) return;
    const ok = await perguntar(`Excluir ${rotuloTipo(salvo.tipo).toLowerCase()} de ${nomeDe(salvo.pessoa)}?`, [{ valor: 'sim', rotulo: 'Excluir', estilo: 'perigo' }]);
    if (!ok) return;
    fecharPainel();
    avisar({
      texto: `${rotuloTipo(salvo.tipo)} de ${nomeDe(salvo.pessoa)}: excluído`,
      desfazer: () => restaurarAusencia(salvo).catch((x) => avisar({ texto: `Não foi possível desfazer: ${mensagem(x)}` })),
    });
    excluirAusencia(salvo.id).catch((x) => avisar({ texto: `Não foi excluído: ${mensagem(x)}` }));
  }

  return (
    <form class="formulario" onSubmit={salvar}>
      <label class="rotulo">
        Pessoa
        {pessoas.length === 1 ? (
          <input class="campo" value={pessoas[0].nome} disabled />
        ) : (
          <select class="campo" value={pessoa} onChange={(e) => setPessoa(e.currentTarget.value)} required>
            <option value="">Escolha…</option>
            {pessoas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}{p.areas.length ? ` (${p.areas.join(', ')})` : ''}
              </option>
            ))}
          </select>
        )}
      </label>
      <div class="rotulo">
        Tipo
        <div class="segmentado" role="radiogroup" aria-label="Tipo">
          {TIPOS_AUSENCIA.map((t) => (
            <button key={t.valor} type="button" role="radio" aria-checked={tipo === t.valor} onClick={() => setTipo(t.valor)}>
              {t.rotulo}
            </button>
          ))}
        </div>
      </div>
      <div class="agenda-datas">
        <label class="rotulo">
          Início
          <input class="campo" type="date" value={inicio} onInput={(e) => {
            const v = e.currentTarget.value;
            setInicio(v);
            if (v && (!fim || fim < v)) setFim(v);
          }} required />
        </label>
        <label class="rotulo">
          Fim
          <input class="campo" type="date" value={fim} min={inicio} onInput={(e) => setFim(e.currentTarget.value)} required />
        </label>
      </div>
      <label class="rotulo">
        Observação <small>(opcional{tipo === 'ausencia' ? '; ex.: curso, consulta, viagem a serviço' : ''})</small>
        <textarea class="campo" rows={3} maxLength={300} value={observacao} onInput={(e) => setObservacao(e.currentTarget.value)} />
      </label>
      {salvo?.registrado_por && <p class="dica">Último registro por {salvo.registrado_por}.</p>}
      {erro && <p class="erros" role="alert">{erro}</p>}
      <div class="acoes-form">
        {salvo && (
          <button type="button" class="botao perigo" onClick={() => void excluir()}>
            Excluir
          </button>
        )}
        <button type="button" class="botao" onClick={fecharPainel}>
          Cancelar
        </button>
        <button type="submit" class="botao primario">
          Salvar
        </button>
      </div>
    </form>
  );
}
