// Tela Agenda da equipe (F11, ESPECIFICACAO.md, seção 6, "Agenda da equipe"): aniversários e ausências no topo, resumo da
// equipe, ausentes hoje e o calendário (Mês e Semana, inspirado no app Agenda). Coordenação vê todos; Chefe, a sua área.
import { useState } from 'preact/hooks';
import {
  aniversariantesDoDia, ausenciasDoDia, ausentesNoDia, diaDaVolta, nomes, periodoCurto, proximosAniversarios,
  resumoDaEquipe, rotuloTipo, type VisaoAgenda,
} from '../../dominio/agenda';
import { deDataISO, hojeISO, somarDias } from '../../dominio/datas';
import { useAgora } from '../../dados/ganchos';
import { useAgenda } from '../acoes/agenda';
import { useEstado } from '../estado';
import { BotaoNovo } from '../layout/BotaoNovo';
import { IconeBolo, IconeCalendario, IconeFerias } from '../icones';

const fmtDataLonga = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtMesAno = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const fmtDiaSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const fmtDiaMes = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const NOMES_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MAX_ITENS_DIA = 3;

type Visao = 'mes' | 'semana';

const inicioDaSemana = (dia: string) => somarDias(dia, -deDataISO(dia).getDay());
const inicioDoMes = (dia: string) => `${dia.slice(0, 7)}-01`;
function somarMeses(dia: string, n: number): string {
  const d = deDataISO(inicioDoMes(dia));
  d.setMonth(d.getMonth() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** Destaque do topo: aniversariantes de hoje e os próximos da semana. */
export function DestaqueAniversario({ v, hoje }: { v: VisaoAgenda; hoje: string }) {
  const hojeLista = aniversariantesDoDia(v.pessoas, hoje);
  const proximos = proximosAniversarios(v.pessoas, hoje);
  if (!hojeLista.length && !proximos.length) return null;
  const listaProximos = proximos.map((x) => `${x.pessoa.nome}, dia ${deDataISO(x.dia).getDate()}`).join(' · ');
  return (
    <div class={`agenda-destaque${hojeLista.length ? '' : ' discreto'}`} role="status">
      <IconeBolo />
      <div>
        {hojeLista.length ? (
          <>
            <strong>Parabéns! Hoje tem aniversariante no setor!</strong>
            <span>{hojeLista.map((p) => `${p.nome}${p.areas.length ? ` (${p.areas.join(', ')})` : ''}`).join(' · ')}</span>
          </>
        ) : (
          <strong>Aniversários da semana</strong>
        )}
        {proximos.length > 0 && <span class="agenda-proximos">{hojeLista.length ? 'Próximos: ' : ''}{listaProximos}</span>}
      </div>
    </div>
  );
}

function Calendario({ v, hoje }: { v: VisaoAgenda; hoje: string }) {
  const { abrirPainel } = useEstado();
  const [visao, setVisao] = useState<Visao>('mes');
  const [foco, setFoco] = useState(hoje);
  const nome = nomes(v);

  const primeiro = visao === 'mes' ? inicioDaSemana(inicioDoMes(foco)) : inicioDaSemana(foco);
  const qtd = visao === 'mes' ? (somarDias(primeiro, 35).slice(0, 7) === foco.slice(0, 7) ? 42 : 35) : 7;
  const dias = Array.from({ length: qtd }, (_, i) => somarDias(primeiro, i));
  const titulo = visao === 'mes'
    ? fmtMesAno.format(deDataISO(foco)).replace(/^./, (l) => l.toUpperCase())
    : `${fmtDiaMes.format(deDataISO(dias[0]))} a ${fmtDiaMes.format(deDataISO(dias[6]))}`;
  const mostrandoHoje = dias.includes(hoje) && (visao === 'semana' || foco.slice(0, 7) === hoje.slice(0, 7));
  const navegar = (n: 1 | -1) => setFoco(visao === 'mes' ? somarMeses(foco, n) : somarDias(foco, 7 * n));

  function itensDo(dia: string) {
    const aniversarios = aniversariantesDoDia(v.pessoas, dia).map((p) => (
      <span key={`an-${p.id}`} class="agenda-item tipo-aniversario" title={`Aniversário de ${p.nome}`}>
        <IconeBolo /> {p.nome}
      </span>
    ));
    const ausencias = ausenciasDoDia(v, dia).map((a) => (
      <button
        key={a.id}
        type="button"
        class={`agenda-item tipo-${a.tipo}`}
        title={`${rotuloTipo(a.tipo)}: ${nome.get(a.pessoa) ?? ''} (${periodoCurto(a)})${a.observacao ? ` — ${a.observacao}` : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          abrirPainel({ tipo: 'ausencia', id: a.id });
        }}
      >
        {nome.get(a.pessoa) ?? '?'}
      </button>
    ));
    return [...aniversarios, ...ausencias];
  }

  return (
    <section class="agenda-calendario">
      <div class="agenda-barra">
        <h2>{titulo}</h2>
        <div class="agenda-navegacao">
          <button type="button" class="botao-icone" aria-label="Anterior" onClick={() => navegar(-1)}>‹</button>
          <button type="button" class="botao" disabled={mostrandoHoje} onClick={() => setFoco(hoje)}>Hoje</button>
          <button type="button" class="botao-icone" aria-label="Seguinte" onClick={() => navegar(1)}>›</button>
        </div>
        <div class="segmentado pequeno" role="radiogroup" aria-label="Visão">
          <button type="button" role="radio" aria-checked={visao === 'semana'} onClick={() => setVisao('semana')}>Semana</button>
          <button type="button" role="radio" aria-checked={visao === 'mes'} onClick={() => setVisao('mes')}>Mês</button>
        </div>
      </div>

      {visao === 'mes' ? (
        <div class="agenda-mes">
          {NOMES_DIAS.map((d) => <span key={d} class="agenda-mes-cabecalho">{d}</span>)}
          {dias.map((dia) => {
            const itens = itensDo(dia);
            const limite = itens.length > MAX_ITENS_DIA ? MAX_ITENS_DIA - 1 : MAX_ITENS_DIA;
            return (
              <div
                key={dia}
                class={`agenda-dia${dia.slice(0, 7) !== foco.slice(0, 7) ? ' fora' : ''}${dia === hoje ? ' hoje' : ''}`}
                onClick={() => abrirPainel({ tipo: 'ausencia', id: '', dia })}
                title="Registrar a partir deste dia"
              >
                <span class="agenda-numero">{deDataISO(dia).getDate()}</span>
                {itens.slice(0, limite)}
                {itens.length > limite && (
                  <button type="button" class="agenda-mais" onClick={(e) => { e.stopPropagation(); setFoco(dia); setVisao('semana'); }}>
                    +{itens.length - limite} mais
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div class="agenda-semana">
          {dias.map((dia) => {
            const itens = itensDo(dia);
            return (
              <div key={dia} class={`agenda-semana-dia${dia === hoje ? ' hoje' : ''}`}>
                <button type="button" class="agenda-semana-titulo" onClick={() => abrirPainel({ tipo: 'ausencia', id: '', dia })} title="Registrar a partir deste dia">
                  <span>{fmtDiaSemana.format(deDataISO(dia)).replace('.', '')}</span>
                  <strong>{deDataISO(dia).getDate()}</strong>
                </button>
                <div class="agenda-semana-itens">{itens.length ? itens : <span class="dica">—</span>}</div>
              </div>
            );
          })}
        </div>
      )}
      <div class="agenda-legenda">
        <span class="agenda-item tipo-ferias">Férias</span>
        <span class="agenda-item tipo-recesso">Recesso</span>
        <span class="agenda-item tipo-ausencia">Ausência</span>
        <span class="agenda-item tipo-aniversario"><IconeBolo /> Aniversário</span>
      </div>
    </section>
  );
}

export function TelaAgenda() {
  const { abrirPainel } = useEstado();
  const { visao: v, erro } = useAgenda();
  const hoje = hojeISO(useAgora());

  return (
    <>
      <header class="cabecalho">
        <h1>Agenda da equipe</h1>
        <span class="sub">{fmtDataLonga.format(deDataISO(hoje))}</span>
      </header>
      <div class="conteudo agenda">
        {!v ? (
          <p class="dica">{erro ? `Não foi possível abrir a agenda: ${erro}` : 'Carregando a agenda…'}</p>
        ) : (
          <>
            <DestaqueAniversario v={v} hoje={hoje} />
            <Resumo v={v} hoje={hoje} />
            <Calendario v={v} hoje={hoje} />
            {erro && <p class="erros" role="alert">{erro}</p>}
          </>
        )}
      </div>
      <BotaoNovo opcoes={[{ rotulo: 'Registrar férias, recesso ou ausência', Icone: IconeCalendario, acao: () => abrirPainel({ tipo: 'ausencia', id: '' }) }]} />
    </>
  );
}

function Resumo({ v, hoje }: { v: VisaoAgenda; hoje: string }) {
  const { abrirPainel } = useEstado();
  const r = resumoDaEquipe(v, hoje);
  const ausentes = ausentesNoDia(v, hoje);
  const semData = v.pessoas.filter((p) => !p.aniversario).length;
  return (
    <>
      <p class="agenda-resumo-frase">
        <strong>{r.membros}</strong> {r.membros === 1 ? 'membro da equipe cadastrado' : 'membros da equipe cadastrados'}, <strong>{r.emAtividade}</strong> em atividade
      </p>
      <div class="agenda-numeros">
        <div><span>Membros da equipe</span><strong>{r.membros}</strong></div>
        <div><span>Em atividade hoje</span><strong>{r.emAtividade}</strong></div>
        <div class={r.ausentes ? 'com-ausentes' : ''}><span>Ausentes hoje</span><strong>{r.ausentes}</strong></div>
      </div>
      <section class="agenda-ausentes">
        <h2><IconeFerias /> Ausentes hoje</h2>
        {ausentes.length === 0 ? (
          <p class="dica">Ninguém ausente hoje: toda a equipe em atividade.</p>
        ) : (
          <ul>
            {ausentes.map(({ pessoa, ausencia }) => (
              <li key={pessoa.id}>
                <button type="button" onClick={() => abrirPainel({ tipo: 'ausencia', id: ausencia.id })}>
                  <span class={`agenda-item tipo-${ausencia.tipo}`}>{rotuloTipo(ausencia.tipo)}</span>
                  <span class="agenda-ausente-nome">
                    {pessoa.nome}
                    {pessoa.areas.length > 0 && <small> ({pessoa.areas.join(', ')})</small>}
                    {ausencia.observacao && <small> — {ausencia.observacao}</small>}
                  </span>
                  <span class="agenda-ausente-volta">
                    {ausencia.inicio === ausencia.fim ? 'só hoje' : `até ${periodoCurto({ inicio: ausencia.fim, fim: ausencia.fim })}`} · volta {periodoCurto({ inicio: diaDaVolta(ausencia.fim), fim: diaDaVolta(ausencia.fim) })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {v.coordena && semData > 0 && (
        <p class="dica agenda-sem-data">
          {semData} {semData === 1 ? 'pessoa ainda está' : 'pessoas ainda estão'} sem data de nascimento no cadastro (Administração › Usuários).
        </p>
      )}
    </>
  );
}
