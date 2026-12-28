// F26: traz para o app a cópia dos manuais (uso: npm run manuais). Depois é só publicar (commit + push).
// A fonte fica fora do repositório, em SISTEMAS\SISTEMA CCA_MANUAIS (lá se monta com "node montar.mjs").
// ► Novo manual: acrescente aqui e em src/ui/manuais.ts.
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MANUAIS = [['Manual do Coordenador.html', 'coordenador.html'], ['Manual da DAPC.html', 'dapc.html']];

const caminho = (p) => fileURLToPath(new URL(p, import.meta.url));
const ORIGEM = caminho('../../../SISTEMA CCA_MANUAIS/');
const DESTINO = caminho('../public/manuais/');

mkdirSync(DESTINO, { recursive: true });
for (const [de, para] of MANUAIS) {
  if (!existsSync(ORIGEM + de)) throw new Error('Manual não encontrado: ' + ORIGEM + de);
  copyFileSync(ORIGEM + de, DESTINO + para);
  console.log(`${de} → public/manuais/${para} (${Math.round(statSync(DESTINO + para).size / 1024)} KB)`);
}
