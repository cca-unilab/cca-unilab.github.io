// Proteção das telas e dos painéis (14/12/2026): se um deles quebrar ao desenhar, aparece um aviso no lugar dele. Sem isso,
// o erro deixava na página uma cópia antiga da tela ("fantasma"), que continuava lá ao mudar de tela.
import { Component, type ComponentChildren } from 'preact';

export class LimiteDeErro extends Component<{ children: ComponentChildren }, { quebrou: boolean }> {
  state = { quebrou: false };

  static getDerivedStateFromError() {
    return { quebrou: true };
  }

  componentDidCatch(erro: unknown) {
    console.error(erro); // para investigar (F12); nada é enviado
  }

  render() {
    if (!this.state.quebrou) return this.props.children;
    return (
      <div class="conteudo">
        <section class="cartao" role="alert">
          <h2>Não foi possível mostrar esta parte</h2>
          <p class="dica">Os dados continuam guardados. Recarregue a página; se o aviso voltar, fale com o administrador do sistema.</p>
          <button type="button" class="botao" onClick={() => location.reload()}>
            Recarregar
          </button>
        </section>
      </div>
    );
  }
}
