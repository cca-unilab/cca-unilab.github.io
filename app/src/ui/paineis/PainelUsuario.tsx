// Painel lateral de um usuário: cadastro/edição (administrador) e encerrar sessões (administrador e Coordenação).
import { useEffect, useState } from 'preact/hooks';
import { AREAS, gerenciaUsuarios, NIVEIS, rotuloNivel, type Area, type Nivel } from '../../dominio/acesso';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { useEntidade } from '../../dados/ganchos';
import { sincronizar } from '../../sync/motor';
import { encerrarSessoes, resetarSenha, salvarUsuario, useUsuarios, type DadosUsuario } from '../acoes/usuarios';
import { enviarFilaSeHouver } from '../acoes/servidor';
import { situacao } from '../telas/TelaUsuarios';

const VAZIO: DadosUsuario = { nome: '', login: '', nivel: 'servidor', areas: [], ativo: true };
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function PainelUsuario({ id }: { id: string }) {
  const eu = useUsuario();
  const { avisar, perguntar, fecharPainel, abrirPainel } = useEstado();
  const { usuarios } = useUsuarios();
  const existente = usuarios?.find((u) => u.id === id);
  const fichas = useEntidade('fichas');
  const [form, setForm] = useState<DadosUsuario>(VAZIO);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setForm(existente ? { id: existente.id, nome: existente.nome, login: existente.login, nivel: existente.nivel, areas: existente.areas, ativo: existente.ativo } : VAZIO);
    setErro('');
  }, [id, existente?.id]);

  if (id && !existente) return <p class="dica">Usuário não encontrado.</p>;
  const admin = gerenciaUsuarios(eu);
  const ehAdminPrincipal = existente?.nivel === 'administrador';
  const souEu = existente?.id === eu?.id;
  const mudar = (p: Partial<DadosUsuario>) => setForm({ ...form, ...p });
  const alternarArea = (a: Area) => mudar({ areas: form.areas.includes(a) ? form.areas.filter((x) => x !== a) : [...form.areas, a] });

  async function mostrarSenha(nome: string, senha: string) {
    await perguntar(
      `Senha provisória de ${nome}`,
      [{ valor: 'ok', rotulo: 'Anotei', estilo: 'primario' }],
      `${senha}\n\nEntregue pessoalmente. Ela vale por 48 horas, para um único acesso, e não será mostrada de novo. No primeiro acesso a pessoa cria a própria senha.`,
    );
  }

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
    } catch (e) {
      setErro(mensagem(e));
    } finally {
      setOcupado(false);
    }
  }

  const aoSalvar = async (e: Event) => {
    e.preventDefault();
    const novoNome = form.nome.trim().replace(/\s+/g, ' ');
    const antigo = existente?.nome ?? '';
    const mudou = !!antigo && antigo !== novoNome;
    if (mudou) {
      const n = fichas.filter((f) => f.integrante_titular === antigo || f.integrante_suplente === antigo).length;
      const ok = !n || (await perguntar(`Mudar o nome de ${antigo} para ${novoNome}?`, [{ valor: 'sim', rotulo: 'Mudar o nome', estilo: 'primario' }], `O nome muda também em ${n} ${n === 1 ? 'ficha' : 'fichas'} (titular ou suplente) e nas observações dessa pessoa.`));
      if (!ok) return;
    }
    return executar(async () => {
      if (mudou) await enviarFilaSeHouver(); // o que estiver na fila vai antes
      const r = await salvarUsuario(form);
      if (mudou) void sincronizar(); // as fichas com o nome novo chegam em segundo plano (F09)
      if (r.senha_provisoria) {
        abrirPainel({ tipo: 'usuario', id: r.usuario.id });
        await mostrarSenha(r.usuario.nome, r.senha_provisoria);
      } else {
        avisar({ texto: `${r.usuario.nome}: alterações salvas` });
        fecharPainel();
      }
    });
  };

  const aoResetar = async () => {
    const ok = await perguntar(
      `Gerar nova senha provisória para ${existente!.nome}?`,
      [{ valor: 'sim', rotulo: 'Gerar nova senha', estilo: 'primario' }],
      'A senha atual deixa de valer e todos os aparelhos da pessoa são desconectados.',
    );
    if (ok) await executar(async () => mostrarSenha(existente!.nome, await resetarSenha(existente!.id)));
  };

  const aoEncerrar = async () => {
    const ok = await perguntar(
      `Encerrar as sessões de ${existente!.nome}?`,
      [{ valor: 'sim', rotulo: 'Encerrar sessões', estilo: 'perigo' }],
      'Todos os aparelhos em que a pessoa está conectada voltam para a tela de login. A senha continua a mesma.',
    );
    if (ok) await executar(async () => {
      await encerrarSessoes(existente!.id);
      avisar({ texto: `Sessões de ${existente!.nome} encerradas` });
    });
  };

  // Coordenação (ou o próprio admin vendo a si mesmo em parte): só consulta
  if (!admin) {
    const s = existente && situacao(existente);
    return (
      <div class="formulario">
        <ul class="info-lista">
          <li><span>Nome</span><strong>{existente!.nome}</strong></li>
          <li><span>Usuário</span><strong>{existente!.login}</strong></li>
          <li><span>Nível</span><strong>{rotuloNivel(existente!.nivel)}</strong></li>
          <li><span>Áreas</span><strong>{existente!.areas.join(', ') || '—'}</strong></li>
          <li><span>Situação</span><strong>{s?.texto}</strong></li>
        </ul>
        {erro && <p class="erros">{erro}</p>}
        {!ehAdminPrincipal && (
          <button class="botao perigo" disabled={ocupado} onClick={aoEncerrar}>
            Encerrar sessões
          </button>
        )}
      </div>
    );
  }

  return (
    <form class="formulario" onSubmit={aoSalvar}>
      <label class="rotulo">
        Nome
        <input class="campo" value={form.nome} onInput={(e) => mudar({ nome: e.currentTarget.value })} required />
      </label>
      <label class="rotulo">
        Usuário (para entrar)
        <input
          class="campo"
          value={form.login}
          placeholder="início do e-mail institucional (ex.: maria.souza)"
          onInput={(e) => mudar({ login: e.currentTarget.value })}
          autoCapitalize="off"
          autoCorrect="off"
          spellcheck={false}
          required
        />
      </label>
      <label class="rotulo">
        Nível de acesso
        {ehAdminPrincipal ? (
          <span class="valor-fixo">Administrador (conta única)</span>
        ) : (
          <select class="campo" value={form.nivel} onChange={(e) => mudar({ nivel: e.currentTarget.value as Nivel })}>
            {NIVEIS.filter((n) => n.valor !== 'administrador').map((n) => (
              <option key={n.valor} value={n.valor}>
                {n.rotulo}
              </option>
            ))}
          </select>
        )}
      </label>
      <div class="rotulo">
        Áreas
        <div class="chips">
          {AREAS.map((a) => (
            <button key={a} type="button" class="chip" aria-pressed={form.areas.includes(a)} onClick={() => alternarArea(a)}>
              {a}
            </button>
          ))}
        </div>
        <small class="dica">
          Coordenação edita tudo. Nos demais níveis: DAPC registra o valor de pesquisa; DILIC e SAD, o valor homologado; as outras áreas só
          visualizam (por enquanto).
        </small>
      </div>
      {existente && !ehAdminPrincipal && !souEu && (
        <label class="interruptor">
          <span>
            Acesso ativo
            <small> — desativar desconecta e impede novos logins</small>
          </span>
          <input type="checkbox" checked={form.ativo} onChange={(e) => mudar({ ativo: e.currentTarget.checked })} />
        </label>
      )}
      {existente && (
        <ul class="info-lista">
          <li><span>Situação</span><strong>{situacao(existente).texto}</strong></li>
        </ul>
      )}
      {existente && !ehAdminPrincipal && (
        <div class="linha">
          <button type="button" class="botao" disabled={ocupado} onClick={aoResetar}>
            Gerar nova senha provisória
          </button>
          <button type="button" class="botao perigo" disabled={ocupado} onClick={aoEncerrar}>
            Encerrar sessões
          </button>
        </div>
      )}
      {erro && <p class="erros" role="alert">{erro}</p>}
      <div class="acoes-form">
        <button type="button" class="botao" onClick={fecharPainel}>
          Cancelar
        </button>
        <button type="submit" class="botao primario" disabled={ocupado}>
          {ocupado ? 'Salvando…' : existente ? 'Salvar' : 'Cadastrar e gerar senha'}
        </button>
      </div>
    </form>
  );
}
