# Ferramentas — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela Ferramentas (`/tools`) refeita com três contas de decisão (à vista ou parcelado, quitar ou investir,
quanto vai render) que partem das dívidas e da carteira, com uma taxa só, guardada no aparelho.

**Architecture:** Sem migration e sem gravar nada. Duas libs puras: `lib/ferramentas.ts` (as contas) e
`lib/ferramentasCarteira.ts` (a sugestão de taxa e o aporte médio). Um hook só de leitura (`useFerramentas`). Uma tela
fina (`pages/Tools.tsx`, reescrita) sobre as peças em `components/ferramentas/`.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Recharts, Supabase (cliente sem
tipos, RLS por usuário), Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md`

## Global Constraints

**Ambiente**
- Ramo `flow-financas-ferramentas`, worktree `.claude/worktrees/flow-ferramentas`.
- Antes da Task 1: copiar o `.env` da raiz e rodar `npm ci`. Nada de push no `main`.

**Só leitura**
- Nenhum `insert`, `update`, `delete`, `upsert` ou `rpc`, e nada de `runRecurrences`.
- Só a taxa (`flow.ferramentas.taxa`, padrão `"10"`) e a aba (`flow.ferramentas.aba`, padrão `"avista"`) ficam no
  aparelho, por `usePreferencia`.

**Números**
- Dinheiro arredondado em centavos em todo valor que a tela mostra.
- As diferenças saem dos valores já arredondados. No exemplo, a economia de quitar é 16.145,65 − 14.835,28 =
  **1.310,37**: o valor para quitar entra no campo em centavos.
- Taxa: `taxaMensal(a) = (1 + a/100)^(1/12) − 1`.
- Prazo em meses: `max(0, diasEntre(hoje, vence)) × 12 ÷ 365`.
- Bisseção entre 0 e 1 ao mês, até centavos.

**Formato**
- pt-BR com acentos; dinheiro `R$ 1.234,56` (`brl` de `components/cartoes/cartao.ts`); hoje com `hojeLocalIso()`.
- % ao ano e descontos com uma casa ("11,4%"); % ao mês com duas ("0,95%").
- `mesAnoCurto` ("jan/2035"), `somarMeses` e `diasEntre` de `lib/dividas.ts`; `somarDias` de `lib/agenda.ts`.

**Cor e componentes**
- Ciano (`data`): dado e barras. Verde (`success`): economia. Vermelho (`destructive`): a taxa da dívida. Cinza: "no
  papel" e "Dá no mesmo".
- Sem hex nem paleta fora de `lib/`. No gráfico, `useChartColors` e `hsl(var(--data))`. Painéis com vidro
  `rounded-xl`.
- Base: `PageHeader`, `SegmentedControl`, `PageSkeleton`. Dinheiro digitado: `CampoDinheiro` com `digitosDoValor` e
  `valorDe` (`components/investimentos/`). Celular: `useIsMobile`.
- `pages/Tools.tsx` fica onde está (`estrutura.test.ts`).

**Comandos**
- Um arquivo: `npx vitest run src/test/<arquivo>`. Tudo: `npx vitest run --testTimeout=30000`.
- Tipos: `npx tsc --noEmit -p tsconfig.app.json`. Lint: `npx eslint <arquivos mexidos>`. Build: `npm run build`.

## Review Focus

1. Taxa digitada pela metade ("1", "12,", ""): nada quebra, nem se guarda valor inválido, e as contas esperam. →
   Tasks 1 e 4.
2. Campo de quitar editado e depois troca de dívida: volta à estimativa da dívida nova. → Task 5.
3. Dados que chegam com erro (dívidas ou investimentos): as contas funcionam vazias, com o aviso. → Tasks 3 e 7.
4. Valor para quitar acima do papel, ou taxa da dívida desconhecida: sem número inventado. → Tasks 1 e 5.
5. Meta que nunca chega (aporte 0 e taxa 0): texto certo, sem laço infinito. → Task 1.

---

### Task 1: As contas (`lib/ferramentas.ts`)

**Files:**
- Create: `src/modules/financas/lib/ferramentas.ts`
- Test: `src/test/ferramentas.test.ts`

**Interfaces:**
- Consumes: `Divida`, `restante`, `vencimentoParcela`, `diasEntre`, `somarMeses` de `lib/dividas.ts`.
- Produces:
  ```ts
  export const lerTaxa: (texto: string) => number | null;          // "12" → 12, "10,5" → 10.5; vazio, inválido, < 0, > 100 → null
  export const taxaMensal: (anoPct: number) => number;              // fração ao mês
  export const valorPresente: (ps: Pagamento[], juroMensal: number) => number;   // em reais, arredondado em centavos
  export const taxaQueIguala: (alvo: number, ps: Pagamento[]) => number | null;  // fração ao mês; null se alvo ≤ 0 ou alvo ≥ soma
  export type Pagamento = { valor: number; meses: number };
  export type ResultadoAVista = { totalPapel: number; valorHoje: number; descontoOferecido: number | null; descontoEmpata: number;
    diferenca: number /* valorHoje − aVista */; resposta: "avista" | "parcelar" | "empate" };
  export const aVistaOuParcelado: (e: { parcelas: number; valorParcela: number; aVista: number; primeira: "mes" | "hoje" },
    anoPct: number) => ResultadoAVista | null;                       // null: parcelas fora de 1..120 ou não inteiro, valor ≤ 0
  export const dividasParaQuitar: (ds: Divida[], hojeIso: string) => Divida[];
  export const pagamentosDaDivida: (d: Divida, hojeIso: string) => Pagamento[];
  export const pagamentosDigitados: (parcela: number, faltam: number) => Pagamento[];  // meses 1..faltam
  export const juroDaDivida: (d: Divida) => number | null;          // fração ao mês
  export type ResultadoQuitar = { quitarHoje: number; manterHoje: number; manterPapel: number; diferenca: number;
    resposta: "quitar" | "manter" | "empate"; juroQuitar: number | null /* null = não dá desconto */; juroSeu: number };
  export const quitarOuInvestir: (ps: Pagamento[], quitarHoje: number, anoPct: number) => ResultadoQuitar | null;  // null: sem pagamentos ou quitarHoje ≤ 0
  export type ResultadoRender = { meses: number; final: number; seu: number; rendimento: number;
    porAno: { ano: number; valor: number; posto: number }[];          // ano 0 = hoje
    meta: { situacao: "ja" | "noPrazo" | "depois" | "nunca"; mes: number | null } | null;
    marcos: { anos: number; valor: number }[] };
  export const quantoVaiRender: (e: { hoje: number; porMes: number; anos: number; meta: number | null }, anoPct: number) => ResultadoRender | null;  // null: anos fora de 1..50, valores < 0
  ```
- Regras:
  - "Empate" quando |diferença| < R$ 1,00.
  - `descontoOferecido` é `null` quando à vista ≥ total.
  - `dividasParaQuitar`: `i_owe`, `active`, `restante > 0`, parcelada (`has_installments`, `total_installments` e
    `installment_amount` > 0) ou com `due_date`, na ordem do próximo vencimento.
  - `juroDaDivida`: os quatro caminhos do spec. O principal é `original_amount + (iof_amount ?? 0)`. Os pagamentos
    desde o começo contam meses a partir de `start_date`.
  - `quantoVaiRender`: a meta segue até 100 anos; o mês `t` é o primeiro com `Vt ≥ meta`. Os marcos são 1, `round(anos/2)`
    e `anos`, sem repetir.

- [ ] **Step 1: Testes**
  ```ts
  expect(lerTaxa("10,5")).toBe(10.5); expect(lerTaxa("100")).toBe(100);
  for (const t of ["", "12,", "abc", "-1", "100,1"]) expect(lerTaxa(t)).toBeNull();
  expect(taxaMensal(12)).toBeCloseTo(0.009489, 6);
  const v = aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4200, primeira: "mes" }, 12)!;
  expect(v).toMatchObject({ totalPapel: 4500, valorHoje: 4273.8, diferenca: 73.8, resposta: "avista" });
  expect(v.descontoEmpata).toBeCloseTo(0.0503, 4); expect(v.descontoOferecido).toBeCloseTo(0.0667, 4);
  expect(aVistaOuParcelado({ parcelas: 10, valorParcela: 450, aVista: 4200, primeira: "hoje" }, 12)!.valorHoje).toBe(4314.35);
  const ps = pagamentosDigitados(980, 18);
  expect(valorPresente(ps, 0.0189)).toBe(14835.28);
  expect(quitarOuInvestir(ps, 14835.28, 12)).toMatchObject({ manterHoje: 16145.65, manterPapel: 17640, diferenca: 1310.37, resposta: "quitar" });
  expect(taxaQueIguala(14835.28, ps)).toBeCloseTo(0.0189, 4);
  const r = quantoVaiRender({ hoje: 48320, porMes: 1150, anos: 10, meta: 300000 }, 12)!;
  expect(r).toMatchObject({ meses: 120, final: 405294.13, seu: 186320, rendimento: 218974.13, meta: { situacao: "noPrazo", mes: 97 } });
  expect(r.porAno.slice(1).map((p) => Math.round(p.valor))).toEqual([68662, 91445, 116962, 145540, 177549, 213398, 253549, 298519, 348885, 405294]);
  expect(r.marcos.map((m) => m.anos)).toEqual([1, 5, 10]);
  ```
  - Mais casos:
    - à vista: "empate" (diferença de R$ 0,50); "parcelar" (à vista 4.400); à vista ≥ total com `descontoOferecido`
      null; taxa 0 (`descontoEmpata` 0); 1 parcela; 121 parcelas dá `null`;
    - quitar: valor para quitar 18.000 (acima do papel) com `juroQuitar` null e "manter"; quitarHoje 0 dá `null`;
    - `taxaQueIguala` com alvo igual à soma dá `null`;
    - `juroDaDivida`:
      - mensal 1,89 dá 0,0189; anual 12 dá `taxaMensal(12)`;
      - "total", com 12 × 1.000 contra 10.000 desde 10/01/2026, fica perto de 0,0292 (3 casas);
      - pagamento único de 1.000 para 1.100, de 01/01 a 01/07/2026, dá `1.1^(365/(181×12)) − 1`;
      - sem juros (total = original) dá 0; juros sem taxa e sem total dá `null`; vencimento antes do começo dá `null`;
    - `pagamentosDaDivida`, em 22/12/2026:
      - 36 parcelas, 18 pagas, de 980, com a 19ª em 10/01/2027: 18 pagamentos, o primeiro com `meses` = 19 × 12 ÷ 365;
      - restante de 17 × 980 + 500: a última vale 500;
      - parcela vencida em 10/12/2026: `meses` 0;
      - pagamento único de 5.000 em 22/03/2027: `meses` = 90 × 12 ÷ 365;
    - `dividasParaQuitar` deixa de fora `they_owe`, `paid_off`, restante 0 e a dívida sem parcela nem vencimento, e
      ordena pelo vencimento;
    - render:
      - meta 40.000 com hoje 48.320: "ja";
      - meta 500.000 em 10 anos: "depois", com o mês certo;
      - aporte 0, taxa 0 e meta 1: "nunca";
      - marcos de 1, 2 e 3 anos: [1], [1, 2] e [1, 2, 3];
      - 51 anos dá `null`.
- [ ] **Step 2: Rodar e ver falhar** — `npx vitest run src/test/ferramentas.test.ts`. Expected: FAIL (módulo não existe).
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo e `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): as contas das Ferramentas"`

### Task 2: Sugestão de taxa e aporte médio (`lib/ferramentasCarteira.ts`)

**Files:**
- Create: `src/modules/financas/lib/ferramentasCarteira.ts`
- Test: `src/test/ferramentasCarteira.test.ts`

**Interfaces:**
- Consumes: `valorNaData`, `custoAte` e os tipos de `lib/carteira.ts`; `somarMeses`, `diasEntre` de `lib/dividas.ts`;
  `somarDias` de `lib/agenda.ts`.
- Produces:
  ```ts
  export type RendimentoCarteira = { taxaAno: number /* fração */; meses: number; doze: boolean };
  export const rendimentoCarteira: (invs: Investimento[], movs: Movimento[], pontos: PontoValor[], fotos: FotoValor[], hojeIso: string) => RendimentoCarteira | null;
  export const aporteMedio: (movs: Movimento[], hojeIso: string) => number;
  ```
- O começo:
  - O candidato é o maior entre `somarMeses(hoje, −12)` e o primeiro movimento consolidado.
  - Os candidatos são esse dia e as datas de pontos e fotos depois dele, até `somarDias(hoje, −180)`.
  - O primeiro em que todo investimento com movimento até o dia tem base diferente de `estimado`, ou está zerado
    (custo e valor abaixo de meio centavo), vira `S`.
- A conta:
  - `meses = round(dias ÷ 30,4375)`; `doze = dias ≥ 365`.
  - Anualiza quando `dias < 365`.
  - `null` se o divisor for menor que 100, ou se o resultado ficar fora de −0,5 a 1.

- [ ] **Step 1: Testes** (hoje `2026-12-22`; abertura e aportes consolidados)
  - A, 12 meses sem movimento: abertura em 10/01/2025, foto de 10.000 em 22/12/2025, `current_value` 11.000. Dá
    `{ taxaAno: 0.1, meses: 12, doze: true }` (`toBeCloseTo`).
  - B, com aporte: A mais um aporte de 1.000 em 22/06/2026 e `current_value` 12.100. Dá `taxaAno` ≈
    `1100 / (10000 + 1000 * 183 / 365)`.
  - C, período curto: abertura e foto de 10.000 em 01/04/2026, `current_value` 10.600. Dá `taxaAno` ≈
    `1.06 ** (365 / 265) − 1`, `meses` 9 e `doze` false.
  - Menos de 180 dias (primeiro movimento em 01/08/2026): `null`.
  - O começo anda até a primeira foto: abertura em 10/01/2025, sem foto até 10/04/2026 e foto de 10.000 nesse dia. Dá
    `S` em 10/04/2026, com `meses` 8.
  - Começo estimado: fotos só depois de 25/06/2026. Dá `null`.
  - Encerrado antes: A mais um investimento aberto e resgatado por inteiro em 2025, zerado e sem foto. Dá o mesmo que
    A.
  - `current_value` de 9.680: `taxaAno` ≈ −0,032. De 30.000: `null`. Divisor abaixo de 100: `null`.
  - `aporteMedio`:
    - sem movimentos: 0;
    - primeiro movimento em out/2026 (abertura de 5.000, mais aportes de 1.000 em out e 1.300 em nov): 1.150;
    - aportes de 1.150 de jun a nov, resgate de 600 em ago e aporte de 999 em dez: 1.050;
    - aporte não consolidado: fora;
    - só aberturas: 0;
    - resgate maior que os aportes: 0.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo, `carteira.test.ts` e `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): sugestão de taxa e aporte médio"`

### Task 3: Leitura (`useFerramentas`)

**Files:**
- Create: `src/modules/financas/hooks/useFerramentas.ts`
- Modify: `src/modules/financas/hooks/useInvestimentos.ts` (exportar `paraPonto`; o mapa das fotos vira `paraFoto`,
  exportado; o comportamento não muda)
- Test: `src/test/ferramentasDados.test.ts` (cliente simulado com `Proxy`, como `orcamentoDados.test.ts`)

**Interfaces:**
- Consumes: `paraDivida` (`useDividas.ts`), `paraInvestimento`, `paraMovimento`, `paraPonto` e `paraFoto`
  (`useInvestimentos.ts`), `fetchAllRows`.
- Produces:
  ```ts
  useFerramentas(userId: string | undefined): {
    carregando: boolean;
    erro: boolean;          // dívidas, investimentos ou movimentos
    dividas: Divida[];
    investimentos: Investimento[];
    movimentos: Movimento[];
    pontos: PontoValor[] | null;   // null quando a leitura falhou
    fotos: FotoValor[] | null;
    recarregar: () => Promise<void>;
  }
  ```

- [ ] **Step 1: Testes**
  - Lê `debts`, `investments`, `investment_movements`, `investment_values` e `investment_snapshots`; as três últimas
    com `range`.
  - Nenhuma chamada além de `select` (nem `insert`, `update`, `delete`, `upsert` ou `rpc`).
  - Os números viram número.
  - Erro em `debts` (ou em `investments`): `erro` true, com as listas vazias.
  - Erro só em `investment_values`: `erro` false e `pontos` null.
  - `recarregar` lê de novo.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Rodar** — o arquivo, `investimentosDados.test.ts` e `tsc`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): leitura das Ferramentas"`

### Task 4: Faixa da taxa e "À vista ou parcelado"

**Files:**
- Create em `src/modules/financas/components/ferramentas/`: `formato.ts`, `FaixaTaxa.tsx`, `AVistaOuParcelado.tsx`,
  `Barras.tsx` (linhas com rótulo, valor e barra proporcional, usadas pelas duas primeiras ferramentas)
- Test: `src/test/ferramentasTela.test.tsx`

**Interfaces:**
- Consumes: Tasks 1 e 2.
- Produces:
  - `formato.ts`: `pct(fracao, casas)` ("11,4%") e `numeroTaxa(n)` ("11,4").
  - `FaixaTaxa({ texto, onTexto, sugestao }: { texto: string; onTexto: (t: string) => void; sugestao: RendimentoCarteira | null })`.
  - `AVistaOuParcelado({ anoPct }: { anoPct: number | null })`.

- [ ] **Step 1: Testes**
  - `FaixaTaxa`:
    - "Seu dinheiro rende", com o campo "12" e "≈ 0,95% ao mês", "já sem imposto";
    - com o texto inválido, sem o "≈";
    - a sugestão "Sua carteira rendeu 11,4% nos últimos 12 meses", e "Usar 11,4%" chama `onTexto("11,4")`;
    - `doze` false: "o equivalente a 8,4% ao ano nos últimos 9 meses";
    - com a taxa igual à sugestão, sem botão; sugestão negativa: "−3,2%" e sem botão.
  - `AVistaOuParcelado`, com 10, 450 e 4.200 a 12%:
    - "Pagar à vista" e "Você economiza R$ 73,80" (`text-success`);
    - "R$ 4.273,80" e "R$ 4.500,00 no total"; "6,7% de desconto"; "O desconto que empata é 5,0%";
    - "Hoje" leva a "R$ 4.314,35"; à vista 4.400 leva a "Parcelar";
    - sem a taxa: "Digite quanto o seu dinheiro rende, de 0 a 100% ao ano."; campos vazios: pede o que falta, sem
      "R$".
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup: entradas à esquerda e resposta à direita, empilhando no celular, com o
  aviso "No cartão, a primeira vem na próxima fatura." e a nota de "em dinheiro de hoje".
- [ ] **Step 4: Rodar** — o arquivo, `noHardcodedColors`, `tsc` e `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): faixa da taxa e à vista ou parcelado"`

### Task 5: "Quitar ou investir"

**Files:**
- Create: `src/modules/financas/components/ferramentas/QuitarOuInvestir.tsx`
- Test: `src/test/ferramentasTela.test.tsx` (acrescentar; o `Select` do Radix pede os polyfills
  `hasPointerCapture`/`scrollIntoView`, com timeout de 15 s)

**Interfaces:**
- Consumes: Task 1 e `Barras`.
- Produces: `QuitarOuInvestir({ anoPct, dividas, hojeIso }: { anoPct: number | null; dividas: Divida[]; hojeIso: string })`.
  Passa `dividas` por `dividasParaQuitar` por dentro.

- [ ] **Step 1: Testes**
  - Com a dívida do mockup ("Financiamento do carro", 36 × 980 com 18 pagas, 1,89% ao mês, a 19ª daqui a um mês):
    - os fatos "R$ 980,00", "Faltam 18 de 36" e "1,89% ao mês";
    - "Para quitar hoje" com a estimativa;
    - "Quitar agora" e "Você economiza"; "A dívida cobra 1,89% ao mês";
    - o link "Ver a dívida" para `/debts/<id>`.
  - Digitar no campo de quitar e trocar de dívida volta à estimativa da outra.
  - Dívida sem taxa conhecida: o campo vazio e "Pergunte ao credor quanto fica para quitar hoje e digite aqui.", sem
    resultado.
  - Valor para quitar acima do papel: "Quitar hoje não dá desconto" e "Manter as parcelas".
  - Lista vazia: começa em "Outra", com "Você não tem dívidas em aberto com parcelas ou vencimento. Digite os números
    de uma."
  - "Outra" com 980, 18 e 1,89: o campo acompanha a estimativa "R$ 14.835,28" e a economia é "R$ 1.310,37".
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup. A escolha da dívida é um `Select`. O campo de quitar guarda se foi
  editado; trocar de dívida, ou os juros em "Outra", zera essa marca.
- [ ] **Step 4: Rodar** — o arquivo, `tsc` e `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): quitar ou investir"`

### Task 6: "Quanto vai render"

**Files:**
- Create: `src/modules/financas/components/ferramentas/QuantoVaiRender.tsx`, `ProjecaoGrafico.tsx` (Recharts, como o
  `EvolucaoGrafico`: área ciano no valor, linha cinza tracejada no "o que você pôs", `ReferenceLine` pontilhada na
  meta, `ReferenceDot` no mês dela; `role="img"` com um rótulo que diz o valor final)
- Test: `src/test/ferramentasTela.test.tsx` (acrescentar)

**Interfaces:**
- Consumes: Task 1.
- Produces: `QuantoVaiRender({ anoPct, valorCarteira, aporteMedio, hojeIso }: { anoPct: number | null; valorCarteira: number; aporteMedio: number; hojeIso: string })`.

- [ ] **Step 1: Testes** (hoje `2026-12-22`)
  - Com 48.320 e 1.150, os campos vêm preenchidos, com os avisos "sua carteira hoje, em Investimentos" e "a média do
    que entrou na carteira nos últimos 6 meses".
  - 10 anos a 12%: "Em 10 anos", "dez/2036", "R$ 405.294,13", "R$ 186.320,00 seus" e "R$ 218.974,13 de rendimento".
  - Meta de 300.000: "Você chega a R$ 300.000,00 em jan/2035, daqui a 8 anos e 1 mês."
  - Marcos: "Em 1 ano", "Em 5 anos" e "Em 10 anos".
  - Meta de 40.000: "Você já tem a meta." Meta de 500.000: "No prazo não chega".
  - A nota da inflação.
  - Com 0 anos: pede o prazo, sem resultado.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar** como o mockup.
- [ ] **Step 4: Rodar** — o arquivo, `noHardcodedColors`, `tsc` e `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): quanto vai render"`

### Task 7: Tela Ferramentas

**Files:**
- Modify (reescrever): `src/modules/financas/pages/Tools.tsx`
- Modify: `src/test/flowAdjustments.test.ts` (as peças de `ferramentas/` com vidro na guarda de `rounded-xl`)
- Test: `src/test/ferramentasPagina.test.tsx` (hook simulado com `vi.mock`, como `relatoriosPagina.test.tsx`)

- [ ] **Step 1: Testes**
  - Carregando: o esqueleto.
  - A descrição "Contas para decidir antes de gastar, partindo dos seus números."
  - As abas "À vista ou parcelado", "Quitar ou investir" e "Quanto vai render" (no celular, "À vista?", "Quitar?" e
    "Render"):
    - trocar de aba guarda `flow.ferramentas.aba`;
    - abrir de novo volta na guardada;
    - valor guardado estranho volta para "À vista ou parcelado".
  - A taxa começa em "10":
    - digitar "12,5" guarda `"12.5"`;
    - digitar "abc" não guarda e as contas pedem a taxa.
  - A sugestão sai dos dados do hook, e "Usar" troca a taxa.
  - "Quanto vai render" recebe a soma dos `current_value` e o aporte médio.
  - Erro: "Não deu para ler seus investimentos e dívidas. As contas funcionam com o que você digitar.", e "Tentar de
    novo" chama `recarregar`; as abas continuam.
- [ ] **Step 2: Rodar e ver falhar.** Expected: FAIL.
- [ ] **Step 3: Implementar.** A tela guarda o texto da taxa no estado, começando pelo valor guardado com vírgula, e
  chama `guardarTaxa(String(n))` só quando `lerTaxa` aceita. A faixa vem antes da ferramenta.
- [ ] **Step 4: Rodar** — o arquivo, `flowAdjustments`, `estrutura`, `semLovable`, `noHardcodedColors`, `navigation`,
  `tsc` e `eslint`. Expected: PASS.
- [ ] **Step 5: Commit** — `git add -A src && git commit -m "feat(financas): tela Ferramentas com as três contas"`

### Task 8: Fechamento

**Files:**
- Modify: `CLAUDE.md`, nas Tabelas: a nota das Ferramentas (só leitura, sem migration; taxa e aba no aparelho; a
  sugestão pelo Dietz modificado em `lib/ferramentasCarteira.ts`; as contas em `lib/ferramentas.ts`).

- [ ] **Step 1:** Atualizar o `CLAUDE.md`.
- [ ] **Step 2: Verificação completa** — `npx vitest run --testTimeout=30000`, `tsc`, `eslint` nos arquivos mexidos e
  `npm run build`. Expected: tudo verde.
- [ ] **Step 3: Olhar no app** — se o navegador conectado não alcançar, anotar.
- [ ] **Step 4: Commit** — `git commit -am "docs: Ferramentas no CLAUDE.md"`
