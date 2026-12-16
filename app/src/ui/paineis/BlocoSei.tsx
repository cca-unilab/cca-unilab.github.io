// Bloco "Link do SEI (pesquisa pública)" no painel da demanda (ESPECIFICACAO.md, seção 7).
// Quem cola o link: todas as unidades, por enquanto (28/11/2026). Sem "Testar link" (02/12/2026): quem quiser
// conferir toca em "Abrir no SEI".
// 16/12/2026: salvar o link já confere o SEI (o servidor lê os documentos e, para a Coordenação, coloca a demanda na
// etapa certa da Linha de produção, com a data de abertura do processo). "Conferir no SEI" também fica aqui.
import { useEffect, useState } from 'preact/hooks';
import type { NumeroEtapa, RegistroSei } from '../../dominio/tipos';
import { problemaDoLinkSei, seiPadrao } from '../../dominio/sei';
import { podeEditar } from '../../dominio/acesso';
import { ETAPAS } from '../../dominio/linha';
import { useEntidade } from '../../dados/ganchos';
import { useUsuario } from '../sessao';
import { useEstado } from '../estado';
import { conferirSei, salvarLinkSei } from '../acoes/sei';
import { textoAvanco } from './BlocoConferirSei';

/** antes: grava o que a ficha tiver de novo (o número do processo precisa estar no servidor antes da leitura). '' = tudo certo. */
export function BlocoSei({ id, ano, antes }: { id: string; ano: number; antes?: () => Promise<string> }) {
  const { avisar } = useEstado();
  const usuario = useUsuario();
  const edita = podeEditar(usuario, 'sei', 'link');
  const registros = useEntidade('sei');
  const salvo = registros.find((r) => r.id === id);
  const registro: RegistroSei = salvo ?? seiPadrao(id, ano);
  const lido = useEntidade('sei_leituras').some((l) => l.id === id);

  const [link, setLink] = useState(registro.link);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'salvando' | 'lendo'>('');

  useEffect(() => {
    setLink(registro.link);
    setErro('');
  }, [id, salvo?.atualizado_em]);

  const limpo = link.trim();
  const alterado = limpo !== registro.link;

  /** Lê o SEI e avisa o que mudou. */
  async function lerSei(depoisDeSalvar: boolean) {
    setOcupado('lendo');
    try {
      const problema = antes ? await antes() : '';
      if (problema) throw new Error(problema);
      const { preenchidos: n, registrada, automaticas } = await conferirSei(id);
      const itens = n ? `${n} ${n === 1 ? 'item preenchido' : 'itens preenchidos'}` : 'nenhum item novo';
      const avanco = automaticas.length ? `. ${textoAvanco(automaticas)}` : '';
      const inicio = depoisDeSalvar ? 'Link salvo. ' : '';
      avisar({ texto: inicio + (registrada ? `Na Linha de produção: ${ETAPAS[registrada as NumeroEtapa].rotulo}, ${itens}` : `SEI conferido: ${itens}`) + avanco });
    } catch (e) {
      const motivo = e instanceof Error ? e.message : String(e);
      setErro(depoisDeSalvar ? `O link foi salvo, mas não consegui ler o SEI: ${motivo}` : motivo);
    } finally {
      setOcupado('');
    }
  }

  async function salvarLink() {
    const problema = problemaDoLinkSei(limpo);
    if (problema) return setErro(problema);
    setErro('');
    setOcupado('salvando');
    try {
      await salvarLinkSei(registro, limpo);
    } catch (e) {
      setOcupado('');
      return setErro(e instanceof Error ? e.message : String(e));
    }
    if (limpo) return lerSei(true);
    setOcupado('');
    avisar({ texto: limpo ? 'Link do SEI salvo' : 'Link do SEI apagado' });
  }

  return (
    <fieldset class="formulario bloco-sei">
      <legend>Link do SEI (pesquisa pública)</legend>
      <label class="rotulo inteira">
        Endereço da página do processo
        <input
          class="campo"
          type="url"
          inputMode="url"
          value={link}
          disabled={!edita || !!ocupado}
          placeholder="https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?…"
          onInput={(e) => setLink(e.currentTarget.value)}
          // Dentro da ficha: Enter salva o link, não a ficha inteira
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            if (edita && alterado && !ocupado) void salvarLink();
          }}
        />
        {edita && <small>Ao salvar, o sistema lê os documentos do processo e coloca a demanda na etapa certa da Linha de produção.</small>}
      </label>
      {erro && <p class="erros">{erro}</p>}
      <div class="linha acoes-sei">
        {registro.link && !alterado && (
          <a class="botao" href={registro.link} target="_blank" rel="noopener noreferrer">
            Abrir no SEI
          </a>
        )}
        {edita && registro.link && !alterado && (
          <button type="button" class="botao" onClick={() => void lerSei(false)} disabled={!!ocupado}>
            {ocupado === 'lendo' ? 'Lendo o SEI…' : lido ? 'Conferir de novo no SEI' : 'Conferir no SEI'}
          </button>
        )}
        {edita && alterado && (
          <button type="button" class="botao primario" onClick={() => void salvarLink()} disabled={!!ocupado}>
            {ocupado === 'salvando' ? 'Salvando…' : ocupado === 'lendo' ? 'Lendo o SEI…' : 'Salvar link'}
          </button>
        )}
      </div>
    </fieldset>
  );
}
