import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, TRANCA_EM_MS, useCofre } from "@/modules/vida/hooks/useCofre";
import type { SessaoDoCofre } from "@/modules/vida/lib/cofre";

// Quando o cofre tranca. O relógio é falso e as "abas" são dois provedores ligados pelo mesmo canal.
const auth = vi.hoisted(() => ({ user: { id: "eu" } as { id: string } | null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const canais: CanalFalso[] = [];
class CanalFalso {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  constructor(readonly name: string) {
    canais.push(this);
  }
  postMessage(data: unknown) {
    for (const c of canais) if (c !== this && c.name === this.name) c.onmessage?.({ data });
  }
  close() {
    canais.splice(canais.indexOf(this), 1);
  }
}

const SESSAO = { cofreId: "c1", chave: {} } as SessaoDoCofre;
const aba = () => {
  const r = renderHook(() => useCofre(), { wrapper: ({ children }: { children: ReactNode }) => <CofreProvider>{children}</CofreProvider> });
  act(() => r.result.current.abrir(SESSAO));
  expect(r.result.current.sessao).toBe(SESSAO);
  return r;
};
const passar = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const evento = (alvo: EventTarget, nome: string) => act(() => void alvo.dispatchEvent(new Event(nome, { bubbles: true })));

beforeEach(() => {
  auth.user = { id: "eu" };
  vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
  vi.stubGlobal("BroadcastChannel", CanalFalso);
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("15 minutos sem uso", () => {
  it("tranca sozinho e avisa uma vez", () => {
    const { result } = aba();
    passar(TRANCA_EM_MS - 15_000);
    expect(result.current.sessao).toBe(SESSAO);
    passar(30_000);
    expect(result.current.sessao).toBeNull();
    expect(toast.info).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith("O cofre trancou depois de 15 minutos sem uso.");
  });

  it.each(["pointerdown", "keydown", "wheel", "touchstart"])("%s aos 14 minutos renova", (nome) => {
    const { result } = aba();
    passar(14 * 60_000);
    evento(document.body, nome);
    passar(14 * 60_000);
    expect(result.current.sessao).toBe(SESSAO);
    passar(2 * 60_000);
    expect(result.current.sessao).toBeNull();
  });

  // No iPhone o app em segundo plano para: o intervalo não roda, só o relógio anda.
  it.each([
    ["o primeiro toque", () => evento(document.body, "pointerdown")],
    ["voltar a aparecer", () => evento(document, "visibilitychange")],
    ["a página restaurada", () => evento(window, "pageshow")],
  ])("depois de 20 minutos parado, %s tranca em vez de renovar", (_, voltar) => {
    const { result } = aba();
    vi.setSystemTime(Date.now() + 20 * 60_000);
    voltar();
    expect(result.current.sessao).toBeNull();
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("relógio atrasado no aparelho não estica o prazo", () => {
    const { result } = aba();
    vi.setSystemTime(Date.now() - 60 * 60_000);
    evento(document.body, "pointerdown");
    expect(result.current.sessao).toBeNull();
  });
});

describe("abas", () => {
  it("trancar numa tranca a outra", () => {
    const [a, b] = [aba(), aba()];
    act(() => a.result.current.trancar());
    expect(a.result.current.sessao).toBeNull();
    expect(b.result.current.sessao).toBeNull();
  });

  it("o tempo de uma não tranca a outra", () => {
    const a = aba();
    const mensagem = vi.spyOn(CanalFalso.prototype, "postMessage");
    passar(TRANCA_EM_MS + 15_000);
    expect(a.result.current.sessao).toBeNull();
    expect(mensagem).not.toHaveBeenCalled();
    mensagem.mockRestore();
  });

  it("trancarOutras deixa a própria aberta; trancarAqui deixa as outras", () => {
    const [a, b] = [aba(), aba()];
    act(() => a.result.current.trancarOutras());
    expect(a.result.current.sessao).toBe(SESSAO);
    expect(b.result.current.sessao).toBeNull();
    act(() => b.result.current.abrir(SESSAO));
    act(() => b.result.current.trancarAqui("O cofre foi recriado."));
    expect(b.result.current.sessao).toBeNull();
    expect(a.result.current.sessao).toBe(SESSAO);
    expect(toast.info).toHaveBeenCalledWith("O cofre foi recriado.");
  });

  it("funciona sem BroadcastChannel", () => {
    vi.stubGlobal("BroadcastChannel", undefined);
    const { result } = aba();
    act(() => result.current.trancar());
    expect(result.current.sessao).toBeNull();
  });
});

it("trocar de usuário tranca no mesmo desenho", () => {
  const { result, rerender } = aba();
  auth.user = { id: "outra" };
  rerender();
  expect(result.current.sessao).toBeNull();
  auth.user = { id: "eu" };
  rerender();
  expect(result.current.sessao).toBeNull();
});
