// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fsWalk";

// Onde fica cada coisa: docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md.

const FINANCAS = "src/modules/financas";
const read = (path: string) => readFileSync(path, "utf8");

const TELAS = [
  "Dashboard", "Transactions", "Cards", "CardInvoiceDetail", "Investments", "Debts",
  "DebtDetail", "Schedule", "Goals", "Reports", "Tools", "ImportCsv",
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
      "budgetSticky.ts", "cardColors.ts", "cardCycle.ts", "cardSpent.ts", "csvExport.ts", "debtCounterpart.ts",
      "generateRecurrences.ts", "invest.ts", "invoicePayment.ts", "plannedItems.ts", "projectedCash.ts",
    ],
  },
  hooks: {
    pasta: `${FINANCAS}/hooks`,
    antes: "src/hooks",
    arquivos: ["useEnsureRecurrencesGenerated.ts", "useEnsureRecurrencesUpTo.ts", "useUpcomingDueDates.ts"],
  },
};

it("telas de Finanças ficam no módulo", () => {
  for (const tela of TELAS) expect(existsSync(`${FINANCAS}/pages/${tela}.tsx`), tela).toBe(true);
  expect(readdirSync("src/pages").sort()).toEqual(["EmBreve.tsx", "Index.tsx", "Login.tsx", "NotFound.tsx", "Settings.tsx"]);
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
