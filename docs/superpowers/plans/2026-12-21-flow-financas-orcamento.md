# Orçamento reorganizado — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela Orçamento (`/goals`) no visual novo, com o já gasto separado do previsto, a sobra por dia, a marca de
"hoje" na barra, a média de 3 meses e as janelas de limite e de grupo; mês passado só de leitura.

**Architecture:** Sem migration. As regras numa lib pura (`lib/orcamento.ts`) que recebe as linhas do banco e devolve
os itens, o resumo e as listas. Gravações em `lib/orcamentoBanco.ts`, leitura no hook `useOrcamento`. Tela fina
(`pages/Budget.tsx`, reescrita) sobre peças em `components/orcamento/`.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem tipos, RLS
por usuário), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-21-flow-financas-orcamento-design.md`

## Global Constraints

- Ramo `flow-financas-orcamento`, worktree `.claude/worktrees/flow-orcamento` (`.env` já copiado). Antes da Task 1:
  `npm ci`. Nada de push no `main`.
- pt-BR com acentos; dinheiro `R$ 1.234,56`; datas `DD/MM`. Formatos de `components/cartoes/cartao.ts` (`brl`,
  `diaMes`, `plural`, `hojeLocalIso`), `nomeDoMes`/`mesLongo` de `components/agenda/formato.ts`; `mesDe`,
  `somarDias`, `diasEntre`, `diaEmSaoPaulo`, `type Mes` de `lib/agenda.ts`; `somarMeses` de `lib/dividas.ts`;
  `pickSticky`/`activeStickyAmount` de `lib/budgetSticky.ts`; `isInvoicePayment` de `lib/invoicePayment.ts`.
- Cor: ciano (`data`) ok, amarelo (`warning`) a partir de 80%, vermelho (`destructive`) acima de 100%; sobra em ciano,
  negativa em vermelho. Sem emoji (categoria com ícone genérico `Tag`, grupo `Layers`, sem categoria `CircleHelp`). O
  riscado do previsto é classe em `src/index.css` (`.barra-prevista`, `.barra-prevista-atencao`) com a cor do token.
  Sem hex nem paleta do Tailwind fora de `lib/` (`noHardcodedColors`). Vidro `rounded-xl`.
- Componentes base: `PageHeader`, `EmptyState`, `PageSkeleton`. Campo de dinheiro `CampoDinheiro` +
  `digitosDoValor`/`valorDe` (`components/investimentos/`); classes `campo`, `rotulo`, `dica` de `transacoes/formulario`.
- Gravações como hoje (sem `family_id`): `budgets` (`user_id, category_id, amount, month, year`), `budget_groups`
  (`user_id, name`), `budget_group_limits` (`group_id, user_id, amount, month, year`), `budget_group_categories`
  (`upsert` em `user_id,category_id` com `created_at` agora). Tirar o limite grava 0 no mês.
- Mês passado (`mes.fim < hoje`): nada grava; a tela some com os botões de editar.
- Fica onde está: `pages/Budget.tsx` (`estrutura.test.ts`, `metasModulo.test.ts`).
- Comandos: um arquivo `npx vitest run src/test/<arquivo>`; tudo `npx vitest run --testTimeout=30000`; tipos
  `npx tsc --noEmit -p tsconfig.app.json`; lint `npx eslint <arquivos mexidos>`; `npm run build`. Radix Select no jsdom:
  `Element.prototype.hasPointerCapture ??= () => false; Element.prototype.scrollIntoView ??= () => {};` e 15 s.

## Review Focus

1. Categoria num grupo com teto: conta só no grupo (a partir do mês de entrada) e não aparece sozinha nem em "Sem
   limite"; num mês antes de entrar, volta ao limite próprio. → Task 1.
2. Mês passado e mês futuro: passado sem marca de hoje, sem por dia e sem editar; futuro divide pelo mês inteiro e põe
   a compra no cartão como previsto. → Tasks 1 e 5.
3. Exclusões: pagamento de fatura, repasse e pagamento de dívida não entram em categoria nenhuma nem em "Sem
   categoria". → Task 1.
4. Tirar o limite com um limite mais antigo: o mês fica sem limite (grava 0), não volta o antigo. → Tasks 2 e 4.
5. Falha no meio de salvar um grupo novo: o grupo sem teto é apagado; falha nas categorias avisa e recarrega. → Task 2.

---

### Task 1: Regras (`lib/orcamento.ts`)

**Files:**
- Create: `src/modules/financas/lib/orcamento.ts`, `src/test/orcamentoFixture.ts` (o cenário do mockup)
- Modify: `src/test/repasses.test.ts` (a checagem do repasse no Orçamento passa a olhar `lib/orcamento.ts`:
  `if (d.repasse_id)` / o select do hook com `repasse_id`)
- Test: `src/test/orcamento.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type Categoria = { id: string; name: string };
  export type LimiteRow = { id: string; category_id: string; amount: number; month: number; year: number };
  export type Grupo = { id: string; name: string };
  export type TetoRow = { id: string; group_id: string; amount: number; month: number; year: number };
  export type Membro = { id: string; group_id: string; category_id: string; created_at: string };
  export type Despesa = { id: string; category_id: string | null; amount: number; date: string; status: string | null;
    card_id: string | null; description: string | null; is_invoice_payment: boolean | null; repasse_id: string | null };
  export type CompromissoAberto = { category_id: string | null; amount: number; due_date: string };
  export type CompromissoForaDoApp = { category_id: string | null; amount: number; paid_amount: number | null; paid_at: string };
  export type DadosOrcamento = { categorias: Categoria[]; limites: LimiteRow[]; grupos: Grupo[]; tetos: TetoRow[];
    membros: Membro[]; despesas: Despesa[]; pagamentosDeDivida: string[]; compromissosAbertos: CompromissoAberto[];
    compromissosForaDoApp: CompromissoForaDoApp[] };
  export type Situacao = "ok" | "atencao" | "estourou";
  export type ItemOrcamento = { chave: string; tipo: "categoria" | "grupo"; id: string; nome: string; limite: number;
    gasto: number; previsto: number; sobra: number; pct: number; situacao: Situacao; porDia: number | null;
    membros: { id: string; nome: string; total: number }[] };
  export type SemLimite = { chave: string; tipo: "categoria" | "grupo" | "sem_categoria"; id: string | null; nome: string;
    total: number; media: number; lancamentos: number };
  export type Resumo = { orcado: number; gasto: number; previsto: number; sobra: number; porDia: number | null;
    pctGasto: number; estouradas: number; previstos: number; nLimites: number; nGrupos: number; fim: string };
  export type Orcamento = { itens: ItemOrcamento[]; semLimite: SemLimite[]; semGasto: Categoria[]; resumo: Resumo;
    marcaHoje: number | null; diaDeHoje: number | null; diasDoMes: number; editavel: boolean };
  export const janelaDasDespesas: (mes: Mes) => Mes;                    // 3 meses antes até o fim do mês
  export const montarOrcamento: (d: DadosOrcamento, mes: Mes, hojeIso: string) => Orcamento;
  export const mediaDe3Meses: (d: DadosOrcamento, mes: Mes) => Map<string, number>;   // chave = categoria
  export const historico: (d: DadosOrcamento, mes: Mes, hojeIso: string, categoriaId: string)
    => { rotulo: string; valor: number; atual: boolean }[];             // set, out, nov, "dez até hoje"
  export const limiteNoMes: (linhas: { id: string; month: number; year: number }[], mes: Mes) => string | null; // id do registro do próprio mês
  ```
  Regras (do spec): despesa fica fora com `repasse_id`, `isInvoicePayment` ou id em `pagamentosDeDivida`; já gasto =
  `status = 'paid'` ou (`card_id` e data ≤ hoje); previsto = o resto; compromisso aberto do mês = previsto;
  compromisso fora do app = gasto no dia de São Paulo de `paid_at`, valor `paid_amount ?? amount`. Limite/teto
  vigente por `activeStickyAmount`; categoria suprimida = membro de grupo com teto ativo e `created_at` (mês) ≤ M.
  Grupo sem teto entra em "Sem limite" só com membro ativo em M. `pct` = total ÷ limite; `estourou` se total > limite
  (centavos), `atencao` se pct ≥ 0,8. `porDia` = sobra ÷ dias (mês atual: de hoje ao fim, contando hoje; futuro: dias do
  mês; passado: null), arredondado a centavos, só com sobra > 0. Itens: maior `pct` primeiro, empate pelo nome. "Sem
  limite": maior total primeiro, "Sem categoria" por último. `marcaHoje` = dia ÷ dias do mês, só no mês atual.
  `editavel` = `mes.fim >= hoje`. Somas em centavos.

- [ ] **Step 1: Testes** — fixture (hoje `2026-12-21`, M dezembro): categorias Transporte, Moradia, Contas da casa,
  Assinaturas, Lazer, Roupas, Cuidados pessoais, Mercado, Restaurantes, Farmácia, Presentes e mais 9 sem gasto;
  limites (desde set/2026) Transporte 300, Moradia 1.800, Contas 400, Assinaturas 100, Mercado 1.200, Restaurantes 500 e
  Lazer 400; grupo "Lazer & Cuidados" teto 1.000 desde out/2026 com Lazer, Roupas e Cuidados (`created_at`
  `2026-10-01`); despesas de dezembro: Transporte 328,20 paga; Moradia 1.800 paga; Contas 119,90 paga; Assinaturas 58,10
  no cartão em 05/12; Lazer 410 paga; Roupas 239,90 no cartão em 12/12; Cuidados 92,40 paga; Mercado 700 paga + 162,35
  no cartão em 18/12; Restaurantes 312,50 paga; Farmácia 86,40 paga; Presentes 150 paga; sem categoria 30 e 34,90
  pagas; pagamento de fatura 2.341,80 (`is_invoice_payment`), repasse 120 em Restaurantes e pagamento de dívida 512,30
  (fora); compromissos abertos Luz 214,37 (Contas, 28/12) e Spotify 21,90 (Assinaturas, 21/12); Mercado em set 1.032,
  out 1.190, nov 1.222,60; Farmácia 70, 71,60 e 72; Presentes 144 em nov.
  ```ts
  const o = montarOrcamento(dados(), dez, HOJE);
  expect(o.resumo).toEqual({ orcado: 5300, gasto: 4223.35, previsto: 236.27, sobra: 840.38, porDia: 76.4, pctGasto: 79.7,
    estouradas: 1, previstos: 2, nLimites: 6, nGrupos: 1, fim: "2026-12-31" });
  expect(o.itens.map((i) => [i.nome, i.situacao])).toEqual([["Transporte", "estourou"], ["Moradia", "atencao"],
    ["Contas da casa", "atencao"], ["Assinaturas", "atencao"], ["Lazer & Cuidados", "ok"], ["Mercado", "ok"], ["Restaurantes", "ok"]]);
  expect(o.itens.find((i) => i.nome === "Contas da casa")).toMatchObject({ gasto: 119.9, previsto: 214.37, sobra: 65.73, porDia: 5.98 });
  expect(o.itens.find((i) => i.tipo === "grupo")).toMatchObject({ gasto: 742.3, sobra: 257.7, porDia: 23.43 });
  expect(o.itens.find((i) => i.nome === "Moradia")).toMatchObject({ sobra: 0, porDia: null });
  expect(o.semLimite.map((s) => [s.nome, s.total])).toEqual([["Presentes", 150], ["Farmácia", 86.4], ["Sem categoria", 64.9]]);
  expect(o.semLimite.find((s) => s.nome === "Farmácia")!.media).toBe(71.2);
  expect(o.semLimite.at(-1)!.lancamentos).toBe(2);
  expect(o.semGasto).toHaveLength(9);
  expect(o.marcaHoje).toBeCloseTo(21 / 31);
  expect(o.editavel).toBe(true);
  expect(mediaDe3Meses(dados(), dez).get("mercado")).toBe(1148.2);
  expect(historico(dados(), dez, HOJE, "mercado").map((h) => h.rotulo)).toEqual(["set", "out", "nov", "dez até hoje"]);
  ```
  - Lazer não aparece em itens nem em "Sem limite" em dezembro; em setembro (antes de entrar no grupo) aparece com o
    limite próprio 400, e o grupo não aparece.
  - Compra no cartão em 28/12 (depois de hoje) vai para previsto; em janeiro (mês futuro) uma em 05/01 é previsto e
    `porDia` = sobra ÷ 31.
  - Compromisso fora do app (Contas, `paid_amount` 231, `paid_at` `2026-12-10T15:00:00+00:00`) soma 231 no gasto.
  - Novembro (passado): `editavel` false, `marcaHoje` null, `porDia` null em tudo.
  - `limiteNoMes` acha o registro do próprio mês ou devolve null.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/orcamento.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar.** Ajustar `repasses.test.ts` para a lib.
- [ ] **Step 4: Rodar** — o arquivo, `repasses.test.ts`, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): regras do Orçamento"`

### Task 2: Dados — leitura e gravações

**Files:**
- Create: `src/modules/financas/lib/orcamentoBanco.ts`, `src/modules/financas/hooks/useOrcamento.ts`
- Test: `src/test/orcamentoDados.test.ts` (cliente simulado com `Proxy`, como `agendaDados.test.ts`)

**Interfaces:**
- Consumes: Task 1 (tipos, `janelaDasDespesas`).
- Produces:
  ```ts
  // lib/orcamentoBanco.ts — cada uma devolve { error?: string }
  salvarLimite(p: { userId: string; categoryId: string; amount: number; mes: Mes; registroDoMes: string | null }): Promise<{ error?: string }>;
  tirarLimite(p: { userId: string; categoryId: string; mes: Mes; registroDoMes: string | null }): Promise<{ error?: string }>;
  salvarGrupo(p: { userId: string; grupoId: string | null; nome: string; teto: number; mes: Mes; tetoDoMes: string | null;
    categorias: string[]; membrosAtuais: Membro[] }): Promise<{ error?: string; parcial?: boolean }>;
  excluirGrupo(grupoId: string): Promise<{ error?: string }>;
  // hooks/useOrcamento.ts
  useOrcamento(userId: string | undefined, mes: Mes): { carregando: boolean; atualizando: boolean; erro: boolean;
    dados: DadosOrcamento; mesDosDados: Mes | null; recarregar: () => Promise<void> };
  ```
  Leituras (todas as linhas, RLS isola): `categories` (`.or("type.eq.expense,type.is.null")`, `id, name`), `budgets`,
  `budget_groups` (por `created_at`), `budget_group_limits`, `budget_group_categories`; despesas em páginas
  (`fetchAllRows`, `type = 'expense'`, data em `janelaDasDespesas(mes)`, ordem data e id); `debt_payments`
  (`transaction_id` não nulo); compromissos abertos (`type = 'payable'`, `.not("is_paid", "is", true)`, vencimento em
  M); fora do app (`type = 'payable'`, `is_paid = true`, `transaction_id` nulo, `paid_at` da janela com um dia de
  folga de cada lado). Qualquer erro = `erro`. Resposta atrasada é ignorada (contador de pedido). `carregando` só na
  primeira; depois `atualizando`; `mesDosDados` diz de que mês são os dados.

- [ ] **Step 1: Testes** — `salvarLimite` sem registro do mês faz `insert({ user_id, category_id, amount, month: 12,
  year: 2026 })`; com registro faz `update({ amount }).eq("id", …)`; `tirarLimite` com registro faz `update({ amount: 0 })`,
  sem registro `insert` com `amount: 0` (nunca `delete`); `salvarGrupo` novo: `insert` em `budget_groups` (`user_id, name`)
  → `insert` em `budget_group_limits` → `upsert` de cada categoria (`onConflict: "user_id,category_id"`) e `delete` das
  que saíram; teto falhando num grupo novo apaga o grupo e devolve erro; categoria falhando devolve `parcial: true`;
  `excluirGrupo` faz `delete().eq("id", …)`; o hook lê as tabelas acima (despesas com `range`, janela set–dez para
  dezembro), devolve `mesDosDados` e marca `erro` quando `budgets` falha.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo, `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): leitura e gravações do Orçamento"`

### Task 3: Peças da tela

**Files:**
- Create em `src/modules/financas/components/orcamento/`: `formato.ts`, `OrcamentoResumo.tsx`, `OrcamentoLinha.tsx`
  (a barra junto), `SemLimiteLinha.tsx`, `OrcamentoLista.tsx`
- Modify: `src/index.css` (`.barra-prevista`, `.barra-prevista-atencao`: listras de `hsl(var(--data) / …)` e
  `hsl(var(--warning) / …)`)
- Test: `src/test/orcamentoTela.test.tsx`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  ```ts
  OrcamentoResumo({ resumo: Resumo; mes: Mes; quando: "passado" | "atual" | "futuro" })
  OrcamentoLinha({ item: ItemOrcamento; marcaHoje: number | null; editavel: boolean; onEditar: (item: ItemOrcamento) => void })
  SemLimiteLinha({ linha: SemLimite; editavel: boolean; onDefinir: (linha: SemLimite) => void })
  OrcamentoLista({ orcamento: Orcamento; onEditar: (item: ItemOrcamento) => void; onDefinir: (linha: SemLimite) => void;
    onDefinirCategoria: (c: Categoria) => void })
  ```

- [ ] **Step 1: Testes** (fixture da Task 1)
  - `OrcamentoResumo`: "Orçado em dezembro", "R$ 5.300,00", "6 limites e 1 grupo"; "Já gasto", "R$ 4.223,35", "80% do
    orçado · 1 categoria estourou"; "Ainda previsto", "R$ 236,27", "2 contas até 31/12"; "Sobra", "R$ 840,38"
    (`text-data`), "dá R$ 76,40 por dia até 31/12"; sobra negativa em `text-destructive` com "passou R$ x do orçado";
    passado: "sobrou no mês".
  - `OrcamentoLinha`: Contas da casa "R$ 119,90 de R$ 400,00 · R$ 214,37 previsto", "sobra R$ 65,73", "R$ 5,98 por dia",
    barra com a parte cheia em 30% (`bg-warning`), a riscada em 53,6% (`barra-prevista-atencao`) e a marca de hoje em
    67,7%; Transporte "estourou R$ 28,20" (`text-destructive`) e "109% do limite"; Moradia "no limite"; grupo "grupo · R$
    742,30 de R$ 1.000,00" e "Lazer R$ 410,00"; lápis `aria-label="Editar o limite de Mercado"` chama `onEditar`; sem
    `editavel` não há lápis; `marcaHoje` null não desenha a marca.
  - `SemLimiteLinha`: Farmácia "média de 3 meses R$ 71,20", "R$ 86,40", "Definir limite"; Sem categoria "2 lançamentos
    sem categoria não entram em nenhum limite" e o link "Ver em Transações" para `/transactions`.
    Grupo sem teto: "grupo sem teto neste mês" e o botão "Definir teto".
  - `OrcamentoLista`: "Com limite · 7", "Sem limite · 3", "Mostrar as 9 categorias sem gasto no mês" abre a lista; a
    legenda "hoje · dia 21 de 31" só com `marcaHoje`.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup.
- [ ] **Step 4: Rodar** — o arquivo, `noHardcodedColors`, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): peças do Orçamento"`

### Task 4: Janelas — limite e grupo

**Files:**
- Create em `components/orcamento/`: `LimiteDialog.tsx`, `GrupoDialog.tsx`
- Test: `src/test/orcamentoJanelas.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 e 3.
- Produces:
  ```ts
  LimiteDialog({ open, onOpenChange, categoria: Categoria | null /* null = Novo limite */, livres: Categoria[];
    limiteAtual: number | null; mes: Mes; mediaDe: (categoriaId: string) => number;
    historicoDe: (categoriaId: string) => { rotulo: string; valor: number; atual: boolean }[];
    onSalvar: (categoriaId: string, amount: number) => Promise<boolean>; onTirar: (categoriaId: string) => Promise<boolean> })
  GrupoDialog({ open, onOpenChange, grupo: { id: string; name: string; teto: number | null; categorias: string[] } | null;
    categorias: Categoria[]; grupoDe: Map<string, { id: string; name: string }>; comLimiteProprio: Set<string>;
    mediaDe: (categoriaId: string) => number; mes: Mes;
    onSalvar: (g: { nome: string; teto: number; categorias: string[] }) => Promise<boolean>; onExcluir: () => Promise<boolean> })
  ```

- [ ] **Step 1: Testes**
  - `LimiteDialog` (Mercado, 1.200): "Limite de Mercado", "Limite por mês" com "R$ 1.200,00", "Média dos últimos 3 meses:
    R$ 1.148,20", "Usar a média" põe "R$ 1.148,20", as barras "set", "out", "nov", "dez até hoje", "Vale de dezembro de
    2026 em diante, até você mudar. Os meses que já passaram continuam com o limite que tinham."; "Salvar limite" chama
    `onSalvar("mercado", 1148.2)`; valor 0 dá "Informe o limite" e não chama; "Tirar o limite" confirma ("Tirar o limite
    de Mercado?", "Deixa de valer a partir de dezembro de 2026; os meses anteriores ficam como estão.") e chama
    `onTirar("mercado")`. Novo: "Novo limite", a lista "Categoria" com as livres; sem escolher, "Escolha a categoria".
  - `GrupoDialog` (editar Lazer & Cuidados): "Editar grupo", nome e "Teto por mês" preenchidos, as três marcadas em cima,
    "Média dos últimos 3 meses das marcadas: R$ …" com a soma, selo "em <outro>" e "tem limite próprio"; "Salvar grupo"
    chama `onSalvar({ nome, teto: 1000, categorias: ["lazer", "roupas", "cuidados"] })`; desmarcar todas dá "Marque pelo
    menos uma categoria"; nome vazio "Dê um nome ao grupo"; teto 0 "Informe o teto"; "Excluir grupo" confirma (as
    categorias voltam ao limite próprio; nenhuma transação é apagada) e chama `onExcluir`. Novo: "Novo grupo", "Criar
    grupo".
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** no visual de `components/agenda/PagarCompromissoDialog.tsx`.
- [ ] **Step 4: Rodar** — o arquivo, `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): janelas do Orçamento"`

### Task 5: Tela Orçamento

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Budget.tsx`
- Modify: `src/test/flowAdjustments.test.ts` (os componentes de `orcamento/` com vidro entram na guarda de `rounded-xl`)
- Test: `src/test/orcamentoPagina.test.tsx` (hook e `lib/orcamentoBanco` simulados)

- [ ] **Step 1: Testes** — descrição "Quanto você pode gastar em cada categoria no mês, o que já saiu e o que ainda vai
  sair.", "Novo grupo" e "Novo limite"; resumo; "Dezembro de 2026" com "Mês anterior", "Próximo mês" (muda o mês pedido
  ao hook) e "Este mês"; lápis de Mercado abre "Limite de Mercado" e salvar chama `salvarLimite` com `registroDoMes` e
  `recarregar`; "Tirar o limite" chama `tirarLimite`; lápis do grupo abre "Editar grupo" e salvar chama `salvarGrupo`
  com os membros atuais; `parcial` mostra o aviso "Nem todas as categorias foram salvas"; "Definir limite" de Farmácia
  abre "Limite de Farmácia"; "Definir teto" de um grupo sem teto abre "Editar grupo"; novembro (passado): "Mês fechado: os limites mudam do mês atual em diante.", sem "Novo
  limite", "Novo grupo" nem lápis; sem limite e sem gasto: `EmptyState` "Nenhum limite ainda" com "Novo limite"; erro:
  "Não foi possível carregar o orçamento"; o pé com a nota do mockup.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup; as contas pelo `mesDosDados` (enquanto `atualizando`, a lista fica
  apagada); toasts curtos ("Limite salvo", "Limite tirado", "Grupo salvo", "Grupo excluído").
- [ ] **Step 4: Rodar** — o arquivo, `flowAdjustments`, `estrutura`, `metasModulo`, `semLovable`, `noHardcodedColors`,
  `tsc`, `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Orçamento reorganizada"`

### Task 6: Fechamento

**Files:**
- Modify: `CLAUDE.md` (Tabelas: nota do Orçamento — gasto e previsto, a regra que continua, tirar o limite grava 0,
  mês passado só leitura, sem migration)

- [ ] **Step 1:** CLAUDE.md.
- [ ] **Step 2: Verificação completa** — `npx vitest run --testTimeout=30000`, `tsc`, `eslint` nos mexidos,
  `npm run build`. Expected: verde.
- [ ] **Step 3: Olhar no app** — se o navegador conectado não alcançar, anotar. Sem gravar nada.
- [ ] **Step 4: Commit** — `git commit -am "docs: Orçamento no CLAUDE.md"`
