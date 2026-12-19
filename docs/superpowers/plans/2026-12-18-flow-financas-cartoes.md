# Cartões reorganizada — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lista de Cartões e tela do cartão no visual novo, com a regra nova do limite usado (tudo o que não
foi pago) e a aba Benefícios (com contagem dos acessos à sala VIP).

**Architecture:** Regras puras em `src/modules/financas/lib/` (`faturas.ts` novo, `cardSpent.ts` reescrito,
`beneficios.ts` novo), testadas sem tela. Telas finas (`pages/Cards.tsx`, `pages/CardInvoiceDetail.tsx`)
que carregam os dados e passam para componentes em `src/modules/financas/components/cartoes/`. Benefícios
em duas tabelas novas (`card_benefits`, `card_benefit_uses`), lidos por um hook.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem
tipos, RLS por usuário), zod, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md`

## Global Constraints

- Ramo `flow-financas-cartoes`, worktree `.claude/worktrees/flow-cartoes`. Antes da Task 1: `npm ci` na
  worktree e copiar `.env` da pasta principal (não commitar). Nada de push no `main`.
- Textos em pt-BR com acentos. Dinheiro `R$ 1.234,56` (`Intl.NumberFormat("pt-BR", {style:"currency",currency:"BRL"})`), datas `DD/MM` e `DD/MM/AAAA`.
- Cor só pelos tokens (CLAUDE.md, "Regras de cor"): A pagar = `warning`, Vencida = `destructive`, Paga =
  `success`, Aberta/Próxima = cinza; barra de uso por `usageBarClass`; cartão pelo `cardGradient` (o único
  degradê com a cor do cartão). Sem hex nem paleta do Tailwind fora de `lib/` (`noHardcodedColors.test.ts`).
- Painel de vidro `glass` com `rounded-xl`/`rounded-2xl`, nunca `rounded-lg`. Abas com `SegmentedControl`;
  topo com `PageHeader`; vazio com `EmptyState`; carregando com `PageSkeleton`.
- A descrição do pagamento continua exatamente `Pagamento Fatura — <nome do cartão> (<Mês de Ano>)`, mês do
  fechamento, com inicial maiúscula (ex.: `Pagamento Fatura — Nubank (Dezembro de 2026)`).
- Fatura pelo dia do fechamento: `Fecha DD/MM` (aberta, próximas) e `Fechou DD/MM` (fechadas).
- Tabela nova com `user_id` e RLS `user_id = auth.uid()`, sem `family_id`. Módulo não importa outro módulo.
- `pages/Cards.tsx` e `pages/CardInvoiceDetail.tsx` continuam com esses nomes (`estrutura.test.ts`).
- Testes que leem o código de um arquivo que muda de lugar são **atualizados para o arquivo novo, com a
  mesma regra** (lista em cada task). Só sai teste de comportamento que o desenho tira (o aviso de
  reconciliação).
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run`; `npm run lint`;
  `npm run build`.

## Review Focus

1. Dia de fechamento 29–31 em mês curto (fevereiro): o ciclo fecha no último dia do mês, sem pular nem
   repetir dias, e o nome é "Fecha 28/02". → teste em Task 1.
2. Vencimento no mês seguinte ao fechamento (fecha 28, vence 5): "a pagar" até o dia 5 de janeiro, "vencida"
   a partir do dia 6. → teste em Task 1.
3. Duas faturas fechadas não pagas (uma vencida antiga e a recente a pagar): as duas na faixa e no limite; a
   tela abre na mais antiga; a lista mostra a recente com "e mais 1 fatura vencida". → testes em Tasks 1, 2 e 6.
4. "Já paguei fora do app" marca só as compras pendentes daquele ciclo e não chama `pay_card_invoice`; o
   desfazer de uma fatura sem lançamento de pagamento volta as compras sem chamar o RPC. → testes em Tasks 5 e 7.
5. Usos de sala VIP do ano anterior não contam; com "convidado gasta um acesso", os convidados descontam dos
   acessos. → teste em Task 4.

---

### Task 1: Faturas — ciclo, situação, nome e faixa (`lib/faturas.ts`)

**Files:**
- Create: `src/modules/financas/lib/faturas.ts`
- Test: `src/test/faturas.test.ts`

**Interfaces:**
- Consumes: nada novo (a regra de ciclo é a de `getCycleWindow`/`getDueDate` em `CardInvoiceDetail.tsx`).
- Produces:
  ```ts
  export type SituacaoFatura = "aberta" | "proxima" | "a_pagar" | "vencida" | "paga";
  export type Ciclo = { fechamento: string; inicio: string; fim: string; vencimento: string }; // ISO yyyy-mm-dd
  export type CompraFatura = { id: string; amount: number | string | null; date: string; status: string | null };
  export type Fatura = Ciclo & { total: number; pendente: number; compras: number; idsPendentes: string[]; situacao: SituacaoFatura };
  export type PagamentoFatura = { id: string; description: string | null; date: string };
  export const cicloQueFechaEm: (closingDay: number, dueDay: number, ano: number, mes: number) => Ciclo; // mes 0–11
  export const cicloDaData: (closingDay: number, dueDay: number, dataIso: string) => Ciclo;
  export const situacaoDoCiclo: (ciclo: Ciclo, pendente: number, compras: number, hojeIso: string, closingDay: number, dueDay: number) => SituacaoFatura;
  export const montarFaturas: (closingDay: number, dueDay: number, compras: CompraFatura[], hojeIso: string) => Fatura[];
  export const faturaInicial: (faturas: Fatura[]) => Fatura | null;
  export const nomeFatura: (f: Pick<Fatura, "fechamento" | "situacao">) => string;
  export const diasEntre: (deIso: string, ateIso: string) => number;
  export const descricaoPagamento: (nomeCartao: string, fechamentoIso: string) => string;
  export const acharPagamento: (pagamentos: PagamentoFatura[], nomeCartao: string, fechamentoIso: string) => PagamentoFatura | null;
  ```

- [ ] **Step 1: Escrever os testes**

```ts
import { cicloQueFechaEm, cicloDaData, montarFaturas, faturaInicial, nomeFatura, diasEntre, descricaoPagamento, acharPagamento } from "@/modules/financas/lib/faturas";

describe("ciclo", () => {
  it("vai do fechamento anterior até a véspera do fechamento; vence no mesmo mês quando vence depois de fechar", () =>
    expect(cicloQueFechaEm(12, 20, 2026, 11)).toEqual({ fechamento: "2026-12-12", inicio: "2026-11-12", fim: "2026-12-11", vencimento: "2026-12-20" }));
  it("vence no mês seguinte quando o dia de vencimento é menor que o de fechamento", () =>
    expect(cicloQueFechaEm(28, 5, 2026, 11)).toEqual({ fechamento: "2026-12-28", inicio: "2026-11-28", fim: "2026-12-27", vencimento: "2027-01-05" }));
  it("dia 31 fecha no último dia de fevereiro, sem buraco entre ciclos", () => {
    expect(cicloQueFechaEm(31, 10, 2027, 1)).toEqual({ fechamento: "2027-02-28", inicio: "2027-01-31", fim: "2027-02-27", vencimento: "2027-03-10" });
    expect(cicloQueFechaEm(31, 10, 2027, 2).inicio).toBe("2027-02-28");
  });
  it("compra no dia do fechamento já é da fatura seguinte", () => {
    expect(cicloDaData(12, 20, "2026-12-12").fechamento).toBe("2027-01-12");
    expect(cicloDaData(12, 20, "2026-12-11").fechamento).toBe("2026-12-12");
  });
});

describe("montarFaturas", () => {
  const c = (id: string, date: string, amount: number, status = "pending") => ({ id, date, amount, status });
  const hoje = "2026-12-18";
  it("situação: paga, a pagar, aberta e próxima; a aberta aparece mesmo vazia", () => {
    const f = montarFaturas(12, 20, [c("a", "2026-11-01", 100, "paid"), c("b", "2026-12-05", 2340.18), c("p", "2027-01-20", 200)], hoje);
    expect(f.map((x) => [x.fechamento, x.situacao, x.total])).toEqual([
      ["2026-11-12", "paga", 100], ["2026-12-12", "a_pagar", 2340.18], ["2027-01-12", "aberta", 0], ["2027-02-12", "proxima", 200],
    ]);
    expect(f[1].idsPendentes).toEqual(["b"]);
  });
  it("depois do vencimento a fechada não paga é vencida; vence no mês seguinte conta até o dia 5", () => {
    expect(montarFaturas(28, 5, [c("x", "2026-12-10", 50)], "2027-01-05")[0].situacao).toBe("a_pagar");
    expect(montarFaturas(28, 5, [c("x", "2026-12-10", 50)], "2027-01-06")[0].situacao).toBe("vencida");
  });
  it("fechada não paga aparece de qualquer data; paga só dos últimos 12 meses", () => {
    const f = montarFaturas(12, 20, [c("velha", "2024-03-01", 10), c("pagaVelha", "2025-06-01", 10, "paid"), c("pagaNova", "2026-01-01", 10, "paid")], hoje);
    expect(f.map((x) => x.fechamento)).toEqual(["2024-03-12", "2026-01-12", "2027-01-12"]);
  });
  it("abre na fechada não paga mais antiga; sem nenhuma, na aberta", () => {
    const f = montarFaturas(12, 20, [c("v", "2026-10-20", 30), c("b", "2026-12-05", 40)], hoje);
    expect(faturaInicial(f)?.fechamento).toBe("2026-11-12");
    expect(faturaInicial(montarFaturas(12, 20, [], hoje))?.situacao).toBe("aberta");
  });
});

it("nome pelo dia do fechamento", () => {
  expect(nomeFatura({ fechamento: "2026-12-12", situacao: "a_pagar" })).toBe("Fechou 12/12");
  expect(nomeFatura({ fechamento: "2027-01-12", situacao: "aberta" })).toBe("Fecha 12/01");
});
it("dias entre datas", () => { expect(diasEntre("2026-12-18", "2026-12-20")).toBe(2); expect(diasEntre("2026-12-18", "2026-12-12")).toBe(-6); });
it("a descrição do pagamento continua a de antes (o desfazer procura por ela)", () =>
  expect(descricaoPagamento("Nubank", "2026-12-12")).toBe("Pagamento Fatura — Nubank (Dezembro de 2026)"));
it("acha o pagamento da fatura pela descrição", () => {
  const p = [{ id: "1", description: "Pagamento Fatura — Nubank (Novembro de 2026)", date: "2026-11-19" }, { id: "2", description: "Pagamento Fatura — Nubank (Dezembro de 2026)", date: "2026-12-19" }];
  expect(acharPagamento(p, "Nubank", "2026-12-12")?.id).toBe("2");
  expect(acharPagamento(p, "Itaú", "2026-12-12")).toBeNull();
});
```

- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/faturas.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar `lib/faturas.ts`** com as assinaturas acima. Datas só em ISO local (sem fuso: montar
  `yyyy-mm-dd` à mão, como `toISODate`). `situacaoDoCiclo`: fechamento do ciclo igual ao do `cicloDaData(hoje)` →
  `aberta`; maior → `proxima`; menor → `pendente > 0 ? (hoje > vencimento ? "vencida" : "a_pagar") : "paga"`.
  `montarFaturas` agrupa por `cicloDaData`, soma `total` (todas), `pendente` e `idsPendentes` (`status !== "paid"`),
  aplica o filtro da faixa do desenho (fechada não paga de qualquer data; fechada paga com compra e fechamento
  ≥ hoje − 12 meses; a aberta sempre; próxima com compra) e ordena por fechamento. `descricaoPagamento` usa o
  mês de `fechamento` com `toLocaleDateString("pt-BR", { month: "long", year: "numeric" })` e a primeira letra
  maiúscula. `acharPagamento` compara a descrição inteira.
- [ ] **Step 4: Rodar e ver passar** — mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/faturas.ts src/test/faturas.test.ts && git commit -m "feat(financas): faturas pelo dia do fechamento"`

### Task 2: Regra nova do limite usado, em todo lugar

**Files:**
- Modify: `src/modules/financas/lib/cardSpent.ts` (reescrever)
- Modify: `src/modules/financas/pages/Dashboard.tsx:97-142`, `src/modules/financas/components/visao-geral/CartoesPanel.tsx`
- Modify (só tirar o que usa o "em atraso"): `src/modules/financas/pages/Cards.tsx` (quadro "Reconciliação
  pendente" e aviso por cartão), `src/modules/financas/pages/CardInvoiceDetail.tsx` (chip "Atraso" e o
  `virtualToday`: o limite passa a ser o de hoje)
- Test: `src/test/cardSpent.test.ts` (novo), `src/test/visaoGeral.test.tsx` (CartoesPanel), `src/test/flowAdjustments.test.ts`

**Interfaces:**
- Consumes: `cicloDaData`, `situacaoDoCiclo`, `diasEntre` (Task 1).
- Produces (mesmos nomes de entrada `CardSpentInput`, `CardCommitment`, `computeSpentByCard(cards, commitments, today?: Date)`):
  ```ts
  export type FaturaNaoPaga = { fechamento: string; vencimento: string; pendente: number; situacao: "a_pagar" | "vencida" };
  export type CardSpentResult = {
    cardId: string; spent: number; closedPending: number; openPending: number;
    futureCycles: number; futureCount: number; unpaidInvoices: FaturaNaoPaga[]; // mais antiga primeiro
    limit: number; available: number; ratio: number;
  };
  ```
  Visão geral: `CardOverview` perde `overdue`/`overdueCount` e ganha
  `faturaFechada: { pendente: number; vencimento: Date; situacao: "a_pagar" | "vencida"; diasAteVencer: number } | null`
  (pendente = soma das fechadas não pagas; vencimento e situação = da mais antiga). `OpenInvoice.invoiceEnd`
  vira `closesOn` (o dia do fechamento). `CartoesPanel` recebe só `cards` (sai `totalOverdue`).

- [ ] **Step 1: Testes da regra** (`src/test/cardSpent.test.ts`; cartão `{ id: "n", credit_limit: 8000, closing_day: 12, due_day: 20 }`, hoje `new Date(2026, 11, 18)`):

```ts
it("fatura fechada não vencida conta no limite", () => {
  const r = run([pend("2026-12-05", 2340.18), pend("2026-12-15", 418.9), pend("2027-01-20", 200, { is_installment: true })]);
  expect(r.spent).toBeCloseTo(2959.08); expect(r.closedPending).toBeCloseTo(2340.18); expect(r.openPending).toBeCloseTo(418.9);
  expect(r.futureCycles).toBe(200); expect(r.available).toBeCloseTo(5040.92);
  expect(r.unpaidInvoices).toEqual([{ fechamento: "2026-12-12", vencimento: "2026-12-20", pendente: 2340.18, situacao: "a_pagar" }]);
});
it("fatura vencida também conta, como no banco", () => { /* hoje 2026-12-21 → situacao "vencida", spent inclui */ });
it("assinatura e compra avulsa de ciclos futuros não contam; compra paga não conta", () => { /* is_recurring futura, avulsa futura, status paid → spent 0 */ });
it("duas faturas não pagas aparecem em ordem, a antiga vencida", () => { /* 2026-10-20 e 2026-12-05 → ["2026-11-12" vencida, "2026-12-12" a_pagar] */ });
it("acima do limite: disponível zero e 100%", () => { /* limite 1000, 1200 pendente → available 0, ratio 100 */ });
it("cartão sem dia de fechamento: tudo pendente conta como aberta", () => { /* closing_day 0 → openPending = soma, unpaidInvoices [] */ });
```
  (Escrever os corpos com os valores dos comentários; `pend(date, amount, extra?)` monta um `CardCommitment` pendente do cartão "n".)
- [ ] **Step 2: Testes da Visão geral** em `src/test/visaoGeral.test.tsx` (`describe("CartoesPanel")`): a fábrica passa a
  `faturaFechada: null` e `openInvoice.closesOn`; novos casos:
  - com `faturaFechada: { pendente: 2340.18, vencimento: new Date(2026, 11, 20), situacao: "a_pagar", diasAteVencer: 2 }`
    aparecem "Fatura fechada", "R$ 2.340,18" e "A pagar" com `text-warning`; com `situacao: "vencida"` o selo "Vencida" tem `text-destructive`;
  - `queryByText(/Reconciliação pendente/)` e `queryByText(/ciclos passados/)` são nulos;
  - "Fecha" mostra o dia do fechamento: `closesOn: new Date(2026, 11, 21)` → aparece "21/12".
  Em `src/test/flowAdjustments.test.ts`, apagar o caso "o aviso de compras de ciclos passados no cartão é amarelo" (o aviso sai pelo desenho).
- [ ] **Step 3: Rodar e ver falhar** — `npx vitest run src/test/cardSpent.test.ts src/test/visaoGeral.test.tsx`. Expected: FAIL.
- [ ] **Step 4: Implementar.** `computeSpentByCard`: para cada compra pendente do cartão, `cicloDaData`; ciclo
  com fechamento menor que o aberto → fechadas (agrupar por ciclo para `unpaidInvoices`, situação por
  `situacaoDoCiclo`); igual → aberta; maior → só `is_installment` conta (recorrente: `is_recurring` ou
  `recurrence_parent_id`). Dias inválidos (≤ 0) → tudo em `openPending`. `Dashboard.tsx`: `openInvoice` pela
  `cicloDaData` de hoje (`closesOn` = fechamento), `faturaFechada` a partir de `unpaidInvoices`; tirar `totalOverdue`.
  `CartoesPanel`: "Fecha" com `closesOn`; linha "Fatura fechada R$ X · vence DD/MM" com selo (A pagar amarelo,
  Vencida vermelho), levando a `/cards/:id`; tirar o aviso e o quadro de reconciliação. `Cards.tsx` e
  `CardInvoiceDetail.tsx`: apagar o que lia `overdue`/`currentCycle`; no detalhe, chamar sem `virtualToday`.
- [ ] **Step 5: Rodar tudo** — `npx vitest run && npm run build`. Expected: PASS e build ok.
- [ ] **Step 6: Commit** — `git add -A src && git commit -m "feat(financas): limite usado conta tudo o que não foi pago"`

### Task 3: Banco dos benefícios (migration)

**Files:**
- Create: `supabase/migrations/20261218090000_card_benefits.sql`
- Test: `src/test/migrationCardBenefits.test.ts`

**Interfaces:** Produces as tabelas `card_benefits(id, user_id, card_id, tipo, dados, linhas, observacao, created_at, updated_at)`
e `card_benefit_uses(id, user_id, benefit_id, usado_em, lugar, convidados, created_at)` do desenho (seção "Banco").

- [ ] **Step 1: Teste** (`// @vitest-environment node`, lê o SQL sem comentários, como `migrationTarefas.test.ts`):
  - começa com `begin;` e termina com `notify pgrst, 'reload schema';\s*commit;`;
  - `create table public.card_benefits` com `card_id uuid not null references public.cards (id) on delete cascade`,
    `check (tipo in ('sala_vip','anuidade','pontos','seguros','outros'))`, `unique (card_id, tipo)`,
    `jsonb_typeof(linhas) = 'array'`, `jsonb_typeof(dados) = 'object'`, `char_length(observacao) <= 280`;
  - `create table public.card_benefit_uses` com `benefit_id uuid not null references public.card_benefits (id) on delete cascade`,
    `convidados int not null default 0 check (convidados between 0 and 20)`, `char_length(lugar) <= 60`;
  - as duas com `enable row level security` e quatro políticas (`select`, `insert`, `update`, `delete`) com
    `user_id = auth.uid()`; o `insert`/`update` de `card_benefits` confere `exists (select 1 from public.cards c where c.id = card_id and c.user_id = auth.uid())`,
    e o de `card_benefit_uses` o mesmo com `public.card_benefits b where b.id = benefit_id`;
  - gatilho `before update on public.card_benefits` com `set_updated_at_timestamp()`; índices em `card_id` e em `(benefit_id, usado_em)`;
  - não cita `family_id`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/migrationCardBenefits.test.ts`. Expected: FAIL.
- [ ] **Step 3: Escrever a migration** no molde de `20261217150000_tarefas_projetos.sql` (cabeçalho com o que é,
  o desenho, "Aplicar ANTES de publicar o app novo" e o diagnóstico: `to_regclass('public.card_benefits')` nulo
  e `to_regprocedure('public.set_updated_at_timestamp()')` não nulo).
- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.
- [ ] **Step 5: Commit** — `git add supabase/migrations/20261218090000_card_benefits.sql src/test/migrationCardBenefits.test.ts && git commit -m "feat(financas): tabelas dos benefícios do cartão"`

### Task 4: Regras dos benefícios (`lib/beneficios.ts`)

**Files:**
- Create: `src/modules/financas/lib/beneficios.ts`
- Test: `src/test/beneficios.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const TIPOS_BENEFICIO = ["sala_vip", "anuidade", "pontos", "seguros", "outros"] as const;
  export type TipoBeneficio = (typeof TIPOS_BENEFICIO)[number];
  export const ROTULO_BENEFICIO: Record<TipoBeneficio, string>; // Sala VIP, Anuidade, Pontos, Seguros e assistências, Outros
  export type LinhaBeneficio = { nome: string; detalhe: string };
  export type DadosSalaVip = { programa?: string; acessosPorAno: number; convidadosPorAno?: number; convidadoGastaAcesso: boolean };
  export type DadosAnuidade = { valor?: string; isencaoMinimo?: number };
  export type DadosPontos = { programa?: string; acumulo?: string; validade?: string; saldo?: number; saldoEm?: string };
  export type Beneficio = { id: string; card_id: string; tipo: TipoBeneficio; dados: Record<string, unknown>; linhas: LinhaBeneficio[]; observacao: string | null };
  export type UsoSalaVip = { id: string; benefit_id: string; usado_em: string; lugar: string | null; convidados: number };
  export const linhasSchema: z.ZodType<LinhaBeneficio[]>;           // até 20; nome 1–60 (trim), detalhe 0–120
  export const dadosSchema: (tipo: TipoBeneficio) => z.ZodTypeAny;  // sala_vip: acessosPorAno int 0–99 obrigatório, convidadosPorAno int 0–99 opcional
  export const usoSchema: z.ZodType<{ usado_em: string; lugar: string | null; convidados: number }>; // lugar até 60, convidados 0–20
  export const lerSalaVip: (dados: unknown) => DadosSalaVip;        // inválido → { acessosPorAno: 0, convidadoGastaAcesso: false }
  export const lerAnuidade: (dados: unknown) => DadosAnuidade;
  export const lerPontos: (dados: unknown) => DadosPontos;
  export const contagemSalaVip: (d: DadosSalaVip, usos: UsoSalaVip[], ano: number) => {
    usados: number; restantes: number; acimaDoGratis: number; convidadosLevados: number;
    convidadosRestantes: number | null; ultimoUso: UsoSalaVip | null; renovaEm: string };
  export const progressoAnuidade: (minimo: number | undefined, totalFaturaAberta: number) => { pct: number; falta: number; isenta: boolean } | null;
  export const ordenarBeneficios: (b: Beneficio[]) => Beneficio[];
  export const tiposLivres: (b: Beneficio[]) => TipoBeneficio[];
  export const saldoEmAoSalvar: (novo: DadosPontos, anterior: DadosPontos | null, hojeIso: string) => DadosPontos; // saldo mudou → saldoEm = hoje
  ```

- [ ] **Step 1: Testes**

```ts
const uso = (usado_em: string, convidados = 0, lugar: string | null = null) => ({ id: usado_em, benefit_id: "b", usado_em, lugar, convidados });
it("sala VIP: conta só o ano, mostra o último uso e quando renova", () => {
  const r = contagemSalaVip({ acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false }, [uso("2025-11-03"), uso("2026-09-12", 0, "Guarulhos")], 2026);
  expect(r).toMatchObject({ usados: 1, restantes: 3, acimaDoGratis: 0, convidadosRestantes: 2, renovaEm: "2027-01-01" });
  expect(r.ultimoUso?.lugar).toBe("Guarulhos");
});
it("convidado que gasta acesso desconta dos acessos e some a cota de convidados", () => {
  const r = contagemSalaVip({ acessosPorAno: 4, convidadoGastaAcesso: true }, [uso("2026-03-01", 2)], 2026);
  expect(r).toMatchObject({ usados: 1, restantes: 1, convidadosRestantes: null });
});
it("passar do grátis aparece como acima do grátis", () =>
  expect(contagemSalaVip({ acessosPorAno: 1, convidadoGastaAcesso: false }, [uso("2026-01-01"), uso("2026-02-01")], 2026)).toMatchObject({ restantes: 0, acimaDoGratis: 1 }));
it("anuidade: quanto falta e quando fica isenta; sem mínimo, sem barra", () => {
  expect(progressoAnuidade(5000, 418.9)).toEqual({ pct: expect.closeTo(8.378, 2), falta: expect.closeTo(4581.1, 2), isenta: false });
  expect(progressoAnuidade(5000, 5200)).toEqual({ pct: 100, falta: 0, isenta: true });
  expect(progressoAnuidade(undefined, 100)).toBeNull(); expect(progressoAnuidade(0, 100)).toBeNull();
});
it("dados quebrados viram o padrão", () => expect(lerSalaVip({ acessosPorAno: "x" })).toEqual({ acessosPorAno: 0, convidadoGastaAcesso: false }));
it("linhas: nome obrigatório, até 20", () => {
  expect(linhasSchema.safeParse([{ nome: " ", detalhe: "" }]).success).toBe(false);
  expect(linhasSchema.safeParse(Array.from({ length: 21 }, () => ({ nome: "a", detalhe: "" }))).success).toBe(false);
});
it("ordem fixa e tipos que faltam", () => {
  const b = (tipo: TipoBeneficio) => ({ id: tipo, card_id: "c", tipo, dados: {}, linhas: [], observacao: null });
  expect(ordenarBeneficios([b("outros"), b("sala_vip")]).map((x) => x.tipo)).toEqual(["sala_vip", "outros"]);
  expect(tiposLivres([b("sala_vip")])).toEqual(["anuidade", "pontos", "seguros", "outros"]);
});
it("saldo de pontos guarda a data quando muda", () => {
  expect(saldoEmAoSalvar({ saldo: 48300 }, { saldo: 40000, saldoEm: "2026-11-01" }, "2026-12-18").saldoEm).toBe("2026-12-18");
  expect(saldoEmAoSalvar({ saldo: 40000 }, { saldo: 40000, saldoEm: "2026-11-01" }, "2026-12-18").saldoEm).toBe("2026-11-01");
});
```
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/beneficios.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implementar `lib/beneficios.ts`** (zod; `pct` = `min(total / minimo × 100, 100)`).
- [ ] **Step 4: Rodar e ver passar.** Expected: PASS.
- [ ] **Step 5: Commit** — `git add src/modules/financas/lib/beneficios.ts src/test/beneficios.test.ts && git commit -m "feat(financas): regras dos benefícios do cartão"`

### Task 5: Peças comuns do cartão

**Files:**
- Create em `src/modules/financas/components/cartoes/`: `MiniCartao.tsx`, `SituacaoChip.tsx`, `LimiteBarra.tsx`,
  `PagarFaturaDialog.tsx`, `CartaoFormDialog.tsx`
- Modify: `src/modules/financas/pages/Cards.tsx` (o formulário sai para `CartaoFormDialog`),
  `src/modules/financas/pages/CardInvoiceDetail.tsx` (o pagamento sai para `PagarFaturaDialog`)
- Test: `src/test/cartoesTela.test.tsx` (novo); atualizar `entityColorInserts.test.ts` (Cards.tsx → `CartaoFormDialog.tsx`),
  `migrationDropPayCardInvoiceAntiga.test.ts` (CardInvoiceDetail.tsx → `PagarFaturaDialog.tsx`),
  `flowAdjustments.test.ts` ("pinta o cartão com a cor dele": os dois arquivos → `MiniCartao.tsx`),
  `usageBar.test.ts` (Cards.tsx e CardInvoiceDetail.tsx → `LimiteBarra.tsx`)

**Interfaces:**
- Consumes: `Fatura`, `descricaoPagamento` (Task 1); `CardSpentResult` (Task 2).
- Produces:
  ```ts
  export type CartaoBase = { id: string; name: string; brand: string | null; color: string | null; last4: string | null; credit_limit: number | null; closing_day: number | null; due_day: number | null };
  MiniCartao({ cartao: CartaoBase; tamanho?: "md" | "sm" })            // md 196×122 na lista; sm 112×70 no cabeçalho; backgroundImage: cardGradient(color, brand)
  SituacaoChip({ situacao: SituacaoFatura })                            // "A pagar" warning, "Vencida" destructive, "Paga" success, "Aberta"/"Próxima" cinza
  LimiteBarra({ resultado: CardSpentResult; compacto?: boolean })       // barra usageBarClass(ratio); "Usado R$ X de R$ Y"; "Disponível R$ Z"; divisão "fechada · aberta · parcelas futuras" só com o que tem valor; acima do limite "Limite estourado em R$ X" (destructive)
  PagarFaturaDialog({ open, onOpenChange, cartao: { id: string; name: string }, fatura: Fatura | null, contas: { id: string; name: string }[], hojeIso: string, onPago: () => void })
  CartaoFormDialog({ open, onOpenChange, editando: CartaoBase | null, onSalvo: () => void })
  ```

- [ ] **Step 1: Testes** (`vi.mock("@/integrations/supabase/client", ...)` com `rpc` e `from().update().in()` como `vi.fn` que resolvem `{ error: null }`):
  - `MiniCartao` mostra "Nubank", "•••• 4821" e "fecha dia 12 · vence dia 20"; o elemento tem `style.backgroundImage` com `linear-gradient`.
  - `SituacaoChip`: "A pagar" tem `text-warning`, "Vencida" `text-destructive`, "Paga" `text-success`.
  - `LimiteBarra` com `{ spent: 3959.08, limit: 8000, available: 4040.92, closedPending: 2340.18, openPending: 418.9, futureCycles: 1200, ratio: 49.49, ... }`
    mostra "R$ 3.959,08", "R$ 4.040,92" e "fechada R$ 2.340,18 · aberta R$ 418,90 · parcelas futuras R$ 1.200,00"; com `openPending: 0` a parte "aberta" some.
  - `PagarFaturaDialog` com a fatura `{ fechamento: "2026-12-12", pendente: 2340.18, idsPendentes: ["t1", "t2"], ... }`, contas `[{ id: "a1", name: "Itaú" }]`,
    hoje "2026-12-18": "Confirmar pagamento" chama `rpc("pay_card_invoice", { p_description: "Pagamento Fatura — Nubank (Dezembro de 2026)", p_amount: 2340.18, p_date: "2026-12-18", p_account_id: "a1", p_pending_ids: ["t1", "t2"] })`;
    marcando "Já paguei fora do app" chama `from("transactions").update({ status: "paid" }).in("id", ["t1", "t2"])` e não chama `rpc`; em ambos chama `onPago`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/cartoesTela.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar os componentes.** `PagarFaturaDialog`: conta (Select, a primeira por padrão; sem conta →
  "Nenhuma conta cadastrada..." como hoje), valor fixo, data (hoje), opção "Já paguei fora do app" (Switch ou
  Checkbox) com a dica "Marca as compras como pagas sem tirar dinheiro de nenhuma conta." (com a opção, conta e data
  somem); toasts "Fatura paga!" e "Fatura marcada como paga". Classes de campo de `components/transacoes/formulario.ts`.
  `CartaoFormDialog`: o formulário de `Cards.tsx` como está (zod, `color: parsed.data.color`, fallback `last4`/`last_digits`,
  excluir desvinculando as transações), no visual de `formulario.ts`.
- [ ] **Step 4: Atualizar os testes de código listados em Files** e rodar tudo — `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): peças comuns da tela de cartões"`

### Task 6: Lista de Cartões (`/cards`)

**Files:**
- Create: `src/modules/financas/components/cartoes/CartoesResumo.tsx`, `src/modules/financas/components/cartoes/CartaoLinha.tsx`
- Modify: `src/modules/financas/pages/Cards.tsx` (reescrever a tela)
- Test: `src/test/cartoesTela.test.tsx`

**Interfaces:**
- Consumes: Tasks 1, 2 e 5.
- Produces:
  ```ts
  CartoesResumo({ limiteTotal: number; usado: number; disponivel: number; cartoes: number; aPagar: number; vencidas: number; proximoVencimentoEmDias: number | null })
  CartaoLinha({ cartao: CartaoBase; limite: CardSpentResult; aberta: Fatura; fechada: Fatura | null; maisVencidas: { quantidade: number; valor: number };
                pagoEm: string | null; onPagar: (f: Fatura) => void; onEditar: () => void })
  ```
  `fechada` = a fatura fechada mais recente com compra (de `montarFaturas`); `maisVencidas` = as outras fechadas não pagas.

- [ ] **Step 1: Testes**
  - `CartoesResumo` com `{ limiteTotal: 26000, usado: 8580.83, disponivel: 17419.17, cartoes: 3, aPagar: 3445.48, vencidas: 1, proximoVencimentoEmDias: 2 }`
    mostra "R$ 26.000,00", "3 cartões", "R$ 8.580,83", "R$ 17.419,17", "67% do limite", "R$ 3.445,48" e "1 vencida · próxima vence em 2 dias".
  - `CartaoLinha` com fechada a pagar: "Fatura fechada", "A pagar", "Fechou 12/12 · vence 20/12", "em 2 dias" e o botão "Pagar fatura"
    (clicar chama `onPagar` com a fatura); fechada paga com `pagoEm: "2026-12-03"`: "Última fatura", "Paga", "paga em 03/12" e sem botão;
    paga sem `pagoEm`: "marcada como paga"; vencida: selo "Vencida" e "venceu 12/12"; com `maisVencidas: { quantidade: 1, valor: 1105.3 }`:
    link "e mais 1 fatura vencida (R$ 1.105,30)" para `/cards/c1`; aberta: "Fatura aberta", "Fecha 12/01" e "6 compras"; link "Ver faturas" para `/cards/c1`;
    botão "Editar Nubank" chama `onEditar`.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** `Cards.tsx`: `PageHeader` (descrição "Faturas e limite de cada cartão.", ação "Novo cartão");
  carrega cartões, contas, compras dos cartões (`type = expense`, `card_id` nos cartões) com `date ≥ hoje − 13 meses`
  mais as pendentes mais antigas que isso (duas consultas com `fetchAllRows`, colunas `id, card_id, amount, status, date,
  is_recurring, recurrence_parent_id, is_installment`) e os pagamentos (`is_invoice_payment = true`, mesmo corte;
  `id, description, date`). Por cartão: `montarFaturas`, `computeSpentByCard`, `acharPagamento` para `pagoEm`.
  Linhas em ordem de nome; rodapé com o texto do desenho; `PageSkeleton` ao carregar; `EmptyState` sem cartão;
  `CartaoFormDialog` e `PagarFaturaDialog` (recarrega ao pagar). Celular: a linha empilha (`flex-wrap`).
- [ ] **Step 4: Rodar tudo** — `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): lista de cartões reorganizada"`

### Task 7: Tela do cartão — cabeçalho, abas e aba Faturas

**Files:**
- Create em `components/cartoes/`: `CartaoCabecalho.tsx`, `FaturasFaixa.tsx`, `FaturaResumo.tsx`, `FaturaCompras.tsx`,
  `FaturaCategorias.tsx`, `CompraEditDialog.tsx`
- Modify: `src/modules/financas/pages/CardInvoiceDetail.tsx` (reescrever)
- Test: `src/test/cartoesTela.test.tsx`; atualizar `repasses.test.ts` (o caso "a fatura do cartão edita o repasse...":
  `select` com `repasse_id, repasse_pessoa` continua em `CardInvoiceDetail.tsx`; `formSchema(Boolean(editing.repasse_id))`,
  `category_id: editing.repasse_id ? null : parsed.data.categoryId` e "Fica fora do resultado do mês." em `CompraEditDialog.tsx`;
  `` `Repasse · ${tx.repasse_pessoa`` `` em `FaturaCompras.tsx`) e `flowAdjustments.test.ts` ("mostra Pendente em amarelo":
  CardInvoiceDetail.tsx → `CompraEditDialog.tsx`)

**Interfaces:**
- Consumes: Tasks 1, 2, 5.
- Produces:
  ```ts
  CartaoCabecalho({ cartao: CartaoBase; limite: CardSpentResult; onEditar: () => void })
  FaturasFaixa({ faturas: Fatura[]; escolhida: string /* fechamento */; onEscolher: (fechamento: string) => void })
  FaturaResumo({ fatura: Fatura; hojeIso: string; pagoEm: string | null; ocupado: boolean; onPagar: () => void; onDesfazer: () => void })
  FaturaCompras({ compras: CompraLinha[]; total: number; onEditar: (c: CompraLinha) => void })
  FaturaCategorias({ compras: CompraLinha[] })
  CompraEditDialog({ compra: CompraLinha | null; categorias: { id: string; name: string }[]; onOpenChange: (v: boolean) => void; onSalvo: () => void })
  export type CompraLinha = { id: string; description: string | null; amount: number; date: string; status: string | null; category_id: string | null;
    notes: string | null; repasse_id: string | null; repasse_pessoa: string | null; categories: { id: string; name: string } | { id: string; name: string }[] | null };
  ```

- [ ] **Step 1: Testes**
  - `FaturasFaixa`: um botão por fatura com o nome ("Fechou 12/12", "Fecha 12/01"), o total e o selo; a escolhida tem `aria-pressed="true"`; clicar chama `onEscolher("2027-01-12")`.
  - `FaturaResumo`: a pagar → "Fatura · fechou 12/12", "R$ 2.340,18", "20/12", "em 2 dias", "9 compras" e "de 12/11 a 11/12" (inicio e fim) e botão "Pagar fatura";
    aberta → "Fatura · fecha 12/01" e sem "Pagar fatura"; próxima → sem "Pagar fatura"; paga → "Desfazer pagamento" e "Paga em 19/12" (ou "Marcada como paga" sem `pagoEm`).
  - `FaturaCompras`: "Notebook (3/10)" vira "Notebook" com o selo "3/10" (`splitInstallmentSuffix`); repasse mostra "Repasse · Mãe"; pé "Total da fatura R$ 2.340,18";
    clicar na linha chama `onEditar`.
  - `FaturaCategorias`: 7 categorias viram 5 barras e "Outros (2)"; repasses somam como "Repasses"; mostra a nota "Repasse aparece na fatura, mas fica fora do resultado do mês."
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** `CardInvoiceDetail.tsx`: "← Cartões" e "Editar cartão" (`CartaoFormDialog`); `CartaoCabecalho`
  (`PageHeader` com `title` = nome); `SegmentedControl` "Faturas" / "Benefícios N" ligado a `useSearchParams` (`?aba=beneficios`;
  outro valor = Faturas); carga: cartão, categorias de despesa, contas, compras do cartão (mesmo corte da Task 6, colunas da
  tabela + `repasse_id, repasse_pessoa, categories(id, name, color)`), pagamentos; `montarFaturas` + `faturaInicial` ao carregar;
  `FaturasFaixa` (rola de lado, `overflow-x-auto`, a escolhida visível ao abrir), `FaturaResumo`, `FaturaCompras` e `FaturaCategorias`
  lado a lado (empilham no celular), `CompraEditDialog` (edição de hoje: não grava `status`). **Desfazer:** `acharPagamento`
  achou → `rpc("undo_card_invoice_payment", { p_card_id, p_cycle_start: fatura.inicio, p_cycle_end: fatura.fim, p_payment_description: descricaoPagamento(...) })`;
  não achou → `from("transactions").update({ status: "pending" }).eq("card_id", id).eq("type", "expense").gte("date", inicio).lte("date", fim)`.
  A aba Benefícios entra na Task 8 (até lá, a aba mostra o `EmptyState`).
- [ ] **Step 4: Teste do desfazer** em `cartoesTela.test.tsx` para a função que a tela usa, extraída em `components/cartoes/desfazerPagamento.ts`:
  `desfazerPagamento({ cartao, fatura, pagamentos })` com pagamento achado chama o RPC com os quatro parâmetros; sem pagamento chama o
  `update` com `status: "pending"` e não chama o RPC. Rodar e ver falhar, implementar, rodar e ver passar.
- [ ] **Step 5: Rodar tudo** — `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 6: Commit** — `git add -A src && git commit -m "feat(financas): tela do cartão com a faixa de faturas"`

### Task 8: Aba Benefícios

**Files:**
- Create: `src/modules/financas/hooks/useBeneficios.ts`; em `components/cartoes/`: `BeneficiosView.tsx`, `BeneficioBloco.tsx`,
  `BeneficioDialog.tsx`, `UsoSalaVipDialog.tsx`
- Modify: `src/modules/financas/pages/CardInvoiceDetail.tsx` (liga a aba e o número na aba)
- Test: `src/test/cartoesBeneficios.test.tsx`

**Interfaces:**
- Consumes: Task 4 (tudo), `Fatura` da aberta (Task 1) para a anuidade.
- Produces:
  ```ts
  useBeneficios(cardId: string | undefined, ano: number): {
    beneficios: Beneficio[]; usos: UsoSalaVip[]; carregando: boolean; erro: boolean;
    salvar: (b: { id?: string; tipo: TipoBeneficio; dados: Record<string, unknown>; linhas: LinhaBeneficio[]; observacao: string | null }) => Promise<boolean>;
    excluir: (id: string) => Promise<boolean>;
    registrarUso: (benefitId: string, uso: { usado_em: string; lugar: string | null; convidados: number }) => Promise<boolean>;
    excluirUso: (id: string) => Promise<boolean>; recarregar: () => Promise<void> }
  BeneficiosView({ beneficios, usos, erro, carregando, totalFaturaAberta: number, ano: number, hojeIso: string, onSalvar, onExcluir, onRegistrarUso, onExcluirUso })
  BeneficioBloco({ beneficio: Beneficio; usos: UsoSalaVip[]; totalFaturaAberta: number; ano: number; onEditar: () => void; onUsei: () => void; onExcluirUso: (id: string) => void })
  BeneficioDialog({ open, onOpenChange, beneficio: Beneficio | null, tiposLivres: TipoBeneficio[], hojeIso: string, onSalvar, onExcluir })
  UsoSalaVipDialog({ open, onOpenChange, hojeIso: string, onSalvar: (uso) => Promise<boolean> })
  ```
  O hook lê `card_benefits` do cartão e os usos do ano (`benefit_id` nos benefícios de sala VIP, `usado_em` entre 01/01 e 31/12);
  `salvar` faz `insert` (sem `id`) ou `update`; erros viram `toast.error` e `false`.

- [ ] **Step 1: Testes** (componentes com props; hook com o cliente simulado)
  - `BeneficioBloco` sala VIP (`acessosPorAno: 4, convidadosPorAno: 2`, programa "LoungeKey", 1 uso em 12/09/2026 em Guarulhos, ano 2026):
    "Sala VIP", "LoungeKey", "3 de 4 restantes", "2 de 2 restantes" (convidados), "Renova em 01/01/2027", "Último uso 12/09 · Guarulhos";
    botão "Usei um acesso" chama `onUsei`; "Ver usos do ano" lista o uso com "Excluir uso de 12/09", que chama `onExcluirUso`.
    Com 2 usos e 1 acesso: "0 restantes · 1 acima do grátis".
  - `BeneficioBloco` anuidade (`valor: "12× R$ 85,00", isencaoMinimo: 5000`, fatura aberta 418,90): "Faltam R$ 4.581,10 para não pagar a anuidade deste mês";
    com fatura 5200: "Isenta nesta fatura" com `text-success`; sem `isencaoMinimo`, sem barra.
  - `BeneficioBloco` pontos: "Livelo", "2,2 pontos por US$", "48.300" e "em 01/12". Linhas livres aparecem como "nome" e "detalhe"; observação no pé.
  - `BeneficiosView` vazio: `EmptyState` com "Novo benefício"; com `erro`: "Não foi possível carregar os benefícios".
  - `BeneficioDialog` novo: o tipo só oferece `tiposLivres`; sala VIP sem "acessos grátis por ano" não salva (mensagem de erro); salvar chama
    `onSalvar` com `{ tipo: "sala_vip", dados: { programa: "LoungeKey", acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false }, linhas: [], observacao: null }`.
    Editar mostra "Excluir", que pede confirmação ("leva os usos junto") antes de chamar `onExcluir`.
  - `UsoSalaVipDialog`: data começa em hoje; salvar com lugar "Guarulhos" e 1 convidado chama `onSalvar({ usado_em: hoje, lugar: "Guarulhos", convidados: 1 })`.
  - `useBeneficios` (`renderHook`, cliente simulado): lê `card_benefits` com `eq("card_id", "c1")`; usos com `gte("usado_em", "2026-01-01")` e `lte("usado_em", "2026-12-31")`;
    erro na leitura → `erro: true`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/cartoesBeneficios.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implementar** os componentes e o hook (blocos em `flex-wrap`, `flex: 1 1 340px`; topo "O que este cartão dá, para lembrar
  na hora de usar." e "Novo benefício"; `ordenarBeneficios`; sala VIP com um tracinho por acesso, `bg-data` nos usados). Ligar em
  `CardInvoiceDetail.tsx`: aba "Benefícios N" (N = blocos; sem número com erro), `totalFaturaAberta` = total da fatura aberta, ano e hoje locais.
- [ ] **Step 4: Rodar tudo** — `npx vitest run && npm run build`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): aba Benefícios do cartão"`

### Task 9: Fechamento

**Files:**
- Modify: `CLAUDE.md` (seção "Tabelas no Supabase": acrescentar `card_benefits, card_benefit_uses`)

- [ ] **Step 1:** Acrescentar as tabelas ao CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run`, `npm run lint`, `npm run build`. Expected: tudo verde.
- [ ] **Step 3: Olhar no app** — `npm run dev` na worktree (porta livre; banco real: não salvar nada, ou registros "TESTE Claude"
  apagados depois): `/cards` e `/cards/:id` nas duas abas, no computador e em 390 px de largura.
- [ ] **Step 4: Commit** — `git commit -am "docs: tabelas dos benefícios no CLAUDE.md"`
