# Agenda de pagamentos — desenho

Fase 0 parte 4 (Finanças, tela por tela). Mockup aprovado: artefato "Flow · Agenda de pagamentos reorganizada"
(https://claude.ai/artifact/8eiuFpo7Tg7Sz2kYyLvyjC): a tela no computador, a lista no celular e as janelas Pagar
compromisso e Novo compromisso.

## Por quê

A Agenda (`/schedule`, `pages/Schedule.tsx`) junta tudo o que vence no mês, mas:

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
   "Paguei fora do app" continua só marcando. Os compromissos que já existem continuam valendo.
3. **Compromissos viram transações recorrentes.** Um conceito a menos, mas exige migrar os dados reais, e os avisos
   do celular e a Visão geral leem `scheduled_payments`.

Para gravar o pagamento, o mesmo raciocínio de Dívidas: **funções no banco**, uma operação só (a transação, a marca
de pago e o próximo da recorrência juntos), com a transação travada fora delas. Gravar pelo app em três chamadas
deixaria meio feito se uma falhar.

## Como funciona hoje (o que fica)

- `scheduled_payments`: `description`, `amount`, `due_date`, `type` (`payable` | `receivable`; o app também lê
  `income` como a receber), `recurrence` (`once` | `weekly` | `monthly` | `yearly`; o app lê `recurrence_type` como
  reserva), `category_id`, `status`, `is_paid`, `paid_at`, `created_at`, `user_id`. Não há migration que a crie no
  repositório: as colunas reais vêm do diagnóstico.
- Ao marcar um compromisso recorrente como pago, o app cria o próximo (semana, mês ou ano depois do vencimento), se
  ainda não houver um com a mesma descrição, tipo e data. Desfazer não apaga o próximo.
- Transação pendente sem cartão: "pagar" é o mesmo de Transações (`patchAoMarcarPago`, as duas pernas de uma
  transferência juntas). Aporte agendado confirma por `settleMovement` (a trava de Investimentos recusa o update).
- Dívidas ativas: uma linha por parcela (`start_date + k meses`) ou o vencimento da dívida sem parcelas.
- Faturas: fechamento (aviso) e vencimento de cada cartão.
- Atrasados e Próximos 7 dias contam a partir de hoje, de todos os meses, não só do mês visto.
- Quem mais lê `scheduled_payments`: `useVisaoGeralData` (projeção do mês), `useUpcomingDueDates` (painel Próximos dias
  da Visão geral) e a função `generate-notifications` (avisos do celular). Todos filtram por `is_paid`.
- **Achado da revisão:** a linha "Agenda do mês" da Visão geral (`summarizeMonthExtras`, em `lib/monthResult.ts`) soma
  os compromissos procurando `type` `income`/`expense`, mas a Agenda grava `payable`/`receivable`: com os dados de
  hoje, ela sai zerada. Entra no escopo (é pequeno e é a mesma tabela): contar os dois jeitos, conforme os valores
  que o diagnóstico mostrar.

## Banco — uma migration (`supabase/migrations/20261221130000_schedule_pay.sql`)

O Lucas aplica no SQL Editor antes do merge.

**Antes de escrever a migration, o Lucas roda um diagnóstico só de leitura** e cola o resultado: as colunas reais de
`scheduled_payments` (nomes, tipos, nulos, padrões), as regras (CHECK) de `type` e `status`, os valores gravados de
`type`, `status`, `recurrence`/`recurrence_type` e `is_paid` com a contagem, os gatilhos em `scheduled_payments` e em
`transactions`, e funções `schedule_*` que já existam. A migration e o teste no PGlite são escritos sobre essas colunas
(numa função plpgsql, um nome de coluna errado só falha na primeira chamada).

1. **`scheduled_payments.transaction_id`** uuid (→ transactions, `on delete set null`): a transação do pagamento pela
   conta. **`paid_amount`** numeric: o que foi pago de fato (com ou sem conta). `paid_at` com `add column if not
   exists` se o diagnóstico mostrar que falta.
2. **`schedule_pay(p_id, p_amount, p_date, p_account_id, p_category_id, p_notes, p_hoje)`** → id da transação (ou
   nulo, fora do app). Confere login, posse do compromisso, da conta e da categoria; o compromisso não pode estar
   pago; valor > 0; data até hoje (`p_hoje`, o dia do app). Com conta: cria a transação (`expense` para a pagar,
   `income` para a receber; descrição = a do compromisso; paga; conta, categoria, observação) e liga ao compromisso.
   Sem conta: só marca. Nos dois casos marca `is_paid`, `status = 'paid'`, `paid_at = now()`, `paid_amount = p_amount`
   (o `amount` do compromisso continua o previsto), e, se o compromisso
   repete, cria o próximo (mesma regra de hoje, agora dentro da função: semana, mês ou ano depois do vencimento;
   não cria se já existir um com a mesma descrição, tipo e data; o próximo nasce com o valor previsto, não com o
   pago).
3. **`schedule_undo(p_id)`**: confere login e posse; o compromisso tem de estar pago; desmarca (`is_paid` falso,
   `status 'pending'`, `paid_at`, `paid_amount` e `transaction_id` nulos) e apaga a transação ligada (só se for do próprio usuário).
   O próximo da recorrência fica.
4. **Trava** (gatilho em `transactions`, antes de alterar ou apagar, marcador de sessão `app.schedule_ctx`): a
   transação ligada a um compromisso não se apaga nem muda valor, tipo, situação ou data fora das funções; conta,
   categoria e observação continuam livres. Igual à de Dívidas, num gatilho separado. **E em `scheduled_payments`**
   (antes de alterar, mesmo marcador): `is_paid`, `status`, `paid_at`, `paid_amount` e `transaction_id` só mudam pelas
   funções; o resto (descrição, valor previsto, vencimento, repetição, categoria) continua livre. Assim um compromisso
   pago pela conta não volta a "não pago" por fora e não é pago duas vezes. Excluir o compromisso continua possível (a
   transação fica, solta).
5. `revoke` de `public`/`anon`, `grant` para `authenticated`, `notify pgrst`. `security definer` com `search_path`
   fixo; toda linha que a função toca é conferida com `user_id = auth.uid()`.

Diagnóstico antes: as colunas de `scheduled_payments` (`information_schema.columns`); quantos compromissos pagos há
(eles continuam pagos, sem transação: "pago fora do app"); os gatilhos que já existem em `transactions`; funções
`schedule_*` com outros parâmetros. Depois: as duas funções existem e a coluna `transaction_id` aparece.

## Regras da tela (numa lib pura, `lib/agenda.ts`)

- **Item da agenda:** de onde vem (compromisso, transação, dívida, fatura, fechamento), nome, valor, data, a pagar ou a
  receber, pago ou não, e o que o botão faz.
- **Compromisso:** o valor e o vencimento dele; pago quando `is_paid` (ou `status = 'paid'`). Pago mostra o
  `paid_amount` (os antigos, sem ele, o `amount`), e é esse que soma em "já pago".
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
- **Próximo da recorrência** (o texto do pé da janela): semana, mês ou ano depois do vencimento.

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
esconde conta e categoria, Observação, o texto do mockup e, no pé, "Próximo: dd/mm/aaaa" quando repete.

**Novo compromisso / Editar (janela):** os campos de hoje no visual novo: A pagar ou A receber, Descrição, Valor, Vence
em, Repete (Uma vez, Toda semana, Todo mês, Todo ano), Categoria; Excluir na edição. Compromisso pago: editar não mexe
na transação já feita (aviso na janela); excluir mantém a transação ("O pagamento já feito continua em Transações").

**Lista no celular:** como o mockup.

**Transações:** a linha de um pagamento de compromisso não abre a edição: mostra um link "Agenda" para
`/schedule?dia=<data>` (como "Dívida" e "Investimento").

## Testes e guardas

- As regras numa lib pura (`lib/agenda.ts`) com testes de unidade.
- Teste de texto da migration (coluna, as duas funções, dono, login, posse, grants, a trava).
- Conferir a migration no PGlite antes de passar (como em Dívidas).
- As guardas de sempre (`noHardcodedColors`, `estrutura`, `semLovable`, `noFamily`, `flowAdjustments`). A tela continua
  `pages/Schedule.tsx`; sai da lista "mostra Pendente em amarelo" do `flowAdjustments` (não há mais o selo).

## O que fica com quem constrói

- A divisão em componentes e hooks (seguindo `components/dividas/` e `useDividas`).
- Os textos curtos de ajuda e de erro.
- Quantos itens cabem numa célula do calendário antes do "+N".

## Chamadas minhas (para o Lucas conferir)

- A transação de um compromisso pago pela conta fica travada como a de Dívidas (só conta, categoria e observação mudam
  em Transações); para mudar o valor ou apagar, desfaz-se na Agenda.
- Compromissos já pagos antes da mudança continuam pagos, sem transação (contam como "fora do app").
- Desfazer o pagamento não apaga o próximo compromisso que nasceu da recorrência (como hoje).
- Categoria obrigatória para pagar pela conta.
- Revisão: o valor pago fica em `paid_amount`; o compromisso e o próximo da repetição mantêm o valor previsto (conta de
  luz que varia não muda a previsão; desfazer não perde nada).
- Revisão: trava também em `scheduled_payments` (pago, valor pago e transação só pelas funções); o formulário novo não
  manda mais `is_paid`, `status` nem `paid_at`.
- Revisão: a "Agenda do mês" da Visão geral passa a contar `payable`/`receivable` (hoje sai zerada).
- A Agenda mostra só transações pendentes (as pagas ficam em Transações), como hoje.
- Atrasados juntam todos os meses; o resto da lista é do mês visto.
