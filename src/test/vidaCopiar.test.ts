import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { copiarComum, copiarSegredo } from "@/modules/vida/lib/copiar";

// Copiar uma senha e tentar tirá-la da área de transferência depois.
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const escrever = vi.fn<(t: string) => Promise<void>>();
const passar = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const evento = async (alvo: EventTarget, nome: string) => {
  alvo.dispatchEvent(new Event(nome, { bubbles: true }));
  await vi.advanceTimersByTimeAsync(0);
};
const limpezas = () => escrever.mock.calls.filter(([t]) => t === "").length;
const recusar = () => escrever.mockImplementation((t) => (t === "" ? Promise.reject(new Error("sem foco")) : Promise.resolve()));

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-25T12:00:00Z") });
  escrever.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: escrever } });
  // Uma cópia comum larga a limpeza que tiver sobrado do teste anterior.
  await copiarComum("x", "x");
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

it("copia dentro do toque, sem esperar nada antes", () => {
  void copiarSegredo("segredo", "Senha copiada.");
  expect(escrever).toHaveBeenCalledWith("segredo");
});

it("diz se copiou; falhou, explica e não limpa nada depois", async () => {
  expect(await copiarSegredo("segredo", "Senha copiada.")).toBe(true);
  expect(toast.success).toHaveBeenCalledWith("Senha copiada.", expect.anything());
  await passar(30_000);
  escrever.mockClear().mockRejectedValueOnce(new Error("não"));
  expect(await copiarSegredo("segredo", "Senha copiada.")).toBe(false);
  expect(toast.error).toHaveBeenCalledWith("Não deu para copiar. Deixe à mostra e copie à mão.");
  await passar(60_000);
  expect(limpezas()).toBe(0);
});

it("nenhum aviso mostra a senha", async () => {
  await copiarSegredo("segredo-9", "Senha copiada.");
  expect(JSON.stringify(vi.mocked(toast.success).mock.calls)).not.toContain("segredo-9");
});

describe("limpar", () => {
  it("aos 30 segundos, uma vez", async () => {
    await copiarSegredo("segredo", "ok");
    await passar(29_000);
    expect(limpezas()).toBe(0);
    await passar(1_000);
    expect(limpezas()).toBe(1);
    await evento(window, "focus");
    expect(limpezas()).toBe(1);
  });

  it.each([
    ["ao voltar para a aba", () => window, "focus"],
    ["quando o app reaparece", () => document, "visibilitychange"],
    ["no próximo clique", () => document.body, "click"],
    ["no próximo toque", () => document.body, "touchend"],
  ] as const)("se o navegador recusa na hora, limpa %s", async (_, alvo, nome) => {
    await copiarSegredo("segredo", "ok");
    recusar();
    await passar(30_000);
    escrever.mockReset().mockResolvedValue(undefined);
    await passar(60_000);
    expect(limpezas()).toBe(0);
    await evento(alvo(), nome);
    expect(limpezas()).toBe(1);
  });

  it("um toque antes dos 30 segundos não limpa", async () => {
    await copiarSegredo("segredo", "ok");
    await passar(10_000);
    await evento(document.body, "click");
    expect(limpezas()).toBe(0);
  });

  it("o toque no botão de copiar não limpa: vai entrar outra senha", async () => {
    document.body.innerHTML = `<button data-copiar><span id="dentro"></span></button>`;
    await copiarSegredo("segredo", "ok");
    recusar();
    await passar(30_000);
    escrever.mockReset().mockResolvedValue(undefined);
    await evento(document.getElementById("dentro")!, "touchend");
    expect(limpezas()).toBe(0);
  });

  it("desiste 5 minutos depois da cópia", async () => {
    await copiarSegredo("segredo", "ok");
    recusar();
    await passar(30_000);
    escrever.mockReset().mockResolvedValue(undefined);
    await passar(5 * 60_000);
    await evento(window, "focus");
    expect(limpezas()).toBe(0);
  });

  it("outra senha recomeça a contagem", async () => {
    await copiarSegredo("um", "ok");
    await passar(20_000);
    await copiarSegredo("dois", "ok");
    await passar(20_000);
    expect(limpezas()).toBe(0);
    await passar(10_000);
    expect(limpezas()).toBe(1);
  });

  it("copiar outra coisa no Flow cancela: a senha já saiu de lá", async () => {
    await copiarSegredo("segredo", "ok");
    await copiarComum("voce@exemplo.com", "Conta copiada.");
    await passar(60_000);
    expect(limpezas()).toBe(0);
    await copiarSegredo("segredo", "ok");
    await evento(document.body, "copy");
    await passar(60_000);
    expect(limpezas()).toBe(0);
  });
});
