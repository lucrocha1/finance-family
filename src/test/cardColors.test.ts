// @vitest-environment node
import { CARD_COLORS, cardDefaultColor, cardGradient, darkenHex } from "@/modules/financas/lib/cardColors";

describe("cores de cartão (mantidas por decisão do Lucas, 15/12)", () => {
  it("oferece as 8 cores do seletor", () => {
    expect(CARD_COLORS).toEqual(["#7c3aed", "#1e40af", "#dc2626", "#ca8a04", "#059669", "#0891b2", "#374151", "#000000"]);
  });
  it("cada bandeira tem uma cor padrão", () => {
    expect(cardDefaultColor("visa")).toBe("#1e40af");
    expect(cardDefaultColor("mastercard")).toBe("#dc2626");
    expect(cardDefaultColor("outro")).toBe("#374151");
    expect(cardDefaultColor(null)).toBe("#374151");
  });
  it("escurece a cor para o fim do degradê", () => {
    expect(darkenHex("#ffffff")).toBe("#a3a3a3");
  });
  it("degradê usa a cor do cartão; sem cor, a da bandeira", () => {
    expect(cardGradient("#ffffff", "visa")).toBe("linear-gradient(145deg, #ffffff, #a3a3a3)");
    expect(cardGradient(null, "visa")).toBe("linear-gradient(145deg, #1e40af, #1e3a5f)");
  });
  it("a cor cinza neutra antiga (#71717a) também é tratada como 'sem cor'", () => {
    expect(cardGradient("#71717a", "mastercard")).toBe("linear-gradient(145deg, #dc2626, #991b1b)");
  });
});
