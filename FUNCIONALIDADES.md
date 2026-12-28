# Funcionalidades desejadas — Sistema CCA

Lista das funcionalidades pedidas pelo usuário, para planejar antes de implementar.
**Só se implementa um item quando o usuário mandar de forma expressa.**

Situações possíveis:
- **Desejada**: o pedido foi registrado, mas ainda não foi detalhado.
- **A definir**: depende de uma decisão, de um estudo ou de outra tela.
- **Pronta para implementar**: as regras estão claras e falta só a ordem do usuário.
- **Implementada**: já está no sistema (informar a data).
- **Descartada**: o usuário desistiu do pedido (fica registrado o motivo).

| Nº | Nome | Situação |
|---|---|---|
| F01 | Abrir sempre no Início (inclusive no F5) | Descartada |
| F02 | Verificar as conexões ao abrir o sistema | Implementada em 02/12/2026 (publicada) |
| F03 | Botão "Verificar conexões agora" (Administrador) | Implementada em 02/12/2026 (publicada) |
| F04 | Estudo: vale a pena usar o Compras.gov além do PNCP? | A definir |
| F05 | Linha de produção: concluir a etapa sozinha quando tudo estiver atendido | Implementada em 02/12/2026 (publicada) |
| F06 | Linha de produção: mostrar os documentos do SEI em todos os itens (caso 23/2026) | Implementada em 02/12/2026 (publicada) |
| F07 | Linha de produção: marcar item sem esperar o servidor | Implementada em 02/12/2026 (publicada) |
| F08 | Registro de preços: minuta do contrato também na Preparação | Implementada em 02/12/2026 (publicada) |
| F09 | Botões sem espera em todo o sistema (observações, Concluir etapa, Prazos, Cadastros…) | Implementada em 03/12/2026 |
| F10 | Usuários: cadastro completo das pessoas (CCA e outras unidades) e equipe de planejamento de cada demanda | Implementada em 03/12/2026 |
| F11 | Agenda do Coordenador (férias, recesso, ausências e aniversários da equipe) e Início do Coordenador | Implementada em 03/12/2026 (aprovada pelo usuário) |
| F12 | TEMPORÁRIO: modo administrador sempre ligado até liberar o sistema aos servidores | Implementada em 07/12/2026 (desligar ao liberar) |
| F13 | Menu por perfil: o que cada um vê (Demandas, Agenda e Painéis externos no Acompanhamento; CCA só para a Coordenação; outras áreas trancadas) | Implementada em 07/12/2026 |
| F14 | Visão de visitante (sem login): só Painéis CCA e Calendário de Contratações; serve também à gestão superior | Implementada em 07/12/2026; Painéis CCA no lugar de Painéis externos e Painel (09/12/2026); sem painéis próprios da gestão superior (10/12/2026) |
| F15 | Rodapé "Uso do sistema" na tela Início (acessos de hoje, 7 dias, média por dia útil, total e visitantes) | Implementada em 09/12/2026 |
| F16 | Botão "Iniciar Abertura" na ficha da demanda (Status 0 com Processo de contratação) | Implementada em 09/12/2026 (aprovada pelo usuário em 10/12/2026) |
| F17 | Equipe de planejamento: papel Administrativo para pessoas de fora da CCA e nome completo na lista de pessoas | Implementada em 10/12/2026 |
| F18 | Atualização sem botão para o público (visitante e Calendário avulso) | Implementada em 11/12/2026 |
| F19 | Proteções para o crescimento do sistema (saúde da planilha, células grandes, versões do servidor) | Guardada em 14/12/2026 para implementar depois |
| F20 | DAPC: Itens do Termo de Referência, preenchidos pelo demandante por um link pessoal | Implementada em 14/12/2026 (servidor @62) |
| F21 | Ficha da demanda: Integrantes de Planejamento num bloco só e SEI conferido ao salvar o link | Implementada em 16/12/2026 (servidor @63) |
| F22 | Prazos: Adesão a IRP como órgão participante (60 dias corridos) e Fase externa (data-limite informada) | Implementada em 17/12/2026 |
| F23 | Demandas: retirado o botão "Atualizar pelo PCA" (sistema antigo desativado) | Implementada em 22/12/2026 (servidor @65) |
| F24 | Ajustes: retirado o "Recomeçar dados de trabalho" (o sistema já é o oficial) | Implementada em 22/12/2026 (servidor @66) |
| F25 | Uso sem internet: não abrir o sistema sem conexão e definir o que fazer se a internet cair durante o uso | Implementada em 28/12/2026 |
| F26 | Menu Manuais e botão "?" em cada tela, abrindo o manual na página certa | Implementada em 28/12/2026 |
| F27 | Prazos: prazo entregue em uma linha, "O que precisa ser feito" opcional em todos e fim da caixa Ação / cobrança | Implementada em 28/12/2026 (servidor @67) |
| F28 | Prazos: data-limite informada também em outros prazos | A definir com a Coordenação |

---

## F01 — Abrir sempre no Início (inclusive no F5) — DESCARTADA
_Pedida e descartada em 02/12/2026._

> **Descartada.** Mandar todo carregamento para o Início também desviaria os links para telas específicas, e
> o sistema terá telas próprias para **visitantes** e para a **gestão superior**, que serão abertas por link.
> **Fica como está hoje:** o endereço normal e o app instalado abrem no Início; o F5 mantém a tela atual; um link
> para uma tela abre essa tela.

Registro do pedido original:

- **O que faz:** sempre que o sistema é carregado, ele abre na tela **Início**. Isso vale para:
  - o endereço normal e o app instalado (já funciona assim hoje);
  - o **F5** (atualizar a página): hoje ele mantém a tela atual; passará a levar ao Início;
  - links que apontam para uma tela (favoritos, links enviados por alguém): também levarão ao Início. Para o
    navegador, o F5 e abrir um link são o mesmo evento (a página é carregada do zero), por isso a regra vale para os dois.
- **Quem usa:** todos.
- **Tela:** todas (é a regra de entrada no sistema).
- **Depende de:** nada.
- **Efeito colateral aceito pelo usuário:** quem aperta F5 no meio de um trabalho perde o lugar e precisa navegar de novo.
- **Observação técnica:** a navegação fica em `app/src/ui/rotas.ts` (`lerTela`, `useTela`). A troca de telas pelo menu
  continua igual; só a primeira tela após o carregamento muda.

## F02 — Verificar as conexões ao abrir o sistema
_Pedida em 02/12/2026._

- **O que faz:** ao abrir o sistema, ele verifica sozinho se consegue falar com os serviços externos e mostra
  uma mensagem curta na tela Início. A verificação **não atrasa nem bloqueia** o uso: o sistema abre normalmente e
  a mensagem aparece quando a verificação termina.
- **O que é verificado:**
  1. **Servidor do sistema** (Google Apps Script e a planilha);
  2. **PNCP**;
  3. **SEI — pesquisa pública**;
  4. (**Compras.gov**, só se o estudo F04 decidir que ele entra no sistema.)
  - O PNCP e o SEI são verificados **pelo servidor**, porque o navegador não consegue falar com eles diretamente
    (ESPECIFICACAO.md, seção 5A). Por isso, se o servidor do sistema não responde, não dá para testar os outros dois.
  - O teste usa uma consulta **rápida** de cada serviço (nunca a consulta lenta de ~45 s do PNCP) e desiste após cerca de 15 segundos.
- **O que mostrar (proposta do Claude, a pedido do usuário):** uma linha na tela Início, com ícone e cor:
  - Verificando: "Verificando conexões…"
  - Tudo certo (verde): "PNCP e SEI público conectados · verificado às 8h12"
  - Um serviço com problema (amarelo): "Problema de conexão com o PNCP. Verifique novamente mais tarde."
    (o mesmo texto para o SEI, ou "com o PNCP e o SEI" se forem os dois)
  - Servidor do sistema fora do ar (vermelho): "Sem conexão com o servidor do sistema. Você está vendo os dados
    guardados neste aparelho; o que você alterar será enviado quando a conexão voltar."
  - Sem internet no aparelho: "Sem internet neste aparelho." (sem testar os demais)
  - **Detalhes só para o Administrador:** ao tocar na mensagem, ele vê cada serviço com: situação, hora da
    verificação, tempo de resposta e, se houver, o erro recebido.
- **Quem usa:** todos veem a mensagem; os detalhes ficam com o Administrador.
- **Tela:** Início.
- **Depende de:** o **novo desenho da tela Início**, que está sendo feito no chat de Layout. O lugar e a aparência
  da mensagem seguem esse desenho; as regras acima não mudam.
- **Decidido na implementação (02/12/2026):** o resultado fica no aparelho enquanto a aba estiver aberta (verifica uma vez
  por abertura) e o servidor o guarda por 5 minutos, para muitas pessoas abrindo ao mesmo tempo não repetirem as consultas.
  O botão do Administrador ignora essa guarda. Sem histórico de falhas por enquanto. O tempo de resposta mostrado é o total
  das duas consultas (feitas ao mesmo tempo).
- **Implementada em 02/12/2026:** `backend/conexoes_nucleo.js` (`avaliarConexao`, `resumoConexoes`), `backend/conexoes.js`
  (`verificarConexoes`), ação `conexoes` em `backend/acesso.js`; `app/src/ui/acoes/conexoes.ts`,
  `app/src/ui/componentes/AvisoConexoes.tsx` (na `TelaInicio.tsx`). Testes: `app/src/sync/conexoes.test.ts`.

## F03 — Botão "Verificar conexões agora" (Administrador)
_Pedida em 02/12/2026._

- **O que faz:** refaz na hora a verificação da F02 e atualiza a mensagem e os detalhes.
- **Quem usa:** só o **Administrador** (os outros usuários não veem o botão).
- **Tela:** Início, junto da mensagem de conexão (o lugar exato segue o novo desenho do Início).
- **Depende de:** F02.
- **Implementada em 02/12/2026** (no mesmo componente da F02, `AvisoConexoes.tsx`; o servidor só aceita a verificação forçada
  do Administrador).

## F04 — Estudo: vale a pena usar o Compras.gov além do PNCP?
_Pedida em 02/12/2026._

- **O que faz:** não é uma tela. É um **estudo** para comparar o que o Compras.gov (dados abertos) entrega com o que
  já temos do PNCP e decidir se vale acrescentar essa API ao sistema.
- **Quem usa:** a decisão é do usuário; o resultado afeta a CCA, a DILIC/SAD e a DCCA.
- **O que já se sabe** (testes de 26/11/2026, ESPECIFICACAO.md, seção 7):
  - **Licitações:** o Compras.gov é **rápido** (menos de 1 s), filtra direto pela UASG 158565 e traz nº do processo SEI,
    valores estimado e homologado. O PNCP é a fonte oficial, mas a consulta de lista é **lenta** (~45 s).
  - **Contratos:** o Compras.gov é rápido, mas estava **defasado** (último registro em 02/09/2026; faltavam os contratos
    26 a 30/2026). Tem uma consulta pronta por **fim de vigência**, útil para os alertas da DCCA, que inclui contratos
    antigos (2021–2022) que talvez não estejam no PNCP.
- **O que falta comparar:** campo a campo, o que um traz e o outro não; atraso de cada um; se a defasagem dos contratos
  continua; se os contratos antigos (Lei 8.666) estão no PNCP; estabilidade de cada serviço.
- **Depende de:** nada para começar. O resultado decide se o Compras.gov entra na F02 e nas telas da DCCA (Vigências).
- **Resultado esperado:** um quadro comparativo e uma recomendação (usar / não usar / usar só para alguma parte).

## F05 — Linha de produção: concluir a etapa sozinha quando tudo estiver atendido
_Pedida em 02/12/2026. **Regras 1 a 9 aprovadas pelo usuário em 02/12/2026.**_

- **O que faz:** quando um processo tiver **todos os itens obrigatórios da etapa** atendidos (marcados ou "Não se aplica",
  conforme o caminho), o sistema **conclui a etapa sozinho** e leva o processo para a **etapa seguinte**, sem ninguém
  apertar "Concluir etapa".
- **Quem usa:** todas as áreas da linha (CCA, DAPC, DILIC/SAD, DCCA); a Coordenação continua podendo tudo à mão.
- **Tela:** Linha de produção (e o mesmo painel usado no Acompanhamento da DAPC).
- **O que já existe hoje** (ESPECIFICACAO.md, 5.4): quando todos os itens estão marcados, **qualquer área da etapa**
  conclui à mão. Ao concluir, a data sugerida é a do último documento obrigatório. Mudar a etapa já ajusta o Status
  sozinho, e a etapa seguinte já aparece no Início de quem recebe ("Com a sua área").
- **⚠️ Conflito com regra decidida:** a ESPECIFICACAO.md diz que a conferência no SEI **"nunca conclui etapa nem muda o
  Status"** (5.4, 29/11/2026) e que a sugestão do SEI **"nunca muda a etapa sozinha"** (5.6). Esta funcionalidade muda
  essas regras: **só com o acordo do usuário** a especificação será alterada.
- **Regras (aprovadas em 02/12/2026):**
  1. Vale tanto para itens marcados **por uma pessoa** quanto para os preenchidos **pela conferência do SEI**. Os itens
     "com dúvida" do SEI (portaria, TR final, homologação, contrato…) só contam depois que alguém confirma "É este".
  2. **Data da conclusão** = a do último documento obrigatório da etapa (a regra que já existe para a data sugerida).
  3. **Em sequência:** se a etapa seguinte também já estiver completa (comum em processos antigos conferidos no SEI),
     o sistema avança de novo, até parar numa etapa incompleta. Cada passagem fica no histórico.
  4. **Formalização → Concluída** (Status 4) também é automática.
  5. **Para e avisa** quando não dá para saber a etapa seguinte: caminho "A definir" (ex.: dispensa sem a escolha
     "com contrato" ou "só com empenho") → "Defina o caminho para o processo seguir".
  6. **Não vale** para processos suspensos, cancelados, sem etapa ou no Status 0.
  7. **Histórico:** "Etapa concluída automaticamente (todos os itens atendidos)", com quem marcou o último item.
  8. **Aviso na tela:** "Planejamento concluído. O processo foi para Preparação." com o botão **Desfazer** por alguns
     segundos (sem motivo). Depois disso, só pelo "Voltar etapa" (com motivo), como hoje.
  9. Concluir a etapa **não inicia nem encerra prazos** (regra atual, mantida).
- **Depende de:** ao implementar, atualizar as regras 5.4 e 5.6 da ESPECIFICACAO.md (o usuário aprovou a mudança); combinar com o chat da Linha de
  produção, que cuida dessa tela.
- **Implementada em 02/12/2026:** `backend/linha_nucleo.js` (`avancarSozinha`, `problemaParaConcluir`,
  `dataDeConclusaoLinha`, op `desfazer`), `app/src/ui/acoes/linha.ts` (`desfazerConclusao`), `app/src/ui/paineis/PainelLinha.tsx`
  (aviso com **Desfazer**), `app/src/ui/paineis/BlocoConferirSei.tsx` (`textoAvanco`), `app/src/dominio/linha.ts`
  (`soFaltaCaminho`). O **Desfazer** vale por até **10 minutos**, só para quem marcou e só para o último item. ESPECIFICACAO.md 5.4 e 5.6
  atualizadas. Testes: `app/src/sync/linha.test.ts` ("conclusão automática").

## F06 — Linha de produção: mostrar os documentos do SEI em todos os itens
_Pedida em 02/12/2026. Exemplo: demanda **23/2026 (Elevadores Auroras)**, processo 23282.005434/2024-68, caminho Registro de preços, etapa Planejamento._

- **O problema:** na 23/2026, os itens do Planejamento (ETP, mapa de riscos, pesquisa, TR minuta…) aparecem sem nenhuma
  sugestão de documento do SEI, embora os documentos existam no processo. Na 52/2026 as sugestões aparecem, com o número
  SEI e o botão **É este**.
- **Como funciona hoje (conferido no código):**
  - As sugestões aparecem embaixo de **qualquer item não marcado**, se a última leitura do SEI tiver um documento que
    combine com ele (`PainelLinha.tsx`, `Sugestoes`; `pistas.ts`, `docsDoItem`).
  - Itens **sem dúvida** (ETP, mapa, pesquisa, dotação, TR minuta…) normalmente nem chegam a mostrar sugestão: ao
    **Conferir no SEI**, o servidor já os marca sozinho, com o número do documento.
  - Na 23/2026 o ETP aparece como "registrado por Iristenio" (à mão), e não "preenchido ao conferir no SEI". Isso indica que
    a leitura do SEI **não encontrou** os documentos.
- **Causas possíveis (a confirmar):**
  1. a 23/2026 ainda não tem **link do SEI** gravado, ou não foi **conferida** depois que o link foi gravado (a leitura só
     vale para o link atual);
  2. **processo antigo (2024):** os documentos podem ter **nomes diferentes** dos que o sistema reconhece (ex.: outro nome
     para o ETP ou o mapa de riscos) ou unidade diferente;
  3. **"antes ou depois do parecer":** se o processo tem um parecer antigo no começo da lista, o sistema acha que os
     documentos vieram **depois** do parecer e não os oferece como 1ª versão;
  4. a página pública pode não ter trazido **todos os documentos** (processos grandes).
- **O que se quer:** em todo item que tenha documento parecido no SEI, mostrar o número e o botão **É este**, como na 52/2026.
- **Diagnóstico (02/12/2026, só leitura, página pública baixada e lida com as mesmas regras do sistema):**
  1. **Causa principal: o SEI não libera nenhum documento da 23/2026 na pesquisa pública.** A página lista os 121
     documentos (número, tipo, datas e unidade), mas **nenhum tem link para abrir** (só 3 têm cadeado de informação
     pessoal; os outros 118 aparecem sem link e sem motivo). Para comparar: o processo 23282.007674/2026-69 mostra os 99
     documentos com link. Como o sistema só usa documentos com link, não sobra nada para sugerir ou preencher.
  2. **Mensagem enganosa:** essas linhas sem link têm o HTML malformado (falta um fechamento de célula), e o leitor do
     sistema se perde: conta "3 documentos" e diz que a leitura está **incompleta**. Na verdade a página veio inteira;
     o que falta é o acesso aos documentos.
  3. **Nomes genéricos (documentos de 2024):** vários tipos aparecem só como **"Estudo"** (o ETP, 01/08/2024, PROADI),
     **"Matriz"** (o mapa de riscos), **"Minuta"**, **"Termo"**, **"Lista"**, **"Resumo"**. As regras atuais exigem o nome
     completo ("Estudo Técnico Preliminar", "Matriz de riscos"), então mesmo com link eles não seriam reconhecidos.
     Os mais novos vêm com nome completo (Termo de Responsabilidade sobre Pesquisa de Preço, Autorização do ETP e/ou do TR,
     DFD, Portaria PROADI nº 208/2024, Parecer da AGU, Minutas de ata e de contrato…).
- **Esclarecimento do usuário e nova leitura (02/12/2026):** a unidade demandante tinha colocado o **processo** como de
  acesso restrito; com isso, todos os documentos ficam sem link, mesmo sem estarem classificados. O usuário (que pode
  alterar isso quando o processo passa pela DAPC) mudou o acesso. **Nova leitura: 118 de 121 documentos com link**
  (os 3 restantes são informação pessoal), e a leitura veio completa (121 de 121).
  - **Agora o sistema reconhece:** DFD, portaria, pesquisa de preços (2), autorização do ETP/TR, autorização da
    contratação, lista de verificação, minutas de edital, contrato e ata, e o parecer da AGU.
  - **Ainda não reconhece (nomes genéricos, inclusive em documentos de 2026):** "Estudo" (ETP: 01/08/2024 PROADI e
    18/09/2026 DGEST), "Matriz" (mapa de riscos: 01/08/2024 PROADI e 22/04/2026 DGEST), "Minuta" sem complemento
    (provavelmente o TR minuta: 20/09/2024 e 10/01/2025 PROADI; 22/04/2026 e 20/05/2026 DGEST) e "Termo" (17/09/2026, DGEST).
    Ou seja, **ETP, mapa de riscos e TR** continuam sem sugestão nesse processo. Isso reforça a solução C.
  - **Lição:** processo com acesso restrito no SEI deixa o sistema "cego". Vale um aviso claro na tela (solução B) e,
    talvez, orientar as unidades a não restringir o processo inteiro.
- **Soluções (A, B, C e D aprovadas pelo usuário em 02/12/2026):**
  - **A.** Ler também os documentos **sem link**: número, tipo, data e unidade. A ESPECIFICACAO.md (5.6) já permite mostrar
    número e tipo de documento restrito, sem exibir o conteúdo. Eles viram sugestão com **É este**, só sem o "Abrir".
    Por segurança, documentos sem link **não são preenchidos sozinhos**: sempre pedem confirmação.
  - **B.** Corrigir a leitura das linhas malformadas e trocar a mensagem por uma clara, por exemplo: "O SEI não libera os
    documentos deste processo na pesquisa pública (0 de 121 com acesso). O sistema mostra número, tipo e data para você
    confirmar."
  - **C.** Reconhecer os **nomes genéricos** dos processos antigos como sugestão com dúvida: "Estudo" → ETP, "Matriz" →
    mapa de riscos, "Minuta" → minutas (edital, contrato ou ata).
  - **D.** Botão **"Escolher documento do SEI"** em cada item, com a lista completa dos documentos lidos, para quando nada
    for reconhecido.
- **Pergunta respondida:** o SEI não liberava os documentos porque o processo estava com acesso restrito (ver acima).
- **Quem usa:** todas as áreas da linha. **Tela:** Linha de produção e Acompanhamento da DAPC (mesmo painel).
- **Depende de:** nada. Relaciona-se com a F05 (com mais itens preenchidos, mais etapas concluem sozinhas).
- **Implementada em 02/12/2026:** A, B e C em `backend/sei_nucleo.js` (`celulasSei`, `regraDoDocumentoSei`,
  `categoriaDoTipoSei`, `lerDocumentosSei` com `sem_link` e `outros`) e `backend/linha_nucleo.js` (`docSeguroSei`: sem link ou
  genérico nunca preenche sozinho); D em `app/src/ui/paineis/PainelLinha.tsx` (`EscolherDocumento`, botão "Escolher no SEI").
  Colunas novas na aba SEI_Leituras: `sem_link` e `outros` (criadas sozinhas). Testes: `app/src/sync/pistas.test.ts`.
- **Ajuste pedido em 03/12/2026 (caso 62/2026: mapa de riscos cadastrado como "Anexo 47/2026"):** lista do "Escolher no SEI"
  enxuta ("1581993 - DFD", sem data de inclusão), com 8 documentos e **"Ver todos"**; o nome mostrado é o do SEI
  (`nomeDoTipoSei` em `backend/sei_nucleo.js`, `nomeDocumento` em `app/src/dominio/pistas.ts`), cortado na primeira palavra
  fora do vocabulário de documentos, para não guardar nomes de pessoas. Leituras antigas mostram o nome da pista e um aviso
  para conferir de novo no SEI.

## F07 — Linha de produção: marcar item sem esperar o servidor
_Pedida em 02/12/2026._

- **O problema:** ao marcar um item (caixa → data → **Marcar**), o sistema demora muito para gravar.
- **Causa (conferida no código, `app/src/ui/acoes/linha.ts`, função `pedir`):** cada marcação faz **três idas ao servidor,
  uma depois da outra**: (1) envia o que estiver pendente, (2) grava o item, (3) busca tudo de novo. Cada ida ao Google
  Apps Script leva alguns segundos, e a tela fica esperando as três.
- **O que fazer (como nos outros aplicativos):**
  1. **Mostrar a marcação na hora** (o item já aparece marcado, com um sinal discreto de "gravando…") e gravar em segundo
     plano. Se o servidor recusar, a marcação é desfeita na tela e aparece o motivo.
  2. **Uma ida ao servidor em vez de três:** o servidor devolve o processo já atualizado na resposta; a etapa (1) só
     acontece se houver algo pendente; a atualização geral (3) vai para segundo plano.
  3. Medir o tempo antes e depois, e ver se o servidor pode ler só as abas necessárias.
- **Vale também para** as outras ações da Linha (Não se aplica, Concluir etapa, É este…), que usam o mesmo caminho.
- **Cuidado:** o servidor continua sendo quem confere e grava (regra de segurança). Se outra pessoa mudou a etapa nesse
  meio-tempo, a recusa continua valendo, e a tela volta ao estado certo.
- **Quem usa:** todas as áreas. **Tela:** Linha de produção e Acompanhamento da DAPC.
- **Depende de:** nada.
- **Implementada em 02/12/2026** (itens 1 e 2): `app/src/ui/acoes/linha.ts` (`pedir`, `marcarItem`), `backend/linha_nucleo.js`
  (as operações devolvem o processo atualizado). **Fica para depois** (item 3): o servidor ainda lê todas as abas a cada
  pedido (`tabelasDaPlanilha`, `backend/api.js`); ler só as necessárias deixaria cada ida mais rápida.

## F08 — Registro de preços: minuta do contrato também na Preparação
_Pedida em 02/12/2026._

- **O problema:** no caminho **Registro de preços**, a etapa **Preparação** pede só **Minuta do edital** (DILIC/SAD) e
  **Minuta da ata** (DCCA). Mas um registro de preços também pode ter **minuta de contrato**.
- **Exemplo real:** a 23/2026 (Pregão SRP, Elevadores Auroras) tem no SEI tanto "Minuta - Ata de Registro de Preços" quanto
  "Minuta - Contrato" (30/06/2026 CCA, 01/09/2026 SAD, 09/10 e 16/10/2026 DCCA).
- **Como está hoje (código):** em `backend/linha_nucleo.js`, `itensDaEtapa` (etapa 3) troca o rótulo do item para "Minuta da
  ata" quando o caminho é SRP, e `regraDoItemSei` procura só minuta de **ata** nesse caminho. A minuta de contrato do
  SEI é ignorada no SRP.
- **ESPECIFICACAO.md (5.1):** a Preparação já diz "minuta do contrato/ata (DCCA), **quando houver**". Não há conflito; é
  ajuste de regra.
- **Regras (aprovadas em 02/12/2026):**
  1. No SRP, a Preparação passa a ter **dois itens da DCCA**: **Minuta da ata** (como hoje) e **Minuta do contrato**.
  2. A Minuta do contrato no SRP é **opcional** (decidido pelo usuário em 02/12/2026): é preenchida quando existir, mas
     **não impede** concluir a etapa (nem a conclusão automática da F05).
  3. A conferência no SEI preenche cada uma com o documento certo ("Minuta - Ata…" na ata; "Minuta - Contrato…" no contrato).
  4. Em **Ajustes finais**, "Minutas revistas" já aceita as duas (sem mudança).
  5. O fim do caminho continua sendo a **Ata assinada** (decidido: o SRP termina com a ata, gere ela contratos ou não).
- **Quem usa:** DCCA (marca), Coordenação. **Tela:** Linha de produção.
- **Depende de:** nada. Afeta a F05 (o que conta como "tudo atendido" na Preparação do SRP).
- **Implementada em 02/12/2026:** item `contrato_srp` (opcional) em `itensDaEtapa` de `backend/linha_nucleo.js` e
  `app/src/dominio/linha.ts`; regra do SEI em `regraDoItemSei` e `app/src/dominio/pistas.ts`. ESPECIFICACAO.md 5.1 atualizada.

## F09 — Botões sem espera em todo o sistema
_Pedida em 03/12/2026. Continuação da F07 (que resolveu só o "Marcar")._

- **O problema:** outros botões ainda demoram como o "Marcar" demorava (ex.: **Incluir observação**). Cada ida ao Google Apps
  Script leva alguns segundos, e esses botões fazem **duas ou três idas em fila** antes de liberar a tela.
- **Levantamento (03/12/2026, no código):**

  | Onde | Botões | Idas hoje | Depois |
  |---|---|---|---|
  | Linha de produção — histórico | Incluir observação, Editar e Retirar registro | 2 a 3 | 1, e a observação aparece na hora |
  | Acompanhamento DAPC | Salvar dados da DAPC (síntese, suplente, valor) | 2 a 3 | 1 |
  | Linha de produção — etapa | Concluir etapa, Voltar, Pular, Trocar caminho, Desfazer | 1 (desde a F07), mas o formulário espera a resposta | 1, com a etapa mudando na hora (Concluir) e o formulário fechando logo |
  | Prazos | Iniciar, Entregar, Reabrir, Prorrogar, Justificar, Excluir, Ação, Feriados | 2 | 1, com a mudança na hora |
  | Cadastros | Salvar, Copiar do PCA, Integrantes | 3 | 1 |
  | Painel do usuário (Usuários) | Salvar usuário | até 3 | 1 |
  | Demandas — SEI | Testar link, Conferir no SEI | 3 | 2 (a leitura do SEI é lenta por natureza; a fila só vai antes se tiver algo) |
  | Administração | Cópia do PCA, Recomeçar, Sincronizar PNCP | 3 | sem mudança (uso raro, só do Administrador) |
  | Fichas (Demandas, campos) | edição dos campos | já é na hora (fila local) | sem mudança |

- **Como fazer (uma vez, para todos):**
  1. **Servidor:** ao atender um pedido, ele anota tudo o que gravou (processo, histórico, prazo, ficha…) e devolve junto
     na resposta (`backend/nucleo.js`, `bancoDeTabelas`; `backend/acesso.js`, `atenderComSessao`).
  2. **Aplicativo:** um único jeito de pedir (`app/src/ui/acoes/`): a fila só vai antes se tiver algo; o que voltou do
     servidor entra na tela na hora; a sincronização geral vai em segundo plano. Aplicar em `linha.ts`, `prazos.ts`,
     `cadastros.ts`, `sei.ts` e no salvar de `PainelUsuario.tsx`.
  3. **Na tela:** o formulário fecha na hora e mostra "Gravando…"; se o servidor recusar, a tela volta e mostra o motivo
     (`PainelLinha.tsx`, `HistoricoLinha.tsx`, `BlocoDapc.tsx`, telas de Prazos e Cadastros).
  4. **Servidor mais rápido em todos os pedidos:** ler só as abas que o pedido usa (`tabelasDaPlanilha`, `backend/api.js`).
- **Regra para as próximas telas:** registrada na memória do Claude ("Ações sem espera"): uma ida ao servidor por clique, o
  servidor devolve o que gravou, a tela muda na hora.
- **Cuidado:** o servidor continua conferindo e gravando tudo (segurança); se outra pessoa mudou algo antes, a recusa continua.
- **Quem usa:** todos. **Depende de:** nada.
- **Implementada em 03/12/2026:**
  - Servidor: `tabelasDaPlanilha` (`backend/api.js`) abre cada aba só quando usada e anota as gravações;
    `registrosGravados` (`backend/nucleo.js`); `atenderComSessao` (`backend/acesso.js`) devolve `alterados` nas ações
    linha, prazo, cadastro, conferir_sei e testar_sei.
  - App: `pedirAoServidor`, `enviarFilaSeHouver` e `bloquearVerComo` (arquivo novo `app/src/ui/acoes/servidor.ts`), usados
    em `linha.ts`, `prazos.ts`, `cadastros.ts` e `sei.ts`; `naHora` e `anotarHistorico` com registro provisório
    (`app/src/ui/acoes/linha.ts`): Concluir etapa e Incluir observação aparecem na hora.
  - Telas: o formulário fecha ao clicar em `PainelLinha.tsx`, `HistoricoLinha.tsx` e `PainelPrazos.tsx`.
  - Testes: `app/src/sync/alterados.test.ts`.
  - Ficaram como estavam: Cópia do PCA, Recomeçar e Sincronizar PNCP (raros, do Administrador).

## F10 — Usuários: cadastro completo das pessoas e equipe de planejamento
_Pedida em 03/12/2026._

- **O que o usuário pediu:**
  1. Levar os dados da aba **Integrantes** (tela Cadastros) para **Administração → Usuários**. O botão "Trazer SIAPE e CPF do PCA"
     **sai** (a importação já foi feita).
  2. Cada pessoa com: **Nome completo, Vocativo, Usuário (para entrar), E-mail, CPF, SIAPE** e o que a tela Usuários já tem
     (nível, áreas, ativo, senha provisória, sessões).
  3. **CPF**: no pedido, Coordenação e Administrador; na decisão final, **só o Administrador** (ver abaixo). **SIAPE**: não é
     sensível, pode ser visto por todos.
  4. Cadastrar também **pessoas de outras unidades** (escolhidas na lista de **Unidades** do Cadastro), sem o destaque que as
     áreas da CCA têm. Essas pessoas são **integrantes** de demandas.
  5. **Papéis na equipe de planejamento:** a DAPC fornece o **Integrante Administrativo** (raramente, o Demandante); as outras
     unidades fornecem **Integrante Demandante**, **Técnico** ou **Requisitante**, podendo haver **vários titulares e vários
     suplentes**.
- **Como está hoje (conferido no código):**
  - Usuários: Nome, Usuário (início do e-mail), Nível, Áreas da CCA, Ativo. CPF e SIAPE ficam na mesma aba Usuarios (só no
    servidor), mas são editados em Cadastros → Integrantes, que todos veem (os números, só quem coordena).
  - A ficha tem **um titular e um suplente** (`integrante_titular`, `integrante_suplente`): é o integrante **administrativo** da
    DAPC. Esses dois campos alimentam o Acompanhamento, o filtro "minhas demandas", o limite de 4 processos dos Prazos e a
    comparação com o PCA (coluna "Integrante administrativo do planejamento").
  - Não existe registro dos integrantes demandante, técnico e requisitante.
- **Proposta (a confirmar):**
  - **Tela Usuários vira "Pessoas"** (ou continua "Usuários"): uma lista só, com filtro por unidade. Painel da pessoa: Nome
    completo, Vocativo (o nome usado nas telas e nas fichas, como hoje), Unidade, E-mail, Usuário (para entrar), SIAPE, CPF
    (só Coordenação/Administrador; escondido na lista), e, para quem entra no sistema, nível, áreas, ativo e senha.
  - **Pessoa de outra unidade sem acesso ao sistema:** cadastrada só como integrante (sem senha). Pode ganhar acesso depois
    (ex.: telas de visitantes e gestão superior, já previstas).
  - A ferramenta "nomes das fichas que não são de nenhum usuário" (troca pelo integrante certo) vai junto para Usuários.
    Cadastros fica só com Unidades e Modalidades.
  - **Equipe de planejamento da demanda:** bloco novo no painel da demanda (e no Acompanhamento da DAPC), com uma linha por
    pessoa: papel (Administrativo, Demandante, Técnico, Requisitante), titular ou suplente, e a pessoa. Os campos atuais da ficha
    continuam sendo o **Administrativo** titular e suplente (para não quebrar o PCA, os Prazos e o Acompanhamento); os outros
    papéis ficam numa aba nova (**Equipes**).
- **Decidido pelo usuário (03/12/2026):**
  1. Pessoas de outras unidades **não entram no sistema**: ficam só cadastradas como integrantes (sem senha). Podem ganhar
     acesso depois.
  2. A equipe de planejamento é registrada no **painel da demanda** (e no Acompanhamento da DAPC), escolhendo as pessoas na lista.
  3. **E-mail e Usuário (para entrar) são campos separados**; para quem é da Unilab, o Usuário é sugerido a partir do e-mail.
  4. **Só o Administrador cadastra e altera pessoas** (dando ou não acesso ao sistema). A Coordenação não cadastra: escolhe o
     integrante na demanda.
  5. **CPF: só o Administrador vê.** A Coordenação não precisa (não cria os documentos principais do planejamento); a DAPC
     usaria, mas não terá acesso. Se a regra de negócio mudar, conversa-se de novo. A Coordenação vê a lista (com SIAPE, sem
     CPF) só para consulta.
- **Status:** **Implementada em 03/12/2026.**
- **O que foi feito:**
  - **Usuários** (`backend/acesso_nucleo.js`): campos novos `nome_completo`, `email`, `unidade`, `acesso` ('NAO' = sem acesso);
    `pessoaDaLista` (CPF só para quem gerencia), `cadastroDaPessoa` (confere e-mail, SIAPE, CPF; campo que não vem mantém o valor),
    `opcoesPessoas` (lista "pessoas"); `salvarUsuario` aceita pessoa sem acesso (sem usuário nem senha) e dar ou tirar o acesso;
    `entrar` e `resetarSenha` recusam quem não tem acesso. `cpfValido` veio de `cadastros_nucleo.js`.
  - `backend/acesso.js`: `atualizarIntegrantes` grava também a lista "pessoas"; saiu a ação "integrantes".
  - `backend/cadastros_nucleo.js` e `backend/cadastros.js`: saíram `executarIntegrantes`, `atenderIntegrantes` e
    `lerIntegrantesDoPca`; `renomearIntegrante` também atualiza as equipes.
  - **Equipe**: entidade `equipes` (aba Equipes) em `backend/nucleo.js`; operações `equipe_incluir` e `equipe_retirar` em
    `backend/linha_nucleo.js`; no app, `incluirNaEquipe` e `retirarDaEquipe` em `app/src/ui/acoes/linha.ts`, o bloco
    `app/src/ui/paineis/BlocoEquipe.tsx` (em `PainelLinha.tsx` e `PainelDemanda.tsx`), tipos em `app/src/dominio/tipos.ts`
    (`IntegranteEquipe`, `PAPEIS_EQUIPE`) e a loja `equipes` no banco do aparelho (`app/src/dados/db.ts`, versão 11).
  - **Telas**: `TelaUsuarios.tsx` (filtro por unidade, busca, SIAPE, "Sem acesso", nomes das fichas sem usuário),
    `PainelUsuario.tsx` (formulário completo, interruptor "Tem acesso ao sistema", CPF e Copiar CPF só para o Administrador);
    `TelaCadastros.tsx` e `PainelCadastros.tsx` ficaram só com Unidades e Modalidades.
  - Testes: `app/src/dominio/cadastros.test.ts` (pessoas, CPF e SIAPE) e `app/src/sync/equipe.test.ts`.
- **Ajuste pedido em 07/12/2026:** a tela Usuários ficou dividida em seções: **Com acesso ao sistema** e **Sem acesso ao
  sistema**, cada uma com a contagem no título; os **desativados** vão para uma terceira seção, recolhida (decisões do usuário).
  Função nova `separarPorAcesso` em `app/src/dominio/acesso.ts` (teste em `app/src/dominio/acesso.test.ts`); tela em
  `app/src/ui/telas/TelaUsuarios.tsx`; estilo das seções em `app/src/estilos/acesso.css`.
- **Ajuste de 07/12/2026:** quem não tem acesso ao sistema saiu da lista do **"Ver como…"**
  (`app/src/ui/telas/TelaVerComo.tsx`), e o servidor recusa ("Esta pessoa não tem acesso ao sistema", `registrarVerComo` em
  `backend/acesso_nucleo.js`). Teste em `app/src/dominio/cadastros.test.ts`.

---

## F11 — Agenda do Coordenador
_Pedida em 03/12/2026. Começa depois que o usuário concluir a tela CheckList._

- **O que o usuário pediu:**
  1. **Tela nova**, que **só o coordenador vê** (exceção à regra "todos veem tudo").
  2. Registra **férias, recesso, ausências e aniversários** dos membros da equipe: as pessoas cadastradas em **pelo menos
     uma área da CCA** (CCA, DAPC, DILIC, SAD, DCCA).
  3. **Parte de cima** chama a atenção para **ausências e aniversários**. Aniversário com destaque do tipo
     **"Parabéns! Hoje tem aniversariante no setor!"**.
  4. Em seguida, um **resumo da equipe**, por exemplo: "12 membros da equipe cadastrados, 9 em atividade".
  5. **Lista dos membros ausentes** (hoje).
  6. **Parte principal:** um **calendário** parecido com o do app Agenda do usuário.
  7. **Início do Coordenador** fica diferente: uma **faixa no topo** lembra de olhar a agenda, principalmente quando houver
     aniversariante.
- **Como está hoje (conferido no código):** a tela Usuários não tem **data de nascimento**; não existe registro de férias nem de
  ausências. O menu prevê "Calendário" no grupo Acompanhamento (para todos, sobre contratações), que é outra coisa.
- **Decidido pelo usuário (03/12/2026):**
  1. O coordenador **substituto** e o **Administrador** também veem a Agenda completa.
  2. **Cada pessoa registra as próprias** férias, recessos e ausências. **Chefias** inserem e editam as dos outros,
     principalmente as da sua equipe (a **Coordenação**, as de todos).
  3. A **data de nascimento** fica no **cadastro da pessoa** (tela Usuários).
  4. **Recesso é individual**, como as férias (um grupo tira num período, outro grupo em outro).
  5. Por enquanto, basta **"Ausência" com uma observação** (sem tipos).
  6. O calendário de referência é o do app **Agenda** (`D:\03-PESSOAL\AGENDA`: `app/src/ui/telas/TelaCalendario.tsx`,
     `app/src/ui/calendario/` com as visões Dia, Semana e Mês, e `app/src/estilos/calendario.css`). Também é Preact: dá para
     aproveitar.
- **Esboço aprovado pelo usuário (03/12/2026)** — resolve os itens que estavam em aberto:
  | Quem | O que vê | O que registra e edita |
  |---|---|---|
  | Coordenador, substituto e Administrador | A Agenda inteira: destaques, resumo e calendário de todos | Os registros de todos |
  | Chefe de Divisão | A Agenda só com as pessoas da(s) sua(s) área(s) | Os registros da(s) sua(s) área(s) |
  | Servidor | Não abre a Agenda; no Início, o cartão "Minhas férias e ausências" | Só os próprios registros |
  - Equipe = pessoas **ativas** com pelo menos uma área da CCA. Aniversário mostra só **dia e mês**.
  - Faixa no Início para quem coordena quando há aniversariante ou ausente hoje, com o atalho "Abrir a agenda".
- **Status:** **Implementada e publicada em 03/12/2026** (servidor @35); **aprovada pelo usuário em 03/12/2026**. Regras completas:
  ESPECIFICACAO.md, seção 6, "Agenda da equipe".
- **O que foi feito:**
  - Servidor: `backend/agenda_nucleo.js` (`executarAgenda`, `pessoasDaAgenda`, `conferirAusencia`), `backend/agenda.js`
    (`atenderAgenda`, aba **Ausencias** só do servidor), ação "agenda" em `backend/acesso.js`; campo `nascimento` e
    `nascimentoValido` em `backend/acesso_nucleo.js`.
  - App: regras em `app/src/dominio/agenda.ts`; ações em `app/src/ui/acoes/agenda.ts`; tela `app/src/ui/telas/TelaAgenda.tsx`;
    painel `app/src/ui/paineis/PainelAusencia.tsx`; faixa e cartão do Início em `app/src/ui/componentes/AgendaInicio.tsx`;
    data de nascimento em `PainelUsuario.tsx`; visual em `app/src/estilos/agenda.css`.
- **Ajuste pedido em 07/12/2026:** na tela Usuários, **Data de nascimento** virou **Aniversário**, só com **dia e mês**
  (duas listas: dia e mês). Continua na coluna `nascimento` da aba Usuarios, agora como 'MM-DD'.
  - `aniversarioDe` (no lugar de `nascimentoValido`) em `backend/acesso_nucleo.js`: confere dia e mês (29/02 vale) e tira o
    ano das datas antigas; o ano nunca vai para o app, e some da planilha quando a pessoa é salva de novo.
  - `aniversarioDaPessoa` em `backend/agenda_nucleo.js` (a Agenda aceita os dois formatos).
  - `partesAniversario` e `juntarAniversario` em `app/src/ui/paineis/PainelUsuario.tsx`. Testes em `app/src/sync/agenda.test.ts`.
  - Testes: `app/src/dominio/agenda.test.ts` e `app/src/sync/agenda.test.ts`.

## F12 — TEMPORÁRIO: modo administrador sempre ligado
_Pedida e implementada em 07/12/2026._

- **O que o usuário pediu:** "Até colocarmos o sistema em execução plena disponível para os servidores, quero que me dê
  poderes de administrador. Quando disponibilizarmos o sistema, voltamos a regra anterior."
- **Decidido pelo usuário:** o modo administrador fica **sempre ligado** na conta do Administrador: sem a senha de
  administrador separada e sem desligar sozinho depois de 15 minutos.
- **O que foi feito:**
  - Chave `ADMIN_SEMPRE_LIGADO = true` em `backend/acesso.js` (vai para o contexto como `adminSempreLigado`).
  - `poderes` em `backend/acesso_nucleo.js`: com a chave ligada, o Administrador tem `gerencia` sempre, e a resposta traz
    `modo_admin_sempre`. Os outros níveis não mudam. A auditoria continua registrando o que ele faz.
  - Tela `app/src/ui/telas/TelaModoAdmin.tsx`: mostra "Sempre ligado (temporário)" e explica. Sem faixa amarela no topo.
  - Teste: `app/src/sync/acesso.test.ts` ("modo administrador sempre ligado").
- **Para voltar à regra anterior (ao liberar o sistema):** em `backend/acesso.js`, trocar `ADMIN_SEMPRE_LIGADO = true` por
  `false` e publicar o servidor. Nada mais precisa mudar.

## F13 — Menu por perfil: o que cada pessoa vê
_Pedida em 07/12/2026._

- **O que o usuário pediu:** decidir se todos veem tudo (e editam só o que lhes compete) ou se parte do menu fica escondida.
  Escolheu o **meio-termo**, com estes detalhes:
  1. **Início** está em reconstrução: **não mexer**.
  2. **Demandas**: todos veem (as unidades acompanham as demandas que vão chegar a elas).
  3. **Plano (PNCP), Prazos, Cadastros e Virada do ano**: só a Coordenação.
  4. **Painéis externos** (ainda não construída): pode ser vista por todos.
  5. **Agenda**: todos abrem e registram os **próprios** afastamentos (férias, recesso, ausências); não mexem nos de outros,
     salvo o **chefe de unidade**, que mexe nos da mesma unidade.
  6. **Demandas, Agenda e Painéis externos vão para o grupo Acompanhamento.** O grupo CCA fica só com telas exclusivas da CCA.
- **Como está hoje (conferido no código, `app/src/ui/rotas.ts`):** todos veem todos os grupos (os da própria área primeiro);
  quem altera o quê é conferido pelo servidor. Escondidos: Agenda (só Coordenação, substituto, Administrador e Chefe de
  Divisão) e Administração (cada item com a sua regra). A **Agenda no servidor já funciona como o pedido**: o Servidor vê e
  registra só os seus; o **Chefe de Divisão**, os das pessoas da(s) mesma(s) área(s); a Coordenação, todos
  (`pessoasDaAgenda`, em `backend/agenda_nucleo.js`). Só o menu a esconde.
- **Proposta:**

  | Grupo | Telas | Quem vê | Quem altera |
  |---|---|---|---|
  | Início | Início | todos | (sem mudança) |
  | Acompanhamento | Painel · Linha de produção · Calendário · Pontos de atenção | todos | como hoje |
  | Acompanhamento | **Demandas** (vem da CCA) | todos | Coordenação (como hoje) |
  | Acompanhamento | **Agenda** (vem da CCA) | todos | cada um os seus; Chefe de Divisão, os da sua área; Coordenação, todos |
  | Acompanhamento | **Painéis externos** (vem da CCA) | todos | — (em construção) |
  | CCA · Coordenação | Plano (PNCP) · Prazos · Cadastros · Virada do ano | **só quem coordena** (Coordenação, substituto, Administrador) | Coordenação |
  | DAPC / DILIC-SAD / DCCA | as telas de cada área | a própria área: grupo **aberto**; as outras áreas: o grupo **aparece recolhido e trancado** (não abre) | a própria área (como hoje) |
  | Administração | Usuários, Funções temporárias, Auditoria… | como hoje | como hoje |

  - **Coordenação e Administrador** continuam vendo tudo aberto (eles alteram em todas as áreas).
  - **Grupos das outras áreas (decidido em 07/12/2026):** aparecem no menu **recolhidos e sem poder abrir** (com um
    cadeado). A pessoa só abre os grupos e as telas que tem permissão. Por isso não há "só consulta" tela por tela.
  - **Endereço digitado**: quem não pode ver uma tela e digita o endereço dela cai no Início (já funciona assim).
  - **Atenção:** esconder do menu é organização, não sigilo: os dados das demandas e da Linha continuam indo para todos os
    aparelhos (a sincronização é a mesma). O que é sigiloso de verdade (CPF, Agenda dos outros, Usuários) já fica só no
    servidor.
- **A decidir antes de implementar:**
  1. ~~Os servidores da CCA veem o grupo CCA · Coordenação?~~ **Decidido (07/12/2026): não, só quem coordena** (Coordenação,
     substituto, Administrador). Os prazos de cada um continuam no Início.
  2. ~~Chefe de unidade = Chefe de Divisão?~~ **Decidido (07/12/2026): sim**, o nível Chefe de Divisão, com a(s) área(s) dele.
     As pessoas de outras unidades (sem área da CCA) não entram na Agenda, que é da equipe da CCA.
  3. ~~"Só consulta" nas telas das outras áreas?~~ **Decidido (07/12/2026):** os grupos das outras áreas aparecem
     recolhidos e não abrem; só se abre o que se tem permissão.
- **Encontrado no teste com "Ver como…" (07/12/2026):**
  - **Daniel (Servidor, DCCA):** a Agenda não aparece no menu, e o botão "Abrir a agenda" do Início não leva a lugar nenhum
    (a tela é recusada e volta ao Início). Com a F13, a Agenda aparece para todos e o botão passa a funcionar.
  - **Fabiula (Chefe de Divisão, DILIC):** a Agenda mostrou **todas as pessoas** e o botão **Excluir** num recesso do
    Iristenio. **Causa:** a Agenda vem do servidor sempre com a visão de **quem está conectado de verdade** (o
    Administrador); o "Ver como…" só muda o menu e as telas que usam os dados do aparelho. A Fabiula de verdade veria só ela
    e as pessoas da DILIC (a regra do servidor está certa), e no "Ver como…" nada é gravado. **Correção proposta:** no
    "Ver como…", o app pede ao servidor a Agenda **como a pessoa escolhida a veria** (só leitura), para o teste ficar fiel.
- **Status:** **Implementada em 07/12/2026** ("Sim, implemente e publique").
- **O que foi feito:**
  - Menu (`app/src/ui/rotas.ts`): Demandas, Agenda e Painéis externos no grupo Acompanhamento, para todos; `gruposDaArea`
    (o grupo CCA é só de quem coordena); `gruposDoUsuario` marca `trancado` nos grupos das outras áreas; `telaPermitida`
    não abre tela de grupo trancado. Saiu `veAgenda` (a Agenda é de todos).
  - `app/src/ui/layout/MenuLateral.tsx`: o grupo trancado aparece apagado, com cadeado, e não abre (também no menu
    recolhido); estilo em `app/src/estilos/menu.css`.
  - Agenda no "Ver como…": `visaoComo` em `backend/agenda_nucleo.js` (só quem gerencia; devolve a visão da pessoa escolhida,
    marcada `somente_leitura`); `pessoaComPoderes` em `backend/agenda.js`; o app pede com `ver_como` e recarrega ao entrar
    ou sair do "Ver como…" (`app/src/ui/acoes/agenda.ts`); o painel da ausência usa a pessoa vista
    (`app/src/ui/paineis/PainelAusencia.tsx`).
  - Início: não mexido (está em reconstrução).
  - Testes: `app/src/ui/rotas.test.ts` (novo) e `app/src/sync/agenda.test.ts`.

## F14 — Visão de visitante (e da gestão superior)
_Pedida em 07/12/2026._

- **O que o usuário pediu:** "Vamos começar a implementar a visão de visitante. Acho que ela deve servir para a gestão
  superior também se for bem planejada."
- **Já previsto na ESPECIFICACAO.md:** seção 3.5 (visitante só pelo link, sem login; gestão superior com link pessoal sem
  senha, revogável, sem observações internas), seção 8 (computador primeiro; páginas sem dados sensíveis) e decisões em
  aberto 2 e 3 (seção 10).
- **Conferido no código (07/12/2026):** o servidor (`backend/appsscript.json`) roda **com a conta da CCA** e aceita chamadas
  **sem login de Google** ("Qualquer pessoa, inclusive anônima") — o login do app já funciona assim. Então uma página no
  GitHub Pages pode pedir ao servidor dados públicos **sem o visitante autorizar nada** (o problema que arquivou o painel da
  Secom no sistema antigo era o visitante ter de autorizar o script). Falta só um pedido público no servidor que devolva
  **apenas os campos liberados**.
- **Decidido pelo usuário (07/12/2026):**
  1. **Escopo só do visitante.** A gestão superior fica para uma atualização futura ("caso a administração superior precise
     de acesso, planejaremos isso em atualizações futuras").
  2. O visitante vê **apenas duas telas: Painéis externos e Calendário** — e a tela Calendário passa a se chamar
     **Calendário de Contratações** (no menu também). **Todas as outras telas ficam invisíveis** para o visitante.
  3. Nunca aparece ao visitante: CPF, SIAPE, nomes de servidores, observações internas, links do SEI, prazos, agenda.
  4. **Entrada:** por um **link direto** (ex.: `…/#/visitante`) e também por um botão **"Entrar como visitante"** na tela
     de login. Sem usuário nem senha.
  5. **Calendário de Contratações** para o visitante: só a lista (grupos, filtros e botão de ano); **tocar numa demanda não
     abre nada** — a ficha da demanda fica só para a equipe.
  6. **Painéis externos:** o conteúdo para o visitante será desenhado depois; por enquanto aparece como "em construção".
- **Como fazer (técnico):** o servidor já roda com a conta da CCA e aceita chamadas sem login de Google
  (`backend/appsscript.json`), então o visitante **não precisa autorizar nada** (o problema do sistema antigo). Um pedido
  público novo no servidor devolve **só os campos do Calendário** (PGC, UD, objeto, categoria, status, etapa, ordem de
  processamento), guardado pronto por alguns minutos para aguentar muitas visitas. O visitante não recebe a sincronização
  da equipe (nada fica guardado no aparelho dele além dessa lista).
- **O que foi feito (07/12/2026):**
  - Servidor: `backend/publico_nucleo.js` (`CAMPOS_PUBLICOS`, `calendarioPublico`: só os campos liberados) e
    `backend/publico.js` (`atenderPublico`: lê a planilha e guarda a resposta pronta por 5 minutos). Em `backend/api.js`,
    `doPost` atende os pedidos `publico_…` **antes** de exigir a sessão; os demais pedidos continuam exigindo login.
  - App: `chamarPublico` em `app/src/sync/motor.ts`; modo visitante em `app/src/ui/visitante/visitante.ts`
    (`entrarComoVisitante`, `sairDoVisitante`, `desligarVisitante`, `telaDoVisitante`, `useVisitante`, link `#/visitante`);
    tela do visitante em `app/src/ui/visitante/EstruturaVisitante.tsx` (`EstruturaVisitante`, `CalendarioVisitante`,
    `PaineisVisitante`); a lista do calendário virou o componente `CalendarioContratacoes` em
    `app/src/ui/telas/TelaCalendario.tsx` (equipe e visitante); botão "Entrar como visitante" em
    `app/src/ui/telas/TelaLogin.tsx`; `Portaria` em `app/src/ui/App.tsx`; menu da equipe: "Calendário de Contratações"
    (`app/src/ui/rotas.ts`); estilos em `app/src/estilos/visitante.css`.
  - Teste: `app/src/sync/publico.test.ts` (só os campos liberados; nada de nomes, processos, valores e observações).

## F15 — Rodapé "Uso do sistema" na tela Início
_Pedida em 09/12/2026._

- **O que o usuário pediu:** "é possível medir o número de acessos ao sistema? Pensei em colocar esse dado na tela inicial,
  no rodapé como um dado estatístico do tipo Número de acessos médios, acessos na última hora, acessos total, etc."
- **Decidido pelo usuário (09/12/2026), sobre a proposta:**
  1. Rodapé discreto no fim da tela Início, visto por **todos os usuários** com login; o **visitante não vê**.
  2. Números: **Hoje**, **Últimos 7 dias**, **Média por dia útil** (últimos 30 dias, segunda a sexta, sem contar hoje),
     **Total** e **Visitantes (30 dias)**. "Última hora" ficou de fora (com equipe pequena quase sempre daria 0 ou 1).
  3. **Acesso de usuário** = cada entrada com usuário e senha (a sessão termina após 2 horas sem uso). **Visita** = cada
     vez que alguém abre o Calendário como visitante; só um contador por dia, **sem identificar ninguém** (LGPD).
  4. Os números são **recalculados a cada 6 horas** ("não precisa ser preciso o tempo todo"); o rodapé mostra a hora do
     último cálculo.
  5. A contagem **começa na publicação** (os logins de teste ficam de fora) e os **logins do administrador não entram**.
  6. Todos veem os mesmos números, **sem detalhe por pessoa**. Acessos por pessoa ou por área: só se pedido depois, à
     parte (é dado pessoal).
- **O que foi feito (09/12/2026):**
  - Servidor: `backend/uso_nucleo.js` (`estatisticasDeUso`, `somarVisitaDoDia`, `somarDiasUso`, `diaDaSemanaUso`) e
    `backend/uso.js` (`estatisticasUso`: lê os logins da aba Auditoria e guarda o resultado 6 horas no cache;
    `contarVisitaPublica`: soma a visita do dia na propriedade `USO_VISITAS_DIA`, guardando só 40 dias). O início da
    contagem fica na propriedade `USO_DESDE`, gravada no primeiro cálculo. Ação `uso_sistema` em `backend/acesso.js`;
    a contagem da visita é chamada em `doPost` (`backend/api.js`) quando chega `publico_calendario`.
  - App: componente `RodapeUso` em `app/src/ui/componentes/RodapeUso.tsx` (cada aparelho pede ao servidor no máximo uma
    vez por hora; sem internet mostra o último guardado), colocado em `app/src/ui/telas/TelaInicio.tsx`; estilo
    `.rodape-uso` em `app/src/estilos/inicio.css`.
  - Teste: `app/src/sync/uso.test.ts`.

## F16 — Botão "Iniciar Abertura" na ficha da demanda
_Pedida em 09/12/2026 (texto trazido do chat Dúvidas e informações)._

- **O que o usuário pediu:** em Demandas, na ficha da demanda, um botão **Iniciar Abertura** logo abaixo do campo
  Processo de contratação, para não precisar ir à Linha de produção.
- **Decidido pelo usuário (09/12/2026):** quem vê: Coordenação, substituto em exercício e Administrador. Aparece com
  Status 0 e o número digitado (mesmo sem salvar). Um clique: confirmação, salva a ficha e inicia a Abertura com a data
  de hoje. **O número precisa estar no formato do SEI** (impede, não só avisa). O botão da Linha de produção e o servidor
  não mudam. Regra registrada no `ESPECIFICACAO.md` (Linha de produção).
- **O que foi feito (09/12/2026):**
  - `app/src/dominio/fichas.ts`: `PROCESSO_SEI`, `processoSeiValido` e `mostraIniciarAbertura`.
  - `app/src/ui/paineis/PainelDemanda.tsx`: o botão e a função `iniciarAbertura`; as conferências do Salvar viraram
    `fichasParaSalvar` (usada pelo Salvar e pelo botão). A Abertura usa `registrarNaLinha` (`app/src/ui/acoes/linha.ts`).
  - Estilo `.iniciar-abertura` em `app/src/estilos/formularios.css`. Testes em `app/src/dominio/fichas.test.ts`.

## F17 — Equipe de planejamento: Administrativo de fora da CCA e nome completo na lista
_Pedida em 10/12/2026._

- **O que o usuário pediu:** "só é possível escolher entre Demandante, Técnico e Requisitante. Ocorre que, em algumas
  situações nenhum dos membros é da equipe CCA (demandas de engenharia, por exemplo). Então é necessário adicionar a
  função Administrativo também. Além disso, verifique a possibilidade de acrescentar ao lado do vocativo, na lista
  suspensa, o nome completo entre parênteses pois há muitos homônimos na Unilab."
- **Decidido pelo usuário (10/12/2026):** Administrativo como 4º papel da equipe (qualquer pessoa, titular ou suplente);
  o integrante Administrativo da ficha continua igual. Nome completo entre parênteses na lista, sabendo que ele chega ao
  aparelho de todos os usuários.
- **O que foi feito (10/12/2026):**
  - Servidor: `PAPEIS_EQUIPE` com `administrativo` em `backend/linha_nucleo.js`; nova função `opcoesPessoasNomes` em
    `backend/acesso_nucleo.js` (lista `pessoas_nomes`: "vocativo<TAB>nome completo"); `atualizarIntegrantes` em
    `backend/acesso.js` grava essa lista e passa a notar mudança de nome completo.
  - App: `PAPEIS_EQUIPE` em `app/src/dominio/tipos.ts`; em `app/src/ui/paineis/BlocoEquipe.tsx`, nova função
    `nomesCompletos`, a linha "Administrativo" junta ficha e equipe, e a lista mostra "Vocativo (Nome completo)".
  - Testes: `app/src/sync/equipe.test.ts` e `app/src/dominio/cadastros.test.ts`.

## F18 — Atualização sem botão para o público
_Pedida em 11/12/2026._

- **O que o usuário pediu:** no modo visitante e no Calendário de Contratações avulso, não mostrar o aviso "Nova versão
  disponível"; a versão nova é aplicada sozinha na próxima vez que a pessoa abrir o link, sem recarregar a tela enquanto
  ela olha. Para quem entra com usuário e senha, o aviso com o botão "Atualizar" continua. Uma aba com login aberta no
  mesmo navegador nunca pode ser recarregada.
- **O que foi feito (11/12/2026):** `app/src/ui/layout/AvisoAtualizacao.tsx` não mostra o aviso quando `useVisitante()`
  ou `useCalendarioAvulso()` estão ligados (nenhuma função nova). Nada força a atualização: a versão nova passa a valer
  quando todas as abas do sistema forem fechadas (ou quando alguém logado tocar em "Atualizar").

---

## F19 — Proteções para o crescimento do sistema
_Estudo de 14/12/2026. O usuário pediu para guardar a ideia e implementar depois; nada foi programado._

- **Situação (pelo código; as linhas reais da planilha não foram contadas):** o tamanho não é risco próximo. O Google aceita
  20 milhões de células por planilha. LOG_SYNC e Auditoria já se limpam sozinhas (3.000 e 5.000 linhas) e a aba de sessões
  reaproveita linhas. O primeiro sinal de crescimento será lentidão, porque a aba que muda é lida inteira.
- **As três proteções:**
  1. Quadro **"Saúde da planilha"** para o administrador: linhas por aba, uso do limite de células, maior célula e aviso
     antecipado.
  2. **Células grandes:** a célula aceita 50 mil letras. Os Relatórios da DAPC e a lista `outros` do SEI já têm limite; faltam o
     CheckList (`documento`, `historico`) e os `docs` do SEI.
  3. **Versões do servidor:** limite de 200 por projeto do Apps Script; 60 em 14/12/2026. Cada `update-deployment` cria uma.
     Juntar mudanças numa publicação só e apagar as antigas no editor (Histórico do projeto → apagar versões em massa). A
     versão em uso não pode ser apagada; a exclusão é definitiva e não existe pelo clasp nem pela API.
- **Quando o quadro avisar:** levar os históricos de anos encerrados para uma planilha de arquivo; ler só o final das abas de
  histórico.
- **Se o uso crescer muito** (dezenas de pessoas gravando juntas): trocar a planilha por um banco de dados, com a TI.

---

## F20 — DAPC: Itens do Termo de Referência
_Pedida, construída e publicada em 14/12/2026 (servidor @61; ajustes @62)._

- **O que o usuário pediu:** a DAPC escolhe um processo e gera um link para o demandante preencher os itens do TR (grupo,
  CATMAT/CATSER, descrição, unidade, quantidade e valor), numa tela simples, sem menu e só com aquele processo. Depois a DAPC
  valida e copia a tabela inteira para o TR.
- **Decidido pelo usuário (14/12/2026):** link de 15 dias, que a DAPC renova ou cancela; enviada, a lista fica bloqueada e só
  volta ao demandante se a DAPC devolver; a DAPC pode corrigir direto (fica registrado quem mudou) ou pedir correção item a item.
  Sem envio de e-mail pelo sistema.
- **Ajustes pedidos no primeiro uso (14/12/2026):** link sem responsável cadastrado; sem o botão "Abrir e-mail"; link abre mesmo em
  navegador com a versão antiga guardada (`app/public/atualiza-link.js`).
- **Para depois:** envio à SAD e os campos dela.
- Regras, telas, arquivos e funções: `ESPECIFICACAO.md`, "Tela Itens do TR da DAPC". Segurança do link: `SEGURANCA.md`.

---

## F21 — Ficha da demanda: Integrantes de Planejamento e SEI automático
_Pedida e implementada em 16/12/2026 (servidor @63)._

- **O que o usuário pediu:** a Coordenação não entendia onde cadastrar os integrantes ("integrante" aparecia em dois blocos) e,
  ao salvar o link do SEI, nada acontecia até alguém tocar em "Conferir no SEI" na Linha de produção. "Se um número de processo
  foi atribuído, o processo foi aberto; com o link, o sistema já sabe a data."
- **Decidido pelo usuário (16/12/2026):** nova ordem da ficha, com o Link do SEI logo abaixo do processo; bloco "Integrantes de
  Planejamento" com DAPC titular e suplente e a Unidade Demandante; Modalidade e UD Centralizadora depois do bloco; "Salvar
  equipe" grava tudo do bloco; Administrativo de fora da CCA como mais um papel da Unidade Demandante.
- **O que foi feito:** `app/src/ui/paineis/PainelDemanda.tsx` (nova ordem e a função `gravarSeMudou`, que grava a ficha sem fechar
  o painel); `app/src/ui/paineis/BlocoEquipe.tsx` (bloco novo, `salvarEquipe` e a interface `DapcNaEquipe`);
  `app/src/ui/paineis/BlocoSei.tsx` (`lerSei`: confere ao salvar e pelo botão); `backend/linha_nucleo.js` (`registrarPeloSei`
  aceita Status 0 com processo). Teste em `app/src/sync/pistas.test.ts`. Regras em `ESPECIFICACAO.md` (equipe de planejamento).
- **Complemento (16/12/2026, pedido do usuário): busca no campo Pessoa.** Com dezenas de nomes, a lista simples ficou difícil.
  O campo virou um texto com a lista logo abaixo, que filtra enquanto se digita: sem diferença de acentos e maiúsculas, qualquer
  trecho do apelido ou do nome completo, palavras em qualquer ordem; setas e Enter ou clique para escolher. Só aceita nome da
  lista. Novo componente `CampoBusca` e função `filtrarOpcoes` em `app/src/ui/componentes/CampoBusca.tsx` (testes em
  `CampoBusca.test.ts`); estilos `.campo-busca` em `app/src/estilos/formularios.css`; usado em `BlocoEquipe.tsx`. Só o app mudou.

## F22 — Prazos: Adesão a IRP como órgão participante e Fase externa
_Pedida em 17/12/2026 (pedido do coordenador, por mensagem)._

- **O que foi pedido:** "é bom colocar fase externa aqui na indicação da ação dos prazos" e "Adesão a IRP como órgão
  participante. Prazo: 60 dias contados na data de registro".
- **Decidido pelo usuário (17/12/2026):** adesão a IRP = 60 dias **corridos**, com alerta (vencendo/atrasado); fase externa
  = **data-limite livre** (quem inicia informa o início e a data-limite); os dois sem base legal por enquanto.
- **O que foi feito (17/12/2026):**
  - Servidor (`backend/prazos_nucleo.js`): atos `irp_adesao` (60, corridos) e `fase_externa` (contagem nova `livre`). Ao
    iniciar a fase externa, a data-limite é obrigatória e precisa ser depois do início; fica gravada em `prorrogado_para`
    (sem coluna nova). Corrigir o início não pode passar da data-limite.
  - App: tipos em `app/src/dominio/tipos.ts`; lista `ATOS`, `descreverDuracao` (sem base mostra só os dias) e nova
    função `limiteLivre` em `app/src/dominio/prazos.ts`; `irp_adesao` vai para a DAPC nos Pontos de atenção
    (`app/src/dominio/atencao.ts`); `iniciarPrazo` envia a data-limite (`app/src/ui/acoes/prazos.ts`); campo
    "Data-limite" e "Até" sem "(prorrogado)" na fase externa em `app/src/ui/paineis/PainelPrazos.tsx`. O aviso
    "vence em" ao iniciar passou a usar a mesma conta da data-limite (antes contava sempre dias úteis).
  - Testes: `app/src/sync/prazos.test.ts`. Especificação: seção 5.5.

## F23 — Retirar o botão "Atualizar pelo PCA" da tela Demandas
_Pedida em 22/12/2026._

- **Por quê:** o botão lia a planilha do sistema antigo, desativado em 10/12/2026, e gravava sem pedir confirmação
  (preenchia campos vazios e podia devolver um valor antigo a um campo apagado de propósito).
- **Decidido pelo usuário (22/12/2026):** retirar o botão, sem fazer antes uma consulta só de leitura para comparar.
- **O que foi feito (22/12/2026):**
  - App: botão retirado de `app/src/ui/telas/TelaDemandas.tsx`; painel e título retirados de `app/src/ui/App.tsx` e
    `app/src/ui/estado.tsx`; apagados `app/src/ui/paineis/PainelPca.tsx` e `app/src/ui/acoes/pca.ts`.
  - Servidor: ação "pca" retirada de `backend/acesso.js`; apagados `backend/pca.js`, `backend/pca_nucleo.js` e
    `backend/dapc_nucleo.js` (só o botão os usava).
  - Testes: apagado `app/src/sync/pca.test.ts`; retiradas as partes que usavam esse código em `acompanhamento.test.ts`,
    `partes.test.ts` e `virada.test.ts`.
  - Continuam: a planilha antiga, a aba PCA_Mantidos e a leitura da planilha antiga pela sincronização das 6h, Cadastros,
    Relatórios da DAPC e "Recomeçar dados de trabalho" (este último refaz as fichas a partir da planilha antiga, parada
    desde 10/12/2026: nada mudou ali, fica para decisão do usuário).

## F24 — Retirar o "Recomeçar dados de trabalho"
_Pedida em 22/12/2026._

- **O que o usuário disse:** "Não vamos precisar do recomeçar dados de trabalho. O sistema atual já está sendo utilizado como
  o oficial." Pedido de retirar: "Sim, retire".
- **O que foi feito (22/12/2026):**
  - Servidor: ação "recomecar" e o envio de `geracao_trabalho` retirados de `backend/acesso.js`; apagados
    `backend/recomecar.js` e `backend/recomecar_nucleo.js`; comentário do modo de teste em `backend/pncp.js`.
  - App: cartão retirado de `app/src/ui/telas/TelaAjustes.tsx`; `recomecarDados` e `conferirGeracaoTrabalho` retirados de
    `app/src/sync/motor.ts`; `ENTIDADES_TRABALHO` retirado de `app/src/dominio/tipos.ts`.
  - Testes: bloco do recomeço retirado de `app/src/sync/motor.test.ts`.
  - Servidor de testes local (`app/scripts/servidor-falso.mjs`): sem o recomeço e sem o "Atualizar pelo PCA" (ele ainda
    carregava os arquivos apagados na F23).
  - Continua: "Apagar dados importados" (só no modo de teste, que está desligado). `fichasDoPca` e `indexarFichasPca`
    (`backend/fichas_nucleo.js`) ficaram sem uso no servidor, mas seguem nos testes.

---

## F25 — Uso sem internet
_Anotada, decidida com o usuário e implementada em 28/12/2026._

- **O que o usuário disse:** o acesso sem internet é perigoso, porque a pessoa pode inserir dados e fechar o sistema sem que
  tenham sido sincronizados. Sugere **não permitir abrir o sistema sem internet**. Falta verificar o que fazer quando a
  internet **cair durante o uso**.
- **Como era antes (pelo código, `app/src/sync/motor.ts` e `app/src/ui/acoes/sair.ts`):**
  - O login exige internet. Sem ela, só abre quem já tem sessão válida no aparelho (mesmo dia, menos de 2 horas sem uso).
  - As alterações da **ficha da demanda** (Demandas) entram numa fila no aparelho e são enviadas depois; o menu mostra
    "Offline" ou "Pendente (N)". As ações pedidas direto ao servidor (Prazos, Linha de produção, Agenda…) são recusadas sem
    internet.
  - Fechar o navegador com fila pendente **não mostra aviso**. A fila fica no aparelho e só segue quando o sistema abrir de
    novo nele; se a sessão vencer, quando a mesma pessoa entrar de novo. Ao clicar em **Sair**, há aviso de que se perdem.
- **Regras decididas (28/12/2026):**
  1. **Abrir sem internet:** o sistema não abre. Mostra "Sem conexão com a internet" e um botão para tentar de novo; se houver
     alteração parada no aparelho, essa tela avisa.
  2. **Internet caiu durante o uso:** o sistema continua aberto só para consulta, com faixa visível no topo e os botões de
     salvar travados. O que estava sendo digitado continua na tela, para salvar quando a conexão voltar.
  3. **Fechar a janela com alteração não enviada:** o navegador pergunta se quer mesmo sair (o texto é do navegador e, no
     tablet, o aviso nem sempre aparece; a proteção principal é a regra 2).
  4. **O que já estava na fila quando a conexão caiu:** fica guardado e é enviado sozinho quando ela voltar, como hoje.
- **Vale para todos:** equipe, visitante, Calendário avulso e link do demandante (Itens do TR). Confirmado pelo usuário.
- **Como o sistema sabe se há internet** (`app/src/sync/internet.ts`): pede um arquivo minúsculo do próprio site
  (`conexao.txt`) e, se ele não vier, tenta o servidor do Google. Só com as duas falhas considera "sem internet", porque o
  Wi-Fi pode estar ligado sem internet. Confere ao abrir, ao voltar à aba, a cada 30 segundos e, sem internet, a cada 5.
- **Limite conhecido:** com o Wi-Fi ligado e a internet parada, a faixa pode levar uns 30 segundos para aparecer. Uma ficha
  salva nesse intervalo fica guardada no aparelho e segue a regra 4; o navegador avisa se a pessoa tentar fechar.
- **Só o Google fora do ar** não conta como falta de internet: o menu mostra "Erro" e o sistema tenta de novo, como antes.
- **Onde está no código:** tela, faixa, trava dos botões e aviso ao fechar em `app/src/ui/componentes/GuardaInternet.tsx`; a
  recusa de gravação em `app/src/dados/repositorio.ts` e `app/src/sync/motor.ts`.

## F26 — Menu Manuais
_Pedida e implementada em 28/12/2026, depois que o usuário aprovou o Manual do Coordenador._

- **Menu:** item **Manuais** no rodapé do menu, acima de Ajustes, com um cartão por manual. O manual abre em outra aba.
- **Botão "?"** no canto de cima, à direita, em cada tela: abre o manual na página daquela tela. As telas em construção abrem
  "O que vem por aí". Auditoria, Ver como…, Modo administrador e Planilha e backups são só do Administrador e não estão no
  Manual do Coordenador: ficam sem "?".
- **Quem vê:** cada pessoa vê só os manuais que lhe servem. O do Coordenador aparece para quem coordena (Coordenação,
  coordenador substituto e Administrador). O da DAPC aparece para os servidores e o Chefe da DAPC e também para quem coordena,
  que fica com os dois; o "?" de quem coordena continua abrindo o do Coordenador. Quem ainda não tem manual não vê o menu nem o "?"; eles aparecem quando o manual da
  área ficar pronto.
- **Internet:** o manual só abre com internet. Ele não vai para a cópia do sistema guardada no aparelho (cerca de 4 MB).
- **O site é público:** os manuais só podem ter dados fictícios.
- **Quando o manual mudar:**
  1. Em `SISTEMAS\SISTEMA CCA_MANUAIS\_fonte`, montar o manual: `node montar.mjs`.
  2. Em `SISTEMA CCA\app`, trazer a cópia: `npm run manuais`.
  3. Rodar `npm test` (avisa se algum "?" ficou apontando para uma página que não existe) e publicar.
- **Novo manual ou nova tela:** acrescentar em `app/src/ui/manuais.ts` (quem vê e a página de cada tela); manual novo, também em
  `app/scripts/atualizar-manuais.mjs`.
- **No próprio manual (28/12/2026):** textos e prints refeitos, com o menu Manuais e o "?" (páginas Menu e busca, Início e Perguntas).
- **Manual da DAPC (28/12/2026):** um só para servidores e Chefe, com o que é só do Chefe marcado "Só o Chefe". Tem 19 páginas,
  entre elas "O que a DAPC faz" (o que ela registra e o que pedir à Coordenação) e "Passo a passo por situação". O Painel DAPC,
  em construção, é só citado. O demandante que recebe o link dos itens não tem manual.
- **Mudou uma tela, muda o manual junto (os dois, se for o caso).** Textos em `_fonte`: `conteudo.mjs` e `telas.mjs` (Coordenador) e
  `conteudo-dapc.mjs` (DAPC, que reaproveita partes do outro). Prints: `node preparar-servidor.mjs` e depois `node capturar.mjs`
  (Coordenador) ou `node capturar.mjs dapc` (DAPC). O `node montar.mjs` monta os dois.

## F27 — Prazos: entregue recolhido, texto opcional e fim da caixa Ação / cobrança
_Pedida, aprovada e implementada em 28/12/2026._

- **Prazo entregue:** no painel da demanda, fica em uma linha (nome, data da entrega e "Entregue" ou "Entregue com atraso"). O
  clique abre os detalhes, com Desfazer entrega, Corrigir data e Excluir. Vale para todos que abrem o painel.
- **Iniciar um prazo**, a mesma ordem para todos: Qual prazo → Início em → Data-limite (só na Fase externa) → **O que precisa ser
  feito (opcional, até 120 letras)**. Nos prazos com nome próprio, o texto aparece abaixo do nome, no cartão e na lista. Em
  "Qualquer etapa", ele é o nome do prazo; em branco, o nome é "Autorização, despacho ou manifestação".
- **Caixa Ação / cobrança: retirada.** O prazo já diz o que se espera e o sistema já mostra o atraso. Os textos já escritos
  continuam na planilha (aba `prazos_acoes`), mas não aparecem na tela.
- **Onde está no código:** `app/src/ui/paineis/PainelPrazos.tsx`, `app/src/ui/telas/TelaPrazos.tsx` e `backend/prazos_nucleo.js`.

## F28 — Prazos: data-limite informada em outros prazos (a definir)
_Ideia do usuário em 28/12/2026. **Não implementar** antes de conversar com a Coordenação._

- Verificar com a Coordenação se interessa permitir que ela informe a data-limite também em outros prazos, tendo a data da
  Portaria 811 (a calculada pelo sistema) como o mínimo. Hoje, só a Fase externa tem data-limite informada.
