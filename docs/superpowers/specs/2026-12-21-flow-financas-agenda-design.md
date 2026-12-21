# Agenda de pagamentos — desenho

Fase 0 parte 4 (Finanças, tela por tela). Mockup aprovado: artefato "Flow · Agenda de pagamentos reorganizada"
(https://claude.ai/artifact/8eiuFpo7Tg7Sz2kYyLvyjC): a tela no computador, a lista no celular e as janelas Pagar
compromisso e Novo compromisso.

## Por quê

A Agenda (`/schedule`, `pages/Schedule.tsx`) junta tudo o que vence no mês, mas:

- **Hoje não dá para criar nem pagar um compromisso.** A tela grava uma coluna `status` que `scheduled_payments` não
  tem (diagnóstico de 21/12), e a segunda tentativa também a manda: "Novo compromisso" e "Marcar como pago" sempre dão
  erro. Por isso a tabela está vazia.
- **Pagar um compromisso não mexe em conta.** "Marcar como pago" só liga `is_paid` em `scheduled_payments`; o
  dinheiro nunca sai do saldo, a não ser que o Lucas lance de novo em Transações. Uma transação pendente, quando é
  paga, sai do saldo: são dois jeitos diferentes para a mesma coisa.
- **Dívida e fatura só têm "Ver"**: levam para outra tela, embora as janelas de pagar dívida (`PagamentoDialog`) e de
  pagar fatura (`PagarFaturaDialog`) já existam.
- **O valor da fatura tem uma conta própria** (`buildCardEvents`, compras não pagas do ciclo pelo `cardCycle`), que pode
  não bater com a de Cartões (`lib/faturas.ts`).
- **As parcelas de dívida também têm uma conta própria** (`addMonths` local), separada de `lib/dividas.ts`.
- **Visual antigo:** faixa colorida na lateral, emoji ("⚠️ Atrasados"), selo "Pendente", cores escritas à mão
  (`tone()` com `hsl(var(...))` inline), 1.200 linhas numa tela só.

## Objetivos

1. Tela como o mockup: resumo do mês, mês com setas e "Hoje", Calendário ou Lista, painéis Atrasados e dia escolhido.
2. **Pagar um compromisso sai de uma conta** (ou "Paguei fora do app") e vira uma transação paga, como em Dívidas. O
   Lucas escolheu este caminho (o 2 dos três abaixo).
3. Pagar direto da Agenda o que tem janela de pagamento: parcela de dívida, fatura fechada, transação pendente e
   aporte agendado.
4. Uma conta só para cada coisa: fatura por `lib/faturas.ts`, parcela por `lib/dividas.ts`.

## Fora do escopo

- O espaço Agenda da Fase 6 (tarefas e compromissos pessoais, Google Agenda).
- Os Planejados (`planned_items`) de Transações: continuam lá.
- Mudar os avisos do celular (`generate-notifications` já filtra por `is_paid`).
- Recalcular a fatura ou o valor de uma parcela: a Agenda só mostra o que Cartões e Dívidas já calculam.

## O que não pode acontecer

- Pagar um compromisso pela conta e o dinheiro não sair (ou sair duas vezes).
- O compromisso dizer "pago da conta Nubank, R$ 21,90" e a transação ter sido apagada ou mudado de valor fora da
  Agenda.
- Pagar e o próximo compromisso da recorrência não nascer, ou nascer duas vezes.
- A fatura aparecer na Agenda com um valor e em Cartões com outro.
- Pagar uma parcela de dívida por aqui com regra diferente da tela da dívida.

## Jeitos considerados

1. **Compromissos como estão, só o visual novo.** Menor trabalho; o dinheiro continua não saindo da conta.
2. **Pagar o compromisso pela conta (escolhido).** O pagamento cria uma transação paga, ligada ao compromisso;
   "Paguei fora do app" continua só marcando.
3. **Compromissos viram transações recorrentes.** Um conceito a menos, mas exige migrar os dados reais, e os avisos
   do celular e a Visão geral leem `scheduled_payments`.

Para gravar o pagamento, o mesmo raciocínio de Dívidas: **funções no banco**, uma operação só (a transação, a marca
de pago e o próximo da recorrência juntos), com a transação travada fora delas. Gravar pelo app em três chamadas
deixaria meio feito se uma falhar.

## Como funciona hoje (o que fica)

- **`scheduled_payments` no banco real** (diagnóstico de 21/12; não há migration que a crie no repositório):
  `id` uuid, `created_at` timestamptz, `description` text não nulo, `amount` numeric não nulo, `due_date` date não
  nulo, `is_paid` boolean (padrão falso, aceita nulo), `paid_at` **timestamptz**, `recurrence` text (padrão `once`,
  aceita nulo; CHECK `once` | `weekly` | `monthly` | `yearly`), `type` text não nulo (CHECK `payable` | `receivable`),
  `category_id` uuid (→ categories, `on delete set null`), `user_id` uuid não nulo (→ auth.users), `family_id` (resto
  da família, sem uso). **Não há `status` nem coluna de observação.** Nenhum gatilho na tabela, nenhuma linha gravada.
  Funções `schedule_*` nossas: nenhuma (só a `schedule_in_database` do pg_cron, que não conflita).
- Gatilhos em `transactions` hoje: `transactions_balance_after` (saldo da conta), `trg_guard_debt_tx`,
  `trg_guard_investment_tx`, `trg_investments_apply_movement`. A trava nova entra ao lado delas.
- Nulo em `is_paid` vale falso; nulo em `recurrence` vale `once`. O app para de ler `status` e `recurrence_type`.
- Ao pagar um compromisso que repete, nasce o próximo (semana, mês ou ano depois do vencimento), se ainda não houver
  um com a mesma descrição, tipo e data. Desfazer não apaga o próximo.
- Transação pendente sem cartão: "pagar" é o mesmo de Transações (`patchAoMarcarPago`, as duas pernas de uma
  transferência juntas). Aporte agendado confirma por `settleMovement` (a trava de Investimentos recusa o update).
- Dívidas ativas: uma linha por parcela (`start_date + k meses`) ou o vencimento da dívida sem parcelas.
- Faturas: fechamento (aviso) e vencimento de cada cartão.
- Atrasados e Próximos 7 dias contam a partir de hoje, de todos os meses, não só do mês visto.
- Quem mais lê `scheduled_payments`: `useVisaoGeralData` (projeção do mês), `useUpcomingDueDates` (painel Próximos dias
  da Visão geral; já entende `receivable`) e a função `generate-notifications` (avisos do celular). Todos filtram por
  `is_paid`.
- **Achado da revisão:** a linha "Agenda do mês" da Visão geral (`summarizeMonthExtras`, em `lib/monthResult.ts`) soma
  os compromissos procurando `type` `income`/`expense`, mas o banco só aceita `payable`/`receivable`: ela sairia
  sempre zerada. Entra no escopo: `receivable` soma em a receber, `payable` em a pagar.

## Banco — uma migration (`supabase/migrations/20261221130000_schedule_pay.sql`)

O Lucas aplica no SQL Editor antes do merge. Escrita sobre as colunas reais (acima) e conferida no PGlite com uma
`scheduled_payments` igual à do banco.

1. **Colunas novas em `scheduled_payments`:**
   - `transaction_id` uuid (→ transactions, `on delete set null`): a transação do pagamento pela conta.
   - `paid_amount` numeric: o que foi pago de fato (com ou sem conta); `amount` continua o previsto.
   - `recurrence_day` smallint: o dia do mês em que a repetição vence. Sem ele, "todo mês" no dia 31 escorrega
     (31/01 → 28/02 → 28/03 para sempre). Preenchido pelo gatilho do item 4.
   - `paid_at` já existe (timestamptz): guarda a data do pagamento escolhida, ao meio-dia de São Paulo (assim o dia não
     muda em nenhum fuso do Brasil).
2. **`schedule_pay(p_id, p_amount, p_date, p_account_id, p_category_id, p_notes, p_hoje)`** → id da transação (ou
   nulo, fora do app). Confere login, posse do compromisso, da conta e da categoria; o compromisso não pode estar
   pago; valor > 0; data até hoje (`p_hoje`, o dia do app). Com conta: categoria obrigatória; cria a transação
   (`expense` para `payable`, `income` para `receivable`; descrição = a do compromisso; paga; data = `p_date`; conta,
   categoria, observação em `notes`) e liga ao compromisso. Sem conta: só marca (a observação não é guardada: a
   tabela não tem onde, e a janela a esconde). Nos dois casos: `is_paid` verdadeiro, `paid_at` = `p_date` ao meio-dia
   de São Paulo, `paid_amount = p_amount`. Se repete, cria o próximo:
   - semana: vencimento + 7 dias;
   - mês: o mês seguinte, no dia `recurrence_day` (ou o último dia do mês, se ele for menor);
   - ano: o mesmo mês do ano seguinte, mesma regra do dia (29/02 volta a 29/02 no ano bissexto);
   - mesma descrição, valor previsto (`amount`, não o pago), tipo, repetição, categoria e `recurrence_day`; em aberto;
   - não cria se já existir um com a mesma descrição, tipo e data.
3. **`schedule_undo(p_id)`**: confere login e posse; o compromisso tem de estar pago; desmarca (`is_paid` falso;
   `paid_at`, `paid_amount` e `transaction_id` nulos) e apaga a transação ligada (só se for do próprio usuário). O
   próximo da repetição fica.
4. **Gatilhos** (marcador de sessão `app.schedule_ctx`, ligado só dentro das funções):
   - em `transactions` (antes de alterar ou apagar): a transação ligada a um compromisso não se apaga nem muda valor,
     tipo, situação ou data fora das funções; conta, categoria e observação continuam livres. Igual à de Dívidas, num
     gatilho separado.
   - em `scheduled_payments` (antes de inserir ou alterar): fora das funções, `is_paid`, `paid_at`, `paid_amount` e
     `transaction_id` não mudam (e um compromisso novo nasce em aberto: inserir já pago dá erro); o resto (descrição,
     valor previsto, vencimento, repetição, categoria) continua livre. Assim um compromisso pago pela conta não volta
     a "não pago" por fora e não é pago duas vezes. No mesmo gatilho, fora das funções, `recurrence_day` vira o dia
     de `due_date` ao inserir e sempre que o vencimento muda (a função, ao criar o próximo, manda o dela).
   - Excluir o compromisso continua possível; a transação fica em Transações, solta (sem trava).
5. `revoke` de `public`/`anon`, `grant` para `authenticated`, `notify pgrst`. `security definer` com `search_path`
   fixo; toda linha que a função toca é conferida com `user_id = auth.uid()`.

Diagnóstico no fim da migration (só leitura): as três colunas novas, as duas funções, os dois gatilhos.

## Regras da tela (numa lib pura, `lib/agenda.ts`)

- **Item da agenda:** de onde vem (compromisso, transação, dívida, fatura, fechamento), nome, valor, data, a pagar ou a
  receber, pago ou não, e o que o botão faz.
- **Compromisso:** o valor e o vencimento dele; pago quando `is_paid`. Pago mostra o `paid_amount` (sem ele, o
  `amount`), e é esse que soma em "já pago"; a data do pagamento é o dia de `paid_at` em São Paulo.
- **Transação pendente sem cartão:** a data dela; aporte agendado (`investment_id`) aparece como "Aporte · nome".
- **Dívida ativa:** uma linha por parcela no mês visto (`vencimentoParcela`, de `lib/dividas.ts`), paga se
  `k ≤ installments_paid`; sem parcelas, o restante no vencimento. Só a próxima em aberto tem Pagar.
- **Fatura:** `montarFaturas` (de `lib/faturas.ts`) por cartão. Vencimento com o pendente (paga: o total, com ✓);
  fechamento como aviso, sem valor somado. Pagar só em fatura `a_pagar` ou `vencida`; a aberta leva à fatura.
- **Resumo do mês visto:** A pagar (em aberto, e "R$ x já pago"); A receber (em aberto, e "já recebido"); Atrasados
  (de todos os meses: valor, quantas, há quantos dias a mais antiga); Próximos 7 dias (de hoje a hoje + 7). Aviso de
  fechamento não soma.
- **Atrasado:** não pago e data antes de hoje (aviso de fechamento nunca).
- **Lista (aba):** Atrasados (de todos os meses), e do mês visto: Hoje, Próximos 7 dias, Depois; pagos e recebidos
  num grupo recolhido. O que é atrasado sai dos outros grupos.
- **Calendário:** semana começa no domingo; cada dia mostra os itens (nome curto e valor; atrasado em vermelho, a
  receber com o valor verde, pago apagado com ✓, fechamento em itálico); clicar no dia escolhe o dia do painel.
- **Próximo da recorrência** (o texto do pé da janela): a mesma regra da função (semana; mês ou ano no
  `recurrence_day`, limitado ao último dia do mês).

## Telas

Visual do Flow, como Dívidas: `PageHeader`, vidro, números em JetBrains Mono; vermelho para atrasado, verde para o
que entra, ciano para dado. Sem faixa lateral, sem emoji, sem legenda colorida a mais do que a linha do mockup.

**Agenda (`/schedule`):** como o mockup.
- Descrição "Tudo o que vence no mês: contas, parcelas, faturas e o que você tem a receber." e "Novo compromisso".
- Resumo, mês (setas, nome do mês, "Hoje"), Calendário ou Lista (`SegmentedControl`; a escolha fica guardada com
  `usePreferencia`; no celular, Lista é o padrão).
- Calendário com os painéis Atrasados e dia escolhido ao lado (embaixo no celular). Cada linha: ícone da origem, nome,
  "origem · detalhe" (compromisso · todo mês · categoria; transação · conta; parcela k/n; fatura), valor e o botão:
  - compromisso: **Pagar** (ou **Receber**) abre a janela Pagar compromisso; lápis para editar;
  - transação pendente: **Pagar** ou **Receber** marca como paga (como em Transações);
  - aporte agendado: **Confirmar aporte**;
  - parcela de dívida (a próxima em aberto): **Pagar** abre `PagamentoDialog` de Dívidas; as outras levam à dívida;
  - fatura a pagar ou vencida: **Pagar fatura** abre `PagarFaturaDialog` de Cartões; a aberta leva à fatura;
  - pago: **Desfazer** no compromisso (confirmação dizendo o efeito: "O dinheiro volta para a conta X" ou "Nenhuma
    conta muda"); nos outros, nada (desfaz-se na tela de origem).
- Pé: a nota do mockup.

**Pagar compromisso (janela):** Valor (padrão o do compromisso), Data (padrão hoje, até hoje), conta ("De qual conta
sai o dinheiro" / "Para qual conta entra o dinheiro"; padrão a primeira), Categoria (padrão a do compromisso;
obrigatória para pagar pela conta, como em Transações), a chave "Paguei fora do app" ("Recebi fora do app"), que
esconde conta, categoria e observação, Observação (vai para a transação), o texto do mockup e, no pé, "Próximo:
dd/mm/aaaa" quando repete.

**Novo compromisso / Editar (janela):** os campos de hoje no visual novo: A pagar ou A receber, Descrição, Valor, Vence
em, Repete (Uma vez, Toda semana, Todo mês, Todo ano), Categoria; Excluir na edição. Compromisso pago: editar não mexe
na transação já feita (aviso na janela); excluir mantém a transação ("O pagamento já feito continua em Transações").

**Lista no celular:** como o mockup.

**Transações:** a linha de um pagamento de compromisso não abre a edição: mostra um link "Agenda" para
`/schedule?dia=<data>` (como "Dívida" e "Investimento").

## Testes e guardas

- As regras numa lib pura (`lib/agenda.ts`) com testes de unidade.
- Teste de texto da migration (as três colunas, as duas funções, dono, login, posse, grants, os dois gatilhos).
- Conferir a migration no PGlite antes de passar (como em Dívidas), com a `scheduled_payments` real: pagar pela conta e fora, desfazer, o próximo no dia 31 e no 29/02, a trava, o insert já pago recusado.
- As guardas de sempre (`noHardcodedColors`, `estrutura`, `semLovable`, `noFamily`, `flowAdjustments`). A tela continua
  `pages/Schedule.tsx`; sai da lista "mostra Pendente em amarelo" do `flowAdjustments` (não há mais o selo).

## O que fica com quem constrói

- A divisão em componentes e hooks (seguindo `components/dividas/` e `useDividas`).
- Os textos curtos de ajuda e de erro.
- Quantos itens cabem numa célula do calendário antes do "+N".

## Chamadas minhas (para o Lucas conferir)

- A transação de um compromisso pago pela conta fica travada como a de Dívidas (só conta, categoria e observação mudam
  em Transações); para mudar o valor ou apagar, desfaz-se na Agenda.
- Desfazer o pagamento não apaga o próximo compromisso que nasceu da recorrência (como hoje).
- Categoria obrigatória para pagar pela conta.
- Revisão: o valor pago fica em `paid_amount`; o compromisso e o próximo da repetição mantêm o valor previsto (conta de
  luz que varia não muda a previsão; desfazer não perde nada).
- Revisão: trava também em `scheduled_payments` (pago, valor pago e transação só pelas funções); o formulário novo não
  manda mais `is_paid`, `status` nem `paid_at`.
- Revisão: a "Agenda do mês" da Visão geral passa a contar `payable`/`receivable` (hoje sairia sempre zerada).
- Diagnóstico: a data do pagamento vai no `paid_at` que já existe (meio-dia de São Paulo), sem coluna nova.
- Diagnóstico: a tabela não tem observação; pagando fora do app, a janela esconde o campo (pela conta, ela vai para a
  transação).
- Diagnóstico: `recurrence_day` para "todo mês" no dia 29, 30 ou 31 não escorregar (a mesma falha que a revisão de
  Dívidas pegou nas parcelas).
- Diagnóstico: a tabela está vazia, então não há compromisso antigo para tratar.
- A Agenda mostra só transações pendentes (as pagas ficam em Transações), como hoje.
- Atrasados juntam todos os meses; o resto da lista é do mês visto.
