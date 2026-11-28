// Painel de feriados (tela Prazos): os nacionais são calculados; os demais, a Coordenação mantém na lista.
import { useState } from 'preact/hooks';
import { editaTudo } from '../../dominio/acesso';
import { dataBR } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { feriadosNacionais, sugestoesFeriados } from '../../dominio/prazos';
import { useEntidade } from '../../dados/ganchos';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { excluirFeriado, salvarFeriado } from '../acoes/prazos';

const fmtSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' });
const semana = (data: string) => fmtSemana.format(new Date(`${data}T00:00:00Z`));

export function PainelFeriados() {
  const { avisar } = useEstado();
  const coord = editaTudo(useUsuario());
  const feriados = useEntidade('feriados');
  const anoAtual = Number(hojeISO().slice(0, 4));
  const [ano, setAno] = useState(anoAtual);
  const [data, setData] = useState('');
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const nacionais = feriadosNacionais(ano);
  const daCca = feriados.filter((f) => f.situacao === 'ativo' && f.id.startsWith(`${ano}-`)).sort((a, b) => a.id.localeCompare(b.id));
  const jaTem = new Set([...nacionais.map((f) => f.data), ...daCca.map((f) => f.id)]);
  const sugestoes = sugestoesFeriados(ano).filter((s) => !jaTem.has(s.data));

  async function executar(pedido: () => Promise<void>, aviso: string) {
    setOcupado(true);
    setErro('');
    try {
      await pedido();
      avisar({ texto: aviso });
      setData('');
      setNome('');
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  const adicionar = (d: string, n: string) => executar(() => salvarFeriado(d, n), `${n.trim()}: ${dataBR(d)} na lista`);

  return (
    <div class="formulario">
      <div class="segmentado" role="radiogroup" aria-label="Ano">
        {[anoAtual - 1, anoAtual, anoAtual + 1].map((a) => (
          <button key={a} type="button" role="radio" aria-checked={a === ano} onClick={() => setAno(a)}>
            {a}
          </button>
        ))}
      </div>

      <fieldset>
        <legend>Lista da CCA</legend>
        <p class="dica">Feriados estaduais e municipais, pontos facultativos e recessos. Mudar a lista refaz na hora a conta de todos os prazos.</p>
        {daCca.length === 0 && <p class="dica">Nenhuma data em {ano}.</p>}
        <ul class="lista-feriados">
          {daCca.map((f) => (
            <li key={f.id}>
              <span>
                <strong>{dataBR(f.id)}</strong> <small>({semana(f.id)})</small> {f.nome}
              </span>
              {coord && (
                <button type="button" class="botao fantasma" disabled={ocupado} onClick={() => void executar(() => excluirFeriado(f.id), `${f.nome}: fora da lista`)}>
                  Tirar
                </button>
              )}
            </li>
          ))}
        </ul>
      </fieldset>

      {coord && (
        <fieldset>
          <legend>Acrescentar</legend>
          {sugestoes.length > 0 && (
            <div class="chips">
              {sugestoes.map((s) => (
                <button key={s.data} type="button" class="chip" disabled={ocupado} onClick={() => void adicionar(s.data, s.nome)}>
                  + {s.nome} · {dataBR(s.data).slice(0, 5)}
                </button>
              ))}
            </div>
          )}
          <label class="rotulo">
            Data
            <input class="campo" type="date" value={data} disabled={ocupado} onInput={(e) => setData(e.currentTarget.value)} />
          </label>
          <label class="rotulo">
            Nome
            <input class="campo" maxLength={120} placeholder="Padroeira de Redenção" value={nome} disabled={ocupado} onInput={(e) => setNome(e.currentTarget.value)} />
          </label>
          <button type="button" class="botao primario" disabled={ocupado || !data || nome.trim().length < 3} onClick={() => void adicionar(data, nome)}>
            {ocupado ? 'Salvando…' : 'Acrescentar'}
          </button>
        </fieldset>
      )}
      {erro && <p class="erros" role="alert">{erro}</p>}

      <fieldset>
        <legend>Nacionais (automáticos)</legend>
        <ul class="lista-feriados">
          {nacionais.map((f) => (
            <li key={f.data}>
              <span>
                <strong>{dataBR(f.data)}</strong> <small>({semana(f.data)})</small> {f.nome}
              </span>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}
