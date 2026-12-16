// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { walk } from "./fsWalk";

// Metas saiu de "Metas & Orçamento" (Finanças) para o espaço Metas, num módulo próprio.
const METAS = "src/modules/metas/pages/Goals.tsx";
const BUDGET = "src/modules/financas/pages/Budget.tsx";
const read = (f: string) => readFileSync(f, "utf8");

describe("Metas do ano no módulo Metas", () => {
  it("a tela de Metas existe e lê metas e aportes", () => {
    expect(existsSync(METAS)).toBe(true);
    const src = read(METAS);
    expect(src).toMatch(/from\("goals"\)/);
    expect(src).toMatch(/from\("goal_contributions"\)/);
  });

  it("Metas não lê orçamento nem importa Finanças", () => {
    const src = read(METAS);
    expect(src).not.toMatch(/from\("budgets"\)|budget_group/);
    expect(src).not.toMatch(/@\/modules\/financas/);
  });

  it("o Orçamento não lê metas nem tem a escolha Orçamento/Metas", () => {
    const src = read(BUDGET);
    expect(src).not.toMatch(/from\("goals"\)|from\("goal_contributions"\)/);
    expect(src).not.toMatch(/SegmentedControl|label: "Metas"/);
    expect(existsSync("src/modules/financas/pages/Goals.tsx")).toBe(false);
  });

  it("módulo não importa outro módulo", () => {
    for (const modulo of readdirSync("src/modules")) {
      for (const file of walk(`src/modules/${modulo}`)) {
        const outros = [...read(file).matchAll(/from "@\/modules\/([^/"]+)/g)].map((m) => m[1]).filter((m) => m !== modulo);
        expect(outros, file).toEqual([]);
      }
    }
  });

  it("as rotas: /goals é o Orçamento e /metas é a tela de Metas", () => {
    const app = read("src/App.tsx");
    expect(app).toMatch(/import BudgetPage from "@\/modules\/financas\/pages\/Budget/);
    expect(app).toMatch(/import GoalsPage from "@\/modules\/metas\/pages\/Goals/);
    expect(app).toMatch(/path="\/goals" element=\{<BudgetPage \/>\}/);
    expect(app).toMatch(/path="\/metas" element=\{<GoalsPage \/>\}/);
  });

  it("a busca leva uma meta para /metas", () => {
    const src = read("src/components/GlobalSearch.tsx");
    expect(src).not.toMatch(/link: "\/goals"/);
    expect(src).toMatch(/link: "\/metas"/);
  });

  it("na rotina de avisos, as metas levam a /metas e o orçamento continua em /goals", () => {
    const src = read("supabase/functions/generate-notifications/index.ts");
    for (const kind of ["goal_done", "goal_90", "goal_50"]) {
      const line = src.split("\n").find((l) => l.includes(`kind: "${kind}"`)) ?? "";
      expect(line, kind).toMatch(/link_to: "\/metas"/);
    }
    // Cada aviso de orçamento: do kind até o dedup_key dele.
    const budgetBlocks = [...src.matchAll(/kind: "budget_[\s\S]*?dedup_key/g)].map((m) => m[0]);
    expect(budgetBlocks.length).toBe(4);
    for (const block of budgetBlocks) expect(block).toMatch(/link_to: "\/goals"/);
  });
});
