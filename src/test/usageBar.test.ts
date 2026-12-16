// @vitest-environment node
import { readFileSync } from "node:fs";
import { usageBarClass } from "@/lib/usageBar";

describe("barra de uso: ciano normal, amarelo atenção, vermelho estourando", () => {
  it("limite de cartão: 50% atenção, 80% vermelho", () => {
    expect(usageBarClass(30)).toBe("bg-data");
    expect(usageBarClass(50)).toBe("bg-warning");
    expect(usageBarClass(79.9)).toBe("bg-warning");
    expect(usageBarClass(80)).toBe("bg-destructive");
  });
  it("aceita outros limites (orçamento: 70 e 90)", () => {
    expect(usageBarClass(69, { warnAt: 70, overAt: 90 })).toBe("bg-data");
    expect(usageBarClass(75, { warnAt: 70, overAt: 90 })).toBe("bg-warning");
    expect(usageBarClass(95, { warnAt: 70, overAt: 90 })).toBe("bg-destructive");
  });
  it("sobre o cartão colorido, o normal é branco", () => {
    expect(usageBarClass(10, { normal: "bg-white/80" })).toBe("bg-white/80");
  });
  it.each(["src/modules/financas/components/visao-geral/CartoesPanel.tsx", "src/modules/financas/pages/Cards.tsx", "src/modules/financas/pages/CardInvoiceDetail.tsx", "src/modules/financas/pages/Budget.tsx"])(
    "%s usa a mesma regra", (f) => expect(readFileSync(f, "utf8")).toMatch(/\busageBarClass\(/));
});
