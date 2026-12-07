// Telas fora do menu: login e criação da senha (obrigatória no primeiro acesso / após um reset).
import { useState } from 'preact/hooks';
import { APP } from '../../app.config';
import { entrar, ErroApi, lerMotivoSaida, sair, trocarSenha } from '../../sync/motor';
import { entrarComoVisitante } from '../visitante/visitante';
import { useSessao } from '../sessao';

const mensagem = (e: unknown) => (e instanceof ErroApi || e instanceof Error ? e.message : 'Não foi possível concluir.');

export function TelaLogin() {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const motivo = lerMotivoSaida();

  async function aoEntrar(e: Event) {
    e.preventDefault();
    setOcupado(true);
    setErro('');
    try {
      await entrar(login, senha);
    } catch (x) {
      setErro(mensagem(x));
      setSenha('');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div class="tela-acesso">
      <form class="cartao-acesso formulario" onSubmit={aoEntrar}>
        <div class="marca">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={44} height={44} />
          <div>
            <h1>{APP.nome}</h1>
            <p class="dica">Coordenação de Contratações e Aquisições</p>
          </div>
        </div>
        {motivo && !erro && <p class="alerta">{motivo}</p>}
        <label class="rotulo">
          Usuário
          <input
            class="campo"
            value={login}
            onInput={(e) => setLogin(e.currentTarget.value)}
            autoComplete="username"
            autoCapitalize="off"
            autoCorrect="off"
            spellcheck={false}
            required
          />
        </label>
        <label class="rotulo">
          Senha
          <span class="campo-senha">
            <input
              class="campo"
              type={ver ? 'text' : 'password'}
              value={senha}
              onInput={(e) => setSenha(e.currentTarget.value)}
              autoComplete="current-password"
              required
            />
            <button type="button" class="botao fantasma" onClick={() => setVer(!ver)} aria-pressed={ver}>
              {ver ? 'Ocultar' : 'Mostrar'}
            </button>
          </span>
        </label>
        {erro && <p class="erros" role="alert">{erro}</p>}
        <button type="submit" class="botao primario" disabled={ocupado || !login.trim() || !senha}>
          {ocupado ? 'Entrando…' : 'Entrar'}
        </button>
        <p class="dica">Esqueceu a senha ou ainda não tem acesso? Fale com o administrador do sistema.</p>
        {/* F14 (07/12/2026): visão de visitante, sem usuário nem senha */}
        <button type="button" class="botao" onClick={entrarComoVisitante}>
          Entrar como visitante
        </button>
      </form>
    </div>
  );
}

/** Primeiro acesso ou após reset: a pessoa precisa criar a própria senha antes de usar o app. */
export function TelaCriarSenha() {
  const sessao = useSessao();
  return (
    <div class="tela-acesso">
      <div class="cartao-acesso formulario">
        <div>
          <h1>Crie a sua senha</h1>
          <p class="dica">
            Olá, {sessao?.usuario.nome}. A senha provisória vale só para este primeiro acesso: escolha agora a senha que você vai usar.
          </p>
        </div>
        <FormSenha provisoria />
        <button type="button" class="botao fantasma" onClick={() => sair()}>
          Cancelar e sair
        </button>
      </div>
    </div>
  );
}

/** Formulário de nova senha (com a provisória não pede a senha atual: o login já a conferiu). */
export function FormSenha({ provisoria = false, aoConcluir }: { provisoria?: boolean; aoConcluir?: () => void }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [repetida, setRepetida] = useState('');
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function aoSalvar(e: Event) {
    e.preventDefault();
    setErro('');
    if (nova.length < 8) return setErro('A senha precisa ter pelo menos 8 caracteres.');
    if (nova !== repetida) return setErro('As duas senhas novas não são iguais.');
    setOcupado(true);
    try {
      await trocarSenha(atual, nova);
      aoConcluir?.();
    } catch (x) {
      setErro(mensagem(x));
    } finally {
      setOcupado(false);
    }
  }

  const tipo = ver ? 'text' : 'password';
  return (
    <form class="formulario" onSubmit={aoSalvar}>
      {!provisoria && (
        <label class="rotulo">
          Senha atual
          <input class="campo" type={tipo} value={atual} onInput={(e) => setAtual(e.currentTarget.value)} autoComplete="current-password" required />
        </label>
      )}
      <label class="rotulo">
        Nova senha
        <input class="campo" type={tipo} value={nova} onInput={(e) => setNova(e.currentTarget.value)} autoComplete="new-password" required />
      </label>
      <label class="rotulo">
        Repita a nova senha
        <input class="campo" type={tipo} value={repetida} onInput={(e) => setRepetida(e.currentTarget.value)} autoComplete="new-password" required />
      </label>
      <label class="linha dica">
        <input type="checkbox" checked={ver} onChange={() => setVer(!ver)} /> Mostrar as senhas
      </label>
      <p class="dica">
        Pelo menos 8 caracteres. Uma frase curta é fácil de lembrar e difícil de adivinhar (ex.: “café com tapioca”). Senhas óbvias, como
        12345678 ou unilab2026, são recusadas.
      </p>
      {erro && <p class="erros" role="alert">{erro}</p>}
      <button type="submit" class="botao primario" disabled={ocupado}>
        {ocupado ? 'Salvando…' : 'Salvar a nova senha'}
      </button>
    </form>
  );
}
