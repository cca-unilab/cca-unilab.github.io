// Bloco "Link do SEI (pesquisa pública)" no painel da demanda (ESPECIFICACAO.md, seção 7).
// Quem cola o link: todas as unidades, por enquanto (28/11/2026). O teste é feito pelo servidor do Google.
import { useEffect, useState } from 'preact/hooks';
import type { RegistroSei } from '../../dominio/tipos';
import { descreverTesteSei, problemaDoLinkSei, seiPadrao } from '../../dominio/sei';
import { podeEditar } from '../../dominio/acesso';
import { useEntidade } from '../../dados/ganchos';
import { useUsuario } from '../sessao';
import { useEstado } from '../estado';
import { salvarLinkSei, testarLinkSei } from '../acoes/sei';

export function BlocoSei({ id, ano }: { id: string; ano: number }) {
  const { avisar } = useEstado();
  const usuario = useUsuario();
  const edita = podeEditar(usuario, 'sei', 'link');
  const registros = useEntidade('sei');
  const salvo = registros.find((r) => r.id === id);
  const registro: RegistroSei = salvo ?? seiPadrao(id, ano);

  const [link, setLink] = useState(registro.link);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState<'' | 'salvando' | 'testando'>('');

  useEffect(() => {
    setLink(registro.link);
    setErro('');
  }, [id, salvo?.atualizado_em]);

  const limpo = link.trim();
  const alterado = limpo !== registro.link;

  async function gravarSePreciso(): Promise<boolean> {
    const problema = problemaDoLinkSei(limpo);
    if (problema) {
      setErro(problema);
      return false;
    }
    setErro('');
    if (alterado) await salvarLinkSei(registro, limpo);
    return true;
  }

  async function salvarLink() {
    setOcupado('salvando');
    try {
      if (await gravarSePreciso()) avisar({ texto: limpo ? 'Link do SEI salvo' : 'Link do SEI apagado' });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado('');
    }
  }

  async function testar() {
    setOcupado('testando');
    try {
      if (!(await gravarSePreciso())) return;
      const r = await testarLinkSei(id);
      avisar({ texto: descreverTesteSei(r) || 'Teste concluído' });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado('');
    }
  }

  const teste = descreverTesteSei(registro);
  const classeTeste = registro.teste_resultado === 'abriu' ? 'teste-sei ok' : 'teste-sei falha';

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
        />
      </label>
      <p class="dica">
        Na pesquisa pública do SEI, passe o captcha, abra o processo e copie o endereço da barra do navegador.
        Documentos restritos não aparecem por esse link.
      </p>
      {teste && !alterado && (
        <p class={classeTeste}>
          <strong>{teste}</strong>
          {registro.teste_processo && <> · processo {registro.teste_processo}</>}
          {registro.teste_detalhe && <><br />{registro.teste_detalhe}</>}
        </p>
      )}
      {erro && <p class="erros">{erro}</p>}
      <div class="linha acoes-sei">
        {registro.link && !alterado && (
          <a class="botao" href={registro.link} target="_blank" rel="noopener noreferrer">
            Abrir no SEI
          </a>
        )}
        {edita && alterado && (
          <button type="button" class="botao" onClick={salvarLink} disabled={!!ocupado}>
            {ocupado === 'salvando' ? 'Salvando…' : 'Salvar link'}
          </button>
        )}
        {edita && limpo && (
          <button type="button" class="botao primario" onClick={testar} disabled={!!ocupado}>
            {ocupado === 'testando' ? 'Testando…' : 'Testar link'}
          </button>
        )}
      </div>
    </fieldset>
  );
}
