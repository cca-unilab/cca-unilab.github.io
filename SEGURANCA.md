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
4. Ao sair do modo de teste: repetir esta revisão para o que tiver mudado.
