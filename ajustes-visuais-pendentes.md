# Ajustes visuais pendentes (Sistema CCA)

Lista montada com o Iristenio a partir de 02/12/2026. Marcados com ✅ = feitos no código (02/12/2026), testados
no servidor falso, **sem commit e sem publicação** (backend e app). Publicar só quando ele pedir.

## Demandas

1. ✅ **Tirar o texto de ajuda do bloco "Link do SEI (pesquisa pública)"** no painel lateral da demanda
   ("Na pesquisa pública do SEI, passe o captcha… Documentos restritos não aparecem por esse link.").
   O título do bloco já basta. Onde: `app/src/ui/paineis/BlocoSei.tsx` (parágrafo `class="dica"`).
2. ✅ **Campo novo: número do DFD** no painel da demanda (o PNCP não traz esse dado).
   - É o número do DFD **no PGC**, no formato `37/2026`. Não é o número da contratação (`158565-65/2026`, que vem do
     PNCP no campo "número da futura contratação") nem o número do documento no SEI.
   - O DFD é o documento inicial no PGC e dá origem ao número da contratação.
   - **Quem preenche:** CCA ou DAPC. As outras unidades só veem.
   - Hoje não existe lugar para ele (nem na Linha de produção).
   - **Onde aparece:** painel da demanda (onde se preenche), **Linha de produção** e **Acompanhamento da DAPC**.
     Nenhum outro lugar por enquanto.
   - Obs.: muda planilha e backend, não é só visual. Ao publicar: backend primeiro (a coluna `numero_dfd` é criada
     sozinha na aba Fichas), depois o app. Arquivos: `backend/nucleo.js`, `configurar.js` (`migrarColunasNovas`),
     `api.js`, `fichas_nucleo.js`, `acesso_nucleo.js`; `app/src/dominio/tipos.ts`, `fichas.ts`, `acesso.ts`;
     `app/src/ui/paineis/PainelDemanda.tsx`, `app/src/ui/App.tsx`; teste em `app/src/sync/acesso.test.ts`.

4. ✅ **Tirar o botão "Testar link"** do bloco do SEI no painel da demanda. Fica só "Abrir no SEI": se abriu, o link
   funciona. Onde: `app/src/ui/paineis/BlocoSei.tsx`. Junto sai a linha com o resultado do teste ("Abriu · processo…").
   O "Salvar link" continua aparecendo quando o link é alterado.

## Geral (todas as telas)

3. ✅ **Fechar o painel lateral ao trocar de menu.** Hoje, com uma demanda aberta, ir para Prazos (ou outra tela) deixa o
   painel aberto. Ele deve fechar sozinho. Onde: `app/src/ui/App.tsx` (o painel já fecha ao trocar de usuário; falta
   fechar ao trocar de tela).

## Princípio geral

- **Enxugar o texto das telas**: tirar explicações longas quando o título já diz o que fazer.

## Linha de produção

5. ✅ **Faixa "Concluídas, suspensas e sem processo"** acima do quadro, fechada; dentro, três
   faixas também fechadas: Sem processo, Concluídas, Suspensas. Canceladas não entram (ficam só em Demandas).
   Onde: `app/src/ui/telas/TelaLinha.tsx`, `app/src/estilos/linha.css`.
6. ✅ **Faixa verde "Processos em andamento"** envolvendo o quadro das etapas, com a contagem.
7. ✅ **Bloco "Conferir no SEI" enxuto** no painel da Linha: "Conectado ao SEI." ou "Ainda não
   conectado ao SEI.", o botão e "Só aparecem documentos públicos. Verifique sempre.". Saíram: "SEI lido em… por…",
   data de abertura do processo (continua no "Usar a abertura no SEI" ao registrar a etapa), "Os documentos combinam…"
   e a explicação longa. Ficam só quando pedem atenção: leitura incompleta, documentos sem acesso público e etapa
   sugerida diferente da registrada. Onde: `app/src/ui/paineis/BlocoConferirSei.tsx`.
8. ✅ **Sem o texto de ajuda em "Registrar a etapa"** (fica só o de "Iniciar Abertura").
9. ✅ **Itens marcados recolhidos**: sem caixa de marcar; só "✓ Nome" e a data (do documento ou
   da marca). Ao expandir: área, SEI nº, quem preencheu e quando, motivo, e as ações Abrir no SEI / Mudar data /
   Desmarcar. Itens ainda não marcados continuam com a caixa (para marcar). Onde: `PainelLinha.tsx` (função `Item`),
   `app/src/estilos/linha.css`.
10. ✅ **Observações e Histórico**: só o registro mais recente à vista; "Ver todas (N)" / "Ver todos (N)" abre tudo e
    "Recolher" volta. Onde: `app/src/ui/paineis/HistoricoLinha.tsx`.

Itens 5 a 10 publicados juntos em 02/12/2026 (só app, sem mudança no backend).
11. ✅ **Cartões da Linha enxutos**: número, nome curto da DAPC (ou o objeto do PNCP, se não
    houver) e "Titular · há N dias". Saíram "2 de 11" e "Falta: …" (continuam no painel). Os selos de alerta
    (chegou, prazo, Aguardando limite, Status diferente) ficam. Onde: `app/src/ui/telas/TelaLinha.tsx`.
12. ✅ **"Conectado ao SEI em DD/MM/AAAA."** no bloco do SEI da Linha (só o dia da última conferência, sem hora nem
    pessoa). Onde: `app/src/ui/paineis/BlocoConferirSei.tsx`.

## Início (07/12/2026)

13. ✅ **Tela Início pelo rascunho do usuário**: título "SISTEMA DE ACOMPANHAMENTO DO PCA - {ano}"
    centralizado em vinho; "Coordenação de Contratações e Aquisições - CCA" menor; data em cinza à direita. Quadro
    "Informações do Sistema" (SEI, PNCP — Ativo/Sem conexão; Reconectar só para o administrador; equipe em atividade
    hoje para quem abre a Agenda). "Com a sua área" e "A caminho" lado a lado, mesmo tamanho, lista curta com rolagem.
    "Situação no PCA atual" em linha. Saíram do Início: resumo do Plano e o cartão do PNCP (seguem na tela Plano).
    "Minhas férias e ausências" continua para quem não abre a Agenda. Onde: `TelaInicio.tsx`,
    `componentes/AvisoConexoes.tsx` (InfoSistema), `componentes/CartaoMinhaMesa.tsx` (CartaoComSuaArea, CartaoACaminho),
    `estilos/inicio.css` (novo).
