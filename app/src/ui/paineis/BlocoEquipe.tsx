// F10 (03/12/2026): "Equipe de planejamento" da demanda (16/12/2026: "Integrantes de Planejamento"), no painel da Linha de produção (e Acompanhamento da DAPC) e no
// painel da demanda. Demandante, Técnico e Requisitante, cada um com titulares e suplentes; o Administrativo continua na
// ficha (titular e suplente). Todos veem; a Coordenação e a DAPC alteram (o servidor confere: equipe_incluir e
// equipe_retirar, em backend/linha_nucleo.js). As pessoas vêm da tela Usuários (lista "pessoas"); o campo Pessoa tem busca
// (CampoBusca, 16/12/2026).
import { useState } from 'preact/hooks';
import { atua } from '../../dominio/linha';
import { PAPEIS_EQUIPE, type Ficha, type IntegranteEquipe, type PapelEquipe } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { incluirNaEquipe, retirarDaEquipe } from '../acoes/linha';
import { CampoBusca } from '../componentes/CampoBusca';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { usePedido } from './usePedido';

const PAPEIS = Object.entries(PAPEIS_EQUIPE) as [PapelEquipe, string][];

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

/** Campos da ficha que entram no bloco (só no painel da demanda): DAPC titular e suplente, gravados com "Salvar equipe". */
export interface DapcNaEquipe {
  titular: string;
  suplente: string;
  /** Nomes para escolher (lista "integrantes"). */
  opcoes: string[];
  edita: boolean;
  mudar: (campos: { integrante_titular?: string; integrante_suplente?: string }) => void;
  /** Grava a ficha, se mudou. '' = tudo certo; senão, o motivo. */
  salvar: () => Promise<string>;
  /** A ficha tem mudança ainda não salva. */
  mudou: boolean;
}

/**
 * 16/12/2026: "Integrantes de Planejamento" — DAPC (titular e suplente, da ficha) e Unidade Demandante (Demandante, Técnico,
 * Requisitante e Administrativo de fora da CCA). "Salvar equipe" grava tudo do bloco.
 */
export function BlocoEquipe({ id, ficha, dapc }: { id: string; ficha: Ficha; dapc?: DapcNaEquipe }) {
  const usuario = useUsuario();
  const { perguntar, avisar } = useEstado();
  const equipe = useEntidade('equipes')
    .filter((e) => e.contratacao === id && e.situacao === 'ativo')
    .sort((a, b) => Number(a.funcao === 'suplente') - Number(b.funcao === 'suplente') || a.pessoa.localeCompare(b.pessoa, 'pt-BR'));
  const opcoes = useEntidade('opcoes');
  const pessoas = opcoes.find((o) => o.id === 'pessoas')?.valores ?? [];
  const completos = nomesCompletos(opcoes.find((o) => o.id === 'pessoas_nomes')?.valores ?? []);
  const { erro, setErro, ocupado, executar } = usePedido();
  const [papel, setPapel] = useState<PapelEquipe>('demandante');
  const [funcao, setFuncao] = useState<IntegranteEquipe['funcao']>('titular');
  const [pessoa, setPessoa] = useState('');

  const pode = atua(usuario, ['DAPC']) && !ficha.status.startsWith('6');
  const jaNoPapel = new Set(equipe.filter((e) => e.papel === papel).map((e) => e.pessoa));
  const escolhiveis = pessoas.filter((p) => !jaNoPapel.has(p));
  const titular = dapc ? dapc.titular : ficha.integrante_titular;
  const suplente = dapc ? dapc.suplente : ficha.integrante_suplente;

  async function salvarEquipe() {
    setErro('');
    if (dapc?.mudou) {
      const problema = await dapc.salvar();
      if (problema) return setErro(problema);
    }
    if (!pessoa) {
      if (dapc?.mudou) avisar({ texto: 'Equipe salva' });
      return;
    }
    const quem = pessoa;
    setPessoa(''); // o formulário volta na hora (F09); se o servidor recusar, o motivo aparece
    await executar(() => incluirNaEquipe(id, papel, funcao, quem), `${quem} incluído(a) na equipe`);
  }

  async function retirar(e: IntegranteEquipe) {
    const ok = await perguntar(`Tirar ${e.pessoa} da equipe?`, [{ valor: 'sim', rotulo: 'Tirar', estilo: 'perigo' }], `${PAPEIS_EQUIPE[e.papel]} ${e.funcao}. O registro fica guardado.`);
    if (ok) await executar(() => retirarDaEquipe(e.id), `${e.pessoa} saiu da equipe`);
  }

  const resumo = equipe.length + (titular ? 1 : 0) + (suplente ? 1 : 0);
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
  const comAtual = (itens: string[], atual: string) => (atual && !itens.includes(atual) ? [atual, ...itens] : itens);
  const escolhaDapc = (rotulo: string, valor: string, campo: 'integrante_titular' | 'integrante_suplente') => (
    <label class="rotulo">
      {rotulo}
      <select class="campo" value={valor} disabled={!dapc!.edita || ocupado} onChange={(e) => dapc!.mudar({ [campo]: e.currentTarget.value })}>
        <option value="">—</option>
        {comAtual(dapc!.opcoes, valor).map((i) => (
          <option key={i}>{i}</option>
        ))}
      </select>
    </label>
  );
  const salva = pode || !!dapc?.edita;
  return (
    <details class="outra-etapa bloco-dapc bloco-integrantes" open={resumo > 0}>
      <summary>
        Integrantes de Planejamento <small>{resumo ? `${resumo} ${resumo === 1 ? 'pessoa' : 'pessoas'}` : 'ninguém ainda'}</small>
      </summary>
      {dapc ? (
        <div class="grade-campos">
          {escolhaDapc('DAPC titular', titular, 'integrante_titular')}
          {escolhaDapc('DAPC suplente', suplente, 'integrante_suplente')}
        </div>
      ) : (
        <ul class="info-lista">
          <li>
            <span>DAPC titular</span>
            <strong>{titular || '—'}</strong>
          </li>
          <li>
            <span>DAPC suplente</span>
            <strong>{suplente || '—'}</strong>
          </li>
        </ul>
      )}
      <h4 class="subtitulo-equipe">Unidade Demandante</h4>
      <ul class="info-lista">
        {PAPEIS.map(([chave, rotulo]) => {
          const doPapel = equipe.filter((e) => e.papel === chave);
          if (chave === 'administrativo' && !doPapel.length) return null;
          return (
            <li key={chave}>
              <span>{rotulo}</span>
              <strong>{doPapel.length ? doPapel.map(pessoaNaLista) : '—'}</strong>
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
                  {chave === 'administrativo' ? `${rotulo} (de fora da CCA)` : rotulo}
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
            <CampoBusca
              opcoes={escolhiveis.map((p) => ({ valor: p, rotulo: completos.has(p) ? `${p} (${completos.get(p)})` : p }))}
              valor={pessoa}
              aoEscolher={setPessoa}
              placeholder="Digite parte do nome…"
              disabled={ocupado}
              semResultado={pessoas.length ? 'Nenhum nome encontrado (ou a pessoa já está neste papel).' : 'Ninguém cadastrado ainda.'}
            />
            {!pessoas.length && <small>A lista vem da tela Usuários (Administração). Peça ao administrador para cadastrar as pessoas.</small>}
          </label>
        </div>
      )}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {salva && (
        <div class="linha">
          <button type="button" class="botao primario" disabled={ocupado || (!pessoa && !dapc?.mudou)} onClick={() => void salvarEquipe()}>
            {ocupado ? 'Salvando…' : 'Salvar equipe'}
          </button>
        </div>
      )}
    </details>
  );
}
