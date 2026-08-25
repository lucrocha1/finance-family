# Integração dos Investimentos ao fluxo de caixa — Design

Data: 2026-08-25 · App: finance-family (React + TS + Vite + Supabase, RLS por usuário)

## Objetivo

Hoje a aba de Investimentos é uma ilha: `amount_invested`/`current_value` são números digitados que não tocam em conta nenhuma, e o investimento não existe no modelo de saldo/projeção. Este design integra investimento ao dinheiro real:

- **Aporte** (pôr dinheiro): sai da conta escolhida e vira "investido".
- **Resgate** (tirar): volta pra conta, reduzindo o investido.
- Investimento é **dinheiro que não quero tocar**: fica **fora do caixa** (Saldo Atual / Caixa Projetado) e aparece num total de **Patrimônio** à parte.

## Decisões do usuário (fixas)

1. Aporte/resgate aparecem no **extrato** como uma **transferência** (debita/credita a conta, fora dos totais de despesa/receita).
2. Investimento fica **fora do caixa**, num **Patrimônio** separado.
3. Investimentos **já cadastrados** ficam como **histórico** (o dinheiro já saiu na vida real; não debitam conta retroativamente).
4. **Abordagem B**: tabela dedicada `investment_movements` + a transação de caixa.
5. **Todos os 4 extras**: histórico no card, card de Patrimônio, ganho realizado, aporte recorrente. Implementação **tudo de uma vez**.

Este design foi validado por uma auditoria adversarial (29 riscos confirmados); as resoluções estão incorporadas abaixo.

---

## Princípio central: o estado do investimento é dirigido por TRIGGER

Espelha o modelo de saldo (`accounts.balance` deriva das transações pagas via `recompute_account_balance`). A mutação do investimento (subir custo-base + gravar movimento + estornar) **acontece num trigger na tabela `transactions`, atrelado ao status pago**, não na RPC de forma incondicional.

Motivo (riscos críticos): um aporte com data futura nasce `pending` (o trigger de saldo ignora data; se nascesse pago debitaria hoje). Se a RPC subisse o investimento na criação, o Patrimônio inflava antes do dinheiro sair, e nada re-subia quando a ocorrência virava paga. Com o trigger, o investimento sobe **exatamente quando a transação vira paga** — cobrindo aporte à-vista, agendado, recorrente e `markPaid`, com um único caminho.

### Trigger `investments_apply_movement` (AFTER INSERT/UPDATE/DELETE em `transactions`, para linhas com `investment_id IS NOT NULL`)

Idempotente, roda na mesma transação do trigger de saldo:

- **Vira paga** (`INSERT` com status=paid, ou `UPDATE` status `pending→paid`): **consolida** o movimento (a linha em `investment_movements` já foi criada pela RPC em estado `pending`, com os deltas prontos) e aplica ao investimento — aporte: `amount_invested += invested_delta`; resgate: `amount_invested -= invested_delta`, `unrealized_pnl -= realized_gain`, `realized_gain_total += realized_gain`. Idempotente: não reaplica se o movimento já está consolidado.
- **Sai de paga** (`UPDATE` status `paid→pending`) ou **`DELETE` de uma paga**: **estorna** o efeito e remove/estorna o movimento.
- **`DELETE` de uma pendente**: remove a linha pendente sem estornar nada (nada foi aplicado).

Como o investimento à-vista, o agendado, o recorrente e o `markPaid` todos passam por "transação vira paga", o trigger é o único ponto que muta o investimento — impossível dessincronizar por caminho de UI.

---

## Modelo de dados

### `transactions` (alteração)
- **+ `investment_id uuid null references investments(id) ON DELETE RESTRICT`.**
- Aporte/resgate = linha `type='transfer'` com `investment_id` preenchido e **`transfer_group_id` NULL** (uma perna só: a conta).
  - Aporte: `transfer_direction='out'` → o trigger de saldo debita a conta.
  - Resgate: `transfer_direction='in'` → o trigger de saldo credita a conta.
- **`CHECK`**: `type <> 'transfer' OR transfer_direction IS NOT NULL` (crítico: sem `direction='in'` o trigger de saldo cai no `else -amount` e o resgate **debitaria** a conta).
- Índice parcial `(investment_id) WHERE investment_id IS NOT NULL`.
- `investment_id` NULL = transferência normal entre 2 contas (comportamento atual intocado).

### `investment_movements` (nova)
`id, investment_id (RESTRICT), account_id, user_id, family_id, kind ('aporte'|'resgate'|'abertura'), amount numeric CHECK(amount>=0), invested_delta numeric, realized_gain numeric, market_value_at numeric null, date date, transaction_id uuid null references transactions(id) ON DELETE RESTRICT, created_at`.
- `CHECK (kind IN ('aporte','resgate','abertura'))`.
- **RLS**: SELECT own-row (`user_id = auth.uid()`). **Sem policy de INSERT/UPDATE/DELETE own-row** — gravação só pela RPC `SECURITY DEFINER` (evita INSERT direto via PostgREST dessincronizando).
- Índices: `(investment_id)`, `(user_id, investment_id)`.

### `investments` (alteração — fonte da verdade dos valores)
- `amount_invested` = **custo-base**, mantido pelos movimentos (não mais digitado quando há movimento).
- **+ `unrealized_pnl numeric not null default 0`** = rendimento não-realizado (marcação a mercado − custo-base).
- **`current_value` = coluna `GENERATED ALWAYS AS (amount_invested + unrealized_pnl) STORED`** — **DERIVADA**, nunca escrita direto. Resolve o "dono-duplo": excluir um aporte não fabrica nem perde valor (sempre reconstruída).
- **+ `realized_gain_total numeric not null default 0`** = ganho realizado acumulado (para retorno total não sumir após resgate).
- `CHECK (amount_invested >= 0)` e `CHECK (current_value >= 0)`.

> Toda leitura existente de `current_value` (summary, distribution, Dashboard) continua funcionando sem mudança. A quick-update de "atualizar valor" passa a gravar `unrealized_pnl = valor_informado − amount_invested` (não mais `current_value`).

---

## RPCs (SECURITY DEFINER, `set search_path = public`)

Toda RPC **valida posse** no início: `investments.user_id = auth.uid()` E `accounts.user_id = auth.uid()`. `raise exception` se não for dono. Grava `user_id = auth.uid()`; deriva `family_id` do registro possuído. (Sem isso, DEFINER ignora RLS e um usuário mexeria em conta/investimento de outro.)

### `invest_contribute(p_investment_id, p_account_id, p_amount, p_date, p_description?)`
1. Valida posse + `p_amount > 0`.
2. Determina status: `p_date <= hoje → 'paid'`, senão `'pending'` (invariante pós-auditoria: pago ⟹ data ≤ hoje).
3. Insere a transfer (`type='transfer'`, `transfer_direction='out'`, `investment_id`, status, "Aporte → <nome>") **e** a linha `investment_movements` em estado `pending` (`kind='aporte'`, `invested_delta = amount`, `realized_gain = 0`, `transaction_id`).
4. O **trigger** consolida o movimento e sobe `amount_invested` **quando a transação está/fica paga**. Pendente (data futura): nada sobe até executar.

### `invest_redeem(p_investment_id, p_account_id, p_amount, p_date, p_market_value)`
1. Valida posse + `p_amount > 0`.
2. **Captura o valor de mercado**: atualiza `unrealized_pnl = p_market_value − amount_invested` (o diálogo pede/pré-preenche `p_market_value = current_value` atual). Agora `current_value = p_market_value`.
3. Valida `p_amount <= current_value`.
4. Calcula (com `V = current_value`, `I = amount_invested`):
   - `invested_delta = round(p_amount * (I / V), 2)`; se `p_amount >= V − ε` (resgate total): `invested_delta = I`, zera exato.
   - `realized_gain = p_amount − invested_delta`.
5. Insere a transfer **paga** (`transfer_direction='in'`, data = hoje, "Resgate ← <nome>") **e** o `investment_movements` `pending` com os deltas (`invested_delta`, `realized_gain`, `market_value_at`). Resgate é **imediato** na v1 (sem agendamento).
6. O **trigger** consolida e aplica: `amount_invested -= invested_delta` (clamp ≥ 0); `unrealized_pnl -= realized_gain`; `realized_gain_total += realized_gain`. `current_value` cai exatamente `p_amount` (patrimônio neutro: +`p_amount` na conta, −`p_amount` no investido). `V=0` com `I>0`: caminho "realizar perda" (`realized_gain = −I`, zera), sem divisão por zero.

### `invest_delete_movement(p_transaction_id)` (estorno "excluir e refazer")
Valida posse; deleta a transação (o trigger de saldo estorna a conta e o trigger de investimento estorna o custo-base/movimento, atomicamente). É o único caminho de exclusão de um aporte/resgate.

### Guard de imutabilidade (banco)
Trigger `BEFORE UPDATE/DELETE` em `transactions`: **rejeita** mutação direta de linha com `investment_id IS NOT NULL`, exceto quando um flag de sessão setado pelas RPCs está presente (`SET LOCAL app.investment_ctx='on'`; o trigger checa `current_setting('app.investment_ctx', true)`). Assim, editar/excluir/marcar-pago pelo fluxo genérico é barrado no banco (RLS sozinha permitiria o dono mutar a própria linha). A quitação de um aporte pendente (`markPaid`/recorrência) também passa por uma RPC (`invest_settle`) que seta o flag e realinha a data, disparando o trigger de bump — nunca um `update status` cru.

---

## Integração com Caixa / Projeção / Fluxo / Patrimônio

### Plumbing (obrigatório — senão a projeção não distingue aporte de transferência normal)
- Adicionar `investment_id` e `transfer_direction` aos SELECT: `cumulativePendingRes` (Dashboard e Transactions), `txCurrent` do Dashboard (alimenta o gráfico) e `paidSinceRes`.
- Adicionar `investment_id`/`transfer_direction` ao tipo `PendingTx` (projectedCash.ts) e `TransactionRow`.

### `computeProjectedCash`
- Conta **somente transferências PENDENTES com `investment_id != null`** (as pagas já estão em `totalBankBalance` — contá-las de novo = dupla contagem). Sinal por direção: `'out'` (aporte) subtrai, `'in'` (resgate) soma. Transfer com `investment_id NULL` (entre contas) continua **neutra**.
- Fórmula: `projected = totalBankBalance + pendingIncome − pendingExpense − cardInvoiceTotal + debtInflow − debtOutflow + Σ(transfers pendentes de investimento: 'in' → +amount, 'out' → −amount)`.
- Expor `investmentInflow`/`investmentOutflow` como campos separados no resultado (não misturar em pendingIncome/Expense) para a UI distinguir.

### Gráfico Fluxo de Caixa (Dashboard)
- **Aba Projetado**: injeta as transfers de investimento **pendentes** (assinadas por direção), como já se faz com fatura/dívida.
- **Aba Realizado (lockstep — crítico p/ fechar no Saldo Atual)**: `paidNetSinceMonthStart` (query `paidSinceRes`) e as mudanças diárias do `flowData` passam a **incluir as transfers de investimento PAGAS** (assinadas por direção), em conjunto — porque `totalBankBalance` já as reflete. Mudar só um dos lados desalinha a curva. Testar o caso "só um aporte pago no mês".

### Patrimônio (novo)
- `Patrimônio = Σ(accounts.balance REAL, pagas) + Σ(current_value REAL)`. **Nunca** compor com Caixa Projetado (senão um aporte pendente derrubaria só um lado).
- Card no Dashboard: Patrimônio total + investido + rendimento total.
- **Neutralidade**: aporte à-vista move dinheiro de bolso (conta −X, investido +X) → Patrimônio inalterado. Aporte pendente não mexe no Patrimônio até executar.

### Rótulo "Variação Prevista"
Trocar o subtítulo fixo "Receitas − despesas pendentes" por "Entradas − saídas previstas", com a saída para investimento discriminada (não é gasto). Opcional: exibir "Patrimônio Projetado" ao lado.

---

## Aporte recorrente (extra 2)

Regra dedicada em **`investment_recurrences`** (`investment_id, account_id, amount, recurrence_type, day, end_date, user_id, family_id`). Um job (pg_cron + espelho no client, reusando a infra de recorrência) **materializa cada ocorrência como uma transfer PENDENTE** com `investment_id`/`transfer_direction` setados (aparece como saída comprometida na projeção). O investimento **só sobe quando cada ocorrência vira paga** (via o trigger), na data dela. Não reusar o `generateRecurrences` genérico cru (ele não copia `investment_id`/`transfer_direction` e o form bloqueia transfer recorrente).

---

## UI

- Card do investimento: botões **Aportar** e **Resgatar** (conta + valor + data; resgate pede o **valor atual de mercado**). Mantém o "Atualizar valor" (rendimento → `unrealized_pnl`).
- **Histórico** de movimentos no card (de `investment_movements`), com o **ganho realizado** por resgate; linha de **abertura** marcada como "sem saída de caixa".
- **Rendimento exibido = retorno total** = `(current_value − amount_invested) + realized_gain_total`; **% sobre o custo-base original** (não cai a 0% após resgate total). Posição totalmente resgatada fica com selo "encerrada" mostrando o resultado histórico.
- Form de criar/editar: quando há movimentos, **trava** os campos "Valor investido" e "Valor atual" (fonte da verdade são os movimentos + quick-update); edita só nome/tipo/instituição/meta/notas. `zod` relaxa `amount_invested` para `min(0)` em posições com movimento.
- Na **lista de Transações**: linha com `investment_id` é **read-only** (sem editar/excluir/marcar-pago), com selo "Investimento" que leva pro card.

---

## Dados existentes / legado

- Cada investimento atual ganha um **movimento de abertura** (`kind='abertura'`, `invested_delta = amount_invested atual`, sem `transaction_id`, sem debitar conta) na migração de backfill. Assim `Σ(invested_delta) == amount_invested` é uma **invariante auditável** (distingue "desync por bug" de "legado"). A linha de abertura é sinalizada como "sem saída de caixa" na UI.
- `unrealized_pnl` inicial = `current_value_atual − amount_invested_atual`.

## Excluir investimento

- **Bloqueado** enquanto houver movimentos: mensagem guiada "Resgate todo o valor antes de excluir" (o resgate total credita a conta e registra o ganho — o caminho correto). Só posição sem movimento (ou legado intocado) pode ser excluída direto.
- FKs **RESTRICT** garantem que o banco recusa apagar/orfanar uma transfer (nunca "inventar" dinheiro via cascade que re-credita a conta). Não reusar o padrão CASCADE de `investment_snapshots` (dado descartável) para FKs de dinheiro.
- Trocar `deleteInvestment` (delete cru) por RPC que pré-checa movimentos.

## Invariantes e testes de regressão

- Após aporte à-vista de X: `conta −X`, `investido +X`, **Patrimônio inalterado**.
- Após resgate de X: `conta +X`, `current_value −X`, `amount_invested −invested_delta`, `realized_gain_total += (X−invested_delta)`, **Patrimônio inalterado**.
- Aporte **futuro/pendente**: Patrimônio inalterado até executar; Caixa Projetado −X; sobe no dia em que vira pago (exatamente uma vez).
- Excluir aporte pago: estorna conta **e** investimento; excluir pendente: sem efeito.
- **Resgate credita a conta** (teste que exercita o `transfer_direction='in'` — aporte não pega esse bug porque `out`/`null` ambos debitam).
- Curva Fluxo Realizado **fecha no Saldo Atual** com "só um aporte pago no mês".
- Autorização: usuário A chamando as RPCs com IDs de B **falha**.
- `Σ(invested_delta) == amount_invested` (incluindo abertura) para toda posição.

## Fora de escopo (v1)

- Rastrear **quantidade/cotas** (eliminaria a dependência de `current_value` no rateio) — mitigado pela captura do valor de mercado no resgate.
- Resgate **agendado** (futuro) com reavaliação: se permitido, a captura de mercado ocorre na execução, não na criação.
