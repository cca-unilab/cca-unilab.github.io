// Histórico e observações da Linha de produção: todos veem; qualquer área inclui observações e altera as suas; a Coordenação,
// tudo (a versão anterior fica guardada).
import { useState } from 'preact/hooks';
import type { Caminho, EdicaoLinha, HistoricoLinha as Registro, LinhaProducao } from '../../dominio/tipos';
import { editaTudo } from '../../dominio/acesso';
import { dataBR } from '../../dominio/contratacoes';
import { hojeISO } from '../../dominio/datas';
import { dataDoFato, descreverHistoricoLinha, MIN_MOTIVO, ordenarHistorico } from '../../dominio/linha';
import { useAgora, useEntidade } from '../../dados/ganchos';
import { useUsuario } from '../sessao';
import { anotarHistorico, editarHistorico, retirarHistorico } from '../acoes/linha';
import { usePedido } from './usePedido';

const fmtQuando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

type Aberto = { acao: 'editar' | 'retirar' | 'versoes'; id: string } | null;

/** Registros à vista antes de "Ver todas/todos": só o mais recente (02/12/2026), nas observações e no histórico. */
const PRIMEIRAS = 1;

export function HistoricoLinha({ id, linhas, so }: { id: string; linhas: LinhaProducao[]; so?: 'observacoes' }) {
  const usuario = useUsuario();
  const coord = editaTudo(usuario);
  const observa = coord || !!usuario?.areas.length;
  const hoje = hojeISO(useAgora());
  const registros = useEntidade('linha_historico').filter((h) => h.contratacao === id && (!so || h.tipo === 'anotacao'));
  const altera = (h: Registro) => coord || (h.tipo === 'anotacao' && !!usuario && h.usuario === usuario.nome);
  const edicoes = useEntidade('linha_edicoes').filter((e) => e.contratacao === id);
  const { erro, setErro, ocupado, executar } = usePedido();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [dia, setDia] = useState('');
  const [texto, setTexto] = useState('');
  // Nova observação: o campo fica sempre à vista, para não ser esquecido
  const [novoDia, setNovoDia] = useState(hoje);
  const [novoTexto, setNovoTexto] = useState('');
  const [todas, setTodas] = useState(false);

  const doRegistro = (h: Registro) => edicoes.filter((e) => e.historico === h.id).sort((a, b) => b.data.localeCompare(a.data));
  const retirado = (h: Registro) => doRegistro(h).find((e) => e.acao === 'retirada');
  const visiveis = ordenarHistorico(registros).filter((h) => coord || !retirado(h));
  const mostrados = todas ? visiveis : visiveis.slice(0, PRIMEIRAS);

  const abrir = (a: Aberto, diaInicial = '', textoInicial = '') => {
    setAberto(a);
    setDia(diaInicial);
    setTexto(textoInicial);
    setErro('');
  };
  /** O formulário fecha na hora; o servidor confirma em seguida (F09). Se recusar, o motivo aparece na tela. */
  const enviar = async (pedido: () => Promise<unknown>, aviso: string) => {
    abrir(null);
    await executar(pedido, aviso);
  };
  const botoes = (rotulo: string, pronto: boolean, aoConfirmar: () => unknown) => (
    <div class="linha">
      <button type="button" class="botao" disabled={ocupado} onClick={() => abrir(null)}>
        Cancelar
      </button>
      <button type="button" class="botao primario" disabled={ocupado || !pronto} onClick={() => void aoConfirmar()}>
        {ocupado ? 'Salvando…' : rotulo}
      </button>
    </div>
  );
  const campoDia = (
    <label class="rotulo">
      Data
      <input class="campo" type="date" value={dia} max={hoje} disabled={ocupado} onInput={(e) => setDia(e.currentTarget.value)} />
    </label>
  );
  const campoTexto = (rotulo: string) => (
    <label class="rotulo">
      {rotulo}
      <textarea class="campo" rows={3} maxLength={500} value={texto} disabled={ocupado} onInput={(e) => setTexto(e.currentTarget.value)} />
      <small>Visível a toda a CCA. Não escreva dados pessoais.</small>
    </label>
  );

  function formulario(h: Registro) {
    if (!aberto || aberto.id !== h.id) return null;
    return (
      <div class="form-prazo">
        {aberto.acao === 'editar' && (
          <>
            {campoDia}
            {campoTexto(h.tipo === 'anotacao' ? 'Observação' : 'Motivo ou observação')}
            <p class="dica">A versão anterior fica guardada. A etapa não muda.</p>
            {botoes('Salvar', !!dia || !h.dia, () => enviar(() => editarHistorico(h.id, dia, texto), 'Registro alterado'))}
          </>
        )}
        {aberto.acao === 'retirar' && (
          <>
            {campoTexto('Por que retirar (obrigatório)')}
            <p class="dica">O registro sai da lista, mas continua guardado. A etapa e os itens não mudam.</p>
            {botoes('Retirar', texto.trim().length >= MIN_MOTIVO, () => enviar(() => retirarHistorico(h.id, texto), 'Registro retirado'))}
          </>
        )}
        {aberto.acao === 'versoes' && (
          <>
            {doRegistro(h).map((e) => (
              <Versao key={e.id} e={e} />
            ))}
            <button type="button" class="botao" onClick={() => abrir(null)}>
              Fechar
            </button>
          </>
        )}
        {erro && <p class="erros" role="alert">{erro}</p>}
      </div>
    );
  }

  return (
    <fieldset>
      <legend>{so ? 'Observações' : 'Histórico'}</legend>
      {erro && !aberto && !(so && observa) && <p class="erros" role="alert">{erro}</p>}
      {so && observa && (
        <div class="nova-observacao">
          <textarea
            class="campo"
            rows={2}
            maxLength={500}
            aria-label="Nova observação"
            placeholder="Andamento ou dificuldade encontrada"
            value={novoTexto}
            onInput={(e) => setNovoTexto(e.currentTarget.value)}
          />
          <div class="linha">
            <input class="campo" type="date" aria-label="Data da observação" value={novoDia} max={hoje} onInput={(e) => setNovoDia(e.currentTarget.value)} />
            <button
              type="button"
              class="botao primario"
              disabled={ocupado || !novoDia || novoTexto.trim().length < 3}
              onClick={() => {
                // F09: a observação aparece na lista na hora e o campo fica livre; se o servidor recusar, o texto volta
                const [texto, dia] = [novoTexto, novoDia];
                setNovoTexto('');
                setNovoDia(hoje);
                void executar(() => anotarHistorico(id, dia, texto), 'Observação incluída').then((ok) => {
                  if (ok) return;
                  setNovoTexto(texto);
                  setNovoDia(dia);
                });
              }}
            >
              {ocupado ? 'Gravando…' : 'Incluir'}
            </button>
          </div>
          <small>Visível a toda a CCA. Não escreva dados pessoais.</small>
          {erro && !aberto && <p class="erros" role="alert">{erro}</p>}
        </div>
      )}
      {visiveis.length === 0 && <p class="dica">{so ? 'Nenhuma observação ainda.' : 'Nada registrado ainda.'}</p>}
      <ul class="historico-prazos historico-linha">
        {mostrados.map((h) => {
          const fora = retirado(h);
          const editado = doRegistro(h).length > 0;
          const caminho: Caminho = linhas.find((l) => l.linha === h.linha)?.caminho ?? 'licitacao';
          return (
            <li key={h.id} class={h.tipo === 'volta' || h.tipo === 'pulo' ? 'destaque' : ''} data-retirado={!!fora}>
              <span>
                <strong class="dia">{dataBR(dataDoFato(h))}</strong> {so ? h.usuario : descreverHistoricoLinha(h, caminho)}
              </span>
              {h.motivo && (so ? <span class="texto-observacao">{h.motivo}</span> : <em>{h.motivo}</em>)}
              <small>
                registrado em {fmtQuando.format(new Date(h.data))}
                {!so && ` · ${h.usuario}`}
                {fora && ` · retirado por ${fora.usuario}`}
              </small>
              {(editado || (altera(h) && !fora)) && aberto?.id !== h.id && (
                <span class="acoes-historico">
                  {altera(h) && !fora && (
                    <>
                      <button type="button" class="link-inline" disabled={ocupado} onClick={() => abrir({ acao: 'editar', id: h.id }, h.dia, h.motivo)}>
                        Editar
                      </button>
                      <button type="button" class="link-inline" disabled={ocupado} onClick={() => abrir({ acao: 'retirar', id: h.id })}>
                        Retirar
                      </button>
                    </>
                  )}
                  {editado && (
                    <button type="button" class="link-inline" onClick={() => abrir({ acao: 'versoes', id: h.id })}>
                      {fora ? 'Ver por quê' : 'Editado: ver versões'}
                    </button>
                  )}
                </span>
              )}
              {formulario(h)}
            </li>
          );
        })}
      </ul>
      {visiveis.length > PRIMEIRAS && (
        <button type="button" class="link-inline" aria-expanded={todas} onClick={() => setTodas(!todas)}>
          {todas ? 'Recolher' : `${so ? 'Ver todas' : 'Ver todos'} (${visiveis.length})`}
        </button>
      )}
    </fieldset>
  );
}

function Versao({ e }: { e: EdicaoLinha }) {
  return (
    <p class="dica">
      {fmtQuando.format(new Date(e.data))} · {e.usuario}:{' '}
      {e.acao === 'retirada' ? (
        <>retirado — “{e.justificativa}”</>
      ) : (
        <>
          antes era {e.dia_antes ? dataBR(e.dia_antes) : 'sem data'}
          {e.motivo_antes && ` — “${e.motivo_antes}”`}
        </>
      )}
    </p>
  );
}
