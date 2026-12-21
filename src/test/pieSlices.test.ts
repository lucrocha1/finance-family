// @vitest-environment node
import { readFileSync } from "node:fs";
import { walk } from "./fsWalk";

// Spec: pizza/rosca mostra no máximo 5 categorias e o resto vira "Outros". Quem desenha <Pie> passa por toCategorySlices.
const PIE_FILES = [...walk("src/pages"), ...walk("src/components"), ...walk("src/modules")].filter((f) => /<Pie\b/.test(readFileSync(f, "utf8")));

describe("pizzas com no máximo 5 fatias + Outros", () => {
  // A fatura do cartão e Investimentos trocaram a rosca por barras (18/12) e os Relatórios também (21/12): sobra a Visão geral.
  it("acha as telas com pizza", () => expect(PIE_FILES.length).toBeGreaterThanOrEqual(1));
  it.each(PIE_FILES)("%s usa toCategorySlices", (f) => expect(readFileSync(f, "utf8")).toMatch(/\btoCategorySlices\(/));
});
