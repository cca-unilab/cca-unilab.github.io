// "Dados da DAPC" no painel da Linha de produção: síntese do objeto, valor de pesquisa e suplente. Todos veem; a DAPC e a
// Coordenação alteram (o servidor confere: operação dados_dapc, em backend/linha_nucleo.js).
import { useState } from 'preact/hooks';
import { atua } from '../../dominio/linha';
import type { Ficha } from '../../dominio/tipos';
import { useEntidade } from '../../dados/ganchos';
import { salvarDadosDapc } from '../acoes/linha';
import { useTela } from '../rotas';
import { useUsuario } from '../sessao';
import { textoParaValor } from './PainelDemanda';
import { usePedido } from './usePedido';

const fmtValor = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const paraTexto = (v: number) => (v ? fmtValor.format(v) : '');

export function BlocoDapc({ id, ficha }: { id: string; ficha: Ficha }) {
  const usuario = useUsuario();
  const naTela = useTela() === 'dapc-acompanhamento';
  const sintese = useEntidade('dapc').find((d) => d.id === id)?.sintese ?? '';
  const integrantes = useEntidade('opcoes').find((o) => o.id === 'integrantes')?.valores ?? [];
  const { erro, setErro, ocupado, executar } = usePedido();
  // null = não mexido: vale o que está gravado
  const [novaSintese, setSintese] = useState<string | null>(null);
  const [novoValor, setValor] = useState<string | null>(null);
  const [novoSuplente, setSuplente] = useState<string | null>(null);

  const pode = atua(usuario, ['DAPC']) && !ficha.status.startsWith('6');
  const suplente = novoSuplente ?? ficha.integrante_suplente;
  const nomes = integrantes.filter((i) => i !== ficha.integrante_titular);
  const opcoes = suplente && !nomes.includes(suplente) ? [suplente, ...nomes] : nomes;

  async function salvar() {
    const valor = novoValor === null ? undefined : textoParaValor(novoValor);
    if (valor === null) return setErro('Valor inválido. Use o formato 1.234,56.');
    const dados = {
      ...(novaSintese !== null && novaSintese.trim() !== sintese ? { sintese: novaSintese } : {}),
      ...(valor !== undefined && valor !== ficha.valor_pesquisa ? { valor_pesquisa: valor } : {}),
      ...(novoSuplente !== null && novoSuplente !== ficha.integrante_suplente ? { suplente: novoSuplente } : {}),
    };
    if (Object.keys(dados).length && !(await executar(() => salvarDadosDapc(id, dados), 'Dados da DAPC salvos'))) return;
    setSintese(null);
    setValor(null);
    setSuplente(null);
  }

  const mexeu = novaSintese !== null || novoValor !== null || novoSuplente !== null;
  return (
    <details class="outra-etapa bloco-dapc" open={naTela || !!usuario?.areas.includes('DAPC')}>
      <summary>Dados da DAPC</summary>
      <div class="grade-campos">
        <label class="rotulo inteira">
          Síntese do objeto <small>(nome curto, usado nos relatórios)</small>
          <input class="campo" maxLength={120} disabled={!pode || ocupado} value={novaSintese ?? sintese} onInput={(e) => setSintese(e.currentTarget.value)} />
        </label>
        <label class="rotulo">
          Valor de pesquisa
          <input class="campo" inputMode="decimal" placeholder="0,00" disabled={!pode || ocupado} value={novoValor ?? paraTexto(ficha.valor_pesquisa)} onInput={(e) => setValor(e.currentTarget.value)} />
        </label>
        <label class="rotulo">
          Suplente
          <select class="campo" disabled={!pode || ocupado} value={suplente} onChange={(e) => setSuplente(e.currentTarget.value)}>
            <option value="">—</option>
            {opcoes.map((i) => (
              <option key={i}>{i}</option>
            ))}
          </select>
        </label>
        <div class="rotulo">
          Titular
          <span class="valor-fixo">{ficha.integrante_titular || '—'}</span>
        </div>
        <div class="rotulo">
          Modalidade
          <span class="valor-fixo">{ficha.modalidade || '—'}</span>
        </div>
      </div>
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {pode && mexeu && (
        <div class="linha">
          <button
            type="button"
            class="botao"
            disabled={ocupado}
            onClick={() => {
              setSintese(null);
              setValor(null);
              setSuplente(null);
              setErro('');
            }}
          >
            Cancelar
          </button>
          <button type="button" class="botao primario" disabled={ocupado} onClick={() => void salvar()}>
            {ocupado ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      )}
    </details>
  );
}
