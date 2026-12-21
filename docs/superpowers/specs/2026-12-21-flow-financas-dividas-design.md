# Dívidas & Empréstimos — desenho

Data: 21/12/2026 · Fase 0 parte 4 (Finanças tela por tela) · Mockup aprovado pelo Lucas: artefato
"Flow · Dívidas reorganizada" (quadros "Dívidas & Empréstimos · proposta", "Tela de uma dívida · proposta",
"Registrar pagamento · proposta" e "Renegociar · proposta"). Ele pulou as perguntas ("pode ir direto pro mockup") e
aprovou o mockup ("curti, pode seguir pro desenho"); o resto deste documento são chamadas minhas, marcadas no fim.

## Por quê

- A tela está no visual antigo: quatro cartões de resumo, três fileiras de pílulas de filtro e dois seletores, um
  cartão grande por dívida com uma faixa colorida na lateral pela prioridade (a regra de cor do Flow não usa cor
  para prioridade nem faixa lateral). Como nas outras telas: reorganizar e trazer o visual do Flow.
- **Buracos achados**, consertados junto:
  1. Dois "Registrar pagamento" diferentes: o da lista nunca mexe em conta (grava só o pagamento); o do detalhe pergunta
     a conta, mas começa em "nenhuma". Na prática, pagar uma dívida quase nunca tira o dinheiro da conta no app.
  2. A situação "renegociada" existe no banco e nas telas, mas não há como renegociar.
  3. Excluir uma dívida apaga as transações dos pagamentos: o dinheiro some do histórico das contas.
  4. O pagamento grava duas coisas pelo app (a transação e o pagamento): se a segunda falha, a conta fica debitada
     sem pagamento (o app tenta desfazer, mas uma queda no meio deixa o buraco).
  5. Em Transações, a transação de um pagamento de dívida pode ser editada ou apagada como qualquer outra, o que
     desencontra a conta da dívida.

## Objetivos

1. **Lista** (`/debts`): resumo no topo, uma aba Todas / Eu devo / Me devem, e as dívidas agrupadas por vencimento
   (Atrasadas, Próximos 30 dias, Depois e, recolhido, Quitadas e renegociadas), cada linha com o quanto já foi pago,
   o restante, a próxima parcela e o botão Pagar (ou Receber).
2. **Tela da dívida** (`/debts/:id`): cabeçalho com Registrar pagamento, Renegociar e Editar; aviso de atraso; resumo;
   parcelas; condições; simulador; pagamentos com Desfazer.
3. **Registrar pagamento** (e recebimento): sempre de uma conta, ou "Paguei fora do app".
4. **Renegociar:** a dívida de hoje fica Renegociada (com o histórico) e nasce uma nova, ligada a ela.
5. Pagar, desfazer, renegociar e excluir por **funções do banco** (tudo de uma vez ou nada).

## Fora do escopo

- Juntar "Me devem" com o Repasse (Transações). Ficam separados; anotar como ideia.
- Juros de mora ou multa por atraso calculados pelo app.
- Recalcular juros num pagamento antecipado (o simulador continua uma conta simples).
- Mudar a Agenda, a Visão geral, o caixa projetado, os avisos (`generate-notifications`) ou a busca: todos leem as
  dívidas ativas e o `due_date`, e a renegociação mantém isso coerente.
- Mudar o formulário de nova dívida além do visual (os mesmos campos e cálculos de hoje: Price, IOF, juros pró-rata).

## O que não pode acontecer

- Um pagamento registrado com conta sem a transação na conta, ou o contrário.
- Desfazer um pagamento deixar a conta ou a dívida desencontradas.
- A dívida renegociada continuar somando no "Eu devo" junto com a nova.
- Sumir dinheiro do histórico das contas ao excluir uma dívida.
- O app parar de abrir antes da migration: sem as funções novas, a lista e o detalhe abrem; pagar, desfazer,
  renegociar e excluir mostram o erro do banco.

## Jeitos considerados (gravar pagamento e renegociação)

1. **Funções no banco** (escolhido; o Lucas deixou o como comigo), como em Investimentos: cada operação grava tudo
   numa transação do banco, com checagem de posse.
2. Manter as gravações no app (transação e depois pagamento, desfazendo na falha): menos SQL, mas não é atômico.
3. Pagamento de dívida como transferência, igual ao aporte: mais coerente na contabilidade, mas mexe em Transações e
   na Visão geral, que já tratam o pagamento de dívida à parte (fora do resultado do mês, por `debt_payments`).

## Como funciona hoje (o que fica)

- `debts`: `type` (`debt` | `loan`), `direction` (`i_owe` | `they_owe`), `counterpart_name`, `counterpart_type`,
  `original_amount`, `total_with_interest`, `iof_amount`, `amount_paid`, juros (`has_interest`, `interest_rate`,
  `interest_type`), parcelas (`has_installments`, `total_installments`, `installments_paid`, `installment_amount`),
  `start_date`, `due_date`, `status` (`active` | `paid_off` | `renegotiated`), `priority`, `description`.
- `debt_payments`: `debt_id`, `amount`, `date`, `installment_number`, `notes`, `user_id`, `transaction_id`
  (→ transactions, `on delete set null`).
- Gatilho `debts_recompute_from_payments` (em `debt_payments`): recalcula `amount_paid`, `installments_paid`
  (`floor(pago / parcela)`), `status` (mantém `renegotiated`) e `due_date` da próxima parcela em aberto
  (`start_date + n meses`). Continua sendo quem atualiza a dívida.
- A transação do pagamento é `expense` (eu devo) ou `income` (me devem), paga, com descrição
  `Pagamento de dívida — <nome>` / `Recebimento de dívida — <nome>`. O resultado do mês já a deixa de fora
  (`debtPaymentTxIds`). Isso continua igual.
- Parcela k vence em `start_date + k meses` (a Agenda e o cronograma já contam assim).

## Banco — uma migration (`supabase/migrations/20261221120000_debt_rpcs.sql`)

O Lucas aplica no SQL Editor antes do merge.

1. **`debts.renegotiated_from`** uuid (→ debts, `on delete set null`): na dívida nova, aponta para a renegociada.
2. **`debt_pay(p_debt_id, p_amount, p_date, p_account_id, p_installment, p_notes, p_hoje)`** → id do pagamento.
   Confere login, posse da dívida e da conta (se houver), dívida `active`, valor > 0 e até o restante (+ R$ 0,009),
   data até hoje (`p_hoje`, o dia do app; o banco está em UTC). Com conta: cria a transação (como hoje) e o
   pagamento com `transaction_id`. Sem conta: só o pagamento ("fora do app"). O gatilho recalcula a dívida.
   **Parcela (decidido na revisão):** o gatilho fecha sempre a parcela mais antiga em aberto
   (`floor(pago / parcela)`), então `p_installment`, quando vem, tem de ser a próxima em aberto
   (`installments_paid + 1`); outra é recusada. "Valor livre" vai sem parcela.
3. **`debt_undo_payment(p_payment_id)`**: apaga o pagamento (o gatilho recalcula) e a transação ligada, se houver.
   Recusa em dívida `renegotiated` (congelada: o restante dela virou a nova; para mexer, desfaça a renegociação).
4. **`debt_renegotiate(p_debt_id, p_total, p_installments, p_first_due, p_interest_rate, p_hoje)`** → id da nova.
   Só dívida `active` com restante > 0. A antiga vira `renegotiated`. A nova: mesmo nome, direção, outra parte e
   prioridade, sempre `type = 'loan'` (é o tipo que guarda parcelas e juros); `original_amount` = o restante da antiga; total `p_total`; com `p_installments` ≥ 2, parcelada com
   `installment_amount = round(p_total / n, 2)` e total = parcela × n, `start_date` = um mês antes de `p_first_due`
   (a parcela 1 vence em `p_first_due`); com 1, sem parcelas, `due_date = p_first_due`, `start_date = p_hoje`;
   `has_interest` quando o total passa do restante, com a taxa informada (`interest_type` mensal) se houver;
   `renegotiated_from` = a antiga; `amount_paid` 0, `status` `active`.
5. **`debt_delete(p_debt_id)`**: só sem pagamentos ("desfaça os pagamentos antes"); apaga a dívida. Se ela nasceu
   de uma renegociação (`renegotiated_from`), a antiga volta a `active`: **excluir a nova desfaz a renegociação**.
   Dívida `renegotiated` não se exclui (exclua a nova primeiro).
6. **Trava das transações de dívida** (gatilho em `transactions`, antes de alterar ou apagar): a transação ligada a
   um pagamento de dívida não se apaga nem muda valor, tipo, situação ou data fora das funções acima (marcador de
   sessão `app.debt_ctx`, como `app.investment_ctx` em Investimentos). Trocar a conta, a categoria ou a observação
   continua livre: assim excluir uma conta (que antes solta as transações dela) segue funcionando.
7. `revoke` de `public`/`anon`, `grant` para `authenticated`, `notify pgrst`.

Diagnóstico antes: `to_regprocedure('public.debts_recompute_from_payments()')` existe; a coluna
`debts.renegotiated_from` ainda não; e quantas transações "Pagamento de dívida — %" / "Recebimento de dívida — %"
não têm pagamento ligado (as de antes de julho/2026, quando a ligação não existia). **Não são religadas** (casar por
valor e data pode errar): continuam transações comuns; se houver, o Lucas decide depois. Depois: as quatro funções
existem.

## Regras da tela (numa lib pura, `lib/dividas.ts`)

- **Restante** = total (`total_with_interest`, senão `original_amount`) − `amount_paid`, nunca negativo.
- **Atrasada**: `active`, restante > 0 e `due_date` antes de hoje.
- **Grupos da lista:** Atrasadas; Próximos 30 dias (vence de hoje a hoje + 30); Depois (mais tarde ou sem data);
  Quitadas e renegociadas (recolhido). A aba filtra por direção; "Ordenar" (Vencimento mais próximo, padrão; Maior
  restante; Prioridade) ordena dentro de cada grupo.
- **Resumo:** Eu devo (restante das `i_owe` ativas, com "N dívidas · X atrasadas"); Me devem (restante das
  `they_owe` ativas, com "N pessoas" = nomes diferentes); Saldo (me devem − eu devo, verde ou vermelho); Próximo
  vencimento (a parcela mais próxima de hoje em diante entre as ativas: valor, nome e "em N dias"; sem nenhuma,
  "Nenhum").
- **Próxima parcela** de uma dívida parcelada: a `installments_paid + 1`, valor `installment_amount` (ou o restante,
  se menor), vence em `start_date + k meses`. Sem parcelas: o restante, no `due_date`.
- **Parcelas** (só parceladas): uma linha por parcela; paga se `k ≤ installments_paid` (detalhe pelo pagamento com
  aquele `installment_number`: "em dd/mm · Conta" ou "fora do app"); atrasada se vence antes de hoje e não está paga;
  a vencer, com "em N dias" na próxima. "Pagar" só na primeira em aberto. Mostra 6 e "Ver as N restantes".
- **Simular:** restante ÷ valor do mês, arredondado para cima → "quita em N meses, em mmm/aaaa" (conta simples, sem
  recalcular juros, como hoje).
- **Renegociar (prévia):** `n × round(total / n, 2)`, da primeira à última data, e quanto passa (ou falta) do restante.
- **Valor padrão do pagamento:** a próxima parcela em aberto (ou o restante, se menor); "Valor livre" começa no
  restante.

## Telas

Visual do Flow, como Investimentos: `PageHeader`, vidro, números em JetBrains Mono, ciano para o dado (barra de
pago), verde/vermelho para saldo, vermelho para atraso, amarelo (`warning`) para prioridade Alta e Urgente (as outras
não aparecem). Sem faixa colorida na lateral.

**Lista (`/debts`):** como o mockup. Descrição "O que você deve e o que te devem, parcela por parcela." e "Nova
dívida". Resumo, aba e "Ordenar", e a lista em grupos (o de quitadas e renegociadas recolhido, com `GroupedList`).
Linha: ícone (pessoa ou empresa), nome, "Tipo · outra parte" (+ selo de prioridade), barra de pago com "N% pago · R$
pago de R$ total" ("recebido" quando me devem), restante, próxima parcela ("parcela k/n · R$ x" e "venceu dd/mm (há
N dias)" em vermelho, ou "vence dd/mm (em N dias)"; quitada: "quitada"; renegociada: "renegociada"), botão Pagar ou
Receber (abre a janela de pagamento) e a seta para a tela da dívida. Vazio: `EmptyState` com "Nova dívida". Pé: a
nota do mockup sobre o extrato.

**Tela da dívida (`/debts/:id`):** como o mockup.
- Link "Dívidas & Empréstimos"; cabeçalho com ícone, nome (`PageHeader title`), "Tipo · outra parte · você deve
  (ou te deve) · desde dd/mm/aaaa", e Registrar pagamento (ou recebimento), Renegociar (só ativa) e Editar.
- Aviso de atraso (vermelho): "A parcela k venceu em dd/mm/aaaa (há N dias). Pagar agora".
- Renegociada: aviso "Renegociada em dd/mm/aaaa: continua em <a nova>"; a nova mostra "Nasceu da renegociação de
  <a antiga>".
- Resumo: Restante (barra e % pago), Total com juros ("R$ original + juros R$ + IOF R$", ou "sem juros"), Já pago
  ("k de n parcelas" ou "N pagamentos"), Próxima parcela (ou Vencimento, sem parcelas).
- Parcelas (só parceladas), Condições (juros e tipo, "parcelas iguais (Tabela Price)" quando parcelado com juros
  mensal/anual, IOF, prioridade, a observação), Simular.
- Pagamentos: data, "Parcela k" ou "Pagamento", "da conta X" ou "fora do app; não mexeu em conta" (+ observação),
  valor e Desfazer, com confirmação ("Desfazer o pagamento de R$ x de dd/mm/aaaa? O dinheiro volta para a conta X e
  a parcela reabre." / sem conta: "A parcela reabre; nenhuma conta muda.").
- Pé: a nota do mockup.
- Editar: o formulário de hoje (mesmos campos e cálculos), no visual novo; Excluir dentro dele, desabilitado com
  pagamentos ("Tem pagamentos: desfaça-os antes de excluir"). Na dívida nascida de renegociação, Excluir diz
  "Excluir desfaz a renegociação: <a antiga> volta a ficar em aberto". **Numa dívida renegociada ou nascida de
  renegociação, os campos de valor (valor, juros, IOF, parcelas, datas) ficam travados** (o formulário recalcularia
  o total combinado); só nome, outra parte, prioridade e observação mudam. A renegociada (congelada) não tem
  Registrar pagamento nem Renegociar, e os pagamentos dela não têm Desfazer.

**Registrar pagamento (janela, usada pela lista e pela tela):** Parcela (só a próxima em aberto, que é a atrasada
quando há atraso, e "Valor livre"; sem parcelas, não aparece; o "5 de 12" do mockup sai, porque o banco fecha sempre a
mais antiga), Valor, Data (padrão hoje, até hoje), conta ("De qual conta sai o dinheiro" ou
"Para qual conta volta o dinheiro"; padrão a primeira), a chave "Paguei fora do app" ("Recebi fora do app"),
Observação, e no pé "Depois dele: restante R$ x · faltam N parcelas". Valor acima do restante não salva.

**Renegociar (janela):** Novo total, Parcelas (1 a 360), Primeira parcela, Juros (opcional, % ao mês), a prévia e o
texto do mockup.

**Nova dívida:** o formulário de hoje no visual novo.

**Transações:** a linha de um pagamento de dívida não abre a edição: mostra um link "Dívida" para `/debts/:id`
(como "Investimento" faz com aportes).

## Testes e guardas

- As regras numa lib pura (`lib/dividas.ts`) com testes de unidade.
- Teste de texto da migration (como os de Investimentos): coluna, as quatro funções (dono, login, posse, grants), a
  trava com o marcador de sessão.
- As guardas de sempre (`noHardcodedColors`, `estrutura`, `semLovable`, `noFamily`, `flowAdjustments`). As telas
  continuam `pages/Debts.tsx` e `pages/DebtDetail.tsx`.

## O que fica com quem constrói

- A divisão em componentes e hooks (seguindo `components/investimentos/` e `useInvestimentos`).
- Os textos curtos de ajuda e de erro.
- Como mostrar a lista de parcelas em telas estreitas.

## Chamadas minhas (para o Lucas conferir)

- Pagamento sempre de uma conta, a não ser com "Paguei fora do app".
- Gravar por funções do banco (jeito 1), com a transação do pagamento só de leitura no extrato.
- Excluir só sem pagamentos; quitadas e renegociadas ficam no grupo recolhido.
- Renegociar cria uma dívida nova ligada à antiga, que fica Renegociada (sem somar no total).
- Prioridade só aparece quando é Alta ou Urgente, em amarelo.
- Saem os filtros por tipo e por prioridade; fica a aba por direção e o "Ordenar".
- "Me devem" continua separado do Repasse.
- Revisão: a renegociação cria sempre um empréstimo; numa dívida renegociada ou nascida de renegociação o Editar
  muda só nome, outra parte, prioridade e observação.
- Revisão: excluir a dívida nascida de renegociação (sem pagamentos) desfaz a renegociação; a renegociada fica
  congelada.
- Revisão: pagar parcela só a próxima em aberto (ou valor livre), porque o banco fecha sempre a mais antiga.
- Revisão: transações de pagamento antigas, sem ligação, não são religadas; o diagnóstico conta quantas há.
- Revisão: a trava deixa trocar conta, categoria e observação (excluir uma conta continua possível).
