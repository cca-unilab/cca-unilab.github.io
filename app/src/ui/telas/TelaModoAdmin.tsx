// Tela "Modo administrador" (Etapa 2B): criar a senha de administrador, ligar/desligar o modo e trocar a senha.
// A senha de administrador é SEPARADA da senha do dia a dia (ESPECIFICACAO.md 3.4).
import { useState } from 'preact/hooks';
import { useUsuarioReal } from '../sessao';
import { definirSenhaAdmin, desligarModoAdmin, ligarModoAdmin } from '../acoes/administrador';
import { useEstado } from '../estado';
import { irPara } from '../rotas';

const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

export function TelaModoAdmin() {
  const eu = useUsuarioReal();
  if (!eu || eu.nivel !== 'administrador') return <></>;
  const ligado = !!eu.poderes?.modo_admin_ate;
  const sempre = !!eu.poderes?.modo_admin_sempre;
  return (
    <>
      <header class="cabecalho">
        <h1>Modo administrador</h1>
        <span class="sub">{sempre ? 'Sempre ligado (temporário)' : ligado ? `Ligado até ${hora(eu.poderes!.modo_admin_ate!)}` : 'Desligado'}</span>
      </header>
      <div class="conteudo ajustes">
        {sempre ? (
          <section class="cartao">
            <h2>Sempre ligado, por enquanto</h2>
            <p>
              Até o sistema ser liberado aos servidores, o modo administrador fica ligado o tempo todo: não é preciso a senha de
              administrador e ele não desliga sozinho. Quando o sistema for liberado, volta a regra abaixo.
            </p>
          </section>
        ) : !eu.admin_senha_definida ? (
          <CartaoCriarSenha />
        ) : ligado ? (
          <CartaoLigado />
        ) : (
          <CartaoLigar />
        )}
        <section class="cartao">
          <h2>Como funciona</h2>
          <ul class="lista-explicacao">
            <li>No dia a dia, você usa o sistema como Coordenação.</li>
            <li>
              Cadastrar e alterar usuários, gerar senhas, delegar a função, ver a auditoria e usar o “Ver como…” exigem o modo administrador.
            </li>
            <li>Ele desliga sozinho depois de 15 minutos. Uma faixa amarela no topo mostra que está ligado.</li>
            <li>3 erros na senha de administrador bloqueiam o modo por 1 hora. Cada uso fica na auditoria.</li>
          </ul>
        </section>
      </div>
    </>
  );
}

function CartaoCriarSenha() {
  const { avisar } = useEstado();
  const [comum, setComum] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function aoCriar(e: Event) {
    e.preventDefault();
    setErro('');
    if (nova !== repetida) return setErro('As duas senhas novas não são iguais.');
    setOcupado(true);
    try {
      await definirSenhaAdmin(comum, '', nova);
      avisar({ texto: 'Senha de administrador criada. Agora você pode ligar o modo administrador.' });
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Crie a senha de administrador</h2>
      <form class="formulario" onSubmit={aoCriar}>
        <p class="dica">
          Ela precisa ser <strong>diferente</strong> da senha que você usa para entrar: se a senha do dia a dia vazar, a de administrador continua
          segura. Para confirmar que é você, informe também a senha do dia a dia.
        </p>
        <label class="rotulo">
          Sua senha do dia a dia
          <input class="campo" type="password" autoComplete="current-password" value={comum} onInput={(e) => setComum(e.currentTarget.value)} required />
        </label>
        <label class="rotulo">
          Nova senha de administrador
          <input class="campo" type="password" autoComplete="new-password" value={nova} onInput={(e) => setNova(e.currentTarget.value)} required />
        </label>
        <label class="rotulo">
          Repita a senha de administrador
          <input class="campo" type="password" autoComplete="new-password" value={repetida} onInput={(e) => setRepetida(e.currentTarget.value)} required />
        </label>
        {erro && <p class="erros" role="alert">{erro}</p>}
        <div class="linha">
          <button type="submit" class="botao primario" disabled={ocupado}>
            {ocupado ? 'Salvando…' : 'Criar senha de administrador'}
          </button>
        </div>
      </form>
    </section>
  );
}

function CartaoLigar() {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function aoLigar(e: Event) {
    e.preventDefault();
    setErro('');
    setOcupado(true);
    try {
      await ligarModoAdmin(senha);
      setSenha('');
      irPara('usuarios');
    } catch (x) {
      setErro(mensagem(x));
      setSenha('');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>Ligar o modo administrador</h2>
      <form class="formulario" onSubmit={aoLigar}>
        <label class="rotulo">
          Senha de administrador
          <input class="campo" type="password" autoComplete="off" value={senha} onInput={(e) => setSenha(e.currentTarget.value)} required />
        </label>
        {erro && <p class="erros" role="alert">{erro}</p>}
        <div class="linha">
          <button type="submit" class="botao primario" disabled={ocupado || !senha}>
            {ocupado ? 'Conferindo…' : 'Ligar por 15 minutos'}
          </button>
        </div>
      </form>
    </section>
  );
}

function CartaoLigado() {
  const { avisar } = useEstado();
  const [trocando, setTrocando] = useState(false);
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function aoTrocar(e: Event) {
    e.preventDefault();
    setErro('');
    if (nova !== repetida) return setErro('As duas senhas novas não são iguais.');
    setOcupado(true);
    try {
      await definirSenhaAdmin('', atual, nova);
      setTrocando(false);
      setAtual('');
      setNova('');
      setRepetida('');
      avisar({ texto: 'Senha de administrador trocada' });
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section class="cartao">
      <h2>O modo administrador está ligado</h2>
      <p class="dica">Use o menu Administração. Quando terminar, volte ao normal (ou ele desliga sozinho).</p>
      <div class="linha" style={{ marginTop: '14px' }}>
        <button class="botao primario" onClick={() => desligarModoAdmin()}>
          Voltar ao normal
        </button>
        {!trocando && (
          <button class="botao" onClick={() => setTrocando(true)}>
            Trocar senha de administrador
          </button>
        )}
      </div>
      {trocando && (
        <form class="formulario" style={{ marginTop: '16px' }} onSubmit={aoTrocar}>
          <label class="rotulo">
            Senha de administrador atual
            <input class="campo" type="password" autoComplete="off" value={atual} onInput={(e) => setAtual(e.currentTarget.value)} required />
          </label>
          <label class="rotulo">
            Nova senha de administrador
            <input class="campo" type="password" autoComplete="new-password" value={nova} onInput={(e) => setNova(e.currentTarget.value)} required />
          </label>
          <label class="rotulo">
            Repita a nova senha
            <input class="campo" type="password" autoComplete="new-password" value={repetida} onInput={(e) => setRepetida(e.currentTarget.value)} required />
          </label>
          {erro && <p class="erros" role="alert">{erro}</p>}
          <div class="linha">
            <button type="button" class="botao" onClick={() => setTrocando(false)}>
              Cancelar
            </button>
            <button type="submit" class="botao primario" disabled={ocupado}>
              Salvar a nova senha
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
