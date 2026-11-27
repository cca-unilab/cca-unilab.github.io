// Tela "Funções temporárias" (Etapa 2B, ESPECIFICACAO.md 3.3):
//  • Coordenador substituto — liga o Coordenador ou o Administrador; data de término opcional.
//  • Administrador delegado — só o Administrador, com o modo administrador ligado; data de término obrigatória.
import { useState } from 'preact/hooks';
import { defineSubstituto, gerenciaUsuarios, SEM_PRAZO, type Usuario } from '../../dominio/acesso';
import { useUsuarioReal } from '../sessao';
import { useUsuarios } from '../acoes/usuarios';
import { definirSubstituto, delegarAdministrador } from '../acoes/administrador';
import { useEstado } from '../estado';
import { irPara } from '../rotas';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const dataBR = (d: string) => d.split('-').reverse().join('/');
const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function TelaFuncoes() {
  const eu = useUsuarioReal();
  const { usuarios, erro } = useUsuarios();
  const podeDelegar = eu?.nivel === 'administrador' && gerenciaUsuarios(eu);

  return (
    <>
      <header class="cabecalho">
        <h1>Funções temporárias</h1>
      </header>
      <div class="conteudo ajustes">
        {erro && <p class="erros">{erro}</p>}
        {!usuarios && !erro && <p class="dica">Carregando…</p>}
        {usuarios && (
          <>
            <CartaoFuncao
              titulo="Coordenador substituto"
              explicacao="Enquanto a função vale, a pessoa edita tudo, como a Coordenação. A data de término é opcional: sem ela, vale até ser desligada."
              atual={usuarios.find((u) => u.substituto_ate && (u.poderes?.substituto ?? true))}
              rotuloAte={(u) => (u.substituto_ate === SEM_PRAZO ? 'sem data de término' : `até ${dataBR(u.substituto_ate!)}`)}
              candidatos={usuarios.filter((u) => u.ativo && u.nivel !== 'coordenacao')}
              dataObrigatoria={false}
              permitido={defineSubstituto(eu)}
              motivo="Só o Coordenador e o Administrador definem o substituto."
              salvar={definirSubstituto}
            />
            <CartaoFuncao
              titulo="Administrador delegado"
              explicacao="Nas ausências do administrador: a pessoa gerencia os usuários sem senha adicional, até a data de término (obrigatória). Ninguém altera quem está com a delegação."
              atual={usuarios.find((u) => u.delegado_ate && (u.poderes?.delegado ?? true))}
              rotuloAte={(u) => `até ${dataBR(u.delegado_ate!)}`}
              candidatos={usuarios.filter((u) => u.ativo && u.nivel !== 'administrador')}
              dataObrigatoria
              permitido={podeDelegar}
              motivo={eu?.nivel === 'administrador' ? 'Ligue o modo administrador para delegar a função.' : 'Só o Administrador delega a função.'}
              acaoMotivo={eu?.nivel === 'administrador' ? () => irPara('modo-admin') : undefined}
              salvar={delegarAdministrador}
            />
          </>
        )}
      </div>
    </>
  );
}

interface PropsFuncao {
  titulo: string;
  explicacao: string;
  atual: Usuario | undefined;
  rotuloAte: (u: Usuario) => string;
  candidatos: Usuario[];
  dataObrigatoria: boolean;
  permitido: boolean;
  motivo: string;
  acaoMotivo?: () => void;
  salvar: (id: string, ate: string) => Promise<void>;
}

function CartaoFuncao(p: PropsFuncao) {
  const { avisar, perguntar } = useEstado();
  const [id, setId] = useState('');
  const [ate, setAte] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function executar(idAlvo: string, data: string, texto: string) {
    setErro('');
    setOcupado(true);
    try {
      await p.salvar(idAlvo, data);
      avisar({ texto });
      setId('');
      setAte('');
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  async function aoLigar(e: Event) {
    e.preventDefault();
    if (p.dataObrigatoria && !ate) return setErro('Informe a data de término.');
    const nome = p.candidatos.find((u) => u.id === id)?.nome ?? '';
    await executar(id, ate, `${p.titulo}: ${nome}`);
  }

  async function aoDesligar() {
    const ok = await perguntar(`Desligar a função de ${p.atual!.nome}?`, [{ valor: 'sim', rotulo: 'Desligar', estilo: 'perigo' }]);
    if (ok) await executar('', '', `${p.titulo}: função desligada`);
  }

  return (
    <section class="cartao">
      <h2>{p.titulo}</h2>
      <p class="dica">{p.explicacao}</p>
      <ul class="info-lista" style={{ marginTop: '12px' }}>
        <li>
          <span>Agora</span>
          <strong>{p.atual ? `${p.atual.nome} · ${p.rotuloAte(p.atual)}` : 'ninguém'}</strong>
        </li>
      </ul>
      {p.permitido ? (
        <form class="formulario" style={{ marginTop: '14px' }} onSubmit={aoLigar}>
          <div class="grade-campos">
            <label class="rotulo">
              {p.atual ? 'Passar para' : 'Pessoa'}
              <select class="campo" value={id} onChange={(e) => setId(e.currentTarget.value)} required>
                <option value="">Escolha…</option>
                {p.candidatos.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.nome}
                  </option>
                ))}
              </select>
            </label>
            <label class="rotulo">
              Até {p.dataObrigatoria ? '' : '(opcional)'}
              <input class="campo" type="date" min={hojeISO()} value={ate} onInput={(e) => setAte(e.currentTarget.value)} required={p.dataObrigatoria} />
            </label>
          </div>
          {erro && <p class="erros" role="alert">{erro}</p>}
          <div class="linha">
            <button type="submit" class="botao primario" disabled={ocupado || !id}>
              Ligar a função
            </button>
            {p.atual && (
              <button type="button" class="botao perigo" disabled={ocupado} onClick={aoDesligar}>
                Desligar agora
              </button>
            )}
          </div>
        </form>
      ) : (
        <p class="alerta" style={{ marginTop: '12px' }}>
          {p.motivo}{' '}
          {p.acaoMotivo && (
            <button class="link-inline" onClick={p.acaoMotivo}>
              Ligar o modo administrador
            </button>
          )}
        </p>
      )}
    </section>
  );
}
