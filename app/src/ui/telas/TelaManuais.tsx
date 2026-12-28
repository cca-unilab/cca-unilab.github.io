// Tela Manuais (F26, 28/12/2026): um cartão por manual que serve à pessoa. Abre em outra aba.
import { useUsuario } from '../sessao';
import { enderecoManual, manuaisDoUsuario } from '../manuais';
import { IconeLivro } from '../icones';

export function TelaManuais() {
  const manuais = manuaisDoUsuario(useUsuario());
  return (
    <>
      <header class="cabecalho">
        <h1>Manuais</h1>
      </header>
      <div class="conteudo">
        <div class="manuais">
          {manuais.map((m) => (
            <section key={m.arquivo} class="cartao">
              <h2>
                <IconeLivro /> {m.titulo}
              </h2>
              <p>{m.descricao}</p>
              <a class="botao primario" href={enderecoManual(m)} target="_blank" rel="noopener">
                Abrir o manual
              </a>
            </section>
          ))}
        </div>
        <p class="dica">O manual abre em outra aba e precisa de internet. Nas telas, o botão “?” abre o manual na página daquela tela.</p>
      </div>
    </>
  );
}
