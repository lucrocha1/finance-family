# Identidade e design system do Flow: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** trocar a cara do app inteiro para o Flow: nome, logo, tema escuro de vidro, cores com significado
(ciano = dado, verde = positivo, vermelho = negativo), fontes e formas da referência.

**Architecture:** o app já é escuro, de vidro e com números em mono, e usa variáveis de tema em ~1.700
lugares. O plano troca os valores dessas variáveis num tema único, centraliza as cores de gráfico em
`src/lib/chartColors.ts`, desenha o logo em SVG a partir da imagem original e limpa à mão os ~240 pontos
com cor fixa, tela por tela, com um teste-guarda que impede cor fixa de voltar.

**Tech Stack:** React 18 + TypeScript + Vite 5 + Tailwind 3.4 + shadcn/ui + Recharts + Vitest 3 + sharp
0.34 (já instalado) + vite-node (vem com o Vitest).

**Spec:** [docs/superpowers/specs/2026-12-15-flow-identidade-design.md](../specs/2026-12-15-flow-identidade-design.md).
**Referência visual:** [docs/design/flow-referencia.html](../../design/flow-referencia.html) (abrir no
navegador, tema "Escuro"). Na dúvida sobre um detalhe visual, vale a referência.

## Global Constraints

- Tailwind continua na 3.4 (o 4 é da parte 3). Nenhuma dependência nova.
- Tema único escuro. O `<html>` leva `class="dark"` fixo, para as variantes `dark:` do shadcn continuarem valendo.
- Cores (spec): fundo #050507; painel de vidro rgba(22,22,26,.55), borda rgba(255,255,255,.09), blur 22px;
  texto #f4f4f5 / #d4d4d8; apagado #8a8a93; fraco #5a5a62; pílula ativa e botão principal #f4f4f5 com texto
  #0a0a0a; dado #22d3ee; positivo #4ade80; negativo #f87171 (botão de apagar #ef4444); aviso neutro; rampa
  #22d3ee, #06b6d4, #0891b2, #0e7490, #155e75; "Outros" #3f3f46.
- Tokens consumidos pelo Tailwind como `hsl(var(--x))` **não podem ter alfa** no valor. Senão, classes como
  `bg-primary/15` param de funcionar. Alfa só nas variáveis usadas em CSS próprio (`--glass-*`).
- `primary` é só botão, pílula ativa e foco. Gráfico, barra de progresso, % e número em destaque de dado usam
  `data` (ciano).
- Sem amarelo, laranja, roxo, azul ou rosa. Atrasado/urgente é vermelho; "vence em breve" e tipos são neutros.
- Banco intocado: nenhuma migration. As colunas `color` (categorias, contas, cartões, metas, grupos) ficam.
  Quem **cria** registro grava `DEFAULT_ENTITY_COLOR` ("#71717a"); quem **edita** não manda `color`.
- Família intocada (é a parte 2). `SetupFamily.tsx` só recebe o que vier pelos tokens.
- Chaves internas que o usuário não vê ficam como estão: `finance-family-notifications-last-run` e o
  comentário do job `finance-family-recurrences` em `generate-recurrences`. Nenhuma rotina precisa de deploy.
- Textos em pt-BR; dinheiro em R$ (1.000,00); datas DD/MM/AAAA.
- Linha de base de 15/12/2026: `npx vitest run` passa; `npm run build` passa; `npm run lint` tem **66
  problemas (53 erros, 13 avisos)** já existentes. Ao fim de cada tarefa, o total do lint não pode passar de 66.
- Um commit por tarefa (mensagem em pt-BR, terminando com
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`), seguido de `git push`: o Lucas trabalha direto na `main`.

## Review Focus

- Classes com opacidade sobre tokens (`bg-primary/15`, `text-foreground/75`, `bg-warning/10`) quebram em
  silêncio se um token tiver alfa → teste "tokens usados pelo Tailwind não têm alfa" (Tarefa 2).
- As variantes `dark:` (badge, alert, chart) somem se o `<html>` perder a classe `dark`, por exemplo por um
  tema "light" antigo salvo no navegador → testes do `index.html` (Tarefa 2) e "nada importa ThemeContext" (Tarefa 5).
- Pizza com mais de 5 categorias, com valores zerados ou só com "Sem categoria" → testes de `toCategorySlices` (Tarefa 1).
- Criar categoria, conta, cartão ou meta sem o seletor de cor tem que continuar salvando (a coluna pode ser
  obrigatória) → teste-guarda de `color: DEFAULT_ENTITY_COLOR` nos inserts (Tarefa 9), e o Lucas cria um de cada no fim (Tarefa 10).
- Logo ilegível em tamanho pequeno (favicon, barra recolhida) → teste de semelhança do F com o original e
  das dimensões dos ícones (Tarefa 3).

---

### Tarefa 1: Cores de gráfico e fatias por categoria

**Files:**
- Modify: `src/lib/chartColors.ts`
- Create: `src/lib/categorySlices.ts`
- Test: `src/test/chartColors.test.ts`, `src/test/categorySlices.test.ts`

**Interfaces:**
- Produces (`src/lib/chartColors.ts`): `DATA_RAMP = ["#22d3ee","#06b6d4","#0891b2","#0e7490","#155e75"] as const`;
  `DATA_OTHER = "#3f3f46"`; `rampColor(rank: number): string` (rank começa em 0; rank < 0 ou ≥ 5 → `DATA_OTHER`);
  `CHART_COLORS: ChartColors`; `useChartColors(): ChartColors` (devolve `CHART_COLORS`, sem depender de tema).
  O tipo `ChartColors` não muda.
- Produces (`src/lib/categorySlices.ts`): `type SliceInput = { key: string; name: string; value: number }`;
  `type Slice = SliceInput & { color: string; percentage: number; isOther: boolean }`;
  `toCategorySlices(items: SliceInput[], max = 5): { rows: Slice[]; total: number }`.

- [ ] **Passo 1: escrever os testes que falham**

```ts
// src/test/chartColors.test.ts
import { CHART_COLORS, DATA_OTHER, DATA_RAMP, rampColor } from "@/lib/chartColors";

describe("chartColors", () => {
  it("a maior fatia leva o ciano mais forte", () => {
    expect(rampColor(0)).toBe("#22d3ee");
    expect(rampColor(4)).toBe("#155e75");
  });
  it("da 6ª posição em diante (ou rank inválido) é Outros", () => {
    expect(rampColor(5)).toBe(DATA_OTHER);
    expect(rampColor(-1)).toBe(DATA_OTHER);
  });
  it("positivo verde, negativo vermelho, dado ciano", () => {
    expect(CHART_COLORS.income).toBe("#4ade80");
    expect(CHART_COLORS.expense).toBe("#f87171");
    expect(CHART_COLORS.primary).toBe(DATA_RAMP[0]);
  });
});
```

```ts
// src/test/categorySlices.test.ts
import { DATA_OTHER } from "@/lib/chartColors";
import { toCategorySlices } from "@/lib/categorySlices";

const items = (vals: number[]) => vals.map((v, i) => ({ key: `c${i}`, name: `Cat ${i}`, value: v }));

describe("toCategorySlices", () => {
  it("mantém as 5 maiores, em ordem, e junta o resto em Outros", () => {
    const { rows, total } = toCategorySlices(items([10, 70, 5, 40, 20, 30, 1]));
    expect(total).toBe(176);
    expect(rows.map((r) => r.value)).toEqual([70, 40, 30, 20, 10, 6]);
    expect(rows[0].color).toBe("#22d3ee");
    expect(rows[5]).toMatchObject({ key: "__others__", name: "Outros (2)", color: DATA_OTHER, isOther: true });
    expect(rows.reduce((s, r) => s + r.percentage, 0)).toBeCloseTo(100);
  });
  it("sem Outros quando cabe tudo", () => {
    const { rows } = toCategorySlices(items([3, 2, 1]));
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.isOther)).toBe(false);
  });
  it("respeita max", () => {
    expect(toCategorySlices(items([3, 2, 1]), 2).rows.map((r) => r.name)).toEqual(["Cat 0", "Cat 1", "Outros (1)"]);
  });
  it("ignora zero e negativo; lista vazia não quebra", () => {
    expect(toCategorySlices(items([0, -5]))).toEqual({ rows: [], total: 0 });
    expect(toCategorySlices([])).toEqual({ rows: [], total: 0 });
  });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/chartColors.test.ts src/test/categorySlices.test.ts`. Esperado: FALHA (exports inexistentes).
- [ ] **Passo 3: implementar.** Em `chartColors.ts`: remover `LIGHT`, `DARK` e o import de `useTheme`; um só
  `CHART_COLORS` = { income "#4ade80", expense "#f87171", primary "#22d3ee", primarySoft "rgba(34,211,238,0.18)",
  brandDark "#155e75", accentBright "#22d3ee", grid "rgba(255,255,255,0.06)", axis "#8a8a93",
  tooltipBg "rgba(22,22,26,0.92)", tooltipBorder "rgba(255,255,255,0.09)", tooltipText "#f4f4f5",
  warning "#f4f4f5", info "#22d3ee" }. `toCategorySlices` filtra `value > 0`, ordena por valor decrescente,
  dá `rampColor(i)` às `max` primeiras e soma o resto numa linha "Outros (n)"; `percentage = value / total * 100`.
- [ ] **Passo 4:** rodar os dois testes de novo. Esperado: PASSA. Rodar `npx vitest run`: tudo passa.
- [ ] **Passo 5:** commit `feat(flow): paleta de graficos e fatias por categoria em ciano` + push.

### Tarefa 2: Tokens e CSS do tema único

**Files:**
- Modify: `src/index.css`, `tailwind.config.ts`, `index.html`
- Test: `src/test/themeTokens.test.ts`

**Interfaces:**
- Produces: classes Tailwind `bg-data`/`text-data`/`border-data`, `text-faint`, `bg-destructive-strong`;
  classe CSS `.glass-inner` (item aninhado); raios `rounded-lg` 18px, `rounded-md` 12px, `rounded-sm` 9px.

- [ ] **Passo 1: escrever o teste que falha**

```ts
// src/test/themeTokens.test.ts
// @vitest-environment node
import { readFileSync } from "node:fs";

const css = readFileSync("src/index.css", "utf8");
const html = readFileSync("index.html", "utf8");
const token = (n: string) => css.match(new RegExp(`--${n}:\\s*([^;]+);`))?.[1].trim();

describe("tema do Flow", () => {
  it("é um tema só, sem verde além do positivo", () => {
    expect(css).not.toMatch(/\.dark\s*\{/);
    expect(css.match(/\b142 \d+%/g)).toHaveLength(1); // só --success
  });
  it("tem os valores do spec", () => {
    expect(token("background")).toBe("240 17% 2%");
    expect(token("primary")).toBe("240 5% 96%");
    expect(token("data")).toBe("188 86% 53%");
    expect(token("success")).toBe("142 69% 58%");
    expect(token("destructive")).toBe("0 91% 71%");
    expect(token("destructive-strong")).toBe("0 84% 60%");
    expect(token("warning")).toBe("240 5% 96%");
    expect(token("glass-bg")).toBe("240 8% 9% / 0.55");
  });
  it("tokens usados pelo Tailwind não têm alfa", () => {
    for (const n of ["background", "foreground", "card", "popover", "primary", "secondary", "muted", "accent",
      "destructive", "destructive-strong", "success", "warning", "info", "border", "input", "ring", "data", "faint"]) {
      expect(token(n), n).toBeDefined();
      expect(token(n), n).not.toContain("/");
    }
  });
  it("o html é sempre escuro", () => {
    expect(html).toMatch(/<html[^>]*class="dark"/);
    expect(html).not.toContain("finance-family-theme");
    expect(html).toMatch(/name="theme-color" content="#050507"/);
  });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/themeTokens.test.ts`. Esperado: FALHA.
- [ ] **Passo 3: `src/index.css`.** Um só bloco `:root` (o bloco claro e o `.dark` saem), com estes valores.
  A lista está como "nome valor"; no CSS, cada um vira `--nome: valor;`. As variáveis que não aparecem aqui
  saem, inclusive `--glow-2`:

```
--background 240 17% 2%      --foreground 240 5% 96%      --card 240 8% 9%            --card-foreground 240 5% 96%
--popover 240 8% 8%          --popover-foreground 240 5% 96%
--primary 240 5% 96%         --primary-foreground 0 0% 4% --primary-hover 0 0% 100%
--secondary 240 4% 12%       --secondary-foreground 240 5% 96%   --muted 240 4% 12%   --muted-foreground 240 4% 56%
--accent 240 4% 14%          --accent-foreground 240 5% 96%      --accent-hover 240 4% 18%
--accent-light 240 4% 14%    --accent-light-foreground 240 5% 84%  --accent-bright 188 86% 53%
--brand-dark 240 4% 12%      --brand-dark-foreground 240 5% 96%  --brand-dark-muted 240 4% 56%
--destructive 0 91% 71%      --destructive-foreground 0 0% 4%    --destructive-strong 0 84% 60%  --destructive-light 0 60% 12%
--success 142 69% 58%        --warning 240 5% 96%                --warning-light 240 4% 14%
--info 188 86% 53%           --info-hover 188 86% 45%            --data 188 86% 53%   --faint 240 4% 37%
--border 240 4% 13%          --input 240 4% 14%                  --ring 240 4% 40%    --radius 1.125rem
--accent-rgb 255 255 255
--sidebar-background 240 8% 9%   --sidebar-foreground 240 5% 84%   --sidebar-primary 240 5% 96%
--sidebar-primary-foreground 0 0% 4%   --sidebar-accent 240 4% 12%   --sidebar-accent-foreground 240 5% 96%
--sidebar-border 240 4% 13%   --sidebar-ring 240 4% 40%   --sidebar-hover-bg 240 4% 12%   --sidebar-hover-foreground 240 5% 96%
--sidebar-header-bg 0 0% 100% / 0.02
--section-label 240 4% 37%   --placeholder-icon 240 4% 37%   --placeholder-subtitle 240 4% 56%   --overlay 240 17% 2%
--shadow-card 0 16px 50px rgba(0,0,0,.5)   --shadow-card-hover 0 18px 54px rgba(0,0,0,.55)
--shadow-glow 0 0 0 1px rgba(255,255,255,.12)   --gradient-accent linear-gradient(135deg, hsl(188 86% 53%), hsl(188 86% 45%))
--glass-bg 240 8% 9% / 0.55   --glass-bg-strong 240 8% 9% / 0.92   --glass-border 0 0% 100% / 0.09   --glass-blur 22px
--glass-shadow 0 16px 50px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.05)   --glass-luz 0 0% 100% / 0.04
--ambient-vignette 240 17% 2% / 0.55   --glow-1 0 0% 100%
```

  E mais:
  - `body`: fundo `hsl(var(--background))` com `radial-gradient(ellipse 45% 55% at 58% 40%, rgba(255,255,255,.045), transparent 70%)`
    mais a vinheta atual. Sai o halo verde.
  - `.glass` e `.glass-strong`: `saturate(140%)` e blur `var(--glass-blur)`.
  - `.glass-card`: sombra `var(--glass-shadow)`. No hover, só `border-color: rgba(255,255,255,.16)`; sai o `::after`
    com brilho. A promoção de `.bg-card`/`.bg-popover`/`.bg-secondary`/`.bg-input`/`.bg-muted` para vidro continua.
  - Nova `.glass-inner`: `background: rgba(255,255,255,.035); border: 1px solid rgba(255,255,255,.07); border-radius: 12px`.
  - `.bg-gradient-brand-soft` sai na Tarefa 5. Aqui fica como `rgba(255,255,255,.08)` para não quebrar o menu entre as tarefas.
  - Saem os utilitários sem uso: `.vorne-hover-lift`, `.vorne-eyebrow`, `.vorne-divider-glow`, `.bg-grid`, `.animate-fade-in-up`
    e `.animate-delay-*` (contagem de uso = 0).
  - `.tabular-nums` e `.metric-value` continuam em JetBrains Mono. A barra de rolagem fica `rgba(255,255,255,.08)`,
    e `rgba(255,255,255,.2)` no hover.
- [ ] **Passo 4: `tailwind.config.ts`.** Em `colors`: `data: { DEFAULT: "hsl(var(--data))" }`, `faint: "hsl(var(--faint))"`,
  `"destructive-strong": "hsl(var(--destructive-strong))"`. `borderRadius`: `lg: "var(--radius)"`, `md: "0.75rem"`,
  `sm: "0.5625rem"`. `darkMode: ["class"]` fica.
- [ ] **Passo 5: `index.html`.** `<html lang="pt-BR" class="dark">`; sai o `<script>` que lê `finance-family-theme`;
  `<meta name="theme-color" content="#050507">`.
- [ ] **Passo 6:** `npx vitest run`: tudo passa. `npm run build`: passa.
- [ ] **Passo 7:** commit `feat(flow): tokens do tema unico escuro de vidro` + push.

### Tarefa 3: Logo do Flow em SVG e ícones do app

**Files:**
- Create: `src/components/brand/flowPaths.ts`, `src/components/brand/FlowLogo.tsx`, `scripts/generate-icons.ts`
- Modify: `package.json` (script `"icons": "vite-node scripts/generate-icons.ts"`), `public/favicon.png`,
  `public/apple-touch-icon.png`, `public/pwa-192.png`, `public/pwa-512.png`, `public/pwa-512-maskable.png`
- Test: `src/test/brandLogo.test.ts`

**Interfaces:**
- Produces (`flowPaths.ts`): `type LogoDef = { width: number; height: number; paths: { d: string; stroke?: number }[] }`
  (sem `stroke`: caminho preenchido; com `stroke`: traço daquela largura, pontas e junções arredondadas);
  `WORDMARK: LogoDef` (587×200); `MARK: LogoDef` (o F, 150×200);
  `svgMarkup(def: LogoDef, opts: { color: string; background?: string; size?: number; scale?: number; raw?: boolean }): string`.
  Com `raw: true`, devolve o desenho no tamanho natural (`width`×`height`), sem quadrado; é o que o teste de
  semelhança usa. Sem `raw`, devolve um quadrado `size`×`size` com o desenho centralizado, ocupando `scale` da
  altura (padrão 1). Sem `background`, o fundo é transparente.
- Produces (`FlowLogo.tsx`): `FlowWordmark({ className }: { className?: string })` e
  `FlowMark({ className }: { className?: string })`: `<svg>` com `fill`/`stroke` = `currentColor`, `role="img"`, `aria-label="Flow"`.

Medidas do original (`docs/design/flow-logo-original.png`, 1254×1254, branco no preto), já no sistema de
coordenadas do recorte que começa em x=334, y=512: wordmark 587×200; traço ≈ 33. Caixas: **F** x 0–149,
y 0–197 (haste à esquerda; duas faixas curvas que sobem da esquerda para a direita, a de cima termina na barra
superior e a de baixo na barra do meio, em y≈108); **l** x 175–230, y 0–197 (haste com pé curvo para a
direita); **o** x 232–383, y 49–199 (anel, Ø externo 151); **w** x 385–586, y 54–197 (dois "v" com fundos
arredondados).

- [ ] **Passo 1: escrever o teste que falha**

```ts
// src/test/brandLogo.test.ts
// @vitest-environment node
import sharp from "sharp";
import { MARK, WORDMARK, svgMarkup, type LogoDef } from "@/components/brand/flowPaths";

const ORIGINAL = "docs/design/flow-logo-original.png";
const mask = async (img: sharp.Sharp, w: number, h: number) => {
  const buf = await img.resize(w, h, { fit: "fill" }).greyscale().raw().toBuffer();
  return Array.from(buf, (v) => v > 128);
};
const iou = (a: boolean[], b: boolean[]) => {
  let inter = 0, union = 0;
  a.forEach((v, i) => { if (v && b[i]) inter++; if (v || b[i]) union++; });
  return inter / union;
};
const similarity = async (def: LogoDef, width: number) => {
  const original = await mask(sharp(ORIGINAL).extract({ left: 334, top: 512, width, height: 200 }), width, 200);
  const drawn = await mask(
    sharp(Buffer.from(svgMarkup(def, { color: "#fff", background: "#000", size: 0, raw: true }))), width, 200);
  return iou(original, drawn);
};

describe("logo do Flow", () => {
  it("o wordmark bate com o original", async () => { expect(await similarity(WORDMARK, 587)).toBeGreaterThan(0.85); });
  it("o F bate com o original", async () => { expect(await similarity(MARK, 150)).toBeGreaterThan(0.85); });
  it.each([["favicon.png", 48], ["apple-touch-icon.png", 180], ["pwa-192.png", 192], ["pwa-512.png", 512], ["pwa-512-maskable.png", 512]])(
    "%s tem %ipx", async (file, px) => {
      const { width, height } = await sharp(`public/${file}`).metadata();
      expect([width, height]).toEqual([px, px]);
    });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/brandLogo.test.ts`. Esperado: FALHA (módulo inexistente).
- [ ] **Passo 3: desenhar `WORDMARK` e `MARK`** em `flowPaths.ts` pelas medidas acima. Para conferir, gere um PNG
  com `svgMarkup(..., { raw: true })` e sharp no scratchpad e abra ao lado do recorte do original. Ajuste até o
  teste de semelhança passar (> 0,85) e o F ficar reconhecível.
- [ ] **Passo 4: `FlowLogo.tsx`** com os dois componentes.
- [ ] **Passo 5: `scripts/generate-icons.ts`** (roda com `npm run icons`): F branco `#f4f4f5` sobre `#050507`.
  `favicon.png` 48px escala 0,8; `apple-touch-icon.png` 180px, `pwa-192.png` e `pwa-512.png` escala 0,6;
  `pwa-512-maskable.png` 512px escala 0,45 (fica dentro da zona segura). Rodar `npm run icons`.
- [ ] **Passo 6:** `npx vitest run`: tudo passa. Abrir `public/pwa-512.png` e `public/favicon.png` e conferir o F.
- [ ] **Passo 7:** commit `feat(flow): logo em SVG e icones do app` + push.

### Tarefa 4: Nome Flow nos textos e no app instalado

**Files:**
- Modify: `index.html`, `vite.config.ts`, `src/pages/Login.tsx`, `src/pages/ImportCsv.tsx`, `src/sw.ts`, `src/index.css` (comentário do topo)
- Test: `src/test/brandName.test.ts`

**Interfaces:**
- Produces: a lista `FILES` do `brandName.test.ts`. A Tarefa 5 acrescenta `AppLayout.tsx` a ela.

- [ ] **Passo 1: escrever o teste que falha**

```ts
// src/test/brandName.test.ts
// @vitest-environment node
import { readFileSync } from "node:fs";

const FILES = ["index.html", "vite.config.ts", "src/sw.ts", "src/pages/Login.tsx", "src/pages/ImportCsv.tsx", "src/index.css"];

describe("nome Flow", () => {
  it.each(FILES)("%s não fala mais em Finance Family", (f) => {
    expect(readFileSync(f, "utf8")).not.toMatch(/Finance Family/i);
  });
  it("o app instalado se chama Flow e abre em preto", () => {
    const vite = readFileSync("vite.config.ts", "utf8");
    expect(vite).toMatch(/name:\s*"Flow"/);
    expect(vite).toMatch(/short_name:\s*"Flow"/);
    expect(vite).toMatch(/theme_color:\s*"#050507"/);
    expect(vite).toMatch(/background_color:\s*"#050507"/);
  });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/brandName.test.ts`. Esperado: FALHA.
- [ ] **Passo 3: trocar os textos.** `index.html`: `<title>`, `apple-mobile-web-app-title`, `author` e `og:title`
  passam a "Flow"; `og:description` (e `description`, se houver) = "Sistema pessoal: tarefas, notas, finanças e
  hábitos". `vite.config.ts`: `name`/`short_name` "Flow", mesma `description`, `theme_color` e `background_color`
  "#050507". `Login.tsx`: subtítulo "Entre para continuar no Flow". `ImportCsv.tsx`: cabeçalho "Campo no Flow".
  `sw.ts`: título padrão "Flow". `index.css`: o comentário do topo descreve o Flow.
- [ ] **Passo 4:** `npx vitest run`: tudo passa. `npm run build`: passa.
- [ ] **Passo 5:** commit `feat(flow): nome Flow nos textos e no manifest` + push.

### Tarefa 5: Tema fixo e barra lateral de vidro flutuante

**Files:**
- Delete: `src/contexts/ThemeContext.tsx`, `src/assets/sidebar-logo.png`, `public/sidebar-logo.png`
- Modify: `src/App.tsx`, `src/components/ui/sonner.tsx`, `src/components/layout/AppLayout.tsx`, `src/index.css`
  (sai `.bg-gradient-brand-soft`), `src/test/brandName.test.ts` (acrescentar `src/components/layout/AppLayout.tsx` em `FILES`)
- Test: `src/test/themeFixed.test.ts`

**Interfaces:**
- Consumes: `FlowWordmark`, `FlowMark` (Tarefa 3); `text-faint`, raios (Tarefa 2).

- [ ] **Passo 1: escrever o teste que falha** (e acrescentar `AppLayout.tsx` ao `FILES` do `brandName.test.ts`)

```ts
// src/test/themeFixed.test.ts
// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
});

describe("tema fixo", () => {
  it("ninguém importa ThemeContext nem next-themes", () => {
    const files = walk("src").filter((f) => !f.includes(join("src", "test")));
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/contexts\/ThemeContext|next-themes/);
  });
  it("não existe botão de trocar tema", () => {
    expect(readFileSync("src/components/layout/AppLayout.tsx", "utf8")).not.toMatch(/toggleTheme|sidebar-logo/);
  });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/themeFixed.test.ts src/test/brandName.test.ts`. Esperado: FALHA.
- [ ] **Passo 3: tirar o tema.** Apagar `ThemeContext.tsx` e o `ThemeProvider` do `App.tsx`. `sonner.tsx`: sem
  `next-themes`, com `theme="dark"` fixo.
- [ ] **Passo 4: `AppLayout.tsx`**, comparando com a barra lateral da referência:
  - Sai o botão de tema, junto com `Sun`, `Moon` e `useTheme`.
  - `aside` vira painel flutuante: `fixed left-3 top-3 bottom-3 z-40 glass rounded-lg`, largura 240px aberta e
    72px recolhida. No celular, 260px, escondida com `-translate-x-[calc(100%+12px)]`.
  - Topo da barra sem borda nem fundo próprio: `FlowWordmark` (`h-7`, `text-foreground`) aberta, `FlowMark` recolhida.
    O botão de recolher fica `ghost`, redondo.
  - Item do menu: `mx-2 rounded-full px-3 py-2 text-[13px]`, ícone `h-4 w-4` com `strokeWidth={1.6}`. Ativo:
    `bg-primary text-primary-foreground font-medium`, com o ícone na mesma cor. Inativo:
    `text-sidebar-foreground/80 hover:bg-white/[0.06] hover:text-foreground`.
  - Rótulo "Extras" em `text-[11px] text-faint`, sem caixa alta. Divisórias `bg-white/[0.06]`.
  - Conteúdo com margem esquerda = largura da barra + 24px.
  - Cabeçalho da página sem `border-b`, com `bg-background/60 backdrop-blur-md`. Título em `font-medium`.
- [ ] **Passo 5:** apagar os dois `sidebar-logo.png` e a classe `.bg-gradient-brand-soft`.
- [ ] **Passo 6:** `npx vitest run`: tudo passa. `npm run build`: passa. Lint ≤ 66.
- [ ] **Passo 7:** commit `feat(flow): tema fixo e barra lateral de vidro com pilula ativa` + push.

### Tarefa 6: Botões, selos e barra de progresso

**Files:**
- Modify: `src/components/ui/button.tsx`, `src/components/ui/badge.tsx`, `src/components/ui/progress.tsx`, `src/components/ui/toast.tsx`
- Test: `src/test/uiVariants.test.tsx`

- [ ] **Passo 1: escrever o teste que falha**

```tsx
// src/test/uiVariants.test.tsx
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

describe("componentes no padrão Flow", () => {
  it("botões são pílula; apagar usa o vermelho forte", () => {
    render(<><Button>Salvar</Button><Button variant="destructive">Apagar</Button></>);
    expect(screen.getByText("Salvar").className).toMatch(/rounded-full/);
    expect(screen.getByText("Apagar").className).toMatch(/bg-destructive-strong/);
  });
  it.each(["warning", "pending", "info", "success"] as const)("selo %s não usa amarelo, azul nem verde-esmeralda", (v) => {
    render(<Badge variant={v}>{v}</Badge>);
    expect(screen.getByText(v).className).not.toMatch(/amber|blue|emerald|dark:/);
  });
  it("selo info é ciano (dado)", () => {
    render(<Badge variant="info">i</Badge>);
    expect(screen.getByText("i").className).toMatch(/text-data/);
  });
  it("progresso é ciano", () => {
    const { container } = render(<Progress value={40} />);
    expect(container.querySelector("[style*='translateX']")?.className).toMatch(/bg-data/);
  });
  it("toast de erro usa o token, não o vermelho da paleta", () => {
    expect(readFileSync("src/components/ui/toast.tsx", "utf8")).not.toMatch(/red-\d/);
  });
});
```

- [ ] **Passo 2:** `npx vitest run src/test/uiVariants.test.tsx`. Esperado: FALHA.
- [ ] **Passo 3: implementar.**
  - **Botão:** a base troca `rounded-md` por `rounded-full`, e os tamanhos `sm`/`lg` perdem o `rounded-md`.
    `destructive` = `bg-destructive-strong text-white hover:bg-destructive-strong/90`. `outline` =
    `border border-white/10 bg-white/[0.04] hover:bg-white/[0.08]`. `ghost` = `hover:bg-white/[0.06]`.
    `link` = `text-foreground underline-offset-4 hover:underline`.
  - **Selo:** `success` = `border-transparent bg-success/15 text-success`. `warning` e `pending` =
    `border-white/20 bg-transparent text-foreground`. `info` = `border-transparent bg-data/15 text-data`. Saem os `dark:`.
  - **Progresso:** o indicador usa `bg-data`, e o trilho fica `bg-white/[0.08]`.
  - **Toast `destructive`:** troca `red-*` por `destructive`.
- [ ] **Passo 4:** `npx vitest run`: tudo passa. Lint ≤ 66.
- [ ] **Passo 5:** commit `feat(flow): botoes em pilula, selos e progresso no padrao Flow` + push.

### Tarefa 7: Dashboard, Relatórios e Metas sem cor de categoria

**Files:**
- Create: `src/lib/entityColors.ts`
- Modify: `src/pages/Dashboard.tsx`, `src/pages/Reports.tsx`, `src/pages/Goals.tsx`
- Test: `src/test/noHardcodedColors.test.ts`

**Interfaces:**
- Consumes: `toCategorySlices`, `rampColor`, `DATA_OTHER`, `CHART_COLORS` (Tarefa 1).
- Produces: `DEFAULT_ENTITY_COLOR = "#71717a"` em `src/lib/entityColors.ts`; a lista `FILES` do teste-guarda
  (as Tarefas 8 e 9 acrescentam arquivos).

- [ ] **Passo 1: escrever o teste-guarda que falha**

```ts
// src/test/noHardcodedColors.test.ts
// @vitest-environment node
import { readFileSync } from "node:fs";

const FILES = ["src/pages/Dashboard.tsx", "src/pages/Reports.tsx", "src/pages/Goals.tsx"];
const HEX = /#[0-9a-fA-F]{6}\b/;
const PALETTE = /\b(?:bg|text|border|fill|stroke|ring|from|via|to)-(?:emerald|green|red|cyan|teal|yellow|amber|blue|purple|violet|orange|pink|rose|sky|indigo|lime|fuchsia)-\d/;
const ENTITY_COLOR = /\b(?:category|rawCategory|cat|group|goal|account|card|c|g)\??\.color\b/;

describe.each(FILES)("%s", (f) => {
  const src = readFileSync(f, "utf8");
  it("não tem hex fixo", () => expect(src).not.toMatch(HEX));
  it("não tem classe de cor da paleta", () => expect(src).not.toMatch(PALETTE));
  it("não pinta nada com a cor própria de categoria, grupo, meta, conta ou cartão", () => expect(src).not.toMatch(ENTITY_COLOR));
});
```

- [ ] **Passo 2:** `npx vitest run src/test/noHardcodedColors.test.ts`. Esperado: FALHA.
- [ ] **Passo 3: `Dashboard.tsx`.** As duas rosquinhas (`donutData` e `incomeDonutData`) agrupam em `SliceInput` e
  chamam `toCategorySlices(..., 5)`. O `TOP = 6` vira 5, conforme o spec. Saem os hex.
- [ ] **Passo 4: `Reports.tsx`.** Em `categoryExpenses`, a cor do item é `rampColor(index)`. No `trendByCategory`,
  as séries usam `rampColor(i)`, e "Outros" usa `DATA_OTHER`. A lista ranqueada usa a mesma cor da fatia.
- [ ] **Passo 5: `Goals.tsx`.**
  - Barras de orçamento: o gasto é `CHART_COLORS.primary` e passa a `hsl(var(--destructive))` quando estoura.
  - Sai o `GOAL_COLORS` e o seletor de cor da meta. O progresso da meta usa `data`.
  - Criar meta grava `color: DEFAULT_ENTITY_COLOR`. Editar não manda `color`.
  - Nenhuma leitura de `.color` de categoria, grupo ou meta.
- [ ] **Passo 6:** `npx vitest run`: tudo passa. `npm run build`: passa. Lint ≤ 66.
- [ ] **Passo 7:** commit `feat(flow): dashboard, relatorios e metas com a rampa ciano` + push.

### Tarefa 8: Telas de finanças com cor fixa

**Files:**
- Modify: `src/pages/Cards.tsx`, `src/pages/CardInvoiceDetail.tsx`, `src/pages/Investments.tsx`,
  `src/components/InvestmentMovementDialog.tsx`, `src/pages/Schedule.tsx`, `src/pages/Debts.tsx`,
  `src/pages/DebtDetail.tsx`, `src/test/noHardcodedColors.test.ts` (acrescentar os 7 arquivos em `FILES`)

**Interfaces:**
- Consumes: `rampColor`, `toCategorySlices` (Tarefa 1); `DEFAULT_ENTITY_COLOR` (Tarefa 7); `.glass-card`, `.glass-inner` (Tarefa 2).

Regras desta tarefa:
- **Fundo fixo:** `style={{ backgroundColor: "#12121a", borderColor: "#1e1e2e" }}` sai. Seção vira `glass-card rounded-lg`;
  diálogo fica só com o `bg-card` do `DialogContent`.
- **Cartões:** saem as cores e degradês por bandeira (`brandColor` e `brandGradient`, nos dois arquivos) e o
  `COLOR_OPTIONS`. O cartão vira painel de vidro com o nome da bandeira em texto. Criar grava
  `color: DEFAULT_ENTITY_COLOR`; editar não manda `color`.
- **Agenda, tipos:** "A Receber" = `hsl(var(--success))`. "A Pagar", "Dívida" e "Fatura" = `hsl(var(--muted-foreground))`.
  Item vencido e não pago = `hsl(var(--destructive))`. A bolinha da categoria vira `bg-muted-foreground`.
- **Dívidas, prioridade:** urgente = `hsl(var(--destructive))`; alta = `hsl(var(--foreground))`;
  média = `hsl(var(--muted-foreground))`; baixa = `hsl(var(--faint))`.
- **Investimentos:** o campo `color` sai da lista de tipos e os chips dos tipos ficam neutros (`bg-white/[0.06]`).
  O gráfico de distribuição usa `rampColor` pela ordem de valor.
- **Fatura do cartão:** o gráfico por categoria usa `toCategorySlices`.
- **Paleta:** `emerald` vira `text-success`; `red-*` vira `text-destructive`; `yellow`, `orange`, `blue` e `violet`
  viram neutro (`text-foreground`, `text-muted-foreground` ou selo `warning`), ou `destructive` quando o
  significado é atraso ou urgência. `text-white`, `bg-black` e `white/…` podem ficar.

- [ ] **Passo 1:** acrescentar os 7 arquivos ao `FILES` do teste-guarda. Rodar `npx vitest run src/test/noHardcodedColors.test.ts`. Esperado: FALHA nos 7.
- [ ] **Passo 2:** aplicar as regras em `Cards.tsx` e `CardInvoiceDetail.tsx`. Rodar o teste: os dois passam.
- [ ] **Passo 3:** aplicar as regras em `Investments.tsx` e `InvestmentMovementDialog.tsx`. Rodar o teste: passam.
- [ ] **Passo 4:** aplicar as regras em `Schedule.tsx`, `Debts.tsx` e `DebtDetail.tsx`. Rodar o teste: tudo passa.
- [ ] **Passo 5:** `npx vitest run`: tudo passa. `npm run build`: passa. Lint ≤ 66.
- [ ] **Passo 6:** commit `feat(flow): cartoes, faturas, investimentos, agenda e dividas sem cor fixa` + push.

### Tarefa 9: Ajustes, login e o guarda em todo o app

**Files:**
- Modify: `src/pages/Settings.tsx`, `src/pages/Transactions.tsx` (as duas bolinhas de categoria, linhas ~1264 e
  ~1365, viram `bg-muted-foreground`), `src/components/auth/AuthShell.tsx`, `src/test/noHardcodedColors.test.ts`
- Test: `src/test/noHardcodedColors.test.ts` (passa a varrer pastas), `src/test/entityColorInserts.test.ts`

**Interfaces:**
- Consumes: `DEFAULT_ENTITY_COLOR` (Tarefa 7); `FlowWordmark` (Tarefa 3).

- [ ] **Passo 1: ampliar o guarda e escrever o teste dos inserts.** `noHardcodedColors.test.ts`: `FILES` passa a ser
  todo `.ts`/`.tsx` de `src/pages` e `src/components`, usando a mesma função `walk` de `themeFixed.test.ts`.
  Ficam de fora `src/pages/SetupFamily.tsx` (sai na parte 2) e `src/components/brand/`.

```ts
// src/test/entityColorInserts.test.ts
// @vitest-environment node
import { readFileSync } from "node:fs";

it.each([["src/pages/Settings.tsx", 2], ["src/pages/Cards.tsx", 1], ["src/pages/Goals.tsx", 1]])(
  "%s grava a cor neutra ao criar (%i lugar/es)", (f, n) => {
    const hits = readFileSync(f, "utf8").match(/color:\s*DEFAULT_ENTITY_COLOR/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(n);
  });
```

- [ ] **Passo 2:** `npx vitest run`. Esperado: FALHA em `Settings.tsx` e `AuthShell.tsx`, e em qualquer outro arquivo
  que as Tarefas 6 a 8 tenham deixado passar.
- [ ] **Passo 3: `Settings.tsx`.**
  - Saem o `ACCOUNT_COLORS`, o `CATEGORY_COLORS` e os dois seletores de cor.
  - O chip da conta fica neutro (`bg-white/[0.06]`).
  - As categorias padrão (`DEFAULT_CATEGORIES`) e as novas contas e categorias gravam `color: DEFAULT_ENTITY_COLOR`.
    Editar não manda `color`.
- [ ] **Passo 4: `AuthShell.tsx`.** `bg-[#060807]` e o degradê `from-primary/25` dão lugar a `bg-background`, com o
  mesmo brilho central do `body`. `FlowWordmark` (`h-8`) entra acima do título.
- [ ] **Passo 5:** corrigir o que mais o guarda apontar, seguindo as regras da Tarefa 8. Rodar `npx vitest run`: tudo passa.
- [ ] **Passo 6:** `npm run build`: passa. Lint ≤ 66.
- [ ] **Passo 7:** commit `feat(flow): ajustes e login no padrao Flow; guarda de cor em todo o app` + push.

### Tarefa 10: CLAUDE.md e conferência final

**Files:**
- Modify: `CLAUDE.md`

- [ ] **Passo 1: `CLAUDE.md`.**
  - O título passa a ser "Flow — sistema pessoal".
  - "O que é" aponta para `docs/roteiro.md`. A nota de isolamento por usuário e a família ficam até a parte 2.
  - A seção "Design System" é reescrita:
    - referência `docs/design/flow-referencia.html`;
    - tema único escuro de vidro e os tokens principais (fundo, painel, texto, pílula, dado, positivo, negativo);
    - regras de cor (cor só com significado; `primary` ≠ dado; sem amarelo; cor de categoria não é usada);
    - fontes (Inter; números em JetBrains Mono);
    - formas (painel 18px, item 12px, pílula em botões, abas e menu).
  - Sai a paleta antiga (#0a0a0f, #12121a, #06b6d4…).
- [ ] **Passo 2:** `npx vitest run`: tudo passa. `npm run lint`: ≤ 66 problemas. `npm run build`: passa.
- [ ] **Passo 3:** commit `docs: CLAUDE.md com o design system do Flow` + push.
- [ ] **Passo 4: conferência com o Lucas** (`npm run dev`, logado com a conta dele, ao lado da referência):
  - cada tela do menu sem cor fora das regras;
  - criar e salvar uma categoria, uma conta, um cartão e uma meta;
  - barra lateral recolhida e o menu no celular;
  - o app instalado mostra o nome Flow e o ícone F.

  Anotar o que ele pedir de ajuste.
