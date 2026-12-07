// Painel lateral de uma pessoa: cadastro/edição (só o administrador) e encerrar sessões (administrador e Coordenação).
// F10 (03/12/2026): pessoas com ou sem acesso ao sistema; CPF só para o administrador; SIAPE visível a quem vê a tela.
import { useEffect, useState } from 'preact/hooks';
import { AREAS, gerenciaUsuarios, NIVEIS, rotuloNivel, type Area, type Nivel, type Usuario } from '../../dominio/acesso';
import { formatarCpf } from '../../dominio/cadastros';
import { copiarTexto } from '../copiar';
import { useEstado } from '../estado';
import { useUsuario } from '../sessao';
import { useEntidade } from '../../dados/ganchos';
import { sincronizar } from '../../sync/motor';
import { encerrarSessoes, resetarSenha, salvarUsuario, useUsuarios, type DadosUsuario } from '../acoes/usuarios';
import { enviarFilaSeHouver } from '../acoes/servidor';
import { situacao } from '../telas/TelaUsuarios';

const VAZIO: DadosUsuario = {
  nome: '', login: '', nivel: 'servidor', areas: [], ativo: true, sem_acesso: false, nome_completo: '', email: '', unidade: '', siape: '', integrante: '', cpf: '', nascimento: '',
};

const INTEGRANTE: { valor: DadosUsuario['integrante']; rotulo: string }[] = [
  { valor: '', rotulo: 'Pela área' },
  { valor: 'SIM', rotulo: 'Sim' },
  { valor: 'NAO', rotulo: 'Não' },
];

const DIAS = Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0'));
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** Aniversário 'MM-DD' a partir do dia e do mês escolhidos. Enquanto falta um dos dois, guarda o que tem ('-DD' ou 'MM-'). */
function juntarAniversario(dia: string, mes: string): string {
  return dia || mes ? `${mes}-${dia}` : '';
}

/** 'MM-DD' (ou incompleto, 'MM-' ou '-DD') → mês e dia. */
function partesAniversario(md = ''): { mes: string; dia: string } {
  const [mes = '', dia = ''] = md.split('-');
  return { mes, dia };
}

function doUsuario(u: Usuario): DadosUsuario {
  return {
    id: u.id, nome: u.nome, login: u.login, nivel: u.nivel, areas: u.areas, ativo: u.ativo, sem_acesso: !!u.sem_acesso,
    nome_completo: u.nome_completo ?? '', email: u.email ?? '', unidade: u.unidade ?? '', siape: u.siape ?? '', integrante: u.integrante ?? '',
    // Sem o CPF na resposta, o campo não vai no pedido e o servidor mantém o número
    cpf: u.cpf === undefined ? undefined : formatarCpf(u.cpf),
    // Idem para o aniversário, 'MM-DD' (só o Administrador vê)
    nascimento: u.nascimento,
  };
}
const mensagem = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function PainelUsuario({ id }: { id: string }) {
  const eu = useUsuario();
  const { avisar, perguntar, fecharPainel, abrirPainel } = useEstado();
  const { usuarios } = useUsuarios();
  const existente = usuarios?.find((u) => u.id === id);
  const fichas = useEntidade('fichas');
  const equipes = useEntidade('equipes');
  const unidades = useEntidade('opcoes').find((o) => o.id === 'unidades')?.valores ?? [];
  const [form, setForm] = useState<DadosUsuario>(VAZIO);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setForm(existente ? doUsuario(existente) : VAZIO);
    setErro('');
  }, [id, existente?.id]);

  if (id && !existente) return <p class="dica">Pessoa não encontrada.</p>;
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
      const e = new Set(equipes.filter((x) => x.pessoa === antigo && x.situacao === 'ativo').map((x) => x.contratacao)).size;
      const onde = [n && `${n} ${n === 1 ? 'ficha' : 'fichas'} (titular ou suplente)`, e && `${e} ${e === 1 ? 'equipe' : 'equipes'} de planejamento`].filter(Boolean).join(', em ');
      const ok = !onde || (await perguntar(`Mudar o nome de ${antigo} para ${novoNome}?`, [{ valor: 'sim', rotulo: 'Mudar o nome', estilo: 'primario' }], `O nome muda também em ${onde} e nas observações dessa pessoa.`));
      if (!ok) return;
    }
    return executar(async () => {
      if (mudou) await enviarFilaSeHouver(); // o que estiver na fila vai antes
      const r = await salvarUsuario(form);
      if (mudou) void sincronizar(); // as fichas com o nome novo chegam em segundo plano (F09)
      if (r.senha_provisoria) {
        // Pessoa nova com acesso, ou quem passou a ter acesso agora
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
          <li><span>Vocativo</span><strong>{existente!.nome}</strong></li>
          <li><span>Nome completo</span><strong>{existente!.nome_completo || '—'}</strong></li>
          <li><span>E-mail</span><strong>{existente!.email || '—'}</strong></li>
          <li><span>Unidade</span><strong>{existente!.unidade || '—'}</strong></li>
          <li><span>Áreas</span><strong>{existente!.areas.join(', ') || '—'}</strong></li>
          <li><span>SIAPE</span><strong>{existente!.siape || '—'}</strong></li>
          {!existente!.sem_acesso && <li><span>Usuário</span><strong>{existente!.login}</strong></li>}
          {!existente!.sem_acesso && <li><span>Nível</span><strong>{rotuloNivel(existente!.nivel)}</strong></li>}
          <li><span>Situação</span><strong>{s?.texto}</strong></li>
        </ul>
        {erro && <p class="erros">{erro}</p>}
        {!ehAdminPrincipal && !existente!.sem_acesso && (
          <button class="botao perigo" disabled={ocupado} onClick={aoEncerrar}>
            Encerrar sessões
          </button>
        )}
      </div>
    );
  }

  return (
    <form class="formulario" onSubmit={aoSalvar}>
      {!ehAdminPrincipal && !souEu && (
        <label class="interruptor">
          <span>
            Tem acesso ao sistema
            <small> — sem acesso: só cadastro (ex.: integrante de outra unidade), sem usuário nem senha</small>
          </span>
          <input type="checkbox" checked={!form.sem_acesso} onChange={(e) => mudar({ sem_acesso: !e.currentTarget.checked })} />
        </label>
      )}
      <label class="rotulo">
        Vocativo
        <input class="campo" value={form.nome} onInput={(e) => mudar({ nome: e.currentTarget.value })} required />
        <small>O nome usado nas telas e nas listas de integrantes (ex.: Maria Souza).</small>
      </label>
      <label class="rotulo">
        Nome completo
        <input class="campo" value={form.nome_completo} onInput={(e) => mudar({ nome_completo: e.currentTarget.value })} />
      </label>
      <label class="rotulo">
        E-mail
        <input class="campo" type="email" value={form.email} autoCapitalize="off" spellcheck={false} onInput={(e) => mudar({ email: e.currentTarget.value })} />
      </label>
      <label class="rotulo">
        Unidade
        <select class="campo" value={form.unidade} onChange={(e) => mudar({ unidade: e.currentTarget.value })}>
          <option value="">—</option>
          {form.unidade && !unidades.includes(form.unidade) && <option>{form.unidade}</option>}
          {unidades.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
      </label>
      <label class="rotulo">
        SIAPE
        <input class="campo" inputMode="numeric" maxLength={10} autoComplete="off" value={form.siape} onInput={(e) => mudar({ siape: e.currentTarget.value })} />
      </label>
      {form.cpf !== undefined && (
        <label class="rotulo">
          CPF
          <input class="campo" inputMode="numeric" maxLength={14} autoComplete="off" placeholder="000.000.000-00" value={form.cpf} onInput={(e) => mudar({ cpf: e.currentTarget.value })} />
          <small>Usado para criar ETP, mapa de riscos e TR no Compras.gov. Só o Administrador vê.</small>
        </label>
      )}
      {existente?.cpf && (
        <button type="button" class="botao" onClick={() => void copiarTexto(existente.cpf!).then((ok) => avisar({ texto: ok ? 'CPF copiado' : 'Não consegui copiar. Selecione o número e copie.' }))}>
          Copiar CPF
        </button>
      )}
      {form.nascimento !== undefined && (
        <div class="rotulo">
          Aniversário <small>(opcional)</small>
          <div class="linha">
            <select class="campo" aria-label="Dia do aniversário" value={partesAniversario(form.nascimento).dia} onChange={(e) => mudar({ nascimento: juntarAniversario(e.currentTarget.value, partesAniversario(form.nascimento).mes) })}>
              <option value="">Dia</option>
              {DIAS.map((d) => (
                <option key={d} value={d}>
                  {Number(d)}
                </option>
              ))}
            </select>
            <select class="campo" aria-label="Mês do aniversário" value={partesAniversario(form.nascimento).mes} onChange={(e) => mudar({ nascimento: juntarAniversario(partesAniversario(form.nascimento).dia, e.currentTarget.value) })}>
              <option value="">Mês</option>
              {MESES.map((m, i) => (
                <option key={m} value={String(i + 1).padStart(2, '0')}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <small>Só dia e mês, para os aniversários da Agenda da equipe. Só o Administrador vê.</small>
        </div>
      )}
      <div class="rotulo">
        Pode ser integrante administrativo (titular ou suplente)
        <div class="segmentado" role="radiogroup" aria-label="Pode ser integrante administrativo">
          {INTEGRANTE.map((o) => (
            <button key={o.valor} type="button" role="radio" aria-checked={form.integrante === o.valor} onClick={() => mudar({ integrante: o.valor })}>
              {o.rotulo}
            </button>
          ))}
        </div>
        <small>Pela área: quem é da CCA ou da DAPC pode.</small>
      </div>
      {!form.sem_acesso && (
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
      )}
      {!form.sem_acesso && (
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
      )}
      <div class="rotulo">
        Áreas da CCA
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
            Cadastro ativo
            <small> — desativar desconecta, impede novos logins e tira a pessoa das listas</small>
          </span>
          <input type="checkbox" checked={form.ativo} onChange={(e) => mudar({ ativo: e.currentTarget.checked })} />
        </label>
      )}
      {existente && (
        <ul class="info-lista">
          <li><span>Situação</span><strong>{situacao(existente).texto}</strong></li>
        </ul>
      )}
      {existente && !ehAdminPrincipal && !existente.sem_acesso && (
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
          {ocupado ? 'Salvando…' : existente ? 'Salvar' : form.sem_acesso ? 'Cadastrar' : 'Cadastrar e gerar senha'}
        </button>
      </div>
    </form>
  );
}
