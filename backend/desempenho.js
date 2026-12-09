// Medição do tempo de cada pedido ao servidor (09/12/2026, pedido "servidor lento").
// Cada pedido anota quanto tempo gastou em cada etapa (esperar a trava, abrir a planilha, conferir a sessão, ler as abas,
// gravar...). O resumo vai só para as Execuções do Apps Script (console.log), que só a conta dona do script vê.
// (O endereço público ?tempos=1, usado na medição de 09/12/2026, foi retirado a pedido do usuário.)

const medicao = { inicio: Date.now(), ultimo: Date.now(), fases: {}, abas: [], linhas: 0 };

/** Fecha a etapa que acabou de terminar (o tempo desde a marca anterior vai para "fase"). */
function marcarTempo(fase) {
  const agora = Date.now();
  medicao.fases[fase] = (medicao.fases[fase] || 0) + (agora - medicao.ultimo);
  medicao.ultimo = agora;
}

/** Anota uma aba lida inteira (nome e quantidade de linhas). */
function anotarLeitura(aba, linhas) {
  medicao.abas.push(aba);
  medicao.linhas += linhas;
}

/** Fim do pedido: registra nas Execuções. Nunca atrapalha a resposta. */
function registrarMedicao(acao) {
  try {
    const item = {
      a: String(acao || '?').slice(0, 30),
      h: new Date().toISOString(),
      t: Date.now() - medicao.inicio,
      f: medicao.fases,
      n: medicao.abas.length,
      l: medicao.linhas,
    };
    console.log('Tempo do pedido: ' + JSON.stringify(item) + ' · abas lidas: ' + medicao.abas.join(', '));
  } catch (e) {
    // a medição nunca derruba um pedido
  }
}
