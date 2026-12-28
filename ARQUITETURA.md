# Arquitetura — como o app funciona por dentro

## Visão geral

```
┌──────────────── APARELHO (tablet / celular / PC) ────────────────┐
│  Interface (Preact)                                              │
│     │ grava                                                      │
│     ▼                                                            │
│  IndexedDB  ← cópia do aparelho (só consulta sem rede)           │
│     │ cada gravação entra na FILA                                │
│     ▼                                                            │
│  Motor de sincronização (sync/motor.ts)                          │
└─────┬────────────────────────────────────────────────────────────┘
      │ HTTPS + token (quando há internet)
      ▼
┌──────────── GOOGLE APPS SCRIPT (backend/) ────────────┐
│  doPost → grava na planilha → devolve o que mudou      │
│  Planilha: uma aba por entidade + LOG_SYNC             │
└────────────────────────────────────────────────────────┘
```

- **A interface nunca espera a rede**, mas o sistema exige internet (F25, 28/12/2026): `sync/internet.ts` confere se ela existe
  de verdade; sem ela, o app não abre (`ui/componentes/GuardaInternet.tsx`) e `gravar()` recusa. Botão que grava usa `submit`,
  `primario` ou `perigo` (travam sozinhos); se funciona sem internet, leva `data-sem-internet`.
- **Sincronização**: ao abrir, ~2,5 s após cada gravação, ao voltar a internet, ao voltar ao app e a
  cada 5 min. Envia a fila em lotes de 50 e **recebe** o que outros aparelhos enviaram (cursor).
- **Conflitos**: vence o `atualizado_em` mais recente; alteração local ainda não enviada tem prioridade.
- **Exclusão lógica**: nada é apagado; registros ganham `status` "excluido".
- **Falhas do Google**: até 4 tentativas com espera crescente; depois, nova tentativa automática.

## Pastas

```
app/src/
  app.config.ts        ← nome, cor e DISPOSITIVOS do app
  dominio/             ← REGRAS DE NEGÓCIO puras + testes (*.test.ts)
    tipos.ts           ← entidades, ENTIDADES, Config
  dados/
    db.ts              ← lojas do IndexedDB (versões)
    repositorio.ts     ← gravar/ler/fila/config/dados iniciais
    ganchos.ts         ← useEntidade, useConfig, useAgora (tela atualiza sozinha)
  sync/                ← motor de sincronização + testes com o núcleo do backend
  ui/
    rotas.ts           ← TELAS e MENU
    estado.tsx         ← painel, avisos, diálogos
    App.tsx            ← telas, painéis e botão "+"
    acoes/             ← ações da interface (gravam e devolvem "Desfazer")
    telas/ paineis/ componentes/ layout/
  estilos/             ← CSS por assunto
backend/               ← Apps Script (nucleo.js é testado junto com o app)
.github/workflows/     ← publicação automática
```

## Adicionar uma entidade (ex.: "clientes")

1. **Tipo** — `dominio/tipos.ts`: interface `Cliente extends Registro` e `'clientes'` em `ENTIDADES`.
2. **Regras** — `dominio/clientes.ts` (`novoCliente`, `validarCliente`…) + `clientes.test.ts`.
3. **Banco local** — `dados/db.ts`: loja em `AppDB`, novo bloco `if (versaoAntiga < N)` e `VERSAO = N`.
4. **Repositório** — `dados/repositorio.ts`: `clientes: Cliente` em `MapaEntidades`.
5. **Backend** — `backend/nucleo.js`: entrada em `ESQUEMA` (mesmos campos, **na mesma ordem de sempre;
   campos novos no fim**). Depois `clasp push`, `clasp update-deployment` e rodar `configurar()` (cria a aba).
6. **Interface** — ações em `ui/acoes/`, formulário em `ui/paineis/`, tela em `ui/telas/`, e registrar em
   `rotas.ts` (TELAS/MENU), `estado.tsx` (tipo de painel) e `App.tsx`.
7. **Testar** — `npm test` e ver no navegador nos tamanhos do DESIGN.md.

## Comandos

```bash
cd app
npm run dev       # desenvolvimento (http://localhost:5173/)
npm test          # testes
npm run build     # versão de produção
npm run icones    # regenera os ícones a partir de public/favicon.svg
npm run manuais   # traz a cópia dos manuais para public/manuais (F26, FUNCIONALIDADES.md)
```

## Cuidados aprendidos (não repetir)

- **Entidade nova × aparelho desatualizado:** um aparelho que sincroniza ainda na versão antiga
  recebe os registros da entidade nova, descarta-os e avança o cursor. O motor guarda em
  `_entidades` quais entidades o aparelho conhecia; se a versão nova conhece alguma a mais, a próxima
  sincronização baixa tudo de novo uma vez (`precisaBaixarTudo` em `sync/motor.ts`). Não remova isso.

- **Um endereço (origem) por app.** Em out/2026, nos celulares Xiaomi/Poco (HyperOS, Chrome 154), nenhum
  PWA **novo** em `iristenio.github.io/<repo>/` instalava: o Chrome dizia "Esse app já está instalado" e
  depois "Não foi possível abrir o aplicativo" (sem nada em `chrome://webapks`). Os apps antigos dessa
  origem continuaram funcionando; tablet Samsung instalava; limpar o cache do Chrome não resolveu; em
  outra origem instalou na hora. Por isso cada app fica numa organização própria, no repositório
  `<organização>.github.io` (o workflow publica na raiz quando o repositório termina em `.github.io`).
  Bônus: cada app passa a ter IndexedDB/localStorage só seus.

- Todos os apps publicados ficam em `iristenio.github.io` e **dividem o mesmo IndexedDB e localStorage**.
  Por isso o banco tem nome próprio (`NOME_BANCO` em `dados/db.ts`, preenchido pelo `criar-projeto.ps1`)
  e a chave do tema usa o nome do repositório (`chaveTema()` em `ui/tema.ts`). Não volte a usar nomes fixos.

- `ScriptApp.getService().getUrl()` no editor devolve o endereço **/dev** (exige login) — use `URL_PUBLICA`.
- Ao adicionar escopos no Apps Script: `clasp push` → usuário executa `configurar()` e autoriza →
  **só então** `clasp update-deployment` (senão a sincronização para).
- Grade CSS de tela cheia: use `minmax(0, 1fr)` nas linhas/colunas, senão o conteúdo estica a tela e
  some a rolagem.
- `<input type="time">` corta botões no Android em paisagem — use `CampoHora`.
- `AvisoDesfazer`, `AvisoAtualizacao` e `Dialogo` ficam em `App` (fora da `Estrutura`): telas que não usam a
  estrutura (ex.: tela de bloqueio/login) também podem usar `avisar()` e `perguntar()`.
- `.aviso` (rodapé) usa `width: max-content`: com `left: 50%` sem largura, ele ficava espremido no celular.
