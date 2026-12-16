// @vitest-environment node
import { readFileSync } from "node:fs";

// Sem família não há com quem vincular lançamento: Transações não lê mais o
// vínculo, não chama as RPCs de vínculo e não tem coluna/filtro de membro.
const tx = () => readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");

it("Transações não usa o lançamento vinculado", () => {
  expect(tx()).not.toMatch(
    /linked_|create_linked_transaction|update_linked_pair|delete_linked|generate_linked_pair_recurrences|"pair"|>Membro</,
  );
});

it("Transações não tem coluna nem filtro de membro", () => {
  expect(tx()).not.toMatch(/memberFilter|memberMap|linkedMemberId/);
});

it("o gerador de recorrências não chama a RPC de vínculo", () => {
  expect(readFileSync("src/modules/financas/lib/generateRecurrences.ts", "utf8")).not.toMatch(/generate_linked_pair_recurrences/);
});
