// Copiar um texto para a área de transferência.

/** Copia e diz se deu certo. Se o navegador barrar o modo atual, tenta o antigo (campo escondido + comando de copiar). */
export async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.readOnly = true;
    campo.style.position = 'fixed';
    campo.style.opacity = '0';
    document.body.appendChild(campo);
    campo.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      campo.remove();
    }
  }
}

/** Copia uma tabela: em HTML para o Word/LibreOffice/SEI (cola como tabela) e em texto para os demais. */
export async function copiarTabela(html: string, texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([texto], { type: 'text/plain' }) })]);
    return true;
  } catch {
    // Navegador sem ClipboardItem: o comando antigo de copiar, com o conteúdo trocado na hora
    const aoCopiar = (e: ClipboardEvent) => {
      e.preventDefault();
      e.clipboardData?.setData('text/html', html);
      e.clipboardData?.setData('text/plain', texto);
    };
    document.addEventListener('copy', aoCopiar);
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      document.removeEventListener('copy', aoCopiar);
    }
  }
}
