// "Conferir no SEI" no painel da Linha de produção: lê a lista de documentos do processo e mostra a etapa sugerida.
// A etapa é só sugerida; os itens sem dúvida o servidor preenche, e os demais se confirmam na lista (PainelLinha.tsx).
import { useState } from 'preact/hooks';
import type { DocumentoSei, LeituraSei, LinhaProducao, NumeroEtapa } from '../../dominio/tipos';
import { podeEditar } from '../../dominio/acesso';
import { dataBR } from '../../dominio/contratacoes';
import { ETAPAS } from '../../dominio/linha';
import { aberturaDoProcesso, caminhoDaLeitura, etapaSugerida, linkDocumentoSei, nomeDocumento } from '../../dominio/pistas';
import { useUsuario } from '../sessao';
import { useEstado } from '../estado';
import { conferirSei } from '../acoes/sei';

const fmtQuando = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** "Planejamento concluído: o processo foi para Preparação." (uma ou mais conclusões automáticas em sequência). */
export function textoAvanco(automaticas: { de: number; para: number }[]): string {
  if (!automaticas.length) return '';
  const nome = (n: number) => ETAPAS[n as NumeroEtapa]?.rotulo ?? '';
  const fim = automaticas[automaticas.length - 1].para;
  const concluidas = automaticas.map((a) => nome(a.de)).join(', ');
  const destino = fim === 9 ? 'a demanda ficou concluída' : `o processo foi para ${nome(fim)}`;
  return `${concluidas}: ${automaticas.length === 1 ? 'concluída' : 'concluídas'} sozinha${automaticas.length === 1 ? '' : 's'}; ${destino}.`;
}

/** Documento do SEI com número, data, unidade e link para conferência (abre em outra aba). */
export function LinkDocumento({ d }: { d: DocumentoSei }) {
  const href = linkDocumentoSei(d);
  const detalhe = [`SEI nº ${d.numero}`, d.inclusao ? `incluído em ${dataBR(d.inclusao)}` : d.data && dataBR(d.data), d.unidade].filter(Boolean).join(' · ');
  const rotulo = nomeDocumento(d);
  if (!href) return <span class="link-documento">{rotulo}<small>{detalhe}{d.numero && ' · sem acesso público'}</small></span>;
  return (
    <a class="link-documento" href={href} target="_blank" rel="noopener noreferrer">
      {rotulo} ↗<small>{detalhe}</small>
    </a>
  );
}

export function BlocoConferirSei({ id, link, leitura, linha }: { id: string; link: string; leitura: LeituraSei | undefined; linha: LinhaProducao | undefined }) {
  const { avisar, abrirPainel } = useEstado();
  const pode = podeEditar(useUsuario(), 'sei', 'link');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');

  async function conferir() {
    setOcupado(true);
    setErro('');
    try {
      const { preenchidos: n, registrada, automaticas } = await conferirSei(id);
      const itens = n ? `${n} ${n === 1 ? 'item preenchido' : 'itens preenchidos'}` : 'nenhum item novo';
      const avanco = automaticas.length ? `. ${textoAvanco(automaticas)}` : '';
      avisar({ texto: (registrada ? `Registrada em ${ETAPAS[registrada as NumeroEtapa].rotulo}: ${itens}` : `SEI conferido: ${itens}`) + avanco });
    } catch (e) {
      setErro(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  if (!link) {
    return (
      <div class="bloco-conferir">
        <p>Para o sistema sugerir a etapa, cole o link do SEI na ficha.</p>
        <button type="button" class="botao" onClick={() => abrirPainel({ tipo: 'demanda', id })}>
          Abrir a ficha
        </button>
      </div>
    );
  }

  const sugerida = leitura && linha ? etapaSugerida(leitura, linha.caminho === 'a_definir' ? caminhoDaLeitura(leitura) || 'licitacao' : linha.caminho) : null;
  return (
    <div class="bloco-conferir">
      {leitura && (
        <p>
          SEI lido em {fmtQuando.format(new Date(leitura.lido_em))} por {leitura.lido_por}: {leitura.lidos} documentos.
          {leitura.lidos < leitura.total && ` A página diz ter ${leitura.total}: a leitura está incompleta.`}
        </p>
      )}
      {leitura && !!leitura.sem_link && (
        <p class="alerta">
          {leitura.sem_link >= leitura.lidos
            ? 'O SEI não libera os documentos deste processo na pesquisa pública (o processo pode estar com acesso restrito). Os documentos aparecem com número, tipo e data para você confirmar, mas nenhum é preenchido sozinho.'
            : `${leitura.sem_link} ${leitura.sem_link === 1 ? 'documento não tem' : 'documentos não têm'} acesso público: aparecem só com número, tipo e data, e não são preenchidos sozinhos.`}
        </p>
      )}
      {aberturaDoProcesso(leitura) && (
        <p>
          Processo aberto no SEI em <strong>{dataBR(aberturaDoProcesso(leitura))}</strong>.
        </p>
      )}
      {sugerida && linha && linha.etapa !== 9 && (
        <>
          <p>
            {sugerida.etapa === linha.etapa ? (
              <>Os documentos combinam com a etapa registrada.</>
            ) : (
              <>
                Os documentos sugerem <strong>{ETAPAS[sugerida.etapa].rotulo}</strong>. A etapa registrada não muda sozinha.
              </>
            )}
          </p>
          <LinkDocumento d={sugerida.doc} />
        </>
      )}
      {leitura && linha && !sugerida && <p>Nenhum documento reconhecido para sugerir a etapa.</p>}
      {erro && (
        <p class="erros" role="alert">
          {erro}
        </p>
      )}
      {pode && (
        <button type="button" class="botao" disabled={ocupado} onClick={() => void conferir()}>
          {ocupado ? 'Lendo o SEI…' : leitura ? 'Conferir de novo no SEI' : 'Conferir no SEI'}
        </button>
      )}
      <p class="dica">Os documentos sem dúvida são preenchidos sozinhos; os de nome genérico ou sem acesso público aparecem como sugestão, para
        conferir antes de confirmar. Se um documento não for reconhecido, use “Escolher no SEI” no item.</p>
    </div>
  );
}
