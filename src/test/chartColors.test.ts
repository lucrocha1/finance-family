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
