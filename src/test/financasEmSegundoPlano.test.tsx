import { render } from "@testing-library/react";
import { vi } from "vitest";

const gerar = vi.fn();
vi.mock("@/modules/financas/hooks/useEnsureRecurrencesGenerated", () => ({
  useEnsureRecurrencesGenerated: () => gerar(),
}));

import { FinancasEmSegundoPlano } from "@/modules/financas/FinancasEmSegundoPlano";

it("gera as recorrências ao montar e não desenha nada", () => {
  const { container, rerender } = render(<FinancasEmSegundoPlano />);
  expect(gerar).toHaveBeenCalled();
  expect(container).toBeEmptyDOMElement();
  // Quem garante "uma vez por sessão" é o próprio hook; o componente só o chama.
  rerender(<FinancasEmSegundoPlano />);
  expect(container).toBeEmptyDOMElement();
});
