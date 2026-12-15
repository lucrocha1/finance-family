import { beforeEach, expect, it, vi } from "vitest";

const toastError = vi.fn();
vi.mock("@/components/ui/sonner", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));

import { requireUser } from "@/lib/authGuard";

const MSG = "Sessão não carregada. Recarregue a página e tente novamente.";

beforeEach(() => toastError.mockClear());

it.each([null, undefined, ""])("sem usuário (%s) devolve null e avisa", (id) => {
  expect(requireUser(id)).toBeNull();
  expect(toastError).toHaveBeenCalledWith(MSG);
});

it("com usuário devolve o id e não avisa", () => {
  expect(requireUser("u1")).toEqual({ userId: "u1" });
  expect(toastError).not.toHaveBeenCalled();
});
