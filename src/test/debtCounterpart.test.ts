// @vitest-environment node
import { readFileSync } from "node:fs";

import { counterpartLabel, editableCounterpartType } from "@/modules/financas/lib/debtCounterpart";

// Dívidas antigas de "Membro da família" continuam no banco com o nome gravado;
// a tela mostra esse nome e, ao editar, trata a dívida como "Pessoa".
it.each([
  ["family_member", "Ana", "Ana"],
  ["family_member", null, "Membro"],
  ["person", "  ", "Sem nome"],
  ["company", "Banco X", "Banco X"],
])("counterpartLabel(%s, %s) = %s", (type, name, expected) => {
  expect(counterpartLabel({ counterpart_type: type, counterpart_name: name })).toBe(expected);
});

it.each([
  ["family_member", "person"],
  ["company", "company"],
  ["person", "person"],
  [null, "person"],
])("editableCounterpartType(%s) = %s", (type, expected) => {
  expect(editableCounterpartType(type)).toBe(expected);
});

it.each([
  "src/modules/financas/pages/Debts.tsx",
  "src/modules/financas/pages/DebtDetail.tsx",
  "src/modules/financas/components/dividas/DividaFormDialog.tsx",
])("%s não oferece membro da família", (f) => {
  expect(readFileSync(f, "utf8")).not.toMatch(/family_member|Membro da família|counterpartMemberId/);
});
