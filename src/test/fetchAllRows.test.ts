// @vitest-environment node
import { readFileSync } from "node:fs";
import { vi } from "vitest";

import { fetchAllRows } from "@/lib/fetchAllRows";

// O Supabase devolve no máximo 1000 linhas por consulta, sem erro: o resto some em silêncio.
const pages = (sizes: number[]) => {
  const calls: [number, number][] = [];
  const page = vi.fn(async (from: number, to: number) => {
    calls.push([from, to]);
    const size = sizes[calls.length - 1] ?? 0;
    return { data: Array.from({ length: size }, (_, i) => from + i), error: null };
  });
  return { page, calls };
};

describe("fetchAllRows: lê todas as páginas", () => {
  it("junta as páginas até vir uma incompleta", async () => {
    const { page, calls } = pages([1000, 5]);
    const res = await fetchAllRows(page);
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1005);
    expect(calls).toEqual([[0, 999], [1000, 1999]]);
  });

  it("com um múltiplo exato de 1000, pede mais uma página e para na vazia", async () => {
    const { page, calls } = pages([1000, 0]);
    const res = await fetchAllRows(page);
    expect(res.data).toHaveLength(1000);
    expect(calls).toHaveLength(2);
  });

  it("um erro para a leitura e é devolvido", async () => {
    const page = vi.fn(async () => ({ data: null, error: { message: "falhou" } }));
    const res = await fetchAllRows(page);
    expect(res.error).toEqual({ message: "falhou" });
    expect(page).toHaveBeenCalledTimes(1);
  });

  it("a Visão geral lê o movimento pago em páginas, em ordem estável", () => {
    const src = readFileSync("src/modules/financas/hooks/useVisaoGeralData.ts", "utf8");
    const paid = src.match(/fetchAllRows[\s\S]*?\.eq\("status", "paid"\)[\s\S]*?\.range\(from, to\)/)?.[0] ?? "";
    expect(paid).toMatch(/\.order\("date"/);
    expect(paid).toMatch(/\.order\("id"/);
  });
});
