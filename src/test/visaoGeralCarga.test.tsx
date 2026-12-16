import { act, renderHook, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { vi } from "vitest";

// O banco responde só quando o teste mandar: assim dá para ver a tela antes da primeira carga.
const gate = vi.hoisted(() => {
  let open: () => void = () => {};
  let promise = new Promise<void>((resolve) => { open = resolve; });
  return {
    calls: 0,
    wait: () => promise,
    release: () => open(),
    reset: () => { promise = new Promise<void>((resolve) => { open = resolve; }); },
  };
});

vi.mock("@/integrations/supabase/client", () => {
  const builder: Record<string, unknown> = new Proxy({}, {
    get: (_target, prop) => {
      if (prop === "then") {
        return (resolve: (v: unknown) => void) => gate.wait().then(() => resolve({ data: [], error: null }));
      }
      return () => builder;
    },
  });
  return { supabase: { from: () => { gate.calls += 1; return builder; } } };
});
vi.mock("@/modules/financas/hooks/useEnsureRecurrencesUpTo", () => ({ useEnsureRecurrencesUpTo: () => ({ version: 0 }) }));

import { useVisaoGeralData } from "@/modules/financas/hooks/useVisaoGeralData";

const dez = [new Date(2026, 11, 1), new Date(2026, 11, 31)] as const;
const jan = [new Date(2027, 0, 1), new Date(2027, 0, 31)] as const;
const hoje16 = new Date(2026, 11, 16);

describe("Visão geral: primeira carga", () => {
  beforeEach(() => gate.reset());

  it("antes da primeira resposta, não há dados para mostrar (nada de R$ 0,00)", async () => {
    const { result } = renderHook(() => useVisaoGeralData("u1", dez[0], dez[1], hoje16));
    expect(result.current.loaded).toBe(false);
    await act(async () => { gate.release(); });
    await waitFor(() => expect(result.current.loaded).toBe(true));
  });

  it("ao trocar de mês, os dados do mês anterior continuam na tela enquanto carrega", async () => {
    const { result, rerender } = renderHook(({ range }) => useVisaoGeralData("u1", range[0], range[1], hoje16), { initialProps: { range: dez } });
    await act(async () => { gate.release(); });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    gate.reset();
    rerender({ range: jan });
    await waitFor(() => expect(result.current.loading).toBe(true));
    expect(result.current.loaded).toBe(true);
  });

  it("quando vira o dia, lê de novo (o caixa e a DRE dependem de hoje)", async () => {
    const { result, rerender } = renderHook(({ today }) => useVisaoGeralData("u1", dez[0], dez[1], today), { initialProps: { today: hoje16 } });
    await act(async () => { gate.release(); });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    const before = gate.calls;
    rerender({ today: new Date(2026, 11, 16) });
    expect(gate.calls).toBe(before);
    rerender({ today: new Date(2026, 11, 17) });
    await waitFor(() => expect(gate.calls).toBeGreaterThan(before));
  });

  it("a tela usa o hoje que vira sozinho", () => {
    const src = readFileSync("src/modules/financas/pages/Dashboard.tsx", "utf8");
    expect(src).toMatch(/const today = useToday\(\)/);
    expect(src).toMatch(/useVisaoGeralData\(user\?\.id, monthStart, monthEnd, today\)/);
  });

  it("a tela mostra o esqueleto até a primeira carga", () => {
    const src = readFileSync("src/modules/financas/pages/Dashboard.tsx", "utf8");
    expect(src).toMatch(/!data\.loaded \?[\s\S]*<PageSkeleton/);
  });
});
