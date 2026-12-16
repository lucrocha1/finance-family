import { act, renderHook } from "@testing-library/react";
import { vi } from "vitest";

import { useToday } from "@/hooks/useToday";

// O app instalado fica aberto de um dia para o outro: "hoje" tem de virar sozinho.
describe("useToday", () => {
  afterEach(() => vi.useRealTimers());

  it("vira à meia-noite", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59, 0));
    const { result } = renderHook(() => useToday());
    expect(result.current.getDate()).toBe(16);
    expect(result.current.getHours()).toBe(0);
    act(() => { vi.advanceTimersByTime(2 * 60 * 1000); });
    expect(result.current.getDate()).toBe(17);
  });

  it("ao voltar para o app (aba visível de novo), confere o dia", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0, 0));
    const { result } = renderHook(() => useToday());
    vi.setSystemTime(new Date(2026, 11, 18, 9, 0, 0));
    act(() => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(result.current.getDate()).toBe(18);
  });

  it("no mesmo dia, devolve o mesmo objeto (não refaz as contas da tela)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 16, 10, 0, 0));
    const { result } = renderHook(() => useToday());
    const first = result.current;
    vi.setSystemTime(new Date(2026, 11, 16, 15, 0, 0));
    act(() => { window.dispatchEvent(new Event("focus")); });
    expect(result.current).toBe(first);
  });
});
