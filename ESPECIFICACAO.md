# Sistema CCA — Especificação

> Documento vivo: reúne as **regras de negócio** do sistema antes de qualquer programação.
> Cada seção é preenchida à medida que os assuntos são decididos.
> Situação de cada seção: ✅ decidida · 🟡 em discussão · ⬜ não iniciada.

Última atualização: 28/11/2026

---

## 1. Objetivo e escopo 🟡

### Objetivo
Reunir em **um único sistema** o trabalho de todas as subunidades da CCA (Coordenação de Contratações e
Aquisições — Unilab), para que cada processo de contratação siga uma **linha de produção** contínua e,
sempre que possível, automatizada — da demanda até o acompanhamento dos prazos contratuais.

### Quem faz o quê hoje
| Unidade | Responsabilidade |
|---|---|
| **CCA** (coordenação) | Cadastra as demandas no PNCP, estabelece as regras para início dos processos, monitora o andamento e cobra prazos. |
| **DAPC** | Acompanha as unidades demandantes na construção dos processos de contratação, registrando a evolução e as observações. |
| **DILIC** (e a **SAD**, subdivisão) | Minuta editais e avisos de dispensa eletrônica, opera pregões e dispensas e encaminha os resultados para homologação. |
| **DCCA** | Coleta as assinaturas para formalização dos contratos, opera prorrogações e repactuações e monitora os prazos contratuais de modo geral. |

### Fora do escopo
- **Gestão e fiscalização de contratos**: são responsabilidade das unidades demandantes, não da CCA.

### Também faz parte do objetivo
- **Integrações com sistemas do governo**, como o PNCP, sempre que possível.
- **Consulta por pessoas de fora da CCA**: painéis e calendário de contratações (visitantes). A gestão superior usa a
  mesma visão de visitante ou pede login (decidido em 10/12/2026: sem painéis próprios).
- **Possibilidade remota**: um canal (chat) para as unidades tirarem dúvidas pontuais sobre os processos.

### Ponto de partida
O sistema atual (Web App do PCA em Apps Script) já cobre a coordenação (CCA) e a DAPC. O novo sistema
herda essas funcionalidades e acrescenta DILIC, SAD e DCCA.

---

## 2. Plataforma 🟡

- **Aplicativo** publicado no **GitHub Pages**, construído a partir da base de apps
  (`D:\03-PESSOAL\_BASE-APP`).
- **Backend** em **Google Apps Script**, com os dados em planilha, na **conta da Unilab** — de preferência
  num **Drive compartilhado da CCA**, para que os arquivos pertençam à unidade e não a uma pessoa.
- O código começa na **conta pessoal do GitHub** do administrador, com transferência futura para outra
  pessoa ou para a unidade. Recomendação: criar uma **organização no GitHub** desde o início, para que o
  endereço do app não mude na transferência.
- **Sem funcionamento offline**: o sistema exige internet (vários servidores editam os mesmos processos). Desde 28/12/2026
  (F25), não abre sem ela; se cair durante o uso, fica só para consulta.
- **Teste de viabilidade**: será feito quando existir uma interface mínima — confirmar se a conta da
  Unilab aceita chamadas do app hospedado no GitHub.
  - **Plano B**: conta pessoal do Google. ⚠️ Dados institucionais num Drive pessoal têm implicações de
    LGPD e de propriedade — combinar com a chefia antes de adotar.

### Desempenho do servidor (09/12/2026)
O servidor atende **um pedido por vez** (trava geral, para duas pessoas não gravarem uma por cima da outra). Cada
sincronização levava de 3 a 30 s, e com várias abas ou aparelhos abertos os pedidos esperavam mais de 30 s na fila e davam
"Tempo limite do bloqueio". Medição (pedidos reais, versão @46): **7,8 s por sincronização**, dos quais **5,5 s só para abrir
as 24 abas de dados** (cerca de 0,23 s por aba, mesmo vazia; eram só ~1.100 linhas ao todo), 1,1 s para conferir a sessão e
0,6 s para recalcular a lista de integrantes. O que mudou (versão @47):
- **Só as abas que mudaram**: cada gravação anota quando a aba mudou pela última vez (propriedade `ABAS_ALTERADAS`, `api.js`).
  A sincronização não abre a aba que não mudou depois do cursor do aparelho. Aba sem anotação é lida e recebe a anotação
  (a data mais recente que já tem); recomeçar, restaurar cópia e apagar dados do PNCP esquecem as anotações.
- **Lista de integrantes/pessoas**: só é recalculada quando o cadastro de pessoas muda (propriedade `NOMES_OPCOES`).
- **Último uso da sessão**: gravado no máximo a cada 5 minutos (a sessão pode terminar até 5 min antes das 2 h, nunca depois).
- **Aba Auditoria**: só é aberta quando o pedido grava ou lê a auditoria. Propriedades do script: lidas uma vez por pedido.
- **Trava só para gravar**: "Testar/Conferir no SEI", "Sincronizar agora" do PNCP (e a busca das 6h) e a verificação das
  conexões consultam o SEI/PNCP **sem a trava**; a trava é pega de novo só para gravar, relendo a planilha e com a hora da
  gravação tirada dentro dela. Se o link do SEI foi trocado enquanto o SEI era consultado, nada é gravado ("Tente de novo").
- **Ao soltar a trava**, o servidor grava de verdade na planilha antes (`SpreadsheetApp.flush`).
- **App**: ao voltar à aba, só sincroniza se a última sincronização foi há **2 minutos ou mais** (ou se há algo esperando envio).
- **Medição permanente** (`desempenho.js`): cada pedido registra nas Execuções do Apps Script o tempo de cada etapa. (O endereço
  público `…/exec?tempos=1`, usado para medir em 09/12/2026, foi retirado no mesmo dia a pedido do usuário.)
- **Depois** (pedidos reais, versões @47 e @49): sincronização sem novidades em **1,7 a 2,2 s** (antes 7,8 s; cerca de 4x mais
  rápida). Ler as abas caiu de 5,5 s para ~0,02 s e a lista de integrantes de 0,6 s para ~0,03 s. O que sobra é abrir a planilha
  (0,3 a 1,2 s, varia do lado do Google) e conferir a sessão (0,5 a 1 s, abas Usuarios e Sessoes). A primeira sincronização
  depois de publicar leva o tempo antigo (anota a data de cada aba uma vez). Com a trava presa ~2 s por pedido, a fila não chega
  aos 30 s nem com várias abas ou aparelhos abertos.

### Regras para facilitar uma futura passagem
- Nenhum e-mail ou endereço escrito no código: tudo em configuração.
- Um documento de passagem no repositório (onde está cada coisa e como republicar).
- Pelo menos duas pessoas com acesso a cada parte (GitHub, Drive compartilhado).
- Usuários identificados por um **código interno fixo**, nunca pelo e-mail (e-mails da Unilab podem mudar).

---

## 3. Usuários e perfis ✅

Cada usuário tem três partes:

### 3.1 Nível de acesso
| Nível | O que pode |
|---|---|
| **Administrador** | Tudo, inclusive gestão de usuários. Ver item 3.4. |
| **Coordenação** | Tudo, **exceto** a gestão de usuários (criar, desativar, resetar senha, alterar perfis). Edita todas as fases. |
| **Chefe de Divisão** | Por enquanto, o mesmo que Servidor. Nível reservado para poderes futuros. |
| **Servidor** | Vê tudo; edita apenas a fase da(s) sua(s) área(s). |

### 3.2 Áreas
- **CCA, DAPC, DILIC, SAD, DCCA.**
- Um usuário pode ter **mais de uma área** (ex.: quem atua na DAPC e na DILIC).
  - Se as áreas tiverem telas diferentes, decidir depois se a pessoa vê as duas juntas ou troca de visão.
- **SAD tem as mesmas permissões da DILIC.**
- **Princípio da linha de produção**: todos da CCA **veem tudo**; cada área **edita só a sua fase**;
  a Coordenação edita todas.

### 3.3 Funções temporárias
| Função | Quem liga e desliga | Regras |
|---|---|---|
| **Coordenador substituto** | Somente o Coordenador e o Administrador | Data de término opcional (desliga sozinha). Hoje o substituto é o próprio administrador. |
| **Administrador delegado** | Somente o Administrador | Pode ser delegado a **qualquer usuário**. **Sem senha adicional** de administrador. Data de término **obrigatória**. |

- Ninguém pode alterar ou desativar o **Administrador principal**, nem quem estiver com a delegação.
- Ligar e desligar funções temporárias fica registrado.

### 3.4 Administrador
- **Uma única conta.** No dia a dia, o administrador vê o sistema **como Coordenador**.
- **Modo administrador**: ativado por um botão, exige a **senha de administrador** — uma senha
  **separada e diferente** da senha de uso diário (se a senha comum vazar, a de administrador continua segura).
  - Desliga sozinho após **15 minutos**.
  - **3 erros** bloqueiam o modo administrador por **1 hora**.
  - Cada uso fica registrado.
- **"Ver como..."**: o administrador pode enxergar o sistema exatamente como outro perfil o veria
  (para testes e suporte), sem poder gravar nada nesse modo.
- **Recuperação de último recurso**: se o administrador esquecer as duas senhas, uma função executada
  diretamente no editor do Apps Script (acessível só a quem é dono do Drive) restaura o acesso.

### 3.5 Pessoas de fora da CCA
| Perfil | Como acessa | O que vê |
|---|---|---|
| **Visitante** | Pelo link direto (`…/#/visitante`) ou pelo botão **"Entrar como visitante"** da tela de login, sem usuário nem senha (F14, 07/12/2026) | **Só duas telas:** Calendário de Contratações (a mesma lista da equipe; tocar numa demanda não abre nada) e **Painéis CCA** (09/12/2026; seção 8). Todas as outras ficam invisíveis. Nunca vê nomes, CPF, SIAPE, processos, prazos, observações nem agenda; dos valores, só o **estimado** e o **homologado** (nunca o pesquisado). |
| **Gestão superior** | **Decidido em 10/12/2026: sem acesso próprio.** Usa a visão de visitante ou pede login (como qualquer usuário) | O mesmo do visitante, ou o que o perfil de login permitir. *(A ideia anterior, de link pessoal com painéis específicos, foi descartada.)* |

Todas as demais pessoas entram como **visitantes**.

---

## 4. Login e segurança ✅

### Senha
- **Cadastro pelo Administrador** → o sistema gera uma **senha provisória aleatória**
  no formato `NOVA-123456` (6 números sorteados, nunca um padrão fixo — com 4 números, o bloqueio não
  bastaria para impedir que alguém adivinhasse em 48 horas).
  - Vale por **48 horas** e para **um único uso**.
  - No primeiro acesso, o usuário é **obrigado a criar a própria senha**.
- **A senha não expira.** A troca só é obrigatória no primeiro acesso, após um reset ou em caso de
  suspeita de vazamento.
- **Regras**: no mínimo 8 caracteres; senhas óbvias recusadas (ex.: `12345678`, `unilab2026`).
  Sem exigência de símbolos e maiúsculas.
- A planilha guarda apenas uma **impressão digital embaralhada** da senha (hash com sal) — nunca a senha.
- **Bloqueio**: 5 erros seguidos bloqueiam a conta por 15 minutos.

### Sessão
- Depois do login, o aparelho guarda um **código de sessão** forte; a senha não é digitada a cada tela.
- A sessão termina:
  - **ao fim do dia**;
  - após **2 horas sem uso**;
  - ao clicar em **Sair**.
- **Não há** opção "manter conectado".
- A Coordenação e o Administrador podem **encerrar as sessões** de um usuário (desconecta todos os aparelhos dele).

### Recuperação
- **Reset pelo Administrador** (ou por quem estiver com a delegação de administrador): gera nova senha
  provisória. A Coordenação **não** reseta senhas — nas ausências do administrador, a função de
  administrador é delegada.
- **"Esqueci minha senha"** (opcional): envio de senha provisória ao e-mail cadastrado.

### Cuidados de construção
- Testes automáticos de cada regra de login.
- Nenhuma senha em registros de erro.
- Revisão específica de segurança antes de liberar para a equipe. **Feita em 27/11/2026** — ver `SEGURANCA.md`.

### Construído na Etapa 2A (27/11/2026)
- **Abas só do servidor** `Usuarios`, `Sessoes` e `Auditoria`: nunca vão para os aparelhos. A senha é guardada
  como hash com sal (SHA-256 repetido 2.000 vezes); o código de sessão, só como hash.
- **Primeiro administrador**: função `acessoDoAdministrador()` no editor do Apps Script (usuário = início do
  e-mail do dono). Executá-la de novo é a **recuperação de último recurso** (gera nova provisória).
- **Usuário para entrar** = início do e-mail institucional (aceita também o e-mail inteiro).
- **Permissões conferidas no servidor**: quem edita só alguns campos tem o resto ignorado (o aparelho recebe a
  versão corrigida); quem não pode editar tem a alteração recusada e o aparelho volta à versão do servidor.
  - Coordenação e Administrador: tudo. DAPC: valor de pesquisa. DILIC/SAD: valor homologado. Demais: só visualizam.
  - Apagar importação e "Sincronizar agora" do PNCP: só Coordenação e Administrador.
- **Uso** (para as 2 horas sem uso) = toques e teclas. A sincronização automática não mantém a sessão viva.
  O servidor grava o último uso no máximo a cada 5 minutos (09/12/2026, desempenho).
- **Sair** apaga os dados do aparelho (ficam só as preferências). Se a sessão **vence** com alterações ainda não
  enviadas, elas ficam guardadas até **a mesma pessoa** entrar de novo; se outra pessoa entrar, tudo é apagado antes.
- **Senha provisória usada** (entrou e não criou a senha): só um reset resolve (uso único).
- **Tela Usuários**: o Administrador cadastra, altera nível/áreas, desativa, gera nova provisória e encerra sessões;
  a Coordenação vê a lista e só encerra sessões. O nível Administrador não pode ser dado a ninguém pela tela.
  - **Desde 03/12/2026 (F10), é o cadastro de todas as pessoas**, de qualquer unidade: Vocativo (o nome usado nas telas e
    nas fichas), Nome completo, E-mail, Unidade (lista de Cadastros → Unidades), SIAPE, CPF, "pode ser integrante
    administrativo" (pela área, sim ou não), e, para quem entra no sistema, Usuário (separado do e-mail), nível e áreas.
  - **Pessoa sem acesso** (ex.: integrante de outra unidade): só cadastro, sem usuário nem senha; não entra (nem aparece
    no "Ver como…", 07/12/2026). Pode ganhar
    acesso depois (aí recebe a senha provisória); tirar o acesso apaga a senha e derruba as sessões.
  - **Só o Administrador** (modo administrador ou delegado) cadastra e altera pessoas. **CPF: só o Administrador vê**
    (a Coordenação não precisa; a DAPC não tem acesso). **SIAPE**: visível a quem vê a tela. CPF e SIAPE ficam só na aba
    Usuarios (nunca baixados pelos aparelhos) e a auditoria diz que mudaram, nunca o número.
  - **Seções (07/12/2026):** "Com acesso ao sistema" e "Sem acesso ao sistema", cada uma com a contagem no título; os
    **desativados** (de um tipo ou de outro) ficam numa terceira seção, recolhida. As contagens acompanham a busca e o filtro.
  - Filtro por unidade e busca (nome, e-mail, SIAPE). Os **nomes das fichas que não são de nenhuma pessoa** (troca pelo
    integrante certo) ficam aqui, para quem coordena.
- Fica para a **Etapa 2B**: modo administrador com senha separada, coordenador substituto, delegação, "Ver como…".

### Construído na Etapa 2B (27/11/2026)
- **Modo administrador** (tela Administração → Modo administrador; sem sair e entrar de novo):
  - **TEMPORÁRIO (07/12/2026, F12):** até o sistema ser liberado aos servidores, o modo fica **sempre ligado** para o
    Administrador (sem a senha separada, sem desligar sozinho e sem a faixa amarela). Chave `ADMIN_SEMPRE_LIGADO` em
    `backend/acesso.js`: ao liberar o sistema, muda para `false` e volta a regra abaixo.
  - a **senha de administrador** é criada na primeira vez informando também a senha do dia a dia, e precisa ser
    **diferente** dela; para trocá-la, pede a senha de administrador atual;
  - liga por **15 minutos**, **só na sessão** (aparelho) em que foi ligado; faixa amarela no topo com os minutos e
    o botão "Voltar ao normal"; **3 erros** bloqueiam o modo por **1 hora** (o login normal continua funcionando);
  - fora do modo, o administrador é Coordenação: vê Usuários, mas cadastrar, alterar, gerar senha, delegar,
    ver a auditoria e usar o "Ver como…" exigem o modo.
- **Coordenador substituto** (tela Funções temporárias): ligado pelo Coordenador ou pelo Administrador (sem precisar
  do modo); **um por vez**; data de término opcional (sem data = até ser desligado); enquanto vale, edita tudo
  como a Coordenação. Não se aplica a quem já é da Coordenação.
- **Administrador delegado**: só o Administrador **com o modo ligado** delega; **um por vez**; data de término
  **obrigatória**; o delegado gerencia usuários **sem senha adicional**, mas não delega de novo e não altera o
  administrador. Ninguém (além dele mesmo, só nome e áreas) altera quem está com a delegação.
- Desativar alguém desliga as funções temporárias dele. Ligar e desligar fica na auditoria.
- **Auditoria**: últimos 500 registros, com filtro; exige o modo administrador (ou a delegação).
- **"Ver como…"**: o administrador (com o modo) escolhe uma pessoa e vê menu, telas e campos liberados como ela;
  faixa azul no topo com "Voltar"; **nada é gravado** (o aparelho bloqueia gravações e avisa); vale só até
  voltar, recarregar ou sair; cada uso fica na auditoria.

---

## 5. A linha de produção ✅

_Decidida em 28/11/2026 e **corrigida no mesmo dia** depois da leitura de 36 processos do SEI (37 demandas com link:
todas as concluídas, a cancelada e 10 em andamento) e da Portaria Normativa 811/Reitoria/2026. As listas de
documentos e andamentos foram lidas por inteiro; dos documentos, foram abertos só os de decisão. Pontos em aberto: 5.10._

### 5.1 Etapas
A linha vai **da demanda até a contratação concluída**. O que vem depois (aditivos, apostilamentos,
prorrogações, vigência) é assunto da DCCA, fora da linha da demanda (ver 5.9).

| # | Etapa | Quem faz | Sai quando (o que é obrigatório para passar) |
|---|---|---|---|
| 1 | **Abertura** | CCA (+ unidade demandante; a DAPC também marca a portaria e o DFD) | **Portaria da equipe de planejamento** publicada. Começa com o **ofício** e o **DFD** da CCA, conforme o calendário e a prioridade; a capacitação começa com o DFD da unidade |
| 2 | **Planejamento** | DAPC + unidade demandante (equipe de planejamento) | **1ª versão completa**: ETP, mapa de riscos, pesquisa de preços, dotação, TR minuta (com as marcações da AGU), análise da instrução (realizada ou dispensada) e lista de verificação (DAPC) + **autorização do ETP/TR** + **autorização da contratação** (PROADI ou Reitoria) |
| 3 | **Preparação** | DILIC/SAD + DCCA | Minuta do **edital ou aviso** (SAD), quando há disputa, e minuta do **contrato/ata** (DCCA), quando houver. **A minuta do contrato vem antes da Análise Jurídica**. No **registro de preços**: minuta da **ata** (obrigatória) e minuta do **contrato** (opcional, 02/12/2026) |
| 4 | **Análise Jurídica** | CCA (parecer referencial: **Atestado de Conformidade**) ou AGU (parecer) | Parecer ou atestado emitido, quando exigidos |
| 5 | **Ajustes finais** | CCA, DAPC/equipe, DCCA | Começa com a **manifestação da CCA** (Análise ou Manifestação Técnica) dizendo o que ajustar; termina com o **TR final** (sem marcações, da DAPC) e, se preciso, as **minutas revistas** (DCCA). **O planejamento se encerra com o TR final** (29/11/2026) |
| 6 | **Seleção do fornecedor** | DILIC/SAD | **Com disputa** (licitação e dispensa eletrônica): edital/aviso publicado → sessão → **homologação com item vencedor**, com o valor homologado. **Sem disputa**: autorização publicada no PNCP |
| 7 | **Empenho** | Orçamento (DCONFE, fora da CCA) | **Nota de empenho** emitida. **"Aguardando limite orçamentário"** é um aviso: o processo continua no Empenho (decidido em 28/11/2026). Na ata de registro de preços, o empenho vem só nas contratações futuras |
| 8 | **Formalização** | DCCA | **Contrato** ou **ata** assinados, ou, só com empenho, **extrato publicado** |
| — | **Concluída** | — | Só com contrato, ata ou empenho (neste caso, com o **extrato publicado**). **Homologação não conclui** |

- Se for preciso, novas etapas ou fases podem ser criadas (decidido em 28/11/2026).
- Conferência (19 processos com parecer antes da publicação): em todos houve manifestação da CCA depois do parecer;
  em 11 aparece TR novo na lista; nos 11 pregões e na concorrência a DCCA refez as minutas.

### 5.2 Caminhos
- **Sem Ajustes finais** (dispensa eletrônica e só com empenho), o **TR final** é do **Planejamento** (decidido em 29/11/2026).
- **Licitação com contrato**: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8.
- **Registro de preços**: 1 → 2 → 3 → 4 → 5 → 6 → 8 (Ata). **Termina com a Ata assinada**, gere ela contratos ou não
  (Portaria 811, art. 18, II).
  **Não tem dotação orçamentária** no Planejamento (informado em 29/11/2026).
- **Dispensa eletrônica por valor**: 1 → 2 → 3 (aviso) → 6 → 7 → 8. Nos 5 casos lidos não aparece parecer da AGU.
- **Contratação direta sem disputa com contrato**: 1 → 2 → 3 → 4 → 5 → 6 (publicação) → 7 → 8.
- **Só com empenho**: 1 → 2 → 6 (publicação) → 7 → 8 (ex.: capacitação, entrega imediata sem obrigações futuras — Lei 14.133, art. 95): sem minuta de
  contrato; **conclui só com o extrato publicado** pela DCCA (decidido em 28/11/2026). A DCCA não acompanha depois.
- O CheckList ("Haverá contrato?") pode indicar o caminho desde o planejamento.
- **Caminho "A definir"** (decidido em 29/11/2026): até o Planejamento não se escolhe caminho. Depois do ETP, a **CCA, a DAPC
  ou a Coordenação** define a **modalidade** (item do Planejamento, obrigatório) e o caminho vem junto; em dispensa (demais)
  e inexigibilidade escolhe-se com contrato ou só com empenho. Da Preparação em diante, o caminho é obrigatório.
- O sistema **sugere** o caminho pela modalidade; a Coordenação confirma e pode trocá-lo no meio (caso 40/2026), com motivo.
- **Caminhos editáveis** (decidido e construído em 11/12/2026): os caminhos acima são o **padrão** e passam a ser
  cadastrados em **Cadastros → Caminhos** (ver "Tela Cadastros", seção 6). A Coordenação altera os 5 e cria outros
  (ex.: Adesão a ata, Adesão a IRP). As regras e os nomes dos itens acima continuam valendo como padrão.

### 5.3 Etapas e Status
O **Status (0 a 6)** continua o mesmo do sistema atual, como **resumo**; a **etapa** é o detalhe dentro dele.

| Status | Etapas |
|---|---|
| 0 – Sem processo | Demanda no PNCP, ainda sem processo no SEI |
| 1 – Em planejamento | Abertura · Planejamento |
| 2 – Preparação | Preparação · Análise Jurídica · Ajustes finais |
| 3 – Seleção de fornecedor | Seleção · Empenho · Formalização |
| 4 – Concluído | Contrato ou ata assinados, ou, só com empenho, extrato publicado |
| 5 – Suspenso · 6 – Cancelado | Podem ocorrer em qualquer etapa; o sistema guarda a etapa em que o processo estava |
| 7 – Não continuada · 8 – Levada para o ano seguinte | Só pela **virada do ano** (07/12/2026; seção 5B, "Tela Virada do ano"): a demanda fica no ano dela, só para consulta |

- **Processo devolvido pela unidade demandante** (Portaria 811, art. 7º, §§ 3º e 4º): a demanda **volta ao Status 0** —
  o coordenador não registra o processo ou **apaga o número** e aguarda o novo.
- **Exclusão do PCA** (caso 64/2026): a CCA pede, a PROPLAN concorda, a **Reitoria autoriza** e a PROADI manda atualizar
  o PGC → Cancelado depois da autorização.
- **Depois de concluída**, o movimento no mesmo processo (contratos da ata, aditivos) **não muda a etapa**.

### 5.4 Passagens
- Cada etapa tem a **lista do que é obrigatório para passar** (coluna "Sai quando" de 5.1).
- **Quem entrega** marca a etapa como concluída; a seguinte aparece na tela **Início** de **quem recebe**
  ("chegando para você").
- Pelo princípio da linha de produção, cada área marca só a sua etapa; a **Coordenação** pode marcar qualquer uma.
- Mudar a etapa ajusta o Status automaticamente (tabela de 5.3).
- O processo pode estar em **várias unidades ao mesmo tempo**: "onde está agora" pode ter mais de uma resposta.

#### Tela Linha de produção — decidido e construído em 28/11/2026 (modo de teste)
**Decidido pelo usuário:**
- **Quem registra**: cada área marca os seus itens; quando todos estão marcados, **qualquer área da etapa** conclui. A
  Coordenação (e o Administrador e o substituto em exercício) marca e conclui tudo.
  Abertura e Análise Jurídica: CCA · Planejamento: DAPC · Preparação: DILIC/SAD + DCCA · Ajustes finais: CCA
  (manifestação) + DAPC (TR final) + DCCA (minutas) · Seleção: DILIC/SAD · Empenho e Formalização: DCCA.
- **Lista do obrigatório**: os itens de "Sai quando" (5.1), conforme o caminho. Item que não cabe: **Não se aplica**, com motivo.
- **Voltar etapa**: a área que está com o processo ou a Coordenação, com **motivo**; as marcações da etapa de destino em
  diante são refeitas. Novo ETP, TR ou minuta depois do parecer não é voltar: é Ajustes finais.
- **Pular etapa** e **trocar o caminho**: só a Coordenação, com motivo.
- **Processos em andamento** (Status 1 a 3) começam em **Sem etapa**; a Coordenação escolhe caminho, etapa e data de
  entrada, e o sistema avisa se o Status for mudar. No Status 0, a Coordenação usa **Iniciar Abertura** (→ Status 1).
- **Iniciar Abertura na ficha da demanda** (09/12/2026): em Demandas, logo abaixo do campo **Processo de contratação**,
  um botão **Iniciar Abertura** para Coordenação, substituto em exercício e Administrador. Aparece com a demanda em
  **Não iniciadas** (Status 0) e o Processo de contratação **preenchido, mesmo sem salvar**. Num clique só: pede
  confirmação ("A demanda vai para Em andamento, na Abertura. Continuar?"), salva a ficha com o número digitado e inicia
  a Abertura como a Linha de produção (etapa 1, caminho a definir), com a **data de hoje**. **Só neste botão** o número
  precisa estar no formato do SEI (**23282.XXXXXX/AAAA-XX**); se não estiver, nada é salvo e a tela pede para conferir.
  O Iniciar Abertura da Linha de produção continua como está (escolhe etapa e data; não exige o número).
- **Status**: segue a etapa. Com etapa, os Status 1 a 4 só mudam pela Linha de produção; em Demandas a Coordenação
  suspende, cancela, retoma (volta ao Status da etapa, que fica guardada) ou volta ao 0 (sai das colunas; para voltar,
  Iniciar Abertura). Se a cópia do PCA trouxer Status diferente, a tela **avisa** e a etapa não muda.
- **Início**: cartão **"Com a sua área"** — para fazer (com "chegou em…" por 3 dias úteis), esperando outra área e a
  caminho (etapa anterior). Sem confirmação de recebimento. A Coordenação vê também quantos estão sem etapa.
- **Cartão**: só o prazo em aberto mais urgente ("+2" se houver outros), sem os 90 dias, e há quantos dias está na etapa.
  Concluir etapa **não** inicia nem encerra prazos.

**Como funciona:**
- O título dos painéis mostra o **número do processo** logo abaixo do PGC (o de contratação; na falta, o de origem).
- Colunas da Abertura à Formalização; vazias ficam estreitas; no tablet em pé, uma embaixo da outra. Sem processo,
  Suspensas e Concluídas ficam fechadas; Canceladas não aparecem. Filtros: ano, texto, titular e "Só a minha área".
- **Itens essenciais** não aceitam "Não se aplica": portaria da equipe, TR final, parecer/atestado, homologação, publicação da
  autorização, nota de empenho e o contrato/ata/extrato. Uma etapa em que nada foi feito não se conclui: só a Coordenação pula.
  A **Formalização não pode ser pulada** (5.1: só conclui com contrato, ata ou extrato).
- "Valor homologado lançado na ficha" só pode ser marcado se o valor estiver na ficha.
- A data de conclusão não pode ser futura nem anterior à entrada na etapa. A Coordenação corrige a data de entrada.
- Reabrir um processo concluído: só a Coordenação (Voltar etapa).
- Processo devolvido (Status 0) que recomeça: começa com a lista limpa; o histórico continua.
- **Histórico** por demanda: entrada, itens, conclusões, voltas, pulos, trocas de caminho, aguardando limite, correções
  (quem, quando e por quê). Nada é apagado.
- Gravação **só pelo servidor** (ação `linha`), que confere a pessoa, a lista, o motivo e a data, muda o Status e renumera
  Demandas. Se outra pessoa já mudou a etapa, o pedido é recusado. Abas **Linha_Producao** e **Linha_Historico** (criadas sozinhas).
- O registro aceita uma **segunda linha** da mesma demanda (5.10), que não mexe no Status; a tela ainda não a cria.
- Arquivos: `backend/linha_nucleo.js` (regras), `backend/linha.js` (Apps Script), `backend/fichas_nucleo.js`
  (`reposicionarFichas`), `app/src/dominio/linha.ts`, `app/src/ui/acoes/linha.ts`, `app/src/ui/telas/TelaLinha.tsx`,
  `app/src/ui/paineis/PainelLinha.tsx`, `app/src/ui/componentes/CartaoMinhaMesa.tsx`, `app/src/estilos/linha.css`.
  Testes: `app/src/sync/linha.test.ts`.

#### Preenchimento pelo SEI e histórico editável — decidido e construído em 29/11/2026 (modo de teste)
- **Ao conferir no SEI** (e ao registrar a etapa), o servidor **preenche sozinho** os itens cujo documento não deixa dúvida, na
  etapa a que pertencem (também as já passadas e as futuras), com número e **Data de Inclusão da 1ª versão**: DFD, ETP, mapa de
  riscos, pesquisa, dotação, TR minuta, autorização do ETP/TR, minutas, parecer/atestado, manifestação da CCA, minutas revistas
  e nota de empenho. Com dúvida (só sugestão, "É este"): portaria, lista de verificação (há várias), autorização da contratação, TR final, publicação, sessão,
  homologação e contrato/ata/extrato. A conferência em si não conclui etapa, mas o que ela preenche conta para a **conclusão
  automática** (02/12/2026, ver abaixo).
- A **modalidade** também é preenchida (com ETP marcado): pela ficha ou, sem ela, pelo tipo do processo confirmado pela minuta.
- Não remarca o que uma pessoa desmarcou; depois de uma volta de etapa, só vale documento incluído depois dela; suspensas e
  canceladas não são preenchidas. Cada etapa do painel mostra os seus itens; os das passadas podem ser marcados pela área.
- A **abertura do processo** entra no histórico (uma vez por processo), mesmo em demanda sem etapa.
- **Demanda sem etapa** (Status 1 a 3) conferida pela **Coordenação**: é **registrada sozinha na etapa sugerida** (decidido em
  29/11/2026), como se fosse à mão. Só com a abertura: em Abertura, com a data de abertura; com documentos mais adiante: na etapa
  deles, com a data de inclusão do documento. O Status acompanha. Da Preparação em diante, só se o caminho não tiver dúvida
  (senão a tela já traz a etapa sugerida e a pessoa escolhe o caminho). Status 0, suspensas e canceladas: à mão. Conferida
  por outra área: não registra. Uma etapa já registrada nunca muda sozinha.
- **Corrigir etapa ou data** (Coordenação): para etapa registrada errada; mantém os itens e fica no histórico.
- **Histórico**: ordenado pela data do fato. A **Coordenação** (e Administrador e substituto) **edita** data e texto, **retira** com
  motivo. As **observações** (antes, anotações) são de qualquer área: ver "Tela Acompanhamento da DAPC". A versão anterior fica guardada (aba **Linha_Edicoes**) e pode ser vista. Editar não
  muda a etapa; corrigir a data da última passagem corrige "Nesta etapa desde", e a de um item corrige a data do artefato.
- "Está nesta etapa desde" vem com a data de hoje. Ao **concluir**, a data sugerida é a do **último documento obrigatório** da etapa
  (inclusão no SEI; à mão, o dia da marcação), nunca antes da entrada na etapa; pode ser mudada (29/11/2026).
- Arquivos: `backend/linha_nucleo.js` (`preencherPeloSei`, `aplicarLeituraSei`, `regraDoItemSei`, `caminhosDaModalidade`,
  `definirModalidade`, `hist_editar`, `hist_retirar`, `hist_anotar`), `backend/linha.js` (`contextoLinha`),
  `app/src/ui/paineis/HistoricoLinha.tsx`, `usePedido.ts`, `PainelLinha.tsx` (`FormModalidade`, `ListaDeItens`).

#### Ligação com as telas da DAPC (informado em 29/11/2026)
O trabalho da DAPC (registrar documentos, etapas e observações) **é o mesmo que se vê na Linha de produção**. Quando as telas da
DAPC (Acompanhamento, CheckList, Relatórios, Painel) forem construídas, devem usar **os mesmos registros** (itens, datas de
inclusão, etapas, anotações do histórico), sem digitação em dobro: o que se registra numa aparece na outra.

#### Tela Acompanhamento da DAPC — decidido e construído em 29/11/2026 (modo de teste)
**Decidido pelo usuário:**
- **O TR, minuta e final, é da DAPC** (que integra a equipe de planejamento). São **sempre dois documentos**: a minuta tem as
  marcações recomendadas pela AGU; a final, não. O sistema recusa o mesmo número do SEI nos dois.
- **O planejamento se encerra quando o TR final é inserido**, em qualquer caminho, na data dele. É item essencial (sem "Não
  se aplica"). Sem Ajustes finais, é item do Planejamento. Enquanto a etapa Planejamento não é concluída, a demanda continua
  em "Em planejamento".
- **Portaria da equipe e DFD**: CCA ou DAPC marcam; quem conclui a Abertura é a CCA. O **DFD não é obrigatório**.
  Em **Ajustes finais**, a DAPC também conclui.
- **Análise da instrução**: depois do TR minuta, um membro da DAPC que não atuou no processo confere a instrução (conformidade
  dos artefatos, congruência entre eles e instruções da AGU no IPPC). Vem sendo suprimida: registra-se **Análise realizada** ou
  **Análise dispensada** (motivo opcional); sem uma delas o Planejamento não se conclui. Não é a Análise da CCA depois do parecer.
- **Data do documento**: pode ser informada ao marcar qualquer item à mão, e mudada depois. Com documento do SEI, vale a de inclusão.
- **Observações**: qualquer área inclui (até 500 letras); cada pessoa edita e retira **as suas**; a Coordenação, todas. A versão
  anterior fica guardada.
- **Dados da DAPC**: **síntese do objeto** (nova), **valor de pesquisa** e **suplente** — DAPC e Coordenação editam.
- **Integrante (titular e suplente) = nome do usuário.** A lista são os usuários **ativos da CCA e da DAPC**, com o ajuste
  "pode ser integrante administrativo" da tela Usuários (F10). Dois usuários não podem ter o mesmo nome. O titular é indicado em Demandas (Coordenação).
- **Filtro**: abre **sempre** nas demandas de que a pessoa que entrou é titular, **inclusive a Coordenação** (30/11/2026); quem
  não é titular de nenhuma vê todas. Opções: titular ou suplente, outro integrante, sem titular, todos, unidade. A escolha vale só até sair da tela. Demanda sem titular só aparece em "todos" ou
  "sem titular".
- **Observações à vista** (30/11/2026): no Acompanhamento são o **primeiro bloco** do painel, com o campo já aberto; a lista
  mostra a data da última (ou "sem observação"). São as que o relatório vai usar.
- **Parada**: 60 dias ou mais sem documento novo, só com a DAPC (em planejamento ou em Ajustes finais). Observação não zera.

**Como funciona:**
- Seções: **Em planejamento** (Abertura e Planejamento), **Com outra área**, **Ajustes finais**, **Planejamento encerrado** e
  **Suspensas** (as duas últimas, fechadas). Só Status 1 a 3 **com etapa**, e as suspensas; "Sem etapa" não aparece.
- Processo que já passou da etapa do TR final sem ele (antigos, etapa pulada) fica em "Com outra área", com "Falta: TR final".
- Tocar abre o **mesmo painel** da Linha de produção, agora com **Dados da DAPC** e **Observações**.
- **Dados da DAPC do PCA**: entregas, observações e sínteses vinham pelo **Atualizar pelo PCA** (seção 9, **retirado em
  22/12/2026**), **só leitura**. Só
  preenche o que está vazio, em etapa já alcançada; não muda etapa nem Status; pode ser repetido. "Indicação da modalidade" e
  "Processo concluído" não viram item. Sínteses acima de 120 letras são cortadas.
- A síntese fica na aba nova **DAPC** (criada sozinha), separada das Fichas, para a cópia do PCA não a apagar.
- Mudar o **nome do usuário** muda também as fichas e as observações dessa pessoa (30/11/2026).
- Arquivos: `app/src/ui/telas/TelaAcompanhamento.tsx` (tela), `app/src/dominio/acompanhamento.ts` (seções, filtro, parada),
  `app/src/ui/paineis/BlocoDapc.tsx`, `app/src/ui/paineis/HistoricoLinha.tsx` (observações), `backend/linha_nucleo.js`
  (`dados_dapc`, `podeMarcarItem`, `mesmoDoOutroTr`, `alteraRegistroLinha`), `backend/acesso_nucleo.js` (`opcoesIntegrantes`),
  `backend/acesso.js` (`atualizarIntegrantes`), `backend/dapc_nucleo.js` (`importarDapc`).
  Testes: `app/src/dominio/acompanhamento.test.ts` e `app/src/sync/linha.test.ts`.

#### Tela CheckList da DAPC — decidido e construído em 03/12/2026; blocos SAD, Ata e DCCA em 04/12/2026; aprovada pelo usuário em 04/12/2026
_Veio do menu DAPC > CheckList do PCA antigo (em uso desde 21/10/2026). Lista de verificação do planejamento de cada demanda._

**Decidido pelo usuário:**
- **Para que serve**: base para responder às perguntas recorrentes da SAD e da DCCA e cobrir pontos que as minutas
  padronizadas não deixam claros (garantia, declaração de atividades acessórias…). Será usada junto com a lista de
  verificação da AGU. **Começa enxuta** e vai crescendo aos poucos.
- **É da DAPC**: editam o **titular** e o **suplente** (o integrante Administrativo da ficha), **qualquer pessoa da CCA** e
  a **Coordenação**; os demais só leem. Os mesmos reabrem uma lista concluída.
- **Onde abre**: **tela própria** (lista das demandas, aberta nas da pessoa, como o Acompanhamento); tocar abre a lista inteira.
  No painel da Linha de produção (e do Acompanhamento) aparece a situação e o botão **"Abrir CheckList"**.
- **Linha de produção**: concluir o CheckList **marca o item "Lista de verificação"** do Planejamento (com a data da
  conclusão; a etapa pode concluir sozinha). Reabrir desmarca, **só se foi o CheckList que marcou**. Não mexe em item marcado
  à mão ou pelo SEI, nem antes do Planejamento, nem em demanda suspensa, cancelada ou concluída.
- **Do PCA antigo**: as listas já preenchidas **não são trazidas** (começa do zero).
- **Primeira pergunta: tipo de contratação** (lista aberta): Pregão Eletrônico · Pregão Eletrônico SRP · Dispensa Eletrônica
  (valor) · Dispensa Eletrônica (demais) · Dispensa sem disputa · Dispensa (Fundação de Apoio) · Credenciamento. Vem
  **sugerido pela modalidade** da demanda e a pessoa confirma. Depois, **"Haverá contrato?"** (sugerido pelo caminho:
  "só com empenho" = não; licitação e direta com contrato = sim). Na TIC, pergunta se é compra ou serviço.
- **Catálogo**: fica **no programa**; o usuário pede as inclusões (sem tela de catálogo por enquanto). Itens Sim / Não / N/A;
  o "Não" exige justificativa. (Os números de inciso da AGU só aparecem nos itens da DCCA, ligados ao modelo e à versão.)
- **Lista enxuta inicial** (21 itens; só aparecem os que valem): ciência dos integrantes · ETP: padronização, parcelamento,
  catálogo eletrônico, garantia do objeto, garantia da contratação, atividades acessórias (serviços), não é bem de luxo
  (compras) · Fundação de apoio (só no tipo Fundação): conta específica, valor pago à Unilab, prestação de contas · TR: minuta
  atualizada, numeração da tabela, CATMAT/CATSER, duas casas decimais, exclusividade ou cota ME/EPP, margem de preferência,
  critério de julgamento (dispensas eletrônicas), renovação do quantitativo da ata (SRP), prazos de decisão e reequilíbrio,
  contrato ou instrumento substituto.
- **Blocos SAD e DCCA (04/12/2026, versão 2 do catálogo)**: tirados das perguntas recorrentes dos despachos da SAD e da DCCA
  (pasta EXTERNOS). Os itens de CATMAT, ME/EPP e prazos saíram do bloco do TR e foram para estes blocos, com texto mais
  claro (para não perguntar a mesma coisa duas vezes).
  - **SAD (edital e aviso)**, para todos os tipos: tabela de itens com valores e quantidades em colunas próprias, sem
    células mescladas e sem grupo de um item só · CATMAT/CATSER ativo, descrição igual à dele, unidade de medida do
    Compras.gov.br e quantidades inteiras · **ME/EPP** (respostas Aplicado / Afastado / N/A): aplicado pede os itens;
    **afastado pede o inciso do art. 10 do Decreto nº 8.538/2015** (lista com os incisos I a IV, texto conferido no
    Planalto) e os itens; **sem justificativa** (decidido em 04/12/2026: o inciso já diz o motivo) · sustentabilidade própria do objeto · pesquisa de preços com
    no máximo 6 meses na data do edital (no SRP, atualizar durante a IRP).
  - **DCCA respondida inciso por inciso (04/12/2026, versão 3 do catálogo)**: só quando **"Haverá contrato?" = Sim**. A
    DCCA precisa de respostas objetivas em relação aos incisos da minuta. **Muda a regra anterior de "nunca citar número
    de cláusula da AGU"**: agora os números aparecem, sempre ligados ao modelo e à versão (os números mudam entre versões).
    - **Modelo de termo de contrato da AGU** (Compras ou Serviços, versão de dezembro/2025): **definido sozinho pelo
      objeto** escolhido no topo (decidido em 04/12/2026; não é pergunta): Aquisição = Compras; Serviços e Engenharia =
      Serviços; TIC = o que se marca (compra ou serviço). Aparece no início do bloco. Os números dos itens seguem o modelo
      (ex.: prazo de decisão = 8.1.8.1 em compras e 8.1.10.1 em serviços). Números conferidos nos modelos e nos despachos
      da DCCA. Engenharia tem modelo próprio na AGU: a tela avisa para conferir os números.
    - Minuta: vigência contada da **última** assinatura (Ratifico / Não ratifico + prazo de vigência) · caput das
      obrigações do contratante (8.1) e do contratado (9.1) com "além daquelas previstas no TR" (Ratifico / Não ratifico)
      · prazo de decisão sobre requerimentos e prazo de resposta ao reequilíbrio (só o prazo) · itens do TR que vão para o
      contrato (texto). "Não ratifico" pede justificativa.
    - **Obrigações do contratado** (Manter / Excluir), com o número de cada modelo: nos dois modelos, 9.14 a 9.24 (normas
      de segurança, alocar empregados, parâmetros e rotinas, materiais, local limpo, métodos executivos, proteção ao
      trabalho e menores, denúncias de assédio); só em compras, 9.25 a 9.28 (manual em português, CDC, aviso 24 h antes da
      entrega, treinamento LGPD); só em serviços, 9.25 (preposto), 9.35 (assistência técnica no local), 9.36 (transição
      contratual), 9.37 (direitos patrimoniais). Cada uma mostra a **resposta comum** no modelo (ex.: em compras, as
      obrigações próprias de serviços são excluídas; denúncias de assédio, sempre manter); responder diferente do comum
      pede justificativa. Sem resposta comum definida: manter ou excluir, sem justificativa.
  - **Ata de registro de preços** (só no Pregão SRP; bloco próprio desde 04/12/2026, com o antigo item de renovação do
    quantitativo): prorrogação da vigência da ata (Lei nº 14.133/2021, art. 84) · renovação dos quantitativos na prorrogação.
  - **Roteiro da SAD (07/12/2026, versão 4 do catálogo)**: a SAD mandou o "Roteiro dos apontamentos recorrentes para
    saneamento prévio da DAPC" (18 pontos, pasta EXTERNOS). Comparado item a item e aprovado pelo usuário: o bloco SAD
    segue a ordem do roteiro · unidade de medida x CATMAT (SAD-02) · **valores** (SAD-06, novo: duas casas, total =
    quantidade × unitário arredondado, planilha arredonda, global fecha; substitui o TR-04) · tabela com **requisição
    mínima por pedido** no SRP (SAD-01) · **critério de julgamento definido no TR** só na Dispensa Eletrônica (valor)
    (SAD-07; **substitui o TR-07**, que perguntava o contrário: o roteiro é mais recente) · sustentabilidade com o Guia
    (SAD-04) · **exclusividade ME/EPP até R$ 130.984,20** (SAD-03, valor do roteiro) · **cota reservada** em bens
    divisíveis acima do limite, só compras (SAD-08, novo: Aplicada pede os itens; Não aplicada pede justificativa) ·
    critérios de aceitabilidade/catálogos/laudos por item (SAD-09) · **margem de preferência** (SAD-10, substitui o TR-06:
    Há margem pede resolução e itens, normal/adicional e percentuais) · local de entrega, só compras (SAD-11) ·
    instrumento substituto sem obrigações futuras, só sem contrato (SAD-12) · índices econômicos atestados por contador
    justificados (SAD-13) · pesquisa de preços com o **Painel de Preços perto de 1 ano** atualizado por índice (SAD-05) ·
    Ata: renovação dos quantitativos com os pareceres da AGU (ATA-02) e **abrangência regional da IRP** (ATA-03, novo:
    Região metropolitana/Maciço de Baturité, Estadual ou Nacional). Listas concluídas antes não mudam (cópia congelada);
    em listas abertas, respostas de TR-04, TR-06 e TR-07 deixam de valer.
  - **Roteiro da SAD, 2ª versão (09/12/2026, versão 5 do catálogo)**: 31 pontos (os novos em amarelo). Aprovado pelo
    usuário: código ativo e descrição no SAD-02 · valor no item 10.1 do TR em algarismos e por extenso no SAD-06 · tabela
    **sintética** (SAD-01) · **grupo de um item só** em item próprio (SAD-14) · **numeração e quantidades inteiras**
    (SAD-15; **substitui o TR-02**) · **PAC** (SAD-16) · forma de comprovação e momento nos catálogos/laudos (SAD-09) ·
    **amostra** (SAD-17) · margem de preferência com o campo **"item com margem e grupos"** (SAD-10) · **vários locais de
    entrega**, só compras (SAD-18) · **anexos do instrumento substituto** nas dispensas sem contrato (SAD-19) · pesquisa
    separada em **Painel de Preços** (SAD-20) e **sites/fornecedores**, com valores revistos no TR (SAD-05) ·
    **mão de obra dedicada** (SAD-21 Decreto nº 9.450/2018 acima de R$ 330 mil/ano, SAD-22 manual de segurança do
    trabalho, SAD-23 planilha de custos): aparecem em **todo serviço**, com **N/A** quando não houver dedicação de mão de
    obra (escolha do usuário: sem pergunta nova no topo) · **TIC** (SAD-24, PPB e prova de conceito): só na categoria TIC
    (o catálogo ganhou o filtro **categorias**).
  - Ficaram de fora, a pedido do usuário: nome do anexo "Relação de Itens", documentos exigidos do fornecedor e revisão
    das exigências de processos anteriores.
- **Relatório (PDF) — formato aprovado pelo usuário em 04/12/2026; construído em 04/12/2026, **testado e aprovado pelo usuário** (a SAD e a DCCA ainda
  avaliam os requisitos: ajustes virão depois)**: botão **"Baixar PDF"** na lista concluída, para **todos** (só lê; vale
  no "Ver como…"). Ação `checklist_pdf` → `relatorioDoChecklist` monta o HTML (checklist_nucleo.js) e o Apps Script o
  converte em PDF (checklist.js); arquivo "CheckList PGC 58-2026.pdf". Lista em preenchimento não tem PDF. Horário de
  Fortaleza. Na linha-resumo, itens seguidos com números consecutivos viram faixa ("9.14 a 9.23"). **Um único PDF**, gerado a partir da **cópia congelada** (quem concluiu, papel, respostas e prazos).
  Cabeçalho: Unilab · Proadi · Coordenação de Contratações e Aquisições – CCA · DAPC; título "Lista de Verificação do
  Planejamento da Contratação" e versão do catálogo. Seções: **1. Identificação** (processo, objeto, categoria e PGC,
  tipo, contrato e modelo da AGU, unidade, integrantes) · **2. Para a SAD** (itens SAD; ME/EPP mostra o inciso e os
  itens; a **Ata de registro de preços fica nesta seção**) · **3. Para a DCCA** (modelo da AGU no título; **linha-resumo**
  "manter … · excluir …" das obrigações; tabela "item da minuta | assunto | resposta"; tabela das obrigações) ·
  **4. Verificações do planejamento** (equipe, ETP, Fundação, TR) · **5. Observações** · declaração (concluído por,
  atuação, data e hora; "também preencheram") · rodapé "Gerado pelo Sistema CCA". Justificativas aparecem sob a
  resposta. Modelo enviado às unidades: `SISTEMA PCA/modelo_relatorio_checklist_unidades.html`.
- **Ainda a discutir**: as demais verificações (respostas curtas, minuta de contrato, procedimentos finais, TIC…).

**Como funciona:**
- Lista das demandas: Status 1 a 3 e as que já têm lista, em **Em preenchimento**, **Não iniciadas** e **Concluídas** (fechada),
  com "12 de 15 respondidos". Filtros: ano, texto e integrante (abre em "Sou titular", se for o caso).
- **Gravação automática** (1,5 s depois da última mudança; uma ida ao servidor, que devolve o registro). O rodapé mostra
  "gravado às…", quantos itens faltam e os botões **Concluir** (só com tudo respondido) e **Reabrir**. Um histórico curto
  mostra quem mexeu (a última edição de cada pessoa, conclusões e reaberturas).
- Aba **Checklists** (uma linha por demanda; só o servidor grava, ação **"checklist"**: salvar, concluir, reabrir). Entra no
  "Recomeçar dados de trabalho".
- Arquivos: `backend/checklist_nucleo.js` (catálogo, tipos, `executarChecklist`, `papelNoChecklist`, `documentoDoChecklist`),
  `backend/checklist.js` (`atenderChecklist`), `backend/linha_nucleo.js` (`marcarListaPeloChecklist`),
  `app/src/dominio/checklist.ts` (catálogo igual, `itensDaLista`, `tipoSugerido`, `contratoSugerido`, `faltaParaConcluir`),
  `app/src/ui/acoes/checklist.ts`, `app/src/ui/telas/TelaChecklist.tsx`, `app/src/ui/paineis/BlocoChecklist.tsx`,
  `app/src/estilos/checklist.css`. Testes: `app/src/sync/checklist.test.ts`.

#### Tela Relatórios da DAPC — decidida e construída em 09/12/2026, aprovada pelo usuário em 10/12/2026
_Veio do menu DAPC > Relatórios do PCA antigo (`pagina_dapc_relatorios.js`): o **Relatório Mensal de Acompanhamento**, feito pela
DAPC para a CCA._

**Decidido pelo usuário (09/12/2026):**
- **Continua o mesmo relatório mensal**, com as mesmas 5 partes e o mesmo caminho: prévia → revisar os textos → **congelar** → **PDF**.
  Congelado, os números não mudam; só os textos (síntese de cada processo e pontos de atenção) podem ser corrigidos. Nada sai.
- **Período**: só o mês, sem filtro (o relatório é do mês inteiro e de toda a DAPC). **Formato**: tela e PDF (sem planilha).
- **Quem**: vê e baixa o PDF quem abre o grupo DAPC e a Coordenação; **gera, congela e corrige** a Coordenação (substituto e
  Administrador) e o **Chefe de Divisão da DAPC**.
- **Relatórios congelados no PCA antigo**: trazidos uma vez (botão "Trazer do sistema antigo", só a Coordenação, só os meses que
  faltam; some depois de trazer), **só para consulta** e para servir de "mês anterior".
- **Sem gráficos** (ficam para o Painel DAPC).

**Como os números saem** (os mesmos registros da Linha de produção; nada é lançado só para o relatório):
- **Abertura do processo** = a do histórico (vem do SEI); sem ela, o 1º documento registrado (a tela avisa).
- **Planejamento concluído** = **TR final** (data do documento). **Novos recebidos** = **portaria da equipe** no mês (era "Equipe instituída").
- **Acompanhados** = em andamento no fim do mês (aberto e sem TR final até lá) + concluídos no mês. Ficam fora: canceladas, suspensas,
  Status 0, encerradas na virada do ano (7 e 8) e concluídas sem TR final (processos antigos). Como no antigo, essa exclusão usa o
  **Status de hoje** — por isso o relatório é congelado.
- **Tempo médio** dos concluídos: abertura → TR final. **Tempo do processo** na lista: abertura → fim do mês (ou → TR final, se
  concluiu no mês; no antigo era sempre até o fim do mês).
- **Situação por artefato** (ETP, Pesquisa de preços, TR minuta, TR final): "concluído no mês" pela data do documento; "em elaboração" =
  o próximo depois do último feito ("não se aplica" conta como passado), só nos processos em andamento.
- **Pontos de atenção automáticos**: a regra do Acompanhamento — 60 dias ou mais sem documento novo, **com a DAPC** (Abertura,
  Planejamento ou Ajustes finais pela etapa do histórico no fim do mês); observação não conta.
- **Síntese do estado** = a última observação **até o fim do mês** (as retiradas não contam). Nº do processo: o de contratação; na falta,
  o de origem (a tela avisa os sem número). Síntese do objeto: a da DAPC. Responsável: o titular.
- **Mês anterior**: o congelado; sem ele, calculado na hora.
- A **prévia** aparece para todos, calculada no aparelho; abre no mês anterior ao de hoje. Não se congela mês que ainda não começou.

**Como funciona:**
- Congelar e corrigir: ação **`relatorio_dapc`** (`congelar`, `corrigir`, `importar`); o PDF: **`relatorio_dapc_pdf`** (o Apps Script
  converte o HTML, mesmo desenho do antigo). Uma ida ao servidor por clique; a tela muda na hora.
- Aba nova **Relatorios_DAPC** (criada sozinha; id = mês "AAAA-MM"; o relatório em JSON no formato do antigo). O servidor confere quem
  pede e limpa os dados (só os campos conhecidos, textos até 1000 letras, até ~45 mil caracteres por relatório). Sem dados pessoais.
- "Recomeçar dados de trabalho" apaga também os relatórios (os do PCA voltam pelo botão). Banco local passa à versão 14.
- **Arquivos**: regras em `app/src/dominio/relatoriosDapc.ts` (`gerarRelatorioDapc`, `indicadoresDoMes`, `etapaNoDia`, meses) e testes
  em `relatoriosDapc.test.ts`; tela em `app/src/ui/telas/TelaRelatoriosDapc.tsx`; ações em `app/src/ui/acoes/relatoriosDapc.ts`;
  estilos em `app/src/estilos/relatorios.css`; servidor em `backend/relatorios_dapc_nucleo.js` (`executarRelatorioDapc`,
  `importarRelatoriosDapcDoPca`, `htmlDoRelatorioDapc`, `relatorioDapcPdf`) e `backend/relatorios_dapc.js` (`atenderRelatorioDapc`,
  `atenderRelatorioDapcPdf`); testes do servidor em `app/src/sync/relatoriosDapc.test.ts`. Servidor @55.

#### Tela Itens do TR da DAPC — decidida e construída em 14/12/2026 (F20), servidor @62
**Caminho:** a DAPC gera o link → o demandante preenche e envia → a DAPC confere (corrige, pede correção ou devolve) → valida → documento.
Situações da lista: `preenchimento`, `enviada`, `devolvida`, `validada`. A DAPC também pode preencher sozinha, sem link.

**Decidido pelo usuário:**
- **Link pessoal**, que vale **15 dias**, renovável ou cancelável. Gerar outro derruba o anterior. **Não depende da equipe cadastrada**
  (14/12/2026, depois do primeiro uso): o nome de quem vai preencher é opcional, com as pessoas da equipe como sugestão; sem nome, fica
  "Demandante". O sistema não envia e-mail: "Copiar link" e "Copiar mensagem com o link" (o "Abrir e-mail" saiu: a Unilab não usa
  Outlook). O link completo só aparece na hora em que é gerado.
- **Versão guardada no navegador**: o endereço do link tem `?itens`, que faz a página carregar mesmo com o sistema aberto na aba. Quem
  tinha uma versão antiga guardada passa sozinho para a nova (`app/public/atualiza-link.js`), só se não houver outra aba do sistema
  aberta e só nos primeiros 15 segundos (nunca no meio do preenchimento).
- **Tela do demandante**: sem login e sem menu, só com a demanda dele. Enviada, fica bloqueada até a DAPC devolver.
- **A DAPC corrige direto** (o item mostra "Alterado por…" e o histórico guarda o antes e o depois) ou **pede correção** item a item.
- **Entrega à SAD**: a definir.

**Regras:**
- Código conferido no Compras.gov.br (dados abertos), que traz o texto oficial, a margem de preferência e as unidades para escolher.
  Se o Compras.gov.br não responder, o item pode ser gravado como "não conferido".
- Quantidade inteira; valor com até 2 casas. Totais calculados pelo sistema, exatos nos centavos.
- **Impedem enviar e validar**: código inativo, grupo com um item só, campo faltando, correção pendente.
- **Só avisam**: possível margem de preferência; grupo em que só parte dos itens tem margem; item sem informação de margem.
- Ordem: grupos 1, 2, 3… e depois os itens sem grupo; numeração corrida. Até 300 itens por lista.
- **Documento** (só depois de validada): "Baixar em Word" e "Copiar tabela", com subtotal por grupo e valor total.
- Quem usa: DAPC e Coordenação. Virada do ano: lista, itens e histórico vão para o número novo, e o link passa a valer só nele.

**Arquivos**: servidor em `backend/itens_tr_nucleo.js` (regras: `executarItensTr`, `executarLinkTr`, `conferirItemTr`, `impedimentosTr`,
`listaDoLinkTr`…) e `backend/itens_tr.js` (`consultarCatalogoTr`, `itensTrForaDaTrava`, `atenderItensTr`, `atenderLinkTr`); ações `itens_tr` e
`publico_tr`; abas novas `Listas_TR`, `Itens_TR` e `Itens_TR_Historico`, criadas sozinhas. App: `app/src/dominio/itensTr.ts` (contas, alertas e
tabela), `app/src/dominio/docx.ts` (Word), `app/src/ui/acoes/itensTr.ts`, `app/src/ui/telas/TelaItensTr.tsx` (DAPC),
`app/src/ui/visitante/TelaLinkItens.tsx` e `linkItens.ts` (demandante), `app/src/ui/itens/` (editor e formulário, usados pelas duas telas),
`copiarTabela` em `app/src/ui/copiar.ts`. Banco local na versão 15. Testes: `app/src/sync/itensTr.test.ts` e `app/src/dominio/docx.test.ts`.

#### Conclusão automática, documentos sem link e conexões — decidido e construído em 02/12/2026 (F02, F03, F05–F08)
- **A etapa conclui sozinha** quando todos os itens obrigatórios estão atendidos (marcados ou "Não se aplica"), seja pela
  marcação de uma pessoa, pela definição da modalidade ou pela conferência no SEI. Os itens "com dúvida" do SEI só contam depois
  do "É este". Vale também da Formalização para **Concluída**, e em sequência (se a seguinte já estiver completa, avança de novo).
  - **Data** = a do último documento obrigatório da etapa (a mesma regra da data sugerida).
  - **Não avança** com caminho "A definir" (a tela avisa: "Defina a modalidade (e o caminho) para o processo seguir"), nem com
    Status fora de 1 a 3 (sem processo, suspenso, cancelado, concluído).
  - **Histórico**: "Concluída automaticamente: todos os itens atendidos", em nome de quem marcou o último item.
  - **Desfazer**: o aviso na tela traz o botão **Desfazer**, que volta a etapa e desmarca o item, sem motivo; só quem marcou,
    só o último item e em até **10 minutos**. Depois disso, só pelo "Voltar etapa" (com motivo).
  - Concluir não inicia nem encerra prazos. O botão "Concluir etapa" continua para quem quiser concluir à mão.
- **Documentos sem link** (processo ou documento com acesso restrito no SEI): são lidos (número, tipo, datas, unidade) e aparecem
  como sugestão com "É este", sem o "Abrir", **nunca preenchidos sozinhos**. O painel avisa quantos vieram sem acesso público.
- **Nomes genéricos** dos processos antigos ("Estudo" → ETP, "Matriz" → mapa de riscos, "Minuta"/"Termo" → TR minuta) viram
  **sugestão com dúvida**, nunca preenchimento automático.
- **Escolher no SEI**: em cada item, a lista de todos os documentos lidos (com busca) para apontar o certo quando nada foi
  reconhecido. A lista é enxuta ("1581993 - DFD", sem datas), mostra 8 e tem **"Ver todos"** e busca (03/12/2026). O **nome
  mostrado é o do SEI** ("Anexo 47/2026", "Manifestação Técnica"), guardado só até a primeira palavra fora do vocabulário de
  documentos do sistema (números curtos valem): nome de pessoa, fornecedor, e-mail ou CPF nunca entram (LGPD). Tipo que não
  começa por uma categoria conhecida vira "Outro documento". Até 150 documentos não reconhecidos.
- **Marcar sem esperar** (F07): a marca aparece na hora e o servidor confirma em seguida (uma ida em vez de três); se recusar,
  a tela volta ao que era e mostra o motivo.
- **Conexões** (F02/F03): ao abrir o sistema, a tela Início diz se o **PNCP** e o **SEI público** estão no ar ("PNCP e SEI
  público conectados · verificado às 8h12" ou "Problema de conexão com o PNCP. Verifique novamente mais tarde."); avisa
  também se o servidor do sistema ou a internet do aparelho estiverem fora. O servidor guarda o resultado por 5 minutos. O
  **Administrador** vê os detalhes e o botão **"Verificar conexões agora"**.
- Arquivos: `backend/linha_nucleo.js` (`avancarSozinha`, `problemaParaConcluir`, `dataDeConclusaoLinha`, op `desfazer`,
  `docSeguroSei`), `backend/sei_nucleo.js` (`lerDocumentosSei`, `celulasSei`, `regraDoDocumentoSei`, `categoriaDoTipoSei`),
  `backend/conexoes_nucleo.js` e `backend/conexoes.js` (`verificarConexoes`), `app/src/ui/acoes/linha.ts` (`marcarItem`,
  `desfazerConclusao`), `app/src/ui/acoes/conexoes.ts`, `app/src/ui/componentes/AvisoConexoes.tsx`,
  `app/src/ui/paineis/PainelLinha.tsx` (`EscolherDocumento`, `avisoDe`). Testes: `app/src/sync/linha.test.ts`,
  `app/src/sync/pistas.test.ts`, `app/src/sync/conexoes.test.ts`.

### 5.5 Prazos (Portaria 811)
Em **dias úteis** (descontando feriados), salvo o de 90 dias:

| Etapa | Ato | Prazo |
|---|---|---|
| Abertura | Unidade devolve o processo instruído à PROADI após receber ofício e DFD (art. 7º, § 2º) | 3 |
| Planejamento | ETP + 1ª versão do mapa de riscos, contados da portaria da equipe (art. 8º, § 1º) | 15 |
| | TR + 2ª versão do mapa + pesquisa de preços consolidada (§ 2º) | 10 (+10 com justificativa para pesquisa complexa ou com mais de 20 itens — § 3º) |
| | Documentos complementares — projeto básico, cronograma etc. (§ 4º) | 5 |
| | Intenção de Registro de Preços — IRP (§ 5º) | 15 |
| | **Participação em IRP (órgão participante)** — antes "Adesão a IRP como órgão participante", renomeado em 22/12/2026 (pedido da Coordenação, 17/12/2026; sem base na portaria) | 60 dias **corridos**, contados da data de registro, **com alerta** |
| Preparação | Minuta do edital · do contrato · da ata (§§ 6º a 8º) | 5 cada |
| Ajustes finais | Ajustes decorrentes do parecer (§ 9º) | 5 |
| Qualquer etapa | Autorizações, despachos, manifestações técnicas (§ 10) | 5 |
| **Instrução** | Da **portaria da equipe** em diante (art. 9º) | 90 dias corridos, **só informativo** |
| Seleção | Agente de contratação orienta a equipe técnica antes do certame (art. 15; não vale para contratação direta sem disputa) | 3 dias úteis antes |
| | **Fase externa** (pedido da Coordenação, 17/12/2026; sem base na portaria) | **data-limite informada** por quem inicia o prazo |

- **90 dias** (decidido em 28/11/2026): contam da portaria da equipe, mas sem rigor neste primeiro ano de aplicação; o
  atraso **não vai para Pontos de atenção**. Os ofícios de abertura da CCA dizem "a partir desta data" (a do ofício).
- **Seleção** e **Formalização** não têm prazo na Portaria. Na Seleção, a Coordenação pode lançar o prazo da **fase
  externa** com a data-limite que ela mesma informa (17/12/2026); a Formalização segue **sem prazo**.
- **Prorrogação** (art. 9º): a **Coordenação** pode prorrogar qualquer prazo, inclusive o de 90 dias, informando a nova
  data e a **justificativa**; cada prorrogação fica no **histórico** (quem, quando, de quanto para quanto e por quê).
- **Alertas** (exceto os 90 dias): **no prazo**, **vencendo** (faltam 3 dias úteis) ou **atrasado**. Atrasado vai para
  **Pontos de atenção** até ser justificado ou prorrogado.
- **Limite de 4 processos** (art. 10): servidor da CCA em equipe de planejamento atua em no máximo 4 processos ao
  mesmo tempo; o sistema **avisa** quando alguém passar do limite (a distribuição é do gestor da CCA).

#### Tela Prazos — decidido e construído em 28/11/2026 (modo de teste)
**Decidido pelo usuário:**
- **Quem registra**: só a **Coordenação** (nível Coordenação, Administrador e substituto em exercício — as regras de
  3.3 e 3.4, conferidas no servidor). Todos os demais veem. Por ora, **só as datas** de cada prazo (início e entrega);
  o registro da **etapa** (5.4) fica para a tela Linha de produção.
- **Contagem**: começa no **dia útil seguinte** ao início e inclui o do vencimento (Lei 9.784, art. 66).
- **Feriados**: os nacionais são **calculados**; estaduais, municipais, pontos facultativos e recessos entram numa
  **lista mantida pela Coordenação** (botão Feriados, com sugestões: Carnaval, Corpus Christi, datas do Ceará…).
  Mudar a lista refaz a conta de todos os prazos, menos a data de uma prorrogação.
- **Início do prazo seguinte**: ao marcar a entrega do ETP, o sistema **sugere** iniciar o TR (e, do TR, os documentos
  complementares); a Coordenação confirma, escolhe outra data ou deixa para depois. Os demais são iniciados à mão.
- **Processos anteriores à Portaria 811**: contam **como os outros** (com prazo e alerta).
- **Suspensos** (Status 5): sem alerta, data mantida; ao voltar, a Coordenação prorroga se for o caso.
- **Limite de 4 processos**: conta o **titular** nas demandas com **Status 1**, somando todos os anos.
- **Ação / cobrança**: retirada em 28/12/2026 (F27); cada prazo passou a ter "O que precisa ser feito" (opcional).
- **Prazo entregue** (F27): no painel, fica recolhido em uma linha; o clique abre os detalhes e os botões.

**Como funciona:**
- A lista mostra **um prazo em aberto por linha**: Atrasados, Vencendo, No prazo, Sem prazo em aberto (Status 1 a 3),
  Suspensas e Sem processo (Status 0). Concluídas e canceladas ficam fora. Filtros por texto, titular e etapa.
- A data da **portaria da equipe** é o início do prazo do ETP e começa também os **90 dias**, que aparecem só no painel,
  sem cor de alerta, e podem ser prorrogados. A data não é empurrada
  quando cai em dia não útil (é informativa).
- A **data limite não é guardada**: é calculada do início, dos dias úteis e dos feriados, ou é a da última prorrogação.
- **Prorrogar** exige nova data (depois da atual) e justificativa; **Justificar atraso** mantém a data e tira o prazo da
  contagem de pendências (a tela Pontos de atenção, quando construída, usa a mesma regra). A dilação do art. 8º, § 3º
  (TR, até 10 dias úteis) é uma prorrogação com botão próprio, que sugere a data.
- **Histórico** por demanda: início, correção de data, entrega, entrega desfeita, prorrogação (quem, quando, de quanto
  para quanto e por quê), justificativa e exclusão. **Nada é apagado** da planilha.
- Outros atos (§ 10) são iniciados com uma descrição e podem se repetir; os demais, um por demanda **e por linha**. O
  campo **linha** (sempre 1 por enquanto) permite duas linhas da mesma demanda, se a chefia decidir assim (5.10).
- Prazos, histórico, ações e feriados são **gravados só pelo servidor** (ação `prazo`): o aparelho não consegue gravá-los
  pela sincronização. Ficam nas abas novas **Prazos**, **Prazos_Historico**, **Prazos_Acoes** e **Feriados** (criadas
  sozinhas). Nada é lido do SEI nem gravado na planilha do PCA.
- Arquivos: `backend/prazos_nucleo.js` (regras), `backend/prazos.js` (Apps Script), `backend/nucleo.js` (abas e
  `bancoDeTabelas`), `app/src/dominio/prazos.ts` (contas da tela), `app/src/ui/acoes/prazos.ts`,
  `app/src/ui/telas/TelaPrazos.tsx`, `app/src/ui/paineis/PainelPrazos.tsx` e `PainelFeriados.tsx`,
  `app/src/estilos/prazos.css`. Testes: `app/src/sync/prazos.test.ts`.

### 5.6 Como o sistema sabe a etapa
1. **Agora**: **registro manual** pela área responsável ou pela Coordenação (5.4).
2. **Com o SEI integrado** (seção 7): o sistema **sugere** a etapa; alguém da área **confirma com um toque**. A sugestão
   em si não muda a etapa. Os itens da lista sem dúvida são preenchidos ao conferir (29/11/2026, ver 5.4) e, com todos
   atendidos, a etapa **conclui sozinha** (02/12/2026, ver 5.4).
   - Pistas: Ofício e DFD (abertura); Portaria da equipe; ETP, Pesquisa de Preço, TR, Lista de Verificação
     (planejamento); Minuta de Edital/Contrato/Ata (preparação); Parecer/Despacho AGU, Atestado de Conformidade
     (análise jurídica); Análise ou Manifestação Técnica da CCA **após o parecer** (ajustes finais); Edital ou Aviso,
     publicações (seleção); Nota de empenho; Contrato e Ata assinados (formalização).
   - ⚠️ **"Aprovação Motivada da Autoridade Competente" não marca etapa sozinha.** Nas 50 lidas antes da 69/2026: 31
     autorizam a contratação, 1 a de um fornecedor, 7 um contrato de ata, 2 o empenho como contrato e 9 tratam de
     gestão de contrato ou recurso. Só o texto distingue. A autorização também vem em "Despacho Reitoria".
   - ⚠️ **"Decisão da Autoridade Competente" não é homologação** (trata de recursos, divergências, retorno de fase).
   - ⚠️ **Termo de Homologação** (PROADI) não prova que houve vencedor: no 54/2026 foi emitido também para um pregão
     prejudicado por falha do Compras.gov, refeito no mesmo processo. Nem sempre aparece na lista pública.
   - ⚠️ **"Ato" da CCA** é a página do PNCP ("Ato que autoriza a Contratação Direta"): comprova a publicação; quem
     autoriza é a PROADI ou a Reitoria.
   - Documentos repetidos (TR, minutas) podem ser revisão **ou** ajuste pós-parecer.
   - A lista pública pode estar **incompleta** (documentos citados que não aparecem).
3. **O PNCP confirma o fim**: a situação **item a item** confirma a Seleção (homologado, fracassado, deserto); contrato,
   ata ou empenho publicados confirmam a Conclusão. **Divergência** entre PNCP e ficha vira **ponto de atenção**.
- **Processos relacionados**: só os campos atuais **Processo de origem** e **Processo de contratação**.
- **Dados pessoais**: documentos restritos aparecem só com número e tipo e não são exibidos. A lista de andamentos pode
  trazer **nome e e-mail de fornecedor**: o sistema guarda só **data, unidade e tipo**, nunca o texto livre.

### 5.7 Telas "Demandas" e "Linha de produção"
As duas continuam, com papéis diferentes (resolve a dúvida da seção 6):
- **Demandas** (Coordenação): prioridade, ordem e Status — como já construída (5B).
- **Linha de produção** (todos): os mesmos processos **em colunas, uma por etapa**, com o prazo de cada um; cada
  área vê o que está com ela e o que vem chegando.

### 5.8 Telas que estas definições destravam
| Grupo | Tela | O que faz |
|---|---|---|
| DILIC / SAD | **Licitações** | Fila da área: processos chegando, em preparação e em seleção, com os prazos |
| DILIC / SAD | **Editais e avisos** | Minutas de edital e avisos de dispensa (5 dias úteis); marcar publicação |
| DILIC / SAD | **Resultados** | Homologação e valor homologado; situação dos itens no PNCP. **Depende da bifurcação (5.10)** |
| DCCA | **Formalização** | Minutas de contrato/ata na Preparação e nos Ajustes finais; depois, contratos, atas e extratos de empenho |
| DCCA | **Vigências** | Fora da linha da demanda (ver 5.9) |
| Acompanhamento | **Linha de produção** | Colunas por etapa (5.7). **Construída em 28/11/2026** (ver 5.4) |
| CCA | **Prazos** | Prazos, prorrogações com justificativa, limite de 4 processos por servidor. **Construída em 28/11/2026** (ver 5.5) |
| Acompanhamento | **Pontos de atenção** | Prazos atrasados (exceto os 90 dias), divergência PNCP × ficha, limite de 4 processos, cadastro incompleto e planejamento parado. **Construída em 02/12/2026** (ver abaixo) |
| — | **Início** | "Com a sua área" (chegando para você): **construído em 28/11/2026**. Falta: prazos vencendo da área |

#### Tela Pontos de atenção — decidido, construído e aprovado pelo usuário em 02/12/2026
**Decidido pelo usuário:**
- **Alertas**: prazos atrasados, limite de 4 processos e divergências PNCP × ficha (os da especificação) e, além deles,
  **cadastro incompleto** e **planejamento parado**. "Processo sem link do SEI" ficou de fora.
- Do PCA antigo não vem nada além da ideia de "sem classificação": a GUT e a Data Estimada saíram, a Portaria 811 virou a
  prioridade e as "minhas demandas" estão no Acompanhamento da DAPC.
- **Agrupados por tipo de alerta** (uma seção por tipo; a mesma demanda pode aparecer em mais de uma).
- **Abre na área da pessoa**, com o botão **"Ver todos"** (e "Só a minha área" para voltar). A Coordenação (e Administrador e
  substituto) vê tudo desde o início.
- **Número só no menu**: ao lado de "Pontos de atenção", quantos alertas são da área da pessoa. Nada no Início.

**Como funciona:**
- **Prazos atrasados**: os mesmos da tela Prazos, sem os 90 dias, sem as suspensas e sem os que têm justificativa (prorrogado
  não atrasa). Área: a do ato (Abertura: CCA; Planejamento: DAPC; minuta do edital e orientação: DILIC/SAD; minutas de contrato
  e ata: DCCA; ajustes: CCA, DAPC e DCCA); nos outros atos (§ 10), a área da etapa em que o processo está.
- **Limite de 4 processos**: a regra da tela Prazos (titular em mais de 4 demandas com Status 1, somando os anos). Uma linha
  por pessoa, com as demandas; tocar numa demanda abre o painel dela. Da Coordenação.
- **Divergências PNCP × ficha** (Coordenação): (a) demanda **retirada do plano no PNCP** com processo andando (Status 1 a 3);
  (b) **Status da ficha diferente do da etapa** (o mesmo aviso da Linha de produção). A divergência pela **situação dos itens
  no PNCP** (homologado, fracassado, contrato publicado) depende da leitura de licitações e contratos (seção 7): entra quando ela existir.
- **Cadastro incompleto** (Coordenação): sem prioridade (fora concluídas e canceladas); com Status 1 a 3 sem titular ou sem
  etapa na Linha de produção. Uma linha por demanda, com tudo o que falta.
- **Planejamento parado** (DAPC): 60 dias ou mais sem documento novo, com a DAPC (a regra do Acompanhamento da DAPC).
- **Tocar** abre o painel da tela de origem: Prazos (prazo), Linha de produção (Status × etapa, falta só a etapa, parada) ou
  Demandas (os demais). Filtros: texto e titular. Todos os anos juntos.
- **Só leitura**: nada é gravado; tudo é calculado dos registros de Prazos, Linha de produção, Demandas e PNCP (sem backend novo).
- Arquivos: `app/src/dominio/atencao.ts` (`montarPontosAtencao`, `areasDoPrazo`, `ehDaMinhaArea`, `contarDaMinhaArea`),
  `app/src/ui/telas/TelaAtencao.tsx` (`TelaAtencao`, `usePontosAtencao`, `useContagemAtencao`), `app/src/ui/layout/MenuLateral.tsx`
  (número no menu), `app/src/estilos/atencao.css`. Testes: `app/src/dominio/atencao.test.ts`.

### 5.9 Depois da conclusão (DCCA)
Aditivos, apostilamentos, prorrogações e repactuações (podem ocorrer no mesmo processo) interessam à DCCA e serão
definidos com ela, à parte da linha da demanda.

### 5.10 Pontos em aberto
- **Bifurcação por itens fracassados** (informado pelo usuário em 28/11/2026; **ajustar junto com as ações da DILIC**):
  licitações podem fracassar total ou parcialmente. Há duas possibilidades: (a) novo processo, aproveitando todos os
  artefatos do original; (b) continuar no **mesmo processo** — a gestão tem escolhido a segunda. O sistema precisa
  aceitar que, na mesma demanda, uns itens sejam homologados e outros sigam para novo pregão. Casos lidos: 28/2026
  (a PROADI pediu a retomada dos fracassados; a CCA considerou inviável em 2026 e orientou alternativas, como buscar
  ata vigente) e 42/2026 (a CCA admitiu levar os remanescentes a uma demanda do PCA 2027).
  - **Opinião do usuário (a verificar com a chefia e discutir com a gestão)**: criar uma **nova linha com a mesma
    demanda**, só com os itens fracassados (como se fosse um novo processo), e **concluir** a demanda com os itens
    já homologados. Nada decidido.
  - **De onde recomeçam os fracassados** (novo edital, propostas ainda dentro da validade, atualização da pesquisa
    de preços): depende da gestão superior, a verificar com calma.
- **Novo certame no mesmo processo** por outro motivo (54/2026, falha do Compras.gov).
- **Troca de modalidade** no caminho (40/2026: pregão → inexigibilidade).
- **Casos sem análise jurídica** e **participação em IRP de outros órgãos** (Portaria 811, arts. 11 a 13).

### Regras já registradas
- **Contratação formalizada por nota de empenho** (26/11/2026): nem toda contratação gera um contrato.
  Em alguns casos (ex.: dispensa por valor; compras com entrega imediata e integral, sem obrigações
  futuras — Lei 14.133, art. 95) o instrumento de contrato é substituído pela **nota de empenho**.
  - Nesses casos **não há formalização de contrato** (sem coleta de assinaturas pela DCCA).
  - O sistema precisa prever os dois caminhos depois da homologação: **com contrato** e **só com empenho**.
  - Nos dados públicos, os empenhos aparecem junto com os contratos (tipo "Empenho"), também com
    vigência e ligação à licitação de origem.
  - O CheckList atual já pergunta "Haverá contrato?" na fase de planejamento — essa informação pode
    indicar o caminho desde cedo.
  - ✅ Decidido (28/11/2026): a contratação só com empenho **termina na publicação** do extrato pela DCCA;
    a DCCA não acompanha depois (ver 5.2).

---

## 5A. Módulo 1 — Plano de Contratações a partir do PNCP 🟡

_Rascunho para discussão (26/11/2026). Desenho "do zero", aproveitando o sistema atual._

### Aproveitado do sistema atual
- Fonte: API pública do PNCP — busca o sequencial do plano do ano
  (`/orgaos/{cnpj}/pca/{uasg}/{ano}/sequenciaisplano`) e depois os itens (`/orgaos/{cnpj}/pca/{ano}/{seq}/itens`).
- Itens agrupados por `grupoContratacaoCodigo` (uma contratação = vários itens), somando os valores.
- Conversão das categorias do PNCP: Material → Aquisição; Serviço → Serviços; Soluções de TIC → TIC;
  Obras e Serviços de Engenharia → Engenharia.

### Diferente do sistema atual
1. **Dados do PNCP separados dos dados da CCA**: um *espelho do PNCP* (só leitura, atualizado a cada
   sincronização) e a *ficha da contratação* (dados de trabalho da CCA), ligados por um código fixo.
   A sincronização nunca apaga o que a equipe preencheu.
2. **Chave = código completo** do PNCP (ex.: `158565-57/2026`), não o encurtado `57/2026`.
3. **Mudanças registradas**: resumo a cada sincronização ("3 novas, 2 com valor alterado, 1 retirada")
   e histórico por contratação. Contratação retirada do PNCP é **marcada, não apagada**.
4. **Linhas nunca mudam de aba**: status é um campo (evita as inconsistências que exigiram o Reconciliar).
5. **Vários anos convivem**: o ano é um campo; a "virada de ciclo" vira troca de filtro.
6. **Sincronização automática diária** no backend + botão **"Sincronizar agora"**.

### Compatibilidade com o sistema atual (decidido 26/11/2026)
Objetivo: os dois sistemas falam a mesma língua, para conviverem e para a migração futura ser direta.
- **Mesmo código da contratação**: além do código completo (`158565-29/2026`), cada contratação guarda o
  **PGC** no formato do sistema atual (`29/2026`, número com 2 dígitos — mesma regra de `removerPrefixoUasg`).
- **Mesmas regras de leitura do PNCP**: só itens com contratação vinculada; categoria e previsão de início
  vêm do primeiro item da contratação; mesma conversão de categorias (Aquisição/Serviços/TIC/Engenharia).
- **Mesmos nomes de campos**: Objeto, Categoria, Valor estimado, Previsão de Início.
- **Ponte só de leitura com a planilha do PCA atual**: a cada sincronização, o sistema novo lê as abas
  `Acompanhamento_PCA` e `Concluido_cancelado` (pelo nome das colunas, ligando pelo PGC) e mostra, em cada
  contratação, **Status, UD Centralizadora, Integrante, Processo de Contratação e Modalidade** do sistema atual.
  Nunca grava nada lá. Guarda também o `ID` (UUID) da linha do PCA, para a migração futura.
  - Se a planilha do PCA não puder ser lida, a sincronização do PNCP continua e o problema fica registrado.
  - Mudança de Status no PCA também entra no histórico da contratação.

### Planilha
| Aba | Conteúdo |
|---|---|
| `PNCP_Itens` | Cada item do plano, como veio do PNCP |
| `Contratacoes` | Uma linha por contratação: código, ano, objeto, valor, categoria, previsão, situação no PNCP |
| `Historico` | Cada mudança detectada: o quê, de quanto para quanto, quando |
| `Sincronizacoes` | Registro de cada busca: data, resultado, erros |

### Tela
- Topo: "Plano de Contratações {ano}", horário da última sincronização, botão "Sincronizar agora".
- Cartões: total de contratações, valor total, divisão por categoria.
- Lista com busca e filtros (ano, categoria, situação no PNCP).
- Clique numa contratação → painel lateral com os itens e o histórico de mudanças.
- Computador primeiro; funcionando no tablet.

### Etapas propostas
- **Etapa 1** (construída em 26/11/2026): este módulo + tela, usado só pelo administrador, protegido pelo token simples da base de
  apps. Serve também para o **teste de viabilidade**.
- **Etapa 2**: login completo (seção 4) antes de qualquer outra pessoa usar.

### Não verificado
- Se o PNCP aceita chamadas diretas do navegador (por isso a busca fica no backend).

---

## 5B. Tela da Coordenação — Demandas 🟡

_Decidido em 26/11/2026 (esboço aprovado). Usuários: Coordenador, Substituto e Administrador — veem e alteram._
_A tela "Plano" (lista por número, sem segmentos) continua como visão de consulta._

### Convivência com o sistema atual
- **O sistema PCA atual continua oficial** até a migração. A planilha dele nunca é alterada.
- Tudo o que se registra no sistema novo vai para a **planilha própria** ("Sistema CCA - dados"), na
  *ficha da contratação* (separada do espelho do PNCP). Para testar com dados reais, a ficha começa
  com uma **cópia** do que está no PCA (status, UD, integrante, processos, modalidade, valores).
  - A cópia é feita pelo **Recomeçar dados de trabalho** (seção 9), só no modo de teste.
  - **Prioridade a partir da Portaria 811** (decidido 26/11/2026): TED/Serviços Contínuos (5) →
    **Altíssima**; Acadêmico/Expansão (3) → **Média**; Demais demandas (1) → **Baixíssima**; sem
    Portaria 811 → **Não classificada**. A ordem inicial segue a prioridade; dentro do mesmo nível,
    a maior nota GUT primeiro e, empatando, o número da contratação.
  - Integrante do PCA vira o **titular**; o **suplente** vem da coluna `Suplente` do PCA.
  - As listas de **modalidades e UDs** são lidas das abas do PCA atual (`Modalidades`, `Unidades`). A de **integrantes** são os
    usuários ativos da CCA e da DAPC (29/11/2026; ver "Tela Acompanhamento da DAPC", em 5.4).

### Campos da ficha (quem altera)
| Campo | Quem altera |
|---|---|
| Classificação de prioridade (substitui a Portaria 811) | Coordenação |
| Ordem de processamento (substitui a Data Estimada) | Coordenação |
| Status | Coordenação |
| Modalidade | Coordenação |
| Integrante administrativo **titular** | Coordenação |
| Integrante administrativo **suplente** | Coordenação e DAPC (pelo Acompanhamento) |
| UD Centralizadora, Processo de origem, Processo de contratação | Coordenação |
| **Nº do DFD** (número do DFD no PGC, ex.: `37/2026`) | Coordenação e DAPC |
| Valor de pesquisa | DAPC (e Coordenação) |
| Valor homologado | DILIC/SAD (e Coordenação) |
| Objeto, Categoria, Valor estimado, Previsão de início | **Ninguém** — vêm do PNCP (corrigir lá) |

Saem: **GUT**, **Data Estimada**, **Observações**.

**Nº do DFD** (02/12/2026, modo de teste, ainda não publicado): o DFD é o documento inicial no PGC e dá origem ao número da
contratação; o PNCP não traz o número dele. **Não é** o número da contratação (`158565-65/2026`) nem o do documento no SEI.
Formato `número/ano`. Campo no painel da demanda (bloco **"DFD e valores"**); aparece também no título do painel da
**Linha de produção** e do **Acompanhamento da DAPC** ("PGC … · DFD 37/2026"). Coluna `numero_dfd` na aba **Fichas**,
criada sozinha antes de `_recebido_em` (`migrarColunasNovas`, em `backend/configurar.js`). Atenção: o **Recomeçar
dados de trabalho** refaz as fichas a partir do PCA e apaga os números de DFD digitados.

### Classificação de prioridade
1. Altíssima · 2. Alta · 3. Média · 4. Baixa · 5. Baixíssima

### Ordem de processamento
- Número em sequência = **a ordem em que as demandas serão executadas**, dado conforme a prioridade.
- **Numerada dentro de cada seção** (decidido 26/11/2026): cada seção tem a sua sequência 1..N
  (Não classificadas não tem número). Mudar o número sempre move a linha dentro da seção.
- Ao mudar de seção (ex.: status de 0 para 1), a demanda entra no **fim do seu nível** na seção nova
  e a seção antiga fecha o buraco.
- Demanda recém-classificada entra **no fim do seu nível** (ex.: nova "Alta" vira a última das Altas;
  as seguintes andam uma posição).
- O coordenador muda a ordem **digitando o novo número**; as demais se ajustam sozinhas.
- Se a mudança puser a demanda no meio de outro nível (ex.: uma Baixa entre as Altas), o sistema
  **avisa que a classificação vai mudar e a altera automaticamente**.
- Se ficar complexo demais na lista, criar uma **tela só para a ordem**. Há cenários a verificar.

### Seções (nesta ordem)
| Seção | Status | Aberta? |
|---|---|---|
| Não classificadas | sem prioridade (substitui o bloco "Requerem atenção imediata") | aberta |
| Não iniciadas | 0 - Sem processo | aberta |
| Em andamento | 1, 2, 3 | aberta |
| Suspensas | 5 - Suspenso | fechada |
| Concluídas | 4 - Concluído (substitui a tela Concluídas/Canceladas) | fechada |
| Canceladas | 6 - Cancelado | fechada |
- Dentro de cada seção: pela ordem de processamento.
- **Toda seção aparece sempre**; se estiver **vazia, aparece fechada** (qualquer seção, até Em andamento).
- **Prioridade e ordem só para quem ainda vai ser processada** (decidido em 09/12/2026): aparecem nas seções **Não classificadas**
  (para poder classificar), **Não iniciadas** e **Em andamento**, na lista e na ficha à direita. Nas demais (Suspensas,
  Concluídas, Canceladas e as da virada do ano), a linha mostra "—" e a ficha não traz os dois campos. O valor fica guardado
  e volta a aparecer se a demanda voltar a andar. Regra em `usaClassificacao` (`app/src/dominio/fichas.ts`).
- **Nº do DFD** sem texto cinza dentro do campo (parecia já preenchido); o formato vai numa dica abaixo ("Formato: número/ano,
  ex.: 37/2026"), só para quem pode editar (09/12/2026).

### Edição
- Tocar na linha abre o **painel lateral** com todos os campos editáveis.
- Na própria linha mudam direto só a **prioridade** e a **ordem**.

### Várias demandas no mesmo PGC — decidido e construído em 09/12/2026
**O problema:** no PNCP há **uma** contratação por PGC, mas a CCA pode tocar **várias demandas** dentro dela, cada uma com o
seu processo. Ex.: a **52/2026** (R$ 5,44 mi no PNCP) tem, no sistema antigo, três linhas: Equipar Laboratório de Anatomia
(Seleção de fornecedor), **Cadáver sintético** (processo 23282.005918/2026-79) e Mesa de Anatomia 3D. O sistema novo tinha
uma ficha por PGC e ficava só com a 1ª linha do sistema antigo: o Cadáver e a Mesa 3D não apareciam.
**Decidido pelo usuário:**
- Cada demanda a mais é uma **parte**: tem **objeto, categoria e valor estimado próprios** e **tudo o mais próprio** (ficha,
  Status, Linha de produção, prazos, equipe, CheckList, DAPC, SEI e a sua decisão na virada do ano).
- Aparece nas listas com o **mesmo PGC** (52/2026 em todas, como no sistema antigo); o objeto diferencia.
- **O valor das partes sai do valor da original**: a original mostra o que sobra (5,44 − 0,75 − 2,15 = R$ 2,54 mi) e a soma
  de todas é o valor do PNCP (os painéis não contam duas vezes). A cada sincronização a original é recalculada (PNCP − partes).
  **Nunca negativa** (decidido 09/12/2026): no sistema antigo, as partes concluídas/canceladas podem somar mais que o PNCP
  (ex.: 12/2026, 28/2026, 37/2026); a original fica em R$ 0 e o bloco avisa "passam do valor do PNCP em R$ X". Ficam todas,
  para consulta (na 1ª sincronização vieram 7 partes: 52/2026 (2), 12/2026 (2), 28/2026, 37/2026 e 56/2026).
- **Vindas do sistema antigo, sozinhas:** a sincronização com o PNCP cria as partes de todo PGC que tem mais de uma linha no
  sistema antigo (Acompanhamento_PCA e Concluido_cancelado), com objeto, categoria e valor estimado da linha. A ligação com o
  sistema antigo passa a ser **pela ID de cada linha** (a original fica com a 1ª linha do PGC): a ponte (Status, UD,
  integrante, processo, modalidade) e a cópia dos dados da DAPC trazem a linha certa para cada parte.
- **À mão:** no painel da demanda, bloco **"Demandas deste PGC"** (todos veem a lista com os valores; só a **Coordenação**
  usa): **"Dividir em mais uma demanda"** (objeto, categoria, valor — não pode passar do que sobra na original) e, numa parte,
  **"Alterar esta demanda"** (a diferença do valor volta para a original, ou sai dela). Ainda **não há excluir parte**.
- Código interno da parte: o da original + "~N" (ex.: `158565-52/2026~2`); o painel mostra "mais uma demanda dentro dela:
  não aparece à parte no PNCP". A parte segue a situação da original no PNCP (retirada junto).
- Arquivos: `backend/partes_nucleo.js` (regras: `linhaDoPca`, `indexarLinhaPca`, `partesDoPca`, `somaDasPartes`,
  `dividirDemanda`, `editarParte`), `backend/partes.js` (`atenderPartes`, ação "partes"), `backend/pncp_nucleo.js`
  (`indexarPca` por ID, `valorDoPca`, `mesclarPncp` cria as partes e desconta o valor), `backend/fichas_nucleo.js`,
  `backend/pca_nucleo.js` e `backend/dapc_nucleo.js` (leem pela ID), `backend/nucleo.js` (campo novo **parte_de** em
  Contratacoes), `app/src/ui/acoes/partes.ts`, `app/src/ui/paineis/BlocoPartes.tsx`. Testes: `app/src/sync/partes.test.ts`.

### Anos
- **Cada ano é visto separadamente**; um botão permite ver anos anteriores.
- **Virada de ano**: as demandas não finalizadas do ano anterior precisam ser
  **migradas no PGC** (recebem novo número no ano seguinte; ex.: 105/2026 → 57/2027) ou são
  consideradas **não continuadas**. O sistema avisa e pede a decisão; migrar exige **relacionar** a
  demanda antiga com uma demanda do ano seguinte no PNCP.

#### Tela Virada do ano (CCA · Coordenação) — decidida, construída e aprovada pelo usuário em 07/12/2026
Decidido com o usuário em 07/12/2026 (opção "em dois momentos"). Publicada no mesmo dia (backend @41, commits 71e5afc e e6d2ad3); conferida no ar com os dados reais (35 demandas de 2026 a decidir; simulação sem gravar) e **aprovada pelo usuário**.
- **Ano em uso**: as telas (Demandas, Plano, Linha de produção, Prazos, Acompanhamento, CheckList, Início) abrem no ano da
  **última virada feita**; antes da primeira, 2026. **Não muda sozinho em 1º de janeiro**. O seletor de ano continua mostrando
  os anteriores.
- **1º momento: anotar, aos poucos.** A tela fica liberada assim que o PCA do ano seguinte aparece no Plano (a busca diária no
  PNCP já lê o ano atual e o seguinte). Para cada demanda do ano em uso que **não está concluída nem cancelada** (Status 0, 1,
  2, 3 e 5), a Coordenação anota **"Continua em …"** (escolhe a demanda do ano seguinte) ou **"Não continua"**.
  - Anotar **não muda nada** nas outras telas, e cada anotação pode ser desfeita até a virada. Um clique = uma ida ao servidor.
  - Cada demanda do ano seguinte recebe **uma só**, e só se ainda não tiver trabalho próprio (Linha de produção, prazos, equipe
    ou CheckList).
  - O sistema **sugere** o par quando o PCA antigo já ligou as duas (mesmo ID da linha, depois da "Migração de Dados Ativos"
    dele) ou quando o processo do SEI é o mesmo.
  - Botão para marcar de uma vez como "Não continua" as **sem processo e não classificadas** ainda sem decisão.
- **"Simular"**: mostra, **sem gravar nada**, o que a virada faria com o que já foi anotado (as sem decisão ficam de fora e são
  contadas). Serve também para conferir com os dados reais antes da virada.
- **2º momento: "Virar para AAAA".** Só a **Coordenação** (Coordenador, Substituto, Administrador), **com todas anotadas**,
  digitando **VIRAR**. O sistema:
  1. faz uma **cópia de segurança** na pasta Backups ("… (antes da virada AAAA - data hora)"), que nunca é apagada sozinha;
  2. **copia o trabalho** de cada demanda levada para o número novo: ficha (prioridade, Status, modalidade, integrantes, UD,
     processo de contratação, valores), Linha de produção (etapa, caminho, itens) com o histórico e as versões anteriores, prazos
     com o histórico e a ação/cobrança, equipe de planejamento, CheckList, dados da DAPC, link e leitura do SEI e o "Manter o
     daqui". O histórico da Linha ganha a anotação "Virada do ano: veio da demanda 105/2026". **Processo de origem e nº do DFD
     não vão** (são do ano; regra do sistema antigo: o processo de origem muda na virada) — fica o que a demanda nova já tiver.
     Objeto, valor e categoria são os do PNCP do ano novo. No ano novo, a demanda entra **no fim do seu nível** de prioridade;
  3. **a demanda antiga fica no ano anterior, para consulta** (decidido pelo usuário: as levadas **não somem**), com tudo o
     que tinha no dia da virada. Ganha o Status **"8 - Levada para o ano seguinte"** (aparece "Levada para 57/2027") ou
     **"7 - Não continuada"** (situação própria, decidida pelo usuário: **não** vira Cancelada);
  4. registra a virada (aba **Viradas**) e a auditoria; as telas passam a abrir no ano novo.
- **"Manter ativo em AAAA" — demandas em fase avançada (decidido, construído e aprovado pelo usuário em 09/12/2026).** Terceira opção ao anotar, ao lado
  de "Continua em…" e "Não continua": a demanda **termina com o número do ano dela** (não recebe PGC novo), mesmo que só seja
  concluída no ano seguinte.
  - Na tela, o botão "Manter ativo em AAAA" fica **sempre à direita**, cinza com o texto em vinho (ajuste do usuário em
    09/12/2026); cada linha mostra o selo do Status e o **número do processo** (contratação; senão, o de origem), sem a etapa.
  - O sistema **sugere** essa opção para as de **Status 2 e 3** (Preparação/Análise jurídica/Ajustes e Seleção de
    fornecedor/Empenho/Formalização); a Coordenação sempre pode trocar.
  - Na virada, **nada muda nela**: segue ativa, com o mesmo Status, editável, sem cópia e sem trabalho no ano novo.
  - **Enquanto não for concluída ou cancelada, aparece também nas telas do ano novo** (Demandas, numa seção própria no alto,
    "Do PCA anterior · terminam com o número antigo", fora da ordem de processamento do ano novo; Linha de produção, Prazos,
    Acompanhamento e CheckList, junto com as do ano). Ninguém precisa trocar o ano para trabalhar nela.
  - **Depois de concluída (ou cancelada), fica só no ano dela** (decidido pelo usuário).
  - Na simulação e no resultado da virada aparece a lista "Mantidas ativas em AAAA".
  - Arquivos: `backend/virada_nucleo.js` (decisão `terminar`, `sugere_terminar` em `situacaoVirada`, `resumo.terminam` em
    `planoDaVirada`), `app/src/dominio/fichas.ts` (`demandasQueTerminamNoAnoDeOrigem`, `demandasDaTela`).
- **Concluídas e canceladas** ficam no ano delas, **sem apagar nada** (o sistema antigo apagava; os registros da DAPC das
  arquivadas ficavam soltos).
- **Encerradas (Status 7 e 8) são só consulta**: em Demandas, seções próprias e fechadas, **"Não continuadas"** e **"Levadas
  para o ano seguinte"** (só aparecem depois da virada); na Linha de produção, a faixa "Encerradas na virada do ano"; nos
  painéis, um aviso. **Ficam fora** do Início, dos Pontos de atenção e do limite de 4 processos (não contam duas vezes). O
  servidor **recusa** qualquer mudança nelas (ficha, SEI, Linha, prazos, CheckList), e ninguém escolhe os Status 7 ou 8 à mão.
- **Desfazer** (decidido pelo usuário): o **Administrador restaura** a cópia "antes da virada" em Planilha e backups; o que for
  feito depois da virada se perde.
- **Convivência com o sistema antigo**: a planilha do PCA continua **só lida**; cada sistema faz a sua virada. Ficou para uma
  tarefa à parte a revisão do "Iniciar Novo Ciclo" do sistema antigo (`virada_ciclo.js`): a limpeza não apaga os registros da
  DAPC e do CheckList das demandas arquivadas, e o ano sugerido é o atual em vez do seguinte.
- O **Recomeçar dados de trabalho** (seção 9) apaga também as anotações e viradas (aba Viradas).
- Arquivos: `backend/virada_nucleo.js` (regras: `situacaoVirada`, `anotarVirada`, `naoContinuarVarias`, `planoDaVirada`,
  `problemaParaVirar`, `problemaCongelada`, `anoEmUsoVirada`), `backend/virada.js` (`atenderVirada`, ação "virada"),
  `backend/acesso.js` (`validarComVirada` e a recusa nas ações), `app/src/dominio/virada.ts` (`anoEmUso`, `congelada`,
  `rotuloVirada`), `app/src/dados/ganchos.ts` (`useAnoEmUso`), `app/src/ui/acoes/virada.ts`, `app/src/ui/telas/TelaVirada.tsx`,
  `app/src/estilos/virada.css`. Entidade nova **viradas**. Testes: `app/src/sync/virada.test.ts`.

---

## 6. Telas e menu 🟡

### Menu lateral (decidido 27/11/2026)
- **Grupos por unidade, recolhíveis.** Os grupos das áreas da pessoa ficam **abertos e no topo**; os demais,
  recolhidos (resolve a decisão em aberto "usuário com várias áreas": vê os grupos de todas as suas áreas).
- ~~Todos veem todas as telas da CCA~~ — **mudado em 07/12/2026 (F13), menu por perfil:**
  - **Acompanhamento** (todos): Linha de produção, Calendário, Pontos de atenção, **Demandas**, **Agenda** e
    **Painéis CCA** (os três vieram do grupo CCA). Em 09/12/2026 a tela "Painel" saiu do menu e "Painéis externos" virou
    **Painéis CCA** (seção 8). Na Agenda, cada um registra os seus afastamentos; o Chefe de
    Divisão, os da sua área; a Coordenação, todos (regra do servidor, `backend/agenda_nucleo.js`).
  - **CCA · Coordenação** (Plano, Prazos, Cadastros, Virada do ano): só quem coordena (Coordenação, substituto,
    Administrador). Servidores da CCA não abrem.
  - **Grupos das áreas** (DAPC, DILIC / SAD, DCCA): o da área da pessoa abre; os das outras áreas (e o da CCA, para quem
    não coordena) aparecem **recolhidos, com cadeado, e não abrem**. Quem digita o endereço de uma tela sem permissão cai no
    Início. Quem coordena abre tudo.
  - Esconder do menu organiza; não é sigilo (os dados das demandas vão a todos os aparelhos). O sigiloso fica no servidor.
  - O grupo Administração continua com as suas regras.
- Até ~6 itens por grupo; passando disso, as telas viram abas dentro de um item.
- **Ações não viram itens de menu** (ex.: "Sincronizar agora" fica dentro da tela Plano).
- O menu pode ser **recolhido** a uma faixa de ícones (um por grupo; tocar abre a lista do grupo).
  No **tablet em pé**, o menu vira uma gaveta aberta pelo botão ☰.
- **Busca** no topo: acha qualquer contratação por número, objeto ou processo e abre a ficha.
- Telas ainda não construídas aparecem como **"Em construção"**, com a descrição do que farão.

### Telas
| Grupo | Telas |
|---|---|
| — | **Início** ("minha mesa": pendências da área, meus prazos, avisos) |
| Acompanhamento (todos) | Linha de produção · Calendário de Contratações · Pontos de atenção · Demandas · Agenda · Painéis CCA |
| CCA · Coordenação (só quem coordena) | Plano (PNCP) · Prazos · Cadastros · Virada do ano |
| DAPC | Acompanhamento · CheckList · Itens do TR · Relatórios · Painel DAPC |
| DILIC / SAD | Licitações · Editais e avisos · Resultados |
| DCCA | Formalização · Vigências |
| Administração | Usuários (Coordenação também) · Funções temporárias · Auditoria · Ver como… · Modo administrador · Planilha e backups |
| Rodapé | Sincronização · Manuais (F26, 28/12/2026: só para quem tem manual) · Ajustes · nome e Sair |

#### Equipe de planejamento da demanda — construída em 03/12/2026 (F10)
- Bloco **Equipe de planejamento** no painel da demanda (Demandas) e no painel da Linha de produção (e Acompanhamento da DAPC).
- Papéis: **Administrativo** (a DAPC fornece; continua na ficha: `integrante_titular` e `integrante_suplente`), **Demandante**,
  **Técnico** e **Requisitante** (outras unidades; raramente a DAPC é Demandante), cada um com **vários titulares e suplentes**.
- As pessoas vêm da lista **pessoas** (todas as ativas da tela Usuários). **Coordenação e DAPC** incluem e tiram; todos veem.
  Tirar não apaga: o registro fica como "retirado". Mudar o vocativo de alguém atualiza as equipes.
- **10/12/2026 (pedido do usuário):** **Administrativo também na equipe**, para pessoas de **fora da CCA** (ex.: demandas
  de engenharia, em que ninguém da equipe é da CCA), com titulares e suplentes. A linha "Administrativo" mostra o
  integrante da ficha e os incluídos na equipe; o integrante da ficha continua igual (Início, Agenda, PCA). Na lista de
  pessoas aparece o **nome completo entre parênteses** ao lado do vocativo ("Ana (Ana Maria de Souza)"), por causa dos
  homônimos; grava-se o vocativo. Lista `pessoas_nomes` (`opcoesPessoasNomes`, `backend/acesso_nucleo.js`) — o nome
  completo chega ao aparelho de todos os usuários (aprovado pelo usuário).
- Aba **Equipes** (só o servidor grava; ação "linha", operações `equipe_incluir` e `equipe_retirar`, em
  `backend/linha_nucleo.js`). Tela: `app/src/ui/paineis/BlocoEquipe.tsx`. Testes: `app/src/sync/equipe.test.ts`.
- **16/12/2026 (F21, pedido do usuário): ficha da demanda reorganizada.** Ordem: cabeçalho; Prioridade e Status; Processo de
  origem e Processo de contratação; **Link do SEI**; bloco recolhível **Integrantes de Planejamento** (DAPC titular e DAPC
  suplente — antes "Integrante titular/suplente" — e, sob o subtítulo **Unidade Demandante**, Demandante, Técnico, Requisitante e
  Administrativo de fora da CCA); **Modalidade e unidade**; DFD e valores. O quadro "Equipe de planejamento" separado deixou de
  existir. O botão **Salvar equipe** (antes "Incluir na equipe") grava tudo do bloco: a ficha, se mudou, e a pessoa escolhida.
  No painel da Linha de produção, o mesmo bloco mostra DAPC titular e suplente só para leitura.
- **16/12/2026 (F21): salvar o link do SEI já confere o SEI**, e o botão "Conferir no SEI" fica também na ficha. A ficha é
  gravada antes (o número do processo precisa estar no servidor). Com o número do processo na ficha, o processo já foi aberto:
  a leitura do SEI coloca na Linha de produção também a demanda no **Status 0** (`registrarPeloSei`, `backend/linha_nucleo.js`).
- **16/12/2026: o campo Pessoa da Unidade Demandante tem busca** (`CampoBusca`, `app/src/ui/componentes/CampoBusca.tsx`): filtra
  enquanto se digita, sem diferença de acentos e maiúsculas, no apelido e no nome completo; só aceita nome da lista "pessoas".
  Enter escolhe o nome destacado e não envia a ficha.

#### Agenda da equipe (F11) — decidida, construída e aprovada pelo usuário em 03/12/2026
- Tela **Agenda** no grupo **CCA · Coordenação**: férias, recessos, ausências e aniversários da **equipe** (pessoas ativas com
  pelo menos uma área da CCA: CCA, DAPC, DILIC, SAD, DCCA). Exceção à regra "todos veem tudo":
  | Quem | Vê | Registra e edita |
  |---|---|---|
  | Coordenação, coordenador substituto e Administrador | Toda a equipe | Os registros de todos |
  | Chefe de Divisão | As pessoas da(s) sua(s) área(s) | Os registros dessas pessoas |
  | Servidor | Não abre a Agenda; cartão **Minhas férias e ausências** no Início | Só os próprios |
- **Tipos**: Férias, Recesso (individual, como as férias) e Ausência (com observação). Cada registro: pessoa, tipo, início, fim
  (até 1 ano) e observação. Excluir não apaga: o registro fica "excluído" (com Desfazer).
- **Topo da tela**: "Parabéns! Hoje tem aniversariante no setor!" (com os próximos aniversários da semana); resumo
  "N membros da equipe cadastrados, M em atividade"; lista de **ausentes hoje** com a data de volta. Depois, o **calendário**
  (Mês e Semana, ‹ Hoje ›), inspirado no app Agenda.
- **Aniversário** no cadastro da pessoa (tela Usuários; só o Administrador vê e altera): **só dia e mês**, sem o ano (mudado
  em 07/12/2026; antes era a data de nascimento completa). Datas antigas perdem o ano quando a pessoa é salva de novo; até lá,
  o ano não sai do servidor.
- **Início de quem coordena**: faixa no topo quando há aniversariante ou ausente hoje, com "Abrir a agenda".
- **Privacidade**: os registros ficam numa aba **só do servidor** (Ausencias) e não vão para os aparelhos pela sincronização;
  cada pessoa recebe só o que pode ver (precisa de internet, como a tela Usuários).

#### Calendário de Contratações — decidido e construído em 07/12/2026; aprovado pelo usuário em 11/12/2026
**Decidido pelo usuário:** o Calendário segue o **padrão do sistema antigo** (lista, não grade de dias), em três grupos:
**Demandas em andamento**, **Demandas previstas** e **Demandas concluídas**. Prazos, feriados e ausências **não entram**
(ficam nas telas Prazos e Agenda; a regra de quem vê as ausências não muda).
- **Em andamento**: Status 1, 2, 3 e 5 (as suspensas entram aqui, como antes). **Previstas**: Status 0, **na ordem de
  processamento** da tela Demandas; enquanto não recebem ordem (não classificadas), **não aparecem**. A "Data Estimada" por
  mês do sistema antigo saiu. **Concluídas**: Status 4. Ficam de fora as canceladas e as da virada do ano.
- **Colunas**: PGC · UD Centralizadora · Objeto · Categoria · **Etapa** (em andamento: a etapa atual da Linha de produção,
  ou "Suspensa"; previstas: "Prevista · nº N"; concluídas: "Concluída").
- Ordem: previstas pela ordem de processamento; **em andamento pela etapa** (a sequência da linha de produção, Suspensa por
  último; depois a UD — pedido do usuário em 09/12/2026); concluídas pela **UD** (como antes) e depois pelo número.
- **Ordenar pelo título da coluna** (pedido de 07/12/2026; equipe e visitante): tocar em PGC, UD Centralizadora, Objeto,
  Categoria ou Etapa ordena de A a Z (▲); de novo, de Z a A (▼); na terceira vez, volta à ordem de sempre. Vale para os três
  grupos juntos. PGC pelo número; Etapa pela sequência da linha de produção (Suspensa depois; nas previstas, a ordem de
  processamento); sem valor (ex.: sem UD) fica sempre por último. Os filtros continuam valendo. Regras: `proximaOrdem` e
  `ordenarCalendario` em `app/src/dominio/calendario.ts`.
- Filtros: busca (número ou objeto), UD e Categoria, com Limpar; contador "N demandas no calendário"; botão de ano.
  Cada grupo se recolhe tocando no título. **Tocar** numa demanda abre o painel dela (o da tela Demandas).
- **Visitante** (F14, construído em 07/12/2026): vê **esta mesma lista** (com filtros e botão de ano), sem nomes, prazos nem
  ausências; **tocar numa demanda não abre nada**. Os dados vêm do pedido público `publico_calendario` do servidor (sem login,
  roda com a conta da CCA: o visitante não autoriza nada — o problema do sistema antigo), que devolve **só** PGC, ano, objeto,
  categoria, situação no PNCP, prioridade, ordem, status, UD e a etapa (`backend/publico_nucleo.js`, `CAMPOS_PUBLICOS`);
  guardado pronto por 5 minutos. Nada da equipe fica no aparelho do visitante.
- Só leitura, sem backend novo. Arquivos: `app/src/dominio/calendario.ts` (`montarCalendario`, `grupoDe`, `passaNoFiltro`,
  `distintos`), `app/src/ui/telas/TelaCalendario.tsx` (`TelaCalendario`), `app/src/estilos/calendario.css`.
  Testes: `app/src/dominio/calendario.test.ts`.

- **Prévia da virada (decidida e construída em 09/12/2026).** Pela legislação, o calendário de um ano é elaborado e
  publicado no ano anterior, mas as demandas só passam para o ano seguinte na virada. Por isso, **enquanto a virada não for
  feita**, o calendário do ano seguinte já mostra cada demanda anotada **"Continua em…"** na tela Virada do ano, **no número
  novo e exatamente como ficará depois da virada** (decidido: sem marca de "prévia"): Status, UD, prioridade e etapa da
  demanda antiga; nas previstas, no fim do seu nível de prioridade (mesma regra da virada). O calendário do ano em uso não
  muda (as antigas seguem ativas nele). **Não entram** as "Manter ativo" (ficam só no ano delas) nem as "Não continua".
  **Vale também para o visitante** e o calendário avulso (decidido): o pedido público passa a levar só as anotações
  "Continua em…" ainda não viradas (código, destino, ano), sem quem anotou. Nada é gravado; depois da virada valem os dados
  reais, que são os mesmos. Regras: `comPreviaDaVirada` em `app/src/dominio/calendario.ts` (testes em `calendario.test.ts`);
  `backend/publico_nucleo.js` (`calendarioPublico`) e `backend/publico.js`.
  **Também na tela Demandas (09/12/2026, pedido do usuário):** no ano seguinte, antes da virada, as vindas do ano
  anterior já aparecem com a classificação dela (prioridade, ordem no fim do nível, Status), com o selo **"Vem da
  75/2026"**, e não contam como "sem classificação" — assim as que ficam sem classificação são só as novas do PCA. Elas
  são só leitura: tocar abre a demanda de origem, onde se muda até a virada. Reordenar as novas nunca grava dados da
  prévia (`origensDaPrevia` em `calendario.ts`; `TelaDemandas.tsx`).

#### Tela Cadastros — decidido e construído em 30/11/2026
- **Integrantes**: em 03/12/2026 (F10) passaram para a tela **Usuários** (cadastro das pessoas, SIAPE e CPF, "pode ser
  integrante", nomes das fichas sem usuário). O botão "Trazer SIAPE e CPF do PCA" saiu (a importação já foi feita).
  Cadastros ficou com Unidades e Modalidades; em 11/12/2026 ganhou "Documentos e marcos" e "Caminhos" (abaixo).
- **Unidades** e **Modalidades**: começam com a lista do PCA (uma vez; depois o PCA não as muda). Nada é apagado: o item fica
  **inativo**, sai das listas e continua nas fichas. **Renomear** atualiza as fichas, com aviso de quantas. Cada modalidade tem o(s)
  **caminho(s)** da Linha de produção; mudar o caminho não mexe nos processos que já têm um.
- **22/12/2026 (decidido pelo usuário): nomes das modalidades revistos** pela Lei 14.133/2021 (art. 28, 74, 75, 78, 79 e 86) e
  pela tabela de modalidades do PNCP. Registro de preços não é modalidade: entra como "– SRP" depois dela. Lista: Pregão Eletrônico;
  Pregão Eletrônico – SRP; Concorrência Eletrônica; Concorrência Eletrônica – SRP (nova); Dispensa Eletrônica – valor (art. 75, I e
  II); Dispensa – demais hipóteses (art. 75); Dispensa – Fundação de Apoio (art. 75, XV) (nova); Dispensa – SRP (nova);
  Inexigibilidade (art. 74); Credenciamento (art. 79) (nova, caminho Contratação direta com contrato); Adesão a Ata de Registro de
  Preços (órgão não participante); Participação em IRP (órgão participante). Não entram (por ora): Leilão, Inexigibilidade – SRP,
  Concurso, Diálogo competitivo, Pré-qualificação, Manifestação de interesse e as formas presenciais. Feito na tela Cadastros
  (as fichas acompanharam). **Cuidado ao renomear:** a sugestão de caminho (`caminhoSugerido`) e de tipo do CheckList
  (`tipoSugerido`) usam palavras do nome ("pregão", "SRP", "dispensa", "valor", "demais", "fundação", "credenciamento").
- Todos veem; só a Coordenação altera (o servidor confere). Fora: Categorias (vêm do PNCP), Entregas (são itens da Linha) e
  Modelos de documentos (com o CheckList, se for útil).
- Arquivos: `backend/cadastros_nucleo.js`, `backend/cadastros.js`, `backend/acesso_nucleo.js` (`usuariosParaCadastro`,
  `nomeDoUsuario`), `backend/linha_nucleo.js` (`caminhosCadastrados`), `app/src/dominio/cadastros.ts`, `app/src/dominio/linha.ts`
  (`caminhosCadastrados`, `caminhoInicial`), `app/src/ui/acoes/cadastros.ts`, `app/src/ui/telas/TelaCadastros.tsx`,
  `app/src/ui/paineis/PainelCadastros.tsx`. Testes: `app/src/dominio/cadastros.test.ts`.

#### Cadastros → "Documentos e marcos" e "Caminhos" — decidido e construído em 11/12/2026
**Por quê:** a Adesão a ata e a Adesão a IRP não tinham caminho. O processo 88/2026 (van com acessibilidade, "Adesão a Ata
Vigente") ficou no caminho Registro de preços: na Preparação, edital e "Minuta da ata" eram "não se aplica" e a única coisa
feita, a minuta do contrato, é **opcional** nesse caminho. Sem nenhum item obrigatório feito, a etapa não concluía, e foi
pulada pela Coordenação.

**Decisões do usuário (11/12/2026):**
- O **caminho é a peça central**: cada caminho tem as suas etapas e, em cada etapa, os seus itens; cada **modalidade aponta
  para um ou mais caminhos** (em Modalidades, como antes). Botão **Duplicar** para criar um caminho parecido.
- Nomes das abas: **"Documentos e marcos"** (há itens que não são documentos: "Sessão realizada", "Modalidade definida") e
  **"Caminhos"**.
- A mudança num caminho **vale na hora** para todos os processos dele, com estas proteções:
  - as marcações já feitas **nunca se apagam** (ficam guardadas pela chave do item);
  - etapa já concluída **não reabre** sozinha, e nenhuma etapa conclui sozinha por causa da mudança;
  - se a **etapa atual sair do caminho**, o processo vai para a **etapa seguinte** dele (registro "pulada", motivo "A etapa
    saiu do caminho"); o Status acompanha só nas demandas em andamento (1 a 4); suspensas e canceladas guardam a etapa nova;
  - item obrigatório novo na etapa atual: a etapa **espera** por ele. Antes de salvar, a tela avisa quantos processos mudam de etapa.
- Começa com os **5 caminhos de 5.2 idênticos** (um teste compara item por item, e as pistas do SEI, com as regras fixas de antes).

**Documentos e marcos** (cada item): nome; área responsável e "também podem marcar"; documentos do SEI que o reconhecem
(entre os que o SEI já reconhece, seção 7); quais valem (qualquer momento, antes ou depois do parecer); "preencher sozinho ao
conferir no SEI" (desligado = só sugere); ativo ou inativo, sem apagar. A **chave** nasce do nome e não muda mais.
- **Itens do sistema** (os 26 do padrão: portaria, ETP, TR final, parecer, homologação, nota, fecho, modalidade, valor, lista…):
  outras telas usam a chave (DAPC, Relatórios, CheckList, Prazos, Status, SEI). Mudam de nome e de etapa, **não se desativam**.
- Item novo não se desativa enquanto estiver em algum caminho ativo.
- Nomes que mudaram só no cadastro (na Linha continuam iguais): "Minuta do contrato (registro de preços)" e "Fecho: contrato,
  ata ou extrato" (cada caminho dá o nome do seu fecho).

**Caminhos** (cada um): nome, descrição, etapas (1 a 8) e, em cada etapa, os itens com o nível — **essencial** (não aceita
"não se aplica"), **obrigatório** (feito ou "não se aplica", com motivo) ou **opcional** (não faz falta). O fecho tem o nome
próprio em cada caminho. Caminho inativo sai das escolhas; os processos que já o seguem continuam nele. O "A definir" não se altera.

**Regras fixas** (o servidor confere): todo caminho passa pela **Abertura, Planejamento e Formalização**; o Planejamento tem
"Modalidade definida" (essencial); a Formalização tem o fecho (essencial) e não se pula; a Análise Jurídica, se houver, tem o
parecer ou atestado (essencial); cada etapa tem ao menos um item não opcional e só conclui com ao menos um item feito; um item
fica em uma etapa só. Só a Coordenação altera; todos veem. Sem o TR final, a tela avisa (os Relatórios da DAPC o contam).

**Como funciona:** os registros ficam na entidade `cadastros` (tipos `item_linha`, id "item:chave", e `caminho_linha`, id
"caminho:chave"; coluna nova `dados`). O servidor monta o catálogo a cada pedido (padrão + cadastrados) e as regras da Linha,
do SEI, da DAPC e do CheckList leem dele; a tela monta o mesmo catálogo sempre que os cadastros mudam.
- Arquivos: `backend/linha_nucleo.js` (`ITENS_PADRAO_LINHA`, `caminhosPadraoLinha`, `aplicarCatalogoLinha`, `caminhosAtivosLinha`,
  `salvarItemLinha`, `salvarCaminhoLinha`, `problemaDoCaminhoLinha`, `ajustarLinhasAoCaminho`), `backend/linha.js` (catálogo em
  `contextoLinha`), `backend/cadastros.js` e `backend/cadastros_nucleo.js` (operações `item_linha` e `caminho_linha`),
  `backend/pca.js`, `backend/nucleo.js` (coluna `dados`); `app/src/dominio/linha.ts` (`ITENS_PADRAO`, `caminhosPadrao`,
  `aplicarCatalogo`), `app/src/dominio/pistas.ts` (`regraDoItem`), `app/src/dados/ganchos.ts` (`useCatalogoLinha`),
  `app/src/ui/paineis/PainelCaminhos.tsx` (`PainelItemLinha`, `PainelCaminhoLinha`, `caminhosDoItem`),
  `app/src/ui/telas/TelaCadastros.tsx` (`AbaItens`, `AbaCaminhos`), `app/src/ui/acoes/cadastros.ts` (`salvarItemLinha`,
  `salvarCaminhoLinha`). Testes: `app/src/sync/caminhos.test.ts`.
- **Ajustes de 11/12/2026 (pedido do usuário):** ao trocar de aba em Cadastros, o painel lateral aberto **fecha**. No painel
  do caminho, as etapas ficam **recolhidas** ao abrir, cada uma só com o nome, a quantidade de itens e o interruptor; um toque
  no nome abre a etapa (ligar uma etapa já a abre).
- **Cadastrados no sistema real (11/12/2026):** itens "Aceite do órgão gerenciador" e "Aceite do fornecedor" (CCA, também
  DCCA); caminho **Adesão a ata** (Abertura → Planejamento, com o TR final → Preparação: minuta do contrato e os dois aceites,
  obrigatórios → Empenho → Formalização: "Contrato assinado"; sem Análise Jurídica, como no 88/2026). A modalidade "Adesão a
  Ata Vigente" aponta para ele. O 88/2026 (van) trocou de caminho e foi corrigido para a Preparação, aguardando a minuta.
  **Pendentes:** a Adesão a IRP (ainda em Registro de preços) e a outra ficha de "Adesão a Ata Vigente".

#### Tela Mapa dos caminhos — decidida e construída em 11/12/2026
Menu Acompanhamento, logo depois da Linha de produção; **só leitura, para todos** (não mexe nas telas existentes).
- Botões no topo escolhem o caminho (os ativos). Para o escolhido: as **etapas em sequência**, cada uma com a área e, embaixo,
  os documentos e marcos, **com o nível** — bolinha cheia = essencial, contorno = obrigatório, tracejada = opcional
  (essenciais primeiro). Etapa com mais de 5 itens mostra 4 e "+ N itens". Embaixo: "Não passa por: …" e as modalidades
  que apontam para o caminho.
- **Comparar todos**: uma linha por caminho e uma coluna por etapa, com o número de itens ou "–" quando não passa.
- Arquivos: `app/src/ui/telas/TelaMapaCaminhos.tsx` (`TelaMapaCaminhos`, `MapaDoCaminho`, `Comparacao`, `Legenda`),
  `app/src/ui/rotas.ts` (tela `caminhos`), `app/src/ui/App.tsx`, `app/src/estilos/linha.css`.

### Do sistema atual
- **Saem**: Avaliação GUT (substituída pela prioridade) e Reconciliar Planilha (a sincronização automática a torna
  desnecessária).
- **Nova Demanda**: por ora não existe (as demandas vêm do PNCP). Hipótese **não descartada**: pode surgir caso
  que exija cadastro manual.
- **Verificar Demandas** (buscava no PNCP demandas ainda não baixadas e permitia baixá-las) e **Importar do PNCP**:
  cobertos pela sincronização com o PNCP (automática diária + "Sincronizar agora" na tela Plano), que já traz
  todas as demandas novas.
- **Editar / Listar / Concluídas e Canceladas** → tela Demandas (seções + painel lateral).
- **Linha de produção**: mantida, com papel diferente da tela Demandas (colunas por etapa, para todos) — ver 5.7.

---

## 7. Integrações ⬜

### Teste das APIs de licitações (26/11/2026)
Objetivo: localizar as licitações da Unilab em andamento e as últimas concluídas. **Funcionou.**

| Fonte | Para quê | Observações |
|---|---|---|
| Compras.gov — dados abertos, `modulo-contratacoes/1_consultarContratacoes_PNCP_14133` (filtro UASG 158565 + modalidade + período) | Lista de compras | Rápida (< 1 s). Traz nº do processo SEI, valores estimado e homologado, `existeResultado`. Filtra por **UASG**; bateu com o PNCP para a UASG 158565. |
| PNCP — consulta, `/api/consulta/v1/contratacoes/publicacao` (CNPJ + modalidade + período ≤ 365 dias) | Lista de compras (fonte oficial) | Completa, mas **lenta (~45 s por consulta)** e bloqueia chamadas em paralelo (erro 429). Rodar em rotina agendada, nunca na hora do clique. |
| PNCP — `/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens` | **Situação de cada item**: Em andamento, Homologado, Fracassado, Deserto, Anulado/Revogado/Cancelado | Rápida (< 1 s). É o que define se a compra está em andamento ou concluída. |
| PNCP — `.../itens/{n}/resultados` | Fornecedor, valor homologado e **data do resultado** | Rápida. Uma chamada por item. |

Regras aprendidas:
- **A Unilab tem duas UASGs com o mesmo CNPJ** (12397930000100): **158565** (Redenção/CE — a da CCA) e
  **158634** (Campus dos Malês, São Francisco do Conde/BA). Consultas por CNPJ trazem as duas; filtrar
  pela UASG (`unidadeOrgao.codigoUnidade`).
  - ✅ **Decidido (26/11/2026): o sistema acompanha somente a UASG 158565 (Ceará).** O código da UASG fica
    em configuração, não no código.
- **"Sem resultado" não significa "em andamento"**: compras desertas ou fracassadas nunca recebem resultado.
  A situação tem que vir dos itens.
- Uma compra pode terminar com itens homologados **e** fracassados/desertos ao mesmo tempo.
- O PNCP traz o **número do processo SEI** — é a ponte natural com a ficha da contratação.
- Possível resíduo: Dispensa 66/2026 (SEI 23282.015983/2025-21) com 1 item ainda "Em andamento" desde maio.

### Teste das APIs de contratos (26/11/2026)

| Fonte | Para quê | Observações |
|---|---|---|
| PNCP — consulta, `/api/consulta/v1/contratos` (CNPJ + período de publicação) | Contratos e empenhos publicados | **Atualizado** (último: contrato 00030/2026, publicado em 11/11/2026). Lento (~48 s); janela grande dá erro 504 — usar janelas de poucos meses. Traz o processo SEI, vigência, valores, fornecedor e o **código da licitação de origem** (`numeroControlePncpCompra`) e da ata. Traz as duas UASGs: filtrar 158565. |
| PNCP — `/api/pncp/v1/orgaos/{cnpj}/contratos/{ano}/{seq}/termos` | **Termos aditivos e apostilamentos** (prorrogações, reajustes, nova vigência) | Rápida. Base para a DCCA. |
| Compras.gov — dados abertos, `modulo-contratos/1_consultarContratos` (órgão **26442** + UASG 158565 + período de início de vigência) | Contratos e empenhos (origem: Contratos.gov.br) | Rápida (~1 s), mas **defasada**: último registro em 02/09/2026 (faltam os contratos 26 a 30/2026). |
| Compras.gov — `modulo-contratos/1.2_consultarContratos_FimVigencia` (período de **fim** de vigência) | Contratos que vencem num período | Pronta para alertas de vencimento; inclui contratos antigos (2021, 2022). Mesma defasagem. |
| Contratos.gov.br — API própria (`contratos.comprasnet.gov.br/api`) | — | **Conexão recusada** daqui; não testado a fundo. |

Regras aprendidas:
- Os registros misturam **contratos** e **empenhos** (nota de empenho com força de contrato): separar pelo tipo.
  Contratação só com empenho **não tem formalização de contrato** — ver seção 5, "Regras já registradas".
- O contrato traz o código da licitação que o originou → **a linha licitação → contrato se liga sozinha**.
- Hipótese a verificar: contratos antigos (Lei 8.666, 2021–2022) podem não estar no PNCP. Nesse caso, o
  estoque de contratos vem do Compras.gov e as novidades, do PNCP.

### Candidatas
APIs do **PNCP** (contratações, resultados, atas, contratos), **Compras.gov.br** e
dados abertos, **Contratos.gov.br** (DCCA). Para o **SEI**, ver a seção abaixo.

### SEI — pesquisa pública (teste de 27/11/2026, módulo futuro)
Pedido antigo das unidades: integração com o SEI para não precisar abrir o processo, baixar o documento e
copiar a informação. O acesso público do SEI da Unilab voltou após o incidente de segurança do PHP (agora com
uma camada adicional de proteção).

**O que o teste mostrou** (processo 23282.007674/2026-69, Pregão Eletrônico):
- A pesquisa pública exige **captcha** só para **encontrar** o processo. O link da página do processo
  (`md_pesq_processo_exibir.php?…`) abre depois **sem captcha e sem sessão**, inclusive fora do navegador.
  O captcha da página do processo é só para "Gerar PDF" do processo inteiro.
- A página traz: tipo do processo, data de geração, **lista de protocolos** (número, tipo do documento, data,
  unidade — 99 no exemplo) e **lista de andamentos** (data e hora, unidade, descrição — 181 no exemplo).
- Documentos: os feitos no SEI abrem como **texto** (ex.: despacho); os externos baixam como **PDF**
  (ex.: Parecer AGU).
- **Protocolo vazio** não é falta de acesso (esclarecido pelo usuário): a unidade cria o protocolo e anexa o
  arquivo depois (ex.: "Publicação PNCP" aguardando a publicação para anexar o PDF). O sistema pode registrar
  "documento ainda vazio" e avisar quando o arquivo for anexado.
- **Documentos restritos** não aparecem nem podem ser baixados na pesquisa pública. Por orientação, a pesquisa
  pública não deve conter dados sensíveis (LGPD).

**O que dá para fazer sem IA** (só com as listas, que são estruturadas):
- **Onde o processo está agora** (unidades com o processo aberto e desde quando) e **há quanto tempo parado**
  → Pontos de atenção e prazos da Portaria 811.
- **Marcos automáticos pelo tipo de documento** (DFD, ETP, mapa de riscos, pesquisa de preços, TR, parecer
  da AGU, minuta de edital, publicação no DOU/PNCP, minuta de contrato…) → **sugestão de status** da ficha e
  base da tela **Linha de produção**. Ex.: no processo de teste, as publicações de 18/11/2026 indicam edital
  publicado (seleção do fornecedor).
- **Novidades**: documentos e andamentos novos desde a última consulta (Início e ficha).
- Uma **IA** (opcional, depois) serviria para resumir despachos e extrair informações dos documentos.

**Desenho proposto:**
1. Campo **"Link do SEI (pesquisa pública)"** na ficha: alguém passa o captcha uma vez e cola o link. O sistema
   confere se o número do processo da página bate com o "Processo de contratação" da ficha.
2. **Consulta automática diária** (servidor), só das demandas em andamento; guarda as listas de protocolos e
   andamentos; o conteúdo dos documentos é aberto só quando necessário.
3. Na ficha: "onde está agora", linha do tempo e marcos; no Início: novidades; em Pontos de atenção: parados.

**Construído em 28/11/2026 (passo 1, modo de teste):**
- Na tela **Demandas**, painel da demanda: bloco **"Link do SEI (pesquisa pública)"**, logo abaixo dos campos da
  ficha. Botões **Salvar link**, **Testar link** e **Abrir no SEI**.
- **Enxugado em 02/12/2026 (pedido do usuário):** saíram o texto de ajuda ("Na pesquisa pública do SEI…") e o botão
  **Testar link**, com a linha do resultado do teste. Ficam **Salvar link** (quando o link muda) e **Abrir no SEI**:
  se abriu, o link funciona. O teste pelo servidor (abaixo) continua no backend, sem botão no app.
- **Quem cola e testa:** por enquanto **todas as unidades** (qualquer pessoa com área, além de Coordenação e
  Administrador) — decidido pelo usuário em 28/11/2026.
- **Onde fica:** aba própria **"SEI"** na planilha "Sistema CCA - dados" (uma linha por contratação; nunca no
  espelho do PNCP e fora da aba Fichas, porque a "Cópia do PCA" reescreve as fichas e apagaria os links).
- **Só aceita** endereços `https://sei.unilab.edu.br/sei/modulos/pesquisa/md_pesq_processo_exibir.php?…`
  (conferido na tela e de novo no servidor; outro endereço é recusado).
- **Testar link:** o servidor do Google abre o link **gravado na planilha** (nunca um endereço enviado pelo
  aparelho), confere se a página tem "Lista de Andamentos", lê o número do processo no cabeçalho
  (`tblCabecalho`) e compara com o "Processo de contratação" da ficha. Resultado: **Abriu**, **Não abriu** ou
  **Abriu, mas o número do processo é diferente**.
- **Guarda só:** data do teste, resultado, número lido no cabeçalho e um aviso curto escrito pelo sistema.
  **Não guarda** o texto dos andamentos nem dos protocolos (podem trazer nome e e-mail de fornecedor — LGPD).
  O aparelho não consegue gravar um resultado de teste: só o servidor grava. Trocar o link apaga o teste anterior.
- Arquivos: `backend/sei_nucleo.js` (regras, com testes em `app/src/sync/sei.test.ts`), `backend/sei.js`
  (teste no servidor), `app/src/dominio/sei.ts`, `app/src/ui/acoes/sei.ts`, `app/src/ui/paineis/BlocoSei.tsx`.
- Fora deste passo: consulta automática diária (depende da TI).

**Construído em 28/11/2026 (passo 2, modo de teste) — "Conferir no SEI" na Linha de produção:**
- No painel do processo, o botão **Conferir no SEI** faz o servidor ler a **lista de documentos** do link gravado na ficha.
  Quem usa: quem cola e testa o link. Se o número do processo não bater com o da ficha, nada é guardado.
- Mostra a **etapa sugerida** e, em cada item da lista do obrigatório, os documentos que parecem ser ele (até 3, o mais
  recente primeiro) com **número, data, unidade e link** para conferência. **"É este"** marca o item com o
  número e a **Data de Inclusão no SEI** do documento (a data do artefato; pedido do usuário em 28/11/2026); quem registrou e
  quando ficam à parte. Marcado à mão, sem documento, vale o dia da marcação.
- **Data de abertura do processo** (28/11/2026): lida do cabeçalho ("Data de Geração") e mostrada no painel; é a data sugerida ao
  registrar a Abertura. Não muda etapas já registradas.
- A leitura não muda etapa ou Status. Desde 29/11/2026 preenche os itens sem dúvida, e desde 02/12/2026 a etapa com tudo atendido conclui sozinha (ver 5.4). Na entrada na linha, sugere também o caminho (tipo do processo).
- Regras (5.6): antes/depois do primeiro parecer ou atestado separa a 1ª versão dos Ajustes finais; a etapa sugerida é a
  mais adiantada com documento, ou a seguinte se todos os itens dela com pista têm documento; **nunca sugere a conclusão**. Portaria, Aprovação
  Motivada, TR final, publicação, sessão, homologação e contrato/ata/extrato trazem o aviso "Confira antes". Não são
  pistas: "Mapa" sem complemento (o de riscos chama-se **Mapa de Riscos** ou **Matriz de Gerenciamento de Riscos**, 28/11/2026), solicitação de dotação, Decisão da Autoridade, Despacho (AGU), parecer referencial.
- **Guarda só** (aba **SEI_Leituras**, uma linha por demanda, só o servidor grava): data, quem leu, tipo do processo,
  quantidade de documentos e, dos reconhecidos, a pista, o número, as datas (do documento e de inclusão), a unidade e o link. **Nunca** o texto da página nem os
  andamentos (LGPD). De cada documento, só o **nome seguro** do tipo (categoria + palavras do vocabulário e números; 03/12/2026). Documentos sem link (restritos) são lidos e
  contados, mas nunca preenchidos sozinhos (02/12/2026). Trocar o link invalida a leitura.
- As regras foram calibradas com a lista real de **um** processo (007674/2026-69, 99 documentos) e as anotações de 5.6;
  falta conferir com dispensas, inexigibilidades e atas.
- Arquivos: `backend/sei_nucleo.js` (`lerDocumentosSei`, `pistaDoDocumentoSei`, `leituraSei`), `backend/sei.js` (`conferirSei`,
  `abrirLinkSei`), `backend/linha_nucleo.js` (`documentoLido`), `app/src/dominio/pistas.ts`, `app/src/ui/acoes/sei.ts` (`conferirSei`),
  `app/src/ui/paineis/BlocoConferirSei.tsx`. Testes: `app/src/sync/pistas.test.ts`.

**A verificar antes de construir:**
- Se o link **expira** (abrir o mesmo link nos próximos dias). Se expirar, o sistema avisa "renove o link".
  Acompanhamento: 27/11 e 28/11/2026 o link do processo 23282.007674/2026-69 continuou abrindo.
- Se o SEI aceita acessos vindos do **servidor do Google** (Apps Script) com a nova camada de segurança.
  _Resultado (28/11/2026): **aceita.** O "Testar link" no app publicado, com o processo 23282.007674/2026-69,
  deu "Abriu" — o servidor do Google conseguiu abrir a página da pesquisa pública (teste feito pelo usuário)._
- **Links dos documentos** (teste de 28/11/2026, processo 23282.007674/2026-69, do computador, sem sessão e sem captcha):
  a lista traz, de cada documento, número, **tipo**, data, unidade e **link próprio** (99 de 99); dois acessos seguidos
  deram os **mesmos** links, e os 5 abertos como amostra funcionaram (texto ou PDF). A página traz também o **tipo do
  processo** ("Licitação: Pregão Eletrônico"), que pode sugerir o caminho. Pedido da equipe: o sistema **sugerir a etapa**,
  **citar o documento** e dar o **link para conferência** — viável, sempre como sugestão (5.6). Falta verificar se os links
  dos documentos continuam iguais nos próximos dias (28/11, 18h12 e 18h51: iguais). Quem abre o documento é a própria pessoa.
- **Combinar com a TI**: consulta automática leve (1 vez por dia por processo). Perguntar se os **webservices
  oficiais do SEI** podem ser liberados para o sistema — seria o caminho mais estável.
- Mudanças no layout da página (atualização do SEI) exigem ajuste na leitura; o sistema deve perceber e avisar.

---

## 8. Painéis externos e dispositivos 🟡

- **Equipe da CCA**: **computador** (dispositivo principal, ~90% dos casos) e **tablet**. Nunca celular.
- **Visitantes e gestão superior**: computador; **versão simplificada para celular** a ser pensada depois
  (números principais em cartões, calendário em lista).
- Painéis públicos como **páginas estáticas** geradas automaticamente, sem dados sensíveis.

### Tela Painéis CCA — decidida, construída e aprovada pelo usuário em 09/12/2026
**Decidido pelo usuário (09/12/2026):**
- A tela **Painel** sai; fica só **Painéis CCA** (antes "Painéis externos"), no grupo Acompanhamento, para a equipe e para o
  visitante. É **derivada diretamente do Dashboard do sistema antigo** (`pagina_dashboard.html` do Sistema PCA).
- **Não entram**: prioridade e ordem de processamento (ficam no Calendário de Contratações), prazos da Portaria 811 e pontos de
  atenção.
- **Situações com os nomes do sistema novo** (Status): Sem processo · Em planejamento · Preparação · Seleção de fornecedor ·
  Suspensas · Concluídas · Canceladas. As da virada do ano (Status 7 e 8) ficam de fora.
- **Visitante**: vê a mesma tela, **menos o valor pesquisado** (o orçamento pode ser sigiloso até o fim da disputa — Lei 14.133,
  art. 24): vê o estimado (público no PNCP) e o homologado. A equipe vê os três.
- **Botões do topo**: os 4 do sistema antigo, com os mesmos endereços (Plano de Contratações Anual, Painel de Contratações
  Vigentes, Página de Licitações - Unilab, SEI Unilab Pesquisa Pública), mais **Calendário de Contratações**. Ficam fixos no
  sistema (`LINKS_PAINEIS`); para trocar um endereço, pedir ao Claude.
- **Calendário de Contratações avulso**: `https://cca-unilab.github.io/#/calendario-de-contratacoes` abre (em aba nova) só o
  calendário, **sem menu lateral e sem login**. É o link para a página da Unilab. Não liga o modo visitante: quem é da equipe
  continua normal nas outras abas.

**Conteúdo, de cima para baixo** (como no antigo): botão de ano e links · **Executado (%)** = concluídas ÷ (total − canceladas)
· total e as 7 situações · valor estimado (sem canceladas), valor homologado, estimado → homologado (economia ou diferença, só
nas demandas com os dois valores) e **sem processo com previsão vencida** · rosca **Situação das demandas** · **Demandas por
categoria** · **Demandas por unidade** (as 10 maiores; as demais em "Outras", todas na tabela) · **Valores** (estimado →
pesquisado → homologado; visitante: só estimado → homologado) · **Previsão de início por mês** (em andamento × sem processo) ·
**Valor estimado por situação** · **Demandas por modalidade** (sem canceladas; conta as sem modalidade) · tabela **Variação
por demanda** (pelo menos dois valores; ordena pelo título da coluna). Cada gráfico tem **Ver tabela**. Só leitura.

- **Movimento e tabela** (pedido de 09/12/2026, depois da 1ª versão): como no antigo, cada cartão aparece subindo ao entrar
  na tela, as barras crescem do zero, a rosca se desenha e os números contam até o valor (trocar o ano refaz; quem pediu ao
  sistema "menos movimento" vê tudo parado). Passar o mouse sobre barras, colunas e fatias mostra uma **dica** com os números.
  Na **Variação por demanda**, a linha sob o mouse fica **sombreada** e há uma linha de **Totais** no fim: soma do estimado,
  do pesquisado (só equipe) e do homologado, e os percentuais de cada comparação — calculados só nas demandas que têm os dois
  valores (a dica mostra quantas e os valores).
- Cores: rampa de vinho (Sem processo → Seleção, do mais claro ao mais forte), âmbar (Suspensas), verde (Concluídas) e cinza
  (Canceladas), conferidas no claro e no escuro com o validador de paletas (vizinhas distinguíveis por daltônicos).
- Os valores homologados podem passar do estimado do PNCP (ex.: contratos de vários anos); o painel mostra o que está nas fichas.
- **Arquivos**: regras em `app/src/dominio/paineis.ts` (`demandasDoPainel`, `resumir`, `monitorar`, `resumoPar`, `contarPor`,
  `maioresEOutras`, `previsaoPorMes`, `valorPorFase`, `demandasComValores`, `ordenarVariacao`), testes em
  `app/src/dominio/paineis.test.ts`; tela em `app/src/ui/telas/TelaPaineis.tsx` (`TelaPaineis`, `PaineisCca`, `LINKS_PAINEIS`);
  estilos em `app/src/estilos/paineis.css`; visitante e calendário avulso em `app/src/ui/visitante/EstruturaVisitante.tsx`
  (`PaineisVisitante`, `CalendarioAvulso`) e `app/src/ui/visitante/visitante.ts` (`useCalendarioAvulso`).
- **Servidor** (@51): pedido público **`publico_paineis`** — `paineisPublico` e `CAMPOS_PAINEIS` em `backend/publico_nucleo.js`
  (contratação: PGC, ano, objeto, categoria, situação no PNCP, valor estimado, previsão de início; ficha: prioridade, status,
  UD, modalidade, valor homologado); `PEDIDOS_PUBLICOS` em `backend/publico.js` (guardado pronto por 5 minutos). Teste em
  `app/src/sync/publico.test.ts` (nunca o valor pesquisado, nomes, processos nem DFD).

---

## 9. Migração do sistema atual ⬜

- **Até a migração** (decidido em 30/11/2026): o sistema PCA segue em uso normal pela equipe; **só o administrador usa o sistema
  novo**, até ele ficar pronto. A diferença entre os dois é aceita.
- **Atualizar pelo PCA** (construído em 30/11/2026; **RETIRADO em 22/12/2026**, a pedido do usuário: o sistema antigo foi
  desativado em 10/12/2026 e a planilha dele parou de mudar). Saíram o botão de **Demandas**, o painel e a ação "pca" do
  servidor (`backend/pca.js`, `backend/pca_nucleo.js`, `backend/dapc_nucleo.js`, `app/src/ui/acoes/pca.ts`,
  `app/src/ui/paineis/PainelPca.tsx`, `app/src/sync/pca.test.ts`). A planilha antiga e a aba **PCA_Mantidos** continuam
  guardadas, e a leitura da planilha antiga segue em uso pela sincronização das 6h, Cadastros e Relatórios da DAPC. Como era:
  - Botão em **Demandas**, só a **Coordenação**, dentro e fora do modo de teste, até a migração. A planilha do PCA **só era lida**.
  - **Preenche o que está vazio**: campos da ficha (modalidade, titular, suplente, UD, processos e valores) e as entregas,
    observações e sínteses da DAPC. O que está vazio no PCA não apaga nada.
  - **O que está diferente não muda sozinho**: aparece em "No PCA × Aqui", e a pessoa escolhe, uma a uma, **Usar o do PCA** ou
    **Manter o daqui** (some da lista até o valor mudar no PCA). Se o PCA mudou depois de mostrado, o servidor recusa.
  - **A etapa nunca muda.** Com etapa registrada, o Status só vem do PCA se for 0, 5, 6 ou o da própria etapa. Prioridade e ordem
    não são comparadas. Titular e suplente nunca ficam iguais.
  - Arquivos: `backend/pca_nucleo.js` (`compararComPca`, `aceitarDoPca`, `manterDaqui`), `backend/pca.js` (`atenderPca`),
    `app/src/ui/acoes/pca.ts`, `app/src/ui/paineis/PainelPca.tsx`. Aba nova **PCA_Mantidos**. Testes: `app/src/sync/pca.test.ts`.
- **Recomeçar dados de trabalho** (30/11/2026; **RETIRADO em 22/12/2026**, a pedido do usuário: o sistema já é o oficial e
  não haverá recomeço final). Saíram o cartão de Ajustes, a ação "recomecar" do servidor e a "geração de trabalho" que limpava
  os aparelhos (`backend/recomecar.js`, `backend/recomecar_nucleo.js`, `ENTIDADES_TRABALHO` em `app/src/dominio/tipos.ts`).
  As menções a ele nas outras seções ficam como registro histórico. Como era: em Ajustes, só no modo de teste, só o **Administrador** com o modo administrador
  ligado, digitando RECOMEÇAR. Apaga fichas (com prioridade e ordem), Linha de produção, histórico, observações, prazos, ações,
  dados da DAPC e "Manter o daqui", na planilha e nos aparelhos, e refaz as fichas com a cópia do PCA (lida antes de apagar).
  **Mantém** usuários, cadastros, feriados, links e leituras do SEI, o plano do PNCP e a auditoria (que registra o recomeço).
  Substitui o botão "Copiar dados do PCA". Arquivos: `backend/recomecar_nucleo.js` (`problemaParaRecomecar`), `backend/recomecar.js`
  (`recomecarDados`, `geracaoTrabalho`), `app/src/sync/motor.ts` (`recomecarDados`, `conferirGeracaoTrabalho`),
  `app/src/dados/repositorio.ts` (`esquecerFila`), `app/src/ui/telas/TelaAjustes.tsx` (`CartaoRecomecar`).
- **Preparação para a CCA e a DAPC começarem a usar** (combinado em 07/12/2026): fazer os itens indispensáveis; o usuário testa
  alguns dias já fora do modo de teste; depois o sistema é recomeçado mais uma vez, mantendo só o que for combinado. Ordem:
  (1) cópia de segurança automática; (2) revisão de segurança; (3) roteiro para um colega da CCA e um da DAPC testarem;
  (4) saída do modo de teste (antes, combinar o recomeço final); (5) decidir sobre o e-mail semanal das segundas-feiras.
- **Cópia de segurança automática** (construída em 07/12/2026, mesmo padrão do sistema PCA antigo):
  - **Uma cópia completa por dia, de segunda a sexta, ao meio-dia**, na subpasta **"Backups"** criada ao lado da planilha
    (a planilha fica numa pasta do Meu Drive da conta Unilab; o usuário decidiu **não** movê-la agora — se mudar de pasta, mova
    a "Backups" junto). Nome "Sistema CCA - dados (bkp-auto DD/MM/AAAA)"; se a do dia já existe, não cria outra. Ficam **só as
    últimas 30 automáticas**; as mais antigas vão para a lixeira do Drive (recuperáveis por ~30 dias). As outras nunca são apagadas.
  - **Permissão nova**: Drive completo (`auth/drive`), escolhida pelo usuário — o script roda só na conta Unilab e só mexe na
    planilha e na pasta Backups. (`drive.file` foi descartada: no Apps Script não funciona com o DriveApp.)
  - **Tela Administração → Planilha e backups**: Administrador (e o delegado) veem a situação (ligada ou não, última cópia),
    abrem a planilha e a pasta, a lista de cópias, e usam **"Fazer cópia agora"** (nome "(bkp DD/MM/AAAA HHhMM)", fica na
    auditoria, nunca é apagada sozinha). Um clique = uma ida ao servidor, que devolve a lista atualizada.
  - **Restaurar** (decidido pelo usuário): **só o Administrador**, com o **modo administrador ligado** e digitando **RESTAURAR**.
    Antes, guarda o estado atual numa cópia "(antes de restaurar …)" — para desfazer, restaura-se essa. Volta todas as abas,
    **menos** Usuarios, Sessoes, Auditoria e LOG_SYNC (senhas e o registro de quem fez o quê não voltam no tempo); abas criadas
    depois da cópia ficam vazias. Só aceita arquivos da pasta Backups. Fica na auditoria. Todos os aparelhos apagam a cópia
    deles e baixam tudo de novo (geração dos dados); o que alguém deixou sem enviar se perde.
  - Arquivos: `backend/backup_nucleo.js` (regras: nomes, `automaticasExcedentes`, `podeVerBackups`, `problemaParaRestaurar`,
    `abasParaRestaurar`), `backend/backup.js` (`instalarGatilhoBackupAutomatico`, `executarBackupAutomatico`,
    `gatilhoBackupAutomatico`, `removerGatilhoBackupAutomatico`, `garantirGatilhoBackup`, `atenderBackups`, `restaurarCopia`,
    `geracaoDados`), `app/src/ui/acoes/backups.ts`, `app/src/ui/telas/TelaPlanilha.tsx`, `app/src/sync/motor.ts`
    (`conferirGeracaoDados`). Testes: `app/src/sync/backup.test.ts` e `motor.test.ts`.
  - **Para ligar** (uma vez, conta Unilab): no editor do Apps Script, executar `instalarGatilhoBackupAutomatico` e autorizar o
    Drive. Ele liga o gatilho e já faz a cópia do dia. **Feito e conferido pelo usuário em 07/12/2026** (pasta e cópia apareceram).
- **Revisão de segurança antes da saída do modo de teste** (07/12/2026): feita por três revisores independentes; **nada grave**.
  Detalhes em `SEGURANCA.md` ("Segunda revisão"). O usuário **deixou as correções para depois** (achados A–E: modalidade desfeita
  por outra área, data e valores na sincronização, Conferir no SEI sem nº do processo, pasta Backups compartilhada, reforços
  pequenos) e **aceitou** o risco do SEI lento travar a fila. Conferido por ele: a pasta da planilha e a pasta Backups estão só com a
  conta Unilab; a planilha do PCA não está compartilhada por link.
- **Saída do modo de teste**: depois da tela Cadastros. Ficam bloqueados "Apagar dados importados" e "Recomeçar dados de
  trabalho", e a busca diária no PNCP é religada. Antes: cópia de segurança da planilha e nova revisão de segurança.
  **Feita em 07/12/2026** (o usuário pulou o roteiro de teste com colegas): `MODO_TESTE_PNCP = false` e `BUSCA_DIARIA_ATIVA = true`
  em `backend/pncp.js`. Os dois cartões somem de Ajustes e o servidor recusa as duas ações. A busca no PNCP roda todo dia às 6h;
  o gatilho do meio-dia (`gatilhoBackupAutomatico`, `backend/backup.js`) recria o das 6h se ele tiver sumido.
  - **Sem recomeço final** (decidido em 10/12/2026): o teste com um colega deu certo e os dados estão sendo atualizados
    corretamente; o sistema segue com os dados atuais e o próximo passo é a **liberação para uso**. O roteiro abaixo fica só
    como registro, caso um dia seja preciso.
  - ~~**Recomeço final**~~ (depois dos dias de teste, decidido em 07/12/2026): no dia combinado, o usuário chama o Claude, que
    religa o modo de teste; o usuário faz "Fazer cópia agora" e "Recomeçar dados de trabalho"; o Claude desliga o modo de teste
    de novo. Nos dias de uso o botão nunca aparece. **Segue a regra atual**: apaga fichas (refeitas do PCA), Linha de produção,
    histórico, observações, prazos, ações, DAPC, CheckLists e equipes; mantém usuários, cadastros, feriados, links e leituras do
    SEI, plano do PNCP, agenda e auditoria. Desde 07/12/2026 apaga também as anotações e viradas da Virada do ano (aba Viradas).
  - **E-mail semanal das segundas-feiras** (o do sistema antigo, `email_resumo_integrantes.js`): decidido em 07/12/2026 que,
    **por enquanto, o sistema novo não terá**. Pode voltar a ser discutido depois (exigiria a permissão do Gmail).

---

## 10. Decisões em aberto

1. **Usuário com várias áreas**: telas juntas ou troca manual de visão.
2. **Critério do que o visitante vê** (painéis — detalhar). Calendário: decidido em 07/12/2026, a mesma lista da tela Calendário (seção 6). Visitante construído em 07/12/2026 (F14): só Calendário de Contratações e Painéis CCA (decidido em 09/12/2026, seção 8: a mesma tela da equipe, sem o valor pesquisado).
3. ~~**Conteúdo dos painéis da gestão superior**~~ — decidido em 10/12/2026: **não haverá painéis próprios**. A gestão superior
   usa a visão de visitante ou pede login (seção 3.5).
4. **Chat com as unidades** (possibilidade remota).
5. **Teste de viabilidade** do backend na conta da Unilab (na primeira interface mínima).
6. ~~**Contratações só com empenho**~~ — decidido em 28/11/2026: terminam na publicação (seção 5.2).
7. ~~**"Aprovação Motivada da Autoridade Competente"**~~ — resolvido em 28/11/2026: não marca etapa sozinha (seção 5.6).
8. **Casos de dispensa da análise jurídica** e **participação em IRP de outros órgãos** (seção 5.10).
9. **Itens fracassados, novo certame e troca de modalidade no mesmo processo** (seção 5.10) — com a DILIC.
