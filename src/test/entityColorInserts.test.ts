// @vitest-environment node
import { readFileSync } from "node:fs";

it.each([["src/pages/Settings.tsx", 2], ["src/modules/metas/pages/Goals.tsx", 1]])(
  "%s grava a cor neutra ao criar (%i lugar/es)", (f, n) => {
    const hits = readFileSync(f, "utf8").match(/color:\s*DEFAULT_ENTITY_COLOR/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(n);
  });

// Cartões mantêm a cor própria (decisão do Lucas, 15/12): criar e editar gravam a cor escolhida.
it("Cartões grava a cor escolhida no formulário", () => {
  const src = readFileSync("src/modules/financas/components/cartoes/CartaoFormDialog.tsx", "utf8");
  expect(src).toMatch(/color:\s*parsed\.data\.color/);
  expect(src).not.toMatch(/DEFAULT_ENTITY_COLOR/);
});
