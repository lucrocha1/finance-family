# Flow sem família: desenho (Fase 0, parte 2)

Data: 15/12/2026. Roteiro: `docs/roteiro.md`, "Fase 0 em partes", item 2.

## Intenção

O Flow é um sistema só do Lucas. A estrutura de família veio do "Finance Family" e hoje só atrapalha:
cada tabela nova nasce com `family_id` obrigatório, cada tela passa por uma guarda de família, a entrada
no app obriga a criar uma família e há telas (Família, SetupFamily) que ninguém vai usar. A segurança já
é por usuário (RLS `user_id = auth.uid()` em todas as tabelas financeiras), então a família não protege
nada: só pesa.

O objetivo é que o app deixe de conhecer a família agora e que o banco deixe de tê-la depois, sem perder
um centavo de dado.

## Metas

- Entrar no app leva direto ao Dashboard. Não existem mais SetupFamily, a tela Família, a aba Família em
  Ajustes nem o item Família no menu.
- Nenhum código do app (`src/`) usa `family_id`, `useFamily`, `FamilyContext`, `ensureFamily`,
  `hasFamilyAccess` ou as rotas `/setup-family` e `/family`. Uma regra de teste garante isso.
- Tabelas novas (Tarefas, Notas…) nascem sem `family_id`. Fica escrito no CLAUDE.md.
- O "lançamento vinculado a um membro" de Transações sai: um sistema de uma pessoa não tem com quem
  vincular.
- Cadastro fechado (chamada minha, ver abaixo): o app não oferece mais "Cadastre-se".

## Não-metas

- Mudar a segurança (RLS): ela já é por usuário.
- Reorganizar o código por módulo, Tailwind 4, navegação (Fase 0, parte 3).
- Apagar contas de outras pessoas, se existirem no banco: elas continuam isoladas como já estão.

## Antimetas (falhou, mesmo que "funcione")

- Perder qualquer lançamento, conta, cartão, categoria, meta, orçamento, dívida ou investimento. O risco
  é real: ~14 tabelas têm `family_id references families(id) on delete cascade`; apagar a linha da
  família apagaria todas as finanças. **Nenhuma etapa apaga linha de `families` enquanto essas chaves
  existirem.**
- As recorrências automáticas pararem de ser geradas.
- Aporte ou resgate quebrarem em investimentos criados depois da mudança.
- O app novo chegar à produção antes da migration da etapa 1 (os inserts sem `family_id` falhariam).

## Restrições

- O conector do Supabase desta máquina não enxerga o projeto do app. O Lucas aplica as migrations no
  SQL Editor, como nas fases anteriores.
- O deploy de edge functions estava travado. A etapa 1 não pode depender dele.
- O esquema-base (tabelas criadas antes das migrations do repositório) não está no repositório. O que
  ele tem de família só se descobre lendo o banco; daí a etapa 0.

## Abordagens

- **A) Duas etapas (escolhida pelo Lucas).** Etapa 1: o app esquece a família e o banco só afrouxa
  (`family_id` opcional, sem apagamento em cascata), sem deploy de edge function. Etapa 2, depois: o
  banco apaga colunas, tabelas e funções de família, junto com a republicação das edge functions.
  Troca: o banco guarda restos parados entre as etapas.
- **B) Tudo de uma vez.** Uma migration grande, sincronizada com deploy de edge functions e do app. Banco
  limpo na hora, mas um erro em ~10 funções reescritas quebra transferências ou investimentos, e a ordem
  tem que ser exata. Recusada por risco, e porque o deploy de edge functions está incerto.
- **C) Só no app.** O app usaria uma família escondida e o banco ficaria como está. Recusada: contraria a
  decisão do roteiro ("sai do app e do banco").

## Etapa 0: diagnóstico (só leitura)

Antes de escrever a migration, o Lucas roda no SQL Editor uma consulta de leitura e cola o resultado.
Ela lista:

- as tabelas de `public` com coluna `family_id` e se ela é obrigatória;
- as chaves estrangeiras que apontam para `families` e a ação de cada uma ao apagar;
- as unicidades (constraints e índices únicos) que incluem `family_id`;
- as funções cujo código ou parâmetros citam `family`, com a definição completa (`pg_get_functiondef`), e
  os gatilhos que as chamam. Isso inclui `pay_card_invoice` e `undo_card_invoice_payment`, que o app usa
  e cujo código não está no repositório;
- as políticas (RLS) que citam `family`;
- os orçamentos duplicados por usuário (mesmo usuário, categoria, mês e ano), com as linhas;
- contagens: usuários, famílias, membros, lançamentos com `linked_user_id`, dívidas com
  `counterpart_type = 'family_member'`, e o total de linhas de cada tabela financeira (para comparar
  depois da migration).

A migration da etapa 1 é escrita a partir desse resultado, não de suposição.

## Etapa 1: o app esquece a família

### Banco: uma migration, numa transação

1. **Tira o apagamento em cascata.** Remove as chaves estrangeiras de tabelas financeiras (e de
   `profiles`) para `families`. Ficam só as de `family_members`, que somem na etapa 2. A remoção é
   dinâmica (lê `pg_constraint`), para pegar também as tabelas do esquema-base.
2. **`family_id` deixa de ser obrigatório** em todas as tabelas que o têm, menos `families` e
   `family_members`. Também dinâmico.
3. **Unicidade por usuário onde era por família.** `budgets` tem `unique (family_id, category_id, month,
   year)`: com família vazia ela deixaria de barrar duplicatas. Ela vira `unique (user_id, category_id,
   month, year)`. Outras que o diagnóstico mostrar recebem o mesmo tratamento. O código registra casos de
   `family_id` defasado (troca de família), então pode haver orçamento duplicado por usuário sob duas
   famílias. Se o diagnóstico mostrar duplicatas, o Lucas escolhe, linha a linha, qual fica antes da
   migration; a migration nunca apaga sozinha. Ela ainda confere de novo e aborta se achar duplicata.
4. **`_invest_assert_owner`** usa "família vazia" como sinal de "o investimento não é seu". Ela passa a
   conferir posse pela existência da linha (`if not found`) e devolve `family_id`, que agora pode ser
   nulo. As RPCs de aporte e resgate continuam iguais.
5. **Pagar fatura sem família.** `pay_card_invoice` recebe `p_family_id`, e é a única RPC que o app chama
   com parâmetro de família. A migration cria uma versão dela sem esse parâmetro, a partir da definição
   que o diagnóstico trouxer, gravando `family_id` nulo. A versão antiga fica até a etapa 2. O mesmo vale
   para qualquer outra RPC com parâmetro de família que o app use.
6. **As outras funções que citam família ficam como estão.** Os gatilhos dos grupos de orçamento só
   copiam `family_id` (nulo passa). As RPCs de vínculo deixam de ser chamadas pelo app. As edge functions
   `generate-recurrences` e `generate-notifications` leem e copiam `family_id`, e nulo também passa.
   Qualquer outra função que o diagnóstico mostrar exigindo família entra nesta etapa.
7. **Não apaga nada.** Nenhuma linha, tabela ou coluna sai. A migration é compatível com o app antigo
   (que continua mandando `family_id`), por isso pode ser aplicada antes do app novo.

### App

- **Sai:** `FamilyContext`/`useFamily`, `familyGuard` (`ensureFamily` vira uma checagem só de usuário
  logado), `SetupFamily` e `SetupFamilyRoute`, a tela Família e sua rota, a aba Família de Ajustes, o item
  do menu, `hasFamilyAccess`/`markFamilyLinked` do `AuthContext`, e `family_id` de todos os inserts,
  selects, tipos e dependências de efeito (por exemplo `useEnsureRecurrencesGenerated(family?.id)` passa
  a depender do usuário).
- **Lançamento vinculado:** saem o campo "vincular a membro", o selo do membro na lista e as chamadas
  `create_linked_transaction`, `update_linked_pair`, `delete_linked_pair`, `delete_linked_transaction` e
  `generate_linked_pair_recurrences`. Lançamentos que já eram vinculados viram lançamentos comuns do
  Lucas: editar e apagar mexem só na linha dele, e a recorrência de um pai vinculado é gerada como a de
  qualquer pai (como a edge function já faz).
- **Dívidas com "Membro da família":** a opção sai do formulário. As dívidas antigas desse tipo continuam
  mostrando o nome da pessoa, que já fica gravado em `counterpart_name` ao salvar. Ao editar uma delas, o
  formulário a trata como "Pessoa" com esse nome. Nenhuma linha é convertida no banco; converter o tipo
  fica para a etapa 2.
- **Pagar fatura:** a tela chama a versão nova de `pay_card_invoice`, sem a família.
- **Cadastro fechado:** saem a rota `/register`, a tela de cadastro e o link "Cadastre-se". "Esqueceu a
  senha" fica. O Lucas desliga o cadastro de novos usuários no painel do Supabase (Authentication), porque
  só tirar a tela não impede uma chamada direta à API.
- **Testes:** um teste-guarda varre `src/` e falha se aparecer `family_id`, `familyId`, `useFamily`,
  `FamilyContext`, `ensureFamily`, `hasFamilyAccess`, `/setup-family`, `/family` ou `/register`. As rotas
  protegidas deixam de redirecionar para `/setup-family`.
- **CLAUDE.md:** saem as menções a família (O que é, Supabase, Arquitetura, Regras, tabelas). Entra a
  regra "tabela nova não tem `family_id`".

### Servidor

As edge functions não mudam e não precisam de deploy nesta etapa.

### Ordem de entrega

1. O Lucas roda o diagnóstico e cola o resultado.
2. A migration da etapa 1 é escrita, o Lucas confere e aplica. O diagnóstico roda de novo e as contagens
   de linhas batem com as de antes.
3. O trabalho do app fica num branch fora da `main` até a migration estar aplicada. Com ela aplicada, o
   Lucas roda o branch com `npm run dev` (que usa o banco de verdade) e faz a conferência abaixo.
4. Só então o branch entra na `main` (o push publica).
5. O Lucas desliga o cadastro no painel do Supabase.

## Etapa 2: o banco esquece a família (depois, com plano próprio)

Pré-condições: a etapa 1 em uso sem problema, e um caminho para publicar edge functions.

- As edge functions passam a não ler nem gravar `family_id` e são publicadas antes da migration.
- A migration apaga `family_id` de todas as tabelas; reescreve as funções que ainda o citam (investimentos,
  grupos de orçamento); apaga as funções de vínculo, `create_family`, `join_family`, `is_family_member` e
  `is_family_admin`; deixa a política de `profiles` só "o próprio perfil"; apaga `profiles.family_id`,
  `family_members` e `families`.
- O que fazer com as colunas `linked_user_id`/`linked_pair_id` de `transactions` fica para o desenho
  dessa etapa.
- Começa por um diagnóstico novo, como a etapa 0.

## Chamadas minhas (para conferir)

- **Cadastro fechado.** Propus na conversa e não houve objeção. Se o Lucas quiser manter o cadastro, só
  esse item sai.
- **Vínculo some e as linhas viram comuns.** Apagar um lançamento vinculado deixa de apagar a linha do
  outro usuário (se ele existir).
- **Chaves estrangeiras removidas, não trocadas por "set null".** Na etapa 2 as colunas somem de qualquer
  jeito; remover agora é o mais simples e elimina o risco de cascata.
- **Orçamento único por usuário.** É a regra que a família garantia, agora pela chave certa. Duplicatas,
  se houver, o Lucas resolve antes.
- **Dívidas de membro mostram o nome gravado**, sem converter nada no banco nesta etapa.
- **Nova versão de `pay_card_invoice`** convivendo com a antiga até a etapa 2.
- **Conferência pelo Lucas, antes do merge, com o banco de verdade.** Só existe o banco de produção:
  o que for criado para testar é descartável e ele apaga em seguida pelo próprio app. Aporte e pagamento
  de fatura têm desfazer no app (apagar o movimento, desfazer o pagamento).
- **`linked_user_id`/`linked_pair_id`** ficam intocados nesta etapa.

## O que fica com quem constrói

Nome do arquivo da migration, a forma exata da consulta de diagnóstico, como a guarda de usuário logado
substitui `ensureFamily` em cada tela, e a divisão do trabalho em tarefas.

## Como conferir

- Diagnóstico depois da migration: nenhuma chave estrangeira para `families` fora de `family_members`,
  nenhum `family_id` obrigatório e contagens de linhas iguais às de antes.
- No app, logado, com o branch rodando em `npm run dev`: entrar vai direto ao Dashboard; criar e salvar
  uma conta, um cartão, uma categoria, uma meta, um orçamento, uma transação, um investimento com aporte e
  uma dívida; pagar e desfazer o pagamento de uma fatura; uma recorrência gera a próxima ocorrência; uma
  dívida antiga de "membro" mostra o nome; Ajustes e o menu sem Família; `/register` e `/family` levam à
  página não encontrada. Depois, apagar pelo app o que foi criado para testar.
- `npx vitest run`, `npm run lint` (≤ 65 problemas) e `npm run build` passam.
