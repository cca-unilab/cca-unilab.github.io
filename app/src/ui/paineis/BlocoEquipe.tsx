// F10 (03/12/2026): "Equipe de planejamento" da demanda, no painel da Linha de produção (e Acompanhamento da DAPC) e no
// painel da demanda. Demandante, Técnico e Requisitante, cada um com titulares e suplentes; o Administrativo continua na
// ficha (titular e suplente). Todos veem; a Coordenação e a DAPC alteram (o servidor confere: equipe_incluir e
// equipe_retirar, em backend/linha_nucleo.js). As pessoas vêm da tela Usuários (lista "pessoas").
import { useState } from 'preact/hooks';
import { atua } from '../../dominio/linha';
import { PAPEIS_EQUIPE, type Ficha, type IntegranteEquipe, type PapelEquipe } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { incluirNaEquipe, retirarDaEquipe } from '../acoes/linha';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { usePedido } from './usePedido';

const PAPEIS = Object.entries(PAPEIS_EQUIPE) as [PapelEquipe, string][];
// A linha "Administrativo" da lista junta o integrante da ficha e os de fora da CCA incluídos na equipe (10/12/2026)
const PAPEIS_DA_LISTA = PAPEIS.filter(([chave]) => chave !== 'administrativo');

/** "pessoas_nomes": "vocativo<TAB>nome completo" → mapa vocativo → nome completo (10/12/2026, homônimos). */
export function nomesCompletos(valores: string[]): Map<string, string> {
  const mapa = new Map<string, string>();
  for (const v of valores) {
    const [vocativo, completo] = v.split('\t');
    if (vocativo && completo && completo !== vocativo) mapa.set(vocativo, completo);
  }
  return mapa;
}
const FUNCOES: { valor: IntegranteEquipe['funcao']; rotulo: string }[] = [
  { valor: 'titular', rotulo: 'Titular' },
  { valor: 'suplente', rotulo: 'Suplente' },
];

/** aberta: se não vier, abre quando a equipe já tem alguém. */
export function BlocoEquipe({ id, ficha, aberta }: { id: string; ficha: Ficha; aberta?: boolean }) {
  const usuario = useUsuario();
  const { perguntar } = useEstado();
  const equipe = useEntidade('equipes')
    .filter((e) => e.contratacao === id && e.situacao === 'ativo')
    .sort((a, b) => Number(a.funcao === 'suplente') - Number(b.funcao === 'suplente') || a.pessoa.localeCompare(b.pessoa, 'pt-BR'));
  const opcoes = useEntidade('opcoes');
  const pessoas = opcoes.find((o) => o.id === 'pessoas')?.valores ?? [];
  const completos = nomesCompletos(opcoes.find((o) => o.id === 'pessoas_nomes')?.valores ?? []);
  const { erro, ocupado, executar } = usePedido();
  const [papel, setPapel] = useState<PapelEquipe>('demandante');
  const [funcao, setFuncao] = useState<IntegranteEquipe['funcao']>('titular');
  const [pessoa, setPessoa] = useState('');

  const pode = atua(usuario, ['DAPC']) && !ficha.status.startsWith('6');
  const jaNoPapel = new Set(equipe.filter((e) => e.papel === papel).map((e) => e.pessoa));
  const escolhiveis = pessoas.filter((p) => !jaNoPapel.has(p));

  async function incluir() {
    const quem = pessoa;
    setPessoa(''); // o formulário volta na hora (F09); se o servidor recusar, o motivo aparece
    await executar(() => incluirNaEquipe(id, papel, funcao, quem), `${quem} incluído(a) na equipe`);
  }

  async function retirar(e: IntegranteEquipe) {
    const ok = await perguntar(`Tirar ${e.pessoa} da equipe?`, [{ valor: 'sim', rotulo: 'Tirar', estilo: 'perigo' }], `${PAPEIS_EQUIPE[e.papel]} ${e.funcao}. O registro fica guardado.`);
    if (ok) await executar(() => retirarDaEquipe(e.id), `${e.pessoa} saiu da equipe`);
  }

  const resumo = equipe.length + (ficha.integrante_titular ? 1 : 0) + (ficha.integrante_suplente ? 1 : 0);
  const pessoaNaLista = (e: IntegranteEquipe) => (
    <span key={e.id} class="linha">
      {e.pessoa} ({e.funcao})
      {pode && (
        <button type="button" class="link-inline" disabled={ocupado} onClick={() => void retirar(e)}>
          tirar
        </button>
      )}
    </span>
  );
  const administrativosDeFora = equipe.filter((e) => e.papel === 'administrativo');
  const daFicha = [ficha.integrante_titular && `${ficha.integrante_titular} (titular)`, ficha.integrante_suplente && `${ficha.integrante_suplente} (suplente)`].filter(Boolean).join(' · ');
  return (
    <details class="outra-etapa bloco-dapc" open={aberta ?? equipe.length > 0}>
      <summary>
        Equipe de planejamento <small>{resumo ? `${resumo} ${resumo === 1 ? 'pessoa' : 'pessoas'}` : 'ninguém ainda'}</small>
      </summary>
      <ul class="info-lista">
        <li>
          <span>Administrativo</span>
          <strong>
            {daFicha && <span class="linha">{daFicha}</span>}
            {administrativosDeFora.map(pessoaNaLista)}
            {!daFicha && !administrativosDeFora.length && '—'}
          </strong>
        </li>
        {PAPEIS_DA_LISTA.map(([chave, rotulo]) => {
          const doPapel = equipe.filter((e) => e.papel === chave);
          return (
            <li key={chave}>
              <span>{rotulo}</span>
              <strong>
                {doPapel.length ? doPapel.map(pessoaNaLista) : '—'}
              </strong>
            </li>
          );
        })}
      </ul>
      {pode && (
        <div class="grade-campos">
          <label class="rotulo">
            Papel
            <select class="campo" value={papel} disabled={ocupado} onChange={(e) => setPapel(e.currentTarget.value as PapelEquipe)}>
              {PAPEIS.map(([chave, rotulo]) => (
                <option key={chave} value={chave}>
                  {rotulo}
                </option>
              ))}
            </select>
          </label>
          <label class="rotulo">
            Função
            <select class="campo" value={funcao} disabled={ocupado} onChange={(e) => setFuncao(e.currentTarget.value as IntegranteEquipe['funcao'])}>
              {FUNCOES.map((f) => (
                <option key={f.valor} value={f.valor}>
                  {f.rotulo}
                </option>
              ))}
            </select>
          </label>
          <label class="rotulo inteira">
            Pessoa
            <select class="campo" value={pessoa} disabled={ocupado} onChange={(e) => setPessoa(e.currentTarget.value)}>
              <option value="">Escolha…</option>
              {escolhiveis.map((p) => (
                <option key={p} value={p}>
                  {completos.has(p) ? `${p} (${completos.get(p)})` : p}
                </option>
              ))}
            </select>
            {!pessoas.length && <small>A lista vem da tela Usuários (Administração). Peça ao administrador para cadastrar as pessoas.</small>}
          </label>
        </div>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {pode && (
        <div class="linha">
          <button type="button" class="botao primario" disabled={ocupado || !pessoa} onClick={() => void incluir()}>
            Incluir na equipe
          </button>
        </div>
      )}
    </details>
  );
}
