// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fsWalk";

// Onde fica cada coisa: docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md.

const FINANCAS = "src/modules/financas";
const read = (path: string) => readFileSync(path, "utf8");

const TELAS = [
  "Dashboard", "Transactions", "Cards", "CardInvoiceDetail", "Investments", "Debts",
  "DebtDetail", "Schedule", "Budget", "Reports", "Tools",
];
const DO_MODULO: Record<string, { pasta: string; antes: string; arquivos: string[] }> = {
  components: {
    pasta: `${FINANCAS}/components`,
    antes: "src/components",
    arquivos: ["InvestmentMovementDialog.tsx", "PlannedItemDialog.tsx", "SchedulePlannedDialog.tsx", "TagsInput.tsx"],
  },
  lib: {
    pasta: `${FINANCAS}/lib`,
    antes: "src/lib",
    arquivos: [
      "budgetSticky.ts", "cardColors.ts", "cardCycle.ts", "cardSpent.ts", "cashSeries.ts", "csvExport.ts", "debtCounterpart.ts",
      "generateRecurrences.ts", "invest.ts", "invoicePayment.ts", "monthResult.ts", "plannedItems.ts", "projectedCash.ts",
    ],
  },
  hooks: {
    pasta: `${FINANCAS}/hooks`,
    antes: "src/hooks",
    arquivos: ["useEnsureRecurrencesGenerated.ts", "useEnsureRecurrencesUpTo.ts", "useUpcomingDueDates.ts", "useVisaoGeralData.ts"],
  },
};

it("telas de Finanças ficam no módulo", () => {
  for (const tela of TELAS) expect(existsSync(`${FINANCAS}/pages/${tela}.tsx`), tela).toBe(true);
  // Importar CSV saiu (decisão do Lucas, 16/12): nem a tela nem a rota.
  expect(existsSync(`${FINANCAS}/pages/ImportCsv.tsx`)).toBe(false);
  expect(read("src/App.tsx")).not.toMatch(/ImportCsv|path="\/import"/);
  expect(readdirSync("src/pages").sort()).toEqual(["EmBreve.tsx", "Index.tsx", "Login.tsx", "NotFound.tsx", "Settings.tsx"]);
});

it("telas de Tarefas ficam no módulo", () => {
  for (const tela of ["Tarefas", "Projetos", "Projeto"]) {
    expect(existsSync(`src/modules/tarefas/pages/${tela}.tsx`), tela).toBe(true);
  }
  const app = read("src/App.tsx");
  for (const rota of ['path="/tarefas"', 'path="/tarefas/projetos"', 'path="/tarefas/projetos/:id"']) expect(app, rota).toContain(rota);
  expect(app).toMatch(/from "@\/modules\/tarefas\/pages\/Tarefas/);
});

it("libs, hooks e componentes de Finanças ficam no módulo", () => {
  for (const { pasta, antes, arquivos } of Object.values(DO_MODULO)) {
    for (const arquivo of arquivos) {
      expect(existsSync(join(pasta, arquivo)), `${pasta}/${arquivo}`).toBe(true);
      expect(existsSync(join(antes, arquivo)), `${antes}/${arquivo}`).toBe(false);
    }
  }
  expect(existsSync("src/components/base/PageSkeleton.tsx")).toBe(true);
  expect(existsSync("src/components/PageSkeleton.tsx")).toBe(false);
});

it("o compartilhado não importa módulo", () => {
  const compartilhado = ["src/components", "src/lib", "src/hooks", "src/contexts", "src/integrations"].flatMap(walk);
  for (const file of compartilhado) expect(read(file), file).not.toMatch(/@\/modules\//);
});

it("recorrências rodam pelo módulo, não pelo layout", () => {
  expect(read("src/components/layout/AppLayout.tsx")).not.toMatch(/useEnsureRecurrencesGenerated/);
  expect(read("src/App.tsx")).toMatch(/<FinancasEmSegundoPlano \/>/);
});

it("o teste de cores olha os módulos", () => {
  expect(read("src/test/noHardcodedColors.test.ts")).toMatch(/walk\("src\/modules"\)/);
});

// Componentes base (src/components/base) no lugar do jeito avulso.
const TELAS_DE_MODULO = walk("src/modules").filter((f) => f.split(/[\\/]/).includes("pages"));

it("telas não repetem o h1 do cabeçalho do app", () => {
  for (const file of [...TELAS_DE_MODULO, "src/pages/Settings.tsx", "src/pages/EmBreve.tsx"]) {
    expect(read(file), file).not.toMatch(/<h1\b/);
  }
});

it("abas em pílula só pelo SegmentedControl", () => {
  for (const file of [...walk("src/modules"), ...walk("src/pages")]) {
    expect(read(file), file).not.toMatch(/bg-white\/\[0\.04\] p-1/);
  }
});

it("lista vazia pelo EmptyState", () => {
  for (const file of walk("src/modules")) {
    expect(read(file), file).not.toMatch(/placeholder-icon|SectionEmpty/);
  }
  for (const tela of ["Transactions", "Investments", "Cards", "Debts", "Budget"]) {
    expect(read(`${FINANCAS}/pages/${tela}.tsx`), tela).toMatch(/from "@\/components\/base\/EmptyState"/);
  }
});

it("telas de Hábitos ficam no módulo", () => {
  expect(existsSync("src/modules/habitos/pages/Habitos.tsx")).toBe(true);
  expect(existsSync("src/modules/habitos/pages/Metricas.tsx")).toBe(true);
  const app = read("src/App.tsx");
  expect(app).toContain('path="/habitos"');
  expect(app).toContain('path="/metricas"');
  expect(app).toContain("@/modules/habitos/pages/");
});

it("CLAUDE.md explica os módulos", () => {
  const doc = read("CLAUDE.md");
  for (const trecho of [
    "src/modules/",
    "src/components/base/",
    "PageHeader",
    "EmptyState",
    "SegmentedControl",
    "@/modules/",
    "src/modules/financas/lib/cardColors.ts",
    "src/modules/metas/",
    "notificationLink",
  ]) {
    expect(doc, trecho).toContain(trecho);
  }
  // A tabela do Importar CSV ficou sem uso pelo app.
  expect(doc).toMatch(/`csv_imports`[^\n]*sem uso/);
  expect(doc).not.toContain("`src/lib/cardColors.ts`");
  expect(doc).not.toContain("`src/pages/` — uma página por rota");
});

it("telas do Conhecimento ficam no módulo", () => {
  for (const tela of ["Grafo", "Notas", "Aprendizado", "Livros", "Frases", "Pagina"]) {
    expect(existsSync(`src/modules/conhecimento/pages/${tela}.tsx`), tela).toBe(true);
  }
  const app = read("src/App.tsx");
  for (const rota of [
    "/conhecimento/grafo",
    "/conhecimento/notas",
    "/conhecimento/notas/:id",
    "/conhecimento/aprendizado",
    "/conhecimento/aprendizado/:id",
    "/conhecimento/livros",
    "/conhecimento/livros/:id",
    "/conhecimento/frases",
    "/conhecimento/frases/:id",
  ]) {
    expect(app, rota).toContain(`path="${rota}"`);
  }
  expect(app).toContain('lazy(() => import("@/modules/conhecimento/pages/');
  // A página de cada um dos quatro tipos é a mesma tela.
  expect(app).toMatch(/const PaginaPage = lazy\(\(\) => import\("@\/modules\/conhecimento\/pages\/Pagina\.tsx"\)\)/);
  for (const tela of ["notas", "aprendizado", "livros", "frases"]) {
    expect(app, tela).toMatch(new RegExp(`path="/conhecimento/${tela}/:id" element=\\{[^\\n]*<PaginaPage />`));
  }
});

it("telas de Vida ficam no módulo", () => {
  expect(existsSync("src/modules/vida/pages/Logins.tsx")).toBe(true);
  const app = readFileSync("src/App.tsx", "utf8");
  expect(app).toContain('path="/vida/logins"');
  expect(app).toContain('lazy(() => import("@/modules/vida/pages/Logins.tsx"))');
});

it("telas da FEA ficam no módulo", () => {
  const app = read("src/App.tsx");
  for (const [tela, rota] of [["Semestre", "/fea"], ["Montar", "/fea/montar"], ["Materia", "/fea/materias/:id"]]) {
    expect(existsSync(`src/modules/faculdade/pages/${tela}.tsx`), tela).toBe(true);
    expect(app, rota).toContain(`path="${rota}"`);
    expect(app, tela).toContain(`lazy(() => import("@/modules/faculdade/pages/${tela}.tsx"))`);
  }
});
