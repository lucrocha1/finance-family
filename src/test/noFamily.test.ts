// @vitest-environment node
import { readFileSync } from "node:fs";

// O Flow é só do Lucas: o código não conhece mais a família (spec
// docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md). Por enquanto
// vale para os arquivos já limpos; no fim, para todo o src/.
const FORBIDDEN =
  /family_id|familyId|useFamily|FamilyContext|ensureFamily|hasFamilyAccess|\/setup-family|\/family\b|\/register\b/;

const CLEAN = [
  "src/lib/authGuard.ts",
  "src/lib/generateRecurrences.ts",
  "src/hooks/useEnsureRecurrencesGenerated.ts",
  "src/hooks/useEnsureRecurrencesUpTo.ts",
  "src/hooks/useUpcomingDueDates.ts",
  "src/lib/plannedItems.ts",
  "src/components/PlannedItemDialog.tsx",
  "src/components/SchedulePlannedDialog.tsx",
  "src/components/GlobalSearch.tsx",
  "src/pages/Transactions.tsx",
  "src/pages/Cards.tsx",
  "src/pages/CardInvoiceDetail.tsx",
  "src/pages/Dashboard.tsx",
  "src/pages/Reports.tsx",
  "src/pages/Goals.tsx",
  "src/pages/Investments.tsx",
  "src/pages/Schedule.tsx",
  "src/pages/ImportCsv.tsx",
  "src/pages/Settings.tsx",
  "src/pages/Debts.tsx",
  "src/pages/DebtDetail.tsx",
];

it.each(CLEAN)("%s não conhece família", (f) => expect(readFileSync(f, "utf8")).not.toMatch(FORBIDDEN));

it("Ajustes não tem aba Família", () => {
  expect(readFileSync("src/pages/Settings.tsx", "utf8")).not.toMatch(/"family"|Família/);
});
