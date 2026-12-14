# Sistema CCA — Revisão de segurança

**Data:** 27/11/2026 · **Escopo:** login, sessões, usuários e permissões (Etapas 2A e 2B), gravação na planilha,
app publicado (GitHub Pages). **Situação:** sistema em modo de teste, ainda não liberado para a equipe.

## Como o acesso funciona (resumo)
- Cada pessoa entra com usuário e senha. A planilha guarda só o **hash com sal** da senha (SHA-256 repetido 2.000
  vezes) e o **hash** do código de sessão — quem lê a planilha não descobre senhas nem consegue se passar por ninguém.
- **O servidor decide** quem pode gravar o quê (a tela só esconde botões). Quem edita só alguns campos tem o resto
  ignorado; quem não pode editar tem a alteração recusada.
- Sessão: termina no fim do dia, após 2 horas sem uso (sincronização automática não conta) ou ao Sair.
  Sair apaga os dados do aparelho.
- Bloqueios: 5 erros de senha → conta bloqueada 15 min; 3 erros na senha de administrador → modo administrador
  bloqueado 1 hora. Senha provisória `NOVA-######`: 48 horas, uso único.
- Administrador: no dia a dia age como Coordenação; a gestão de usuários exige o **modo administrador**
  (senha separada, 15 min, só na sessão em que foi ligado). Tudo fica na auditoria (sem senhas).

## O que a revisão encontrou e corrigiu
| # | Problema | Gravidade | Correção |
|---|---|---|---|
| 1 | **Fórmula injetada na planilha.** Um texto começando com `=`, `+`, `-` ou `@` seria lido pela planilha como fórmula. Sem login: bastava digitar uma fórmula no campo "usuário" (o login recusado é registrado na auditoria). Uma fórmula como `IMPORTDATA` poderia mandar dados da planilha para fora quando ela fosse aberta. | **Alta** | Toda célula gravada passa a ser texto puro (apóstrofo na frente quando necessário) e é lida de volta igual. Vale para todas as abas. Função `testarProtecaoFormulas()` para conferir na planilha real. |
| 2 | **Tentativas ilimitadas dentro de uma sessão.** "Trocar senha" e "senha de administrador" conferiam a senha sem contar erros: quem pegasse uma sessão aberta poderia tentar senhas à vontade, contornando os bloqueios. | Média | Os erros contam nos mesmos limites do login (5 → conta bloqueada e sessão encerrada) e do modo administrador (3 → bloqueado 1 hora). |
| 3 | **Recuperação de último recurso incompleta.** `acessoDoAdministrador()` refazia só a senha do dia a dia; se o administrador esquecesse também a de administrador, não conseguiria mais ligar o modo. | Média | A recuperação também apaga a senha de administrador (criada de novo na tela) e os bloqueios. |
| 4 | A senha do dia a dia podia, numa troca posterior, ficar **igual à de administrador** (anulando a separação). | Baixa | A troca recusa senha igual à de administrador. |
| 5 | Sem limite de tamanho no lote de sincronização e no nome do usuário. | Baixa | Máximo de 200 operações por chamada; nome com até 80 caracteres. |
| 6 | Página sem política de segurança (CSP). | Baixa (proteção extra) | O site publicado só executa os próprios scripts e só se conecta ao backend do Google. Se um script malicioso fosse injetado, o navegador não o executaria. |
| 7 | Código antigo com `var` (modelo inicial). | Qualidade | Todo o backend passou para `const`/`let` (ESLint), conferido com simulação do carregamento do Apps Script e os 102 testes. |

Dependências: nenhuma vulnerabilidade nas que vão para o site; avisos só em ferramentas de desenvolvimento (testes e
compilação), que não são publicadas.

## Riscos aceitos (conhecidos, não corrigidos)
- **Descobrir se um usuário existe:** a mensagem "conta bloqueada" só aparece para contas reais. Como o usuário é o
  início do e-mail institucional (fácil de adivinhar), o ganho para um atacante é pequeno.
- **Sem limite global de tentativas:** o bloqueio é por conta. Tentativas lentas em muitas contas ("spray") seguem
  possíveis — por isso as senhas óbvias são recusadas. Excesso de chamadas pode esgotar as cotas diárias do
  Apps Script (o Apps Script não permite bloquear por endereço IP).
- **Código de sessão no aparelho** (IndexedDB): um script malicioso na página poderia lê-lo. Mitigado: a tela não
  monta HTML a partir de dados, e a política de segurança (CSP) bloqueia scripts de fora.
  O endereço `cca-unilab.github.io` deve hospedar **somente** este sistema (outro app no mesmo endereço teria acesso).
- **"Ver como…"** bloqueia gravações no aparelho, não no servidor (o administrador continua com a própria sessão).
- **Edições feitas direto na planilha** pelo dono não passam pelas regras do sistema nem pela auditoria
  (o histórico de versões do Google Planilhas continua registrando).

## CPF e SIAPE dos integrantes (30/11/2026)
- Só a Coordenação e o Administrador veem e alteram (o servidor confere). O servidor os manda só quando a tela Cadastros é aberta;
  não vão na sincronização, no login nem na lista de usuários, e não ficam guardados no aparelho (testes e conferência no IndexedDB).
- Na planilha ficam em texto, na aba Usuarios (só o dono tem acesso). A auditoria registra que o dado mudou, nunca o número.

## Conferências manuais (dono da conta)
1. **Compartilhamento da planilha "Sistema CCA - dados":** só o dono. (Ela guarda os hashes e a auditoria.) **Conferido em 27/11/2026: OK.**
2. **Compartilhamento do projeto "Sistema CCA API" (Apps Script):** só o dono. Quem edita o projeto pode executar
   `acessoDoAdministrador()` e assumir o sistema. **Conferido em 27/11/2026: OK.**
3. Executar **`testarProtecaoFormulas()`** no editor uma vez: deve mostrar "OK — nenhuma fórmula foi criada". **Feito em 27/11/2026: OK.**
4. Ao sair do modo de teste: repetir esta revisão para o que tiver mudado. **Feito em 07/12/2026** (seção abaixo).
5. **Pasta da planilha e pasta "Backups":** só o dono (cada cópia leva a aba Usuarios, com CPF e hashes). **Conferido em 07/12/2026: OK.**
6. **Planilha antiga "PCA - ACOMPANHAMENTO":** sem compartilhamento por link (o código dela aparece no repositório público).
   **Conferido em 07/12/2026: OK** (compartilhada só com pessoas).

## Segunda revisão (07/12/2026)

**Escopo:** tudo o que mudou desde 27/11 (Linha de produção, Prazos, DAPC, CheckList, Cadastros, Agenda, SEI, PCA, Recomeçar,
cópias de segurança), feita por três revisores independentes: permissões no servidor, chamadas externas e injeção, app no navegador.
**Nada grave (Alta).** Conferido OK: todas as ações do servidor conferem quem pode; CPF, aniversário, Ausencias, sessões e auditoria
não vão a quem não pode; proteção contra fórmulas em todas as gravações (inclusive restauração); relatório do CheckList escapado e
nunca salvo no Drive; nenhum arquivo do Drive é aberto por um código vindo do pedido; link do SEI preso ao endereço oficial; nada
monta HTML a partir de dados no app; CSP intacta; o service worker não guarda respostas do servidor; Sair apaga tudo do aparelho;
`npm audit` sem vulnerabilidades no que vai para o site.

**Achados — o usuário decidiu deixar as correções para depois (07/12/2026):**
| # | Achado | Gravidade | Correção prevista |
|---|---|---|---|
| A | Qualquer área consegue **desfazer a "Modalidade definida"** na Linha (`linha_nucleo.js`, `marcar` chama `desmarcarModalidade` antes de `podeMarcarItem`). | Média | **Corrigido em 09/12/2026 (servidor @48):** `marcar` confere `podeMarcarItem` antes de `desmarcarModalidade`. Teste em `linha.test.ts`. |
| B | Na sincronização, quem edita só alguns campos (DAPC: valor da pesquisa e nº do DFD; DILIC/SAD: valor homologado; todos: link do SEI) pode mandar **`atualizado_em` no futuro** (as edições seguintes da Coordenação naquela ficha passam a ser ignoradas) e **valores sem conferência** (texto no lugar de número, tamanho). | Média | **Corrigido em 09/12/2026 (servidor @48):** `filtroDePermissao` (`acesso_nucleo.js`) recebe a hora do servidor (`acesso.js`) e a usa em `criado_em`/`atualizado_em` de quem não edita tudo; `problemaDosCamposParciais` recusa valor fora de número 0–1e12 e Nº do DFD fora do formato 37/2026. **Não feito:** recusar ids sem demanda (quebraria o valor homologado em demanda ainda sem ficha, que é permitido). Testes em `acesso.test.ts`. |
| C | **Conferir no SEI** com a ficha ainda sem "Processo de contratação": alguém de outra área pode colar o link de outro processo e o sistema marca itens e etapas com ele. | Baixa | Sem número na ficha e sem coordenar: guardar a leitura, sem aplicar na Linha. |
| D | **Pasta Backups** herda o compartilhamento da pasta onde está; cada cópia tem a aba Usuarios. Hoje está só com o dono (conferência 5). | Média se compartilhada | Recusar a cópia e avisar na tela se a pasta estiver compartilhada. |
| E | Reforços: conferir o link do SEI também ao mostrar (`BlocoSei.tsx`); `followRedirects: false` no SEI; impedir o app dentro de moldura de outro site; tirar `PCA_PLANILHA_ID_PADRAO` (`pncp.js`) do código público (usar só a propriedade do script). | Baixa | — |

**Riscos aceitos novos (07/12/2026):**
- ~~**SEI lento trava a fila**~~ — **corrigido em 09/12/2026** (ver "Desempenho do servidor" abaixo): o SEI e o PNCP são
  consultados sem a trava.
- **Sessão que vence com alterações não enviadas** (fim do dia ou 2 h sem uso): os dados ficam no aparelho até a mesma pessoa entrar
  de novo (assim nada se perde); se outra pessoa entrar, são apagados antes. Só "Sair" apaga na hora.
- **SIAPE, e-mail e nome completo** aparecem para quem vê a tela Usuários (Coordenação e substituto), como decidido na F10. CPF e
  aniversário continuam só para o modo administrador/delegado (corrige a frase de 30/11 acima, que dizia que o SIAPE não ia na lista).
- **Moldura (clickjacking):** o GitHub Pages não permite proibir que outro site mostre o app numa moldura; os navegadores atuais abrem
  a moldura sem a sessão (tela de login), o que limita o risco.

## Desempenho do servidor (09/12/2026)

Mudanças para o servidor responder mais rápido (ESPECIFICACAO.md, seção 2, "Desempenho do servidor"), e o que foi cuidado:
- **Trava só para gravar** (SEI, PNCP, conexões): a consulta externa corre sem a trava; a gravação pega a trava de novo
  (`comTrava`, `api.js`), **relê a planilha** e usa a **hora tirada dentro da trava** (assim nenhum aparelho "pula" uma gravação
  pela ordem do cursor). Permissões e "demanda encerrada" são conferidas antes da consulta e de novo antes de gravar. O link
  aberto continua sendo **só o gravado na planilha**; se mudou durante a consulta, nada é gravado.
- **`SpreadsheetApp.flush()` antes de soltar a trava** (antes não havia: uma gravação podia acontecer depois de soltar a trava,
  e o pedido seguinte leria a versão antiga).
- **Abas que mudaram** (`ABAS_ALTERADAS`): anotadas só dentro da trava; aba sem anotação é sempre lida. O resultado é o mesmo do
  filtro por `_recebido_em` de antes (nenhum dado deixa de ir ao aparelho que tem direito a ele; as permissões não mudaram).
- **Último uso da sessão** gravado a cada 5 min no máximo: a sessão pode terminar **até 5 min antes** das 2 h sem uso, nunca depois.
- **Medição do tempo**: só nas Execuções do Apps Script (vistas só pela conta dona do script), sem senha nem corpo do pedido. O
  endereço público `…/exec?tempos=1`, usado para medir, foi **retirado em 09/12/2026** a pedido do usuário.

## Link pessoal do demandante (F20, 14/12/2026)

É o primeiro acesso **sem login que grava** na planilha (`publico_tr`). O que o protege:
- **Chave** sorteada de 160 bits; a planilha guarda só o hash, e ela nunca aparece no histórico nem na auditoria. No endereço, vai depois
  do `#`, que não é enviado ao servidor da página. Vale 15 dias; cancelar ou gerar outro derruba na hora.
- **Alcance**: só a lista daquela demanda, só preencher e enviar. A resposta traz PGC, objeto, processo, o nome da pessoa do link e os
  itens; nada da equipe, do histórico nem de outras demandas. Chave errada, vencida ou cancelada recebe a mesma resposta.
- **Consulta ao Compras.gov.br**: só depois de a chave ser conferida; endereço fixo e código só com números; sem a trava do servidor.
- **Limites**: 300 itens na lista e 1.000 registros por demanda, contando os excluídos; textos com tamanho máximo; proteção contra
  fórmulas, como em todas as abas. Enviada, a lista não aceita mais nada pelo link.
- Gerar, renovar e cancelar ficam na **Auditoria**.

**Riscos aceitos:** quem receber o link repassado entra como a pessoa dele (cancelar e gerar outro resolve). Não há limite de pedidos
por minuto (o Apps Script não permite bloquear por IP), como nos outros pedidos públicos.
