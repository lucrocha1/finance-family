# Relatórios no tempo — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela Relatórios (`/reports`) refeita para olhar vários meses: quanto entrou, saiu e sobrou em cada mês, o
que mudou, para onde foi o dinheiro e os maiores gastos, com as contas da Visão geral.

**Architecture:** Sem migration. Uma lib pura (`lib/relatorios.ts`) recebe as transações do período e devolve o
relatório inteiro; um hook (`useRelatorios`) lê em páginas; tela fina (`pages/Reports.tsx`, reescrita) sobre peças em
`components/relatorios/`.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem tipos, RLS
por usuário), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-flow-financas-relatorios-design.md`

## Global Constraints

- Ramo `flow-financas-relatorios`, worktree `.claude/worktrees/flow-relatorios` (`.env` já copiado). Antes da Task 1:
  `npm ci`. Nada de push no `main`.
- O que conta = o "Até hoje" da Visão geral: `type` `income`/`expense`, (`status = 'paid'` ou `card_id`) e data até
  hoje; fora `isInvoicePayment`, id em `debt_payments.transaction_id` e `repasse_id`.
- pt-BR com acentos; dinheiro `R$ 1.234,56`; datas `DD/MM`. `brl`, `diaMes` de `components/cartoes/cartao.ts`;
  `valorCurto` de `components/agenda/formato.ts`; `mesDe`, `somarDias` de `lib/agenda.ts`; `somarMeses` de
  `lib/dividas.ts`.
- Cor: sobrou verde (`success`), faltou vermelho (`destructive`), subiu amarelo (`warning`), caiu verde, barras de
  categoria ciano (`data`), "Outras" cinza. O mês atual riscado: classe `.barra-incompleta` em `src/index.css` (listras de
  `hsl(var(--success) / …)`). Sem hex nem paleta fora de `lib/` (`noHardcodedColors`). Vidro `rounded-xl`.
- Componentes base: `PageHeader`, `SegmentedControl`, `EmptyState`, `PageSkeleton`.
- Fica onde está: `pages/Reports.tsx` (`estrutura.test.ts`).
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run --testTimeout=30000`; tipos
  `npx tsc --noEmit -p tsconfig.app.json`; lint `npx eslint <arquivos mexidos>`; `npm run build`.

## Review Focus

1. Histórico que começa no meio do período (abril): meses antes não entram em barras, médias, melhor/pior nem "o que
   mudou". → Task 1.
2. Compra no cartão com data depois de hoje e pendente sem cartão: fora; pagamento de fatura, de dívida e repasse:
   fora. → Task 1.
3. "12 meses" que cruza dois anos: os rótulos dos meses dizem o ano. → Task 1.
4. Período sem nenhum lançamento (2025 vazio): vazio na tela, não zeros. → Tasks 1 e 4.
5. Mais de 1.000 transações no período: leitura em páginas. → Task 2.

---

### Task 1: Regras (`lib/relatorios.ts`)

**Files:**
- Create: `src/modules/financas/lib/relatorios.ts`, `src/test/relatoriosFixture.ts` (o cenário do mockup)
- Modify: `src/test/repasses.test.ts` (a checagem de Relatórios passa a olhar a lib: `if (x.repasse_id`)
- Test: `src/test/relatorios.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Periodo = "12meses" | "ano" | "anoAnterior";
  export type LancamentoRel = { id: string; type: string; amount: number; date: string; status: string | null;
    card_id: string | null; description: string | null; is_invoice_payment: boolean | null; category_id: string | null;
    category_name: string | null; repasse_id: string | null; is_recurring: boolean | null; recurrence_parent_id: string | null;
    installment_group_id: string | null; installment_total: number | null };
  export type DadosRelatorios = { lancamentos: LancamentoRel[]; pagamentosDeDivida: string[] };
  export const intervaloDoPeriodo: (p: Periodo, hojeIso: string) => { inicio: string; fim: string };
  export type MesRel = { mes: string /* AAAA-MM */; rotulo: string; entrou: number; saiu: number; sobrou: number;
    guardou: number | null /* % inteiro */; atual: boolean };
  export type Mudanca = { id: string; nome: string; antes: number; agora: number; variacao: number /* fração */ };
  export type Gasto = { chave: string; data: string; descricao: string; categoria: string | null; valor: number; parcelas: number | null };
  export type Relatorio = {
    vazio: boolean;
    meses: MesRel[];
    resumo: { entrou: number; saiu: number; sobrou: number; mediaEntrou: number; mediaSaiu: number; guardou: number | null;
      melhor: MesRel | null; pior: MesRel | null };
    mudou: { suficiente: boolean; recentes: string[]; anteriores: number; subiram: Mudanca[]; cairam: Mudanca[] };
    paraOnde: { total: number; itens: { id: string; nome: string; valor: number; parte: number }[];
      outras: { quantidade: number; valor: number; parte: number } | null };
    maiores: Gasto[];   // até 20, do maior para o menor
  };
  export const montarRelatorio: (d: DadosRelatorios, periodo: Periodo, hojeIso: string) => Relatorio;
  ```
  Regras do spec: intervalo (12 meses: dia 1 do mês M−11 até hoje; ano: 01/01 até hoje; ano anterior: o ano inteiro);
  o período começa no primeiro mês com lançamento que conta; `rotulo` "jan" (com "/26" quando o período tem dois
  anos); `atual` = mês de hoje; guardou = round(sobrou ÷ entrou × 100), sem entrada `null`; média = total ÷ meses do
  período; melhor/pior = maior/menor `sobrou` entre os meses não atuais (com menos de 2, `null`); "o que mudou": meses
  fechados = não atuais; com 4 ou mais, os 3 últimos contra os anteriores, por categoria de despesa (sem categoria fica
  fora), média de cada lado ÷ número de meses do lado; entra com |variação| ≥ 10%, |diferença| ≥ R$ 30 e max(antes,
  agora) ≥ R$ 50; 3 de cada lado pela diferença em reais; "para onde foi": as 7 maiores e "Outras" (`null` sem resto),
  "Sem categoria" como uma; maiores: sem `is_recurring` nem `recurrence_parent_id`, parcelas pelo `installment_group_id`
  (soma, primeira data, descrição sem " (k/n)", `parcelas` = `installment_total`). Somas em centavos.

- [ ] **Step 1: Testes** — fixture (hoje `2026-12-21`), de jan a dez/2026: salário 6.500 no dia 5 de cada mês e extras
  (mar 1.200, jun 1.700, set 800, dez 1.200); despesas pagas: Moradia 1.800 todo mês (`is_recurring`), Mercado 1.080 (jan–ago)
  e 1.210 (set–nov), Restaurantes 455 e 628, Transporte 300 e 362, Roupas 420 e 230, Lazer 380 e 296, Diversos completando
  o "saiu" do mockup (jan 1.045 … nov 1.494; ago com "Conserto do carro" 1.890 + 555); dezembro até hoje: Moradia 1.800,
  Mercado 862,35, Restaurantes 312,50, Transporte 328,20, Diversos 920,30.
  ```ts
  const r = montarRelatorio(dados(), "12meses", HOJE);
  expect(r.meses.map((m) => m.saiu)).toEqual([5480, 5210, 6350, 5120, 5890, 6420, 5310, 6880, 5630, 5470, 6020, 4223.35]);
  expect(r.meses.map((m) => m.guardou)).toEqual([16, 20, 18, 21, 9, 22, 18, -6, 23, 16, 7, 45]);
  expect(r.meses.at(-1)).toMatchObject({ rotulo: "dez", atual: true, entrou: 7700 });
  expect(r.resumo).toMatchObject({ entrou: 82900, saiu: 68003.35, sobrou: 14896.65, mediaEntrou: 6908.33, mediaSaiu: 5666.95, guardou: 18 });
  expect([r.resumo.melhor!.rotulo, r.resumo.pior!.rotulo]).toEqual(["jun", "ago"]);
  expect(r.mudou).toMatchObject({ suficiente: true, recentes: ["set", "out", "nov"], anteriores: 8 });
  expect(r.mudou.subiram.map((m) => m.nome)).toEqual(["Restaurantes", "Mercado", "Transporte"]);
  expect(r.mudou.subiram[0]).toMatchObject({ antes: 455, agora: 628 });
  expect(r.mudou.cairam.map((m) => m.nome)).toEqual(["Diversos", "Roupas", "Lazer"]);
  expect(r.paraOnde.itens[0]).toMatchObject({ nome: "Moradia", valor: 21600 });
  expect(r.paraOnde.total).toBe(68003.35);
  expect(r.paraOnde.outras).toBeNull();
  ```
  - Fora: pagamento de fatura, pagamento de dívida, repasse, pendente sem cartão, cartão com data 28/12 e transferência
    (cada um adicionado à fixture não muda `resumo.saiu`).
  - Histórico desde abril (fixture sem jan–mar): 9 meses (abr–dez), `mediaEntrou` dividida por 9, `mudou.anteriores` 5.
  - Ano anterior sem nada: `vazio` true, `meses` vazio.
  - 12 meses em 15/03/2027: os rótulos vão de "abr/26" a "mar/27".
  - Maiores (dados próprios): "Notebook (k/10)" 600 no cartão de 22/03 a 22/12 vira um gasto `{ descricao: "Notebook",
    valor: 5400, parcelas: 10, data: "2026-03-22" }` (a de 22/12 ainda não conta); Passagens 2.340 e Conserto 1.890
    abaixo; Aluguel recorrente não aparece.
  - Mais de 7 categorias: "Outras" com a quantidade e a soma; "Sem categoria" entra como uma.
  - Menos de 4 meses fechados: `mudou.suficiente` false.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/relatorios.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar.** Ajustar `repasses.test.ts`.
- [ ] **Step 4: Rodar** — o arquivo, `repasses.test.ts`, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): regras dos Relatórios"`

### Task 2: Leitura (`useRelatorios`)

**Files:**
- Create: `src/modules/financas/hooks/useRelatorios.ts`
- Test: `src/test/relatoriosDados.test.ts` (cliente simulado com `Proxy`, como `orcamentoDados.test.ts`)

**Interfaces:**
- Consumes: Task 1.
- Produces: `useRelatorios(userId: string | undefined, periodo: Periodo, hojeIso: string): { carregando: boolean;
  atualizando: boolean; erro: boolean; dados: DadosRelatorios; periodoDosDados: Periodo | null; recarregar: () => Promise<void> }`.
  `transactions` em páginas (`fetchAllRows`, `.in("type", ["income", "expense"])`, data em `intervaloDoPeriodo`, ordem
  data e id) com as colunas do spec e `categories(id, name)` (vira `category_name`); `debt_payments` (`transaction_id` não
  nulo). Resposta atrasada ignorada (contador); qualquer erro = `erro`.

- [ ] **Step 1: Testes** — lê `transactions` com `range`, `.in("type", ["income", "expense"])`, `gte("date",
  "2026-01-01")`, `lte("date", "2026-12-21")` para "12meses" em 21/12/2026; o select tem `repasse_id`,
  `installment_group_id` e `categories(id, name)`; `category_name` sai do embutido (objeto ou lista); números viram
  número; `pagamentosDeDivida` lista os ids; `periodoDosDados` é o pedido; erro em `debt_payments` marca `erro`.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): leitura dos Relatórios"`

### Task 3: Peças da tela

**Files:**
- Create em `src/modules/financas/components/relatorios/`: `formato.ts`, `RelatoriosResumo.tsx`, `SobrouPorMes.tsx`,
  `OQueMudou.tsx`, `ParaOndeFoi.tsx`, `MaioresGastos.tsx`
- Modify: `src/index.css` (`.barra-incompleta`)
- Test: `src/test/relatoriosTela.test.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces: `RelatoriosResumo({ resumo })`, `SobrouPorMes({ meses })`, `OQueMudou({ mudou })`, `ParaOndeFoi({ paraOnde })`,
  `MaioresGastos({ maiores })` (as props são os pedaços de `Relatorio`).

- [ ] **Step 1: Testes** (fixture da Task 1)
  - `RelatoriosResumo`: "Entrou", "R$ 82.900,00", "R$ 6.908,33 por mês"; "Saiu", "R$ 68.003,35", "R$ 5.666,95 por mês";
    "Sobrou", "R$ 14.896,65" (`text-success`), "você guardou 18% do que entrou"; "Melhor e pior mês", "jun · ago",
    "sobrou R$ 1.780,00 · faltou R$ 380,00"; sobrou negativo em `text-destructive`; sem melhor: "—" e "precisa de 2 meses
    fechados".
  - `SobrouPorMes`: "Quanto sobrou em cada mês"; 12 barras (`data-mes`), a de ago para baixo com `bg-destructive` e
    "−380", a de dez com `barra-incompleta` e "3.477"; a tabela com as linhas "Entrou", "Saiu", "Guardou" e "dez*";
    "* dezembro até hoje: o que ainda vai sair no mês não entrou na conta."; o gráfico tem `role="img"` com um rótulo
    que lista os meses.
  - `OQueMudou`: "Subiram", "Restaurantes", "R$ 455,00 → R$ 628,00", "+38%" (`text-warning`); "Caíram", "Roupas", "−45%"
    (`text-success`); "os últimos 3 meses (set a nov) contra a média dos 8 anteriores, por mês"; insuficiente: "Ainda não
    há meses fechados suficientes para comparar."
  - `ParaOndeFoi`: "Moradia", "R$ 21.600,00", "32%"; "Outras N" em cinza quando há.
  - `MaioresGastos`: 5 linhas com data, descrição, categoria e valor; "10×" na compra parcelada; "Mostrar os 20 maiores"
    mostra o resto; sem gastos, "Nenhum gasto fora das contas que se repetem."
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup (barras em CSS).
- [ ] **Step 4: Rodar** — o arquivo, `noHardcodedColors`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): peças dos Relatórios"`

### Task 4: Tela Relatórios

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Reports.tsx`
- Modify: `src/test/flowAdjustments.test.ts` (os painéis de `relatorios/` com vidro na guarda de `rounded-xl`)
- Test: `src/test/relatoriosPagina.test.tsx` (hook simulado)

- [ ] **Step 1: Testes** — descrição "Como o seu dinheiro andou ao longo dos meses: o que sobrou, o que mudou e para onde
  foi."; período "Últimos 12 meses", "2026", "2025" (trocar pede o período ao hook); as quatro seções; o relatório
  usa o `periodoDosDados` (enquanto carrega outro, as contas são do anterior e a área fica apagada); vazio: "Nada
  aconteceu neste período"; erro: "Não foi possível carregar os relatórios" com "Tentar de novo" (chama `recarregar`); o
  pé com a nota do mockup.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup (no celular, o período diz "12 meses").
- [ ] **Step 4: Rodar** — o arquivo, `flowAdjustments`, `estrutura`, `semLovable`, `noHardcodedColors`, `tsc`, `eslint`.
  Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Relatórios no tempo"`

### Task 5: Fechamento

**Files:**
- Modify: `CLAUDE.md` (Tabelas: nota dos Relatórios — a regra do "Até hoje", o período começa no primeiro mês com
  lançamento, parcelas juntas nos maiores gastos, sem migration)

- [ ] **Step 1:** CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run --testTimeout=30000`, `tsc`, `eslint` nos mexidos,
  `npm run build`. Expected: verde.
- [ ] **Step 3: Olhar no app** — se o navegador conectado não alcançar, anotar.
- [ ] **Step 4: Commit** — `git commit -am "docs: Relatórios no CLAUDE.md"`
