import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const paginasDaEdicao = vi.hoisted(() => vi.fn());
const baixarCapa = vi.hoisted(() => vi.fn());
const enviar = vi.hoisted(() => vi.fn());
const apagar = vi.hoisted(() => vi.fn());

vi.mock("@/modules/conhecimento/lib/openLibrary", async (original) => ({
  ...(await original<typeof import("@/modules/conhecimento/lib/openLibrary")>()),
  paginasDaEdicao,
  baixarCapa,
}));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: () => ({ urlDe: vi.fn(), enviar, apagar }) }));

import { useNovoLivro } from "@/modules/conhecimento/hooks/useNovoLivro";
import type { LivroAchado } from "@/modules/conhecimento/lib/openLibrary";
import type { NovaPagina, Pagina } from "@/modules/conhecimento/lib/tipos";

const ACHADO: LivroAchado = {
  chave: "/works/OL1W", edicao: "/books/OL2M", title: "Hábitos Atômicos", author: "James Clear", ano: 2016, paginas: 323, capa: 7,
};
const CAPA_DE_FORA = "https://covers.openlibrary.org/b/id/7-L.jpg?default=false";
const ARQUIVO = new File(["x"], "capa-7", { type: "image/jpeg" });

const pagina = (extra: Partial<Pagina>): Pagina => ({
  id: "n1", kind: "livro", title: "Livro", subject_id: null, tags: [], cover: null, source: null, status: "quero", url: null,
  author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  college_course_id: null, class_day: null, completed_at: null, created_at: "2026-12-22T00:00:00Z", updated_at: "2026-12-22T00:00:00Z", ...extra,
});

const criar = vi.fn<(n: NovaPagina) => Promise<Pagina | null>>();
// O que chegou ao criar, com o título já calculado sobre os títulos em uso.
const criado = (i = 0, titulos: string[] = []) => {
  const { title, ...resto } = criar.mock.calls[i][0];
  return { ...resto, title: typeof title === "function" ? title(titulos) : title };
};
// Como as de verdade: devolvem null quando o sinal cancela.
const aoCancelar = (_x: unknown, sinal: AbortSignal) =>
  new Promise<null>((ok) => sinal.addEventListener("abort", () => ok(null)));
const passar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const abrir = (paginas: Pagina[] = []) => renderHook(({ paginas }) => useNovoLivro({ paginas, criar }), { initialProps: { paginas } });

beforeEach(() => {
  vi.useFakeTimers();
  paginasDaEdicao.mockReset().mockResolvedValue(328);
  baixarCapa.mockReset().mockResolvedValue(ARQUIVO);
  enviar.mockReset().mockResolvedValue("flow-arquivo:u1/capa.webp");
  apagar.mockReset().mockResolvedValue(undefined);
  criar.mockReset().mockImplementation(async (n) => pagina({ title: typeof n.title === "string" ? n.title : "Novo" }));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useNovoLivro: adicionar", () => {
  it("cria completo, com as páginas da edição e a capa copiada", async () => {
    const { result } = abrir();
    let nova: Pagina | null = null;
    await act(async () => {
      nova = await result.current.adicionar(ACHADO, "em_andamento");
    });
    expect(nova).toMatchObject({ id: "n1" });
    expect(paginasDaEdicao).toHaveBeenCalledWith("/books/OL2M", expect.any(AbortSignal));
    expect(baixarCapa).toHaveBeenCalledWith(7, expect.any(AbortSignal));
    expect(enviar).toHaveBeenCalledWith(ARQUIVO, { avisar: false });
    expect(criado()).toEqual({
      kind: "livro", title: "Hábitos Atômicos", author: "James Clear", pages: 328, cover: "flow-arquivo:u1/capa.webp", status: "em_andamento",
    });
    expect(criado(0, ["Hábitos Atômicos"]).title).toBe("Hábitos Atômicos (James Clear)");
    expect(apagar).not.toHaveBeenCalled();
    // Nada fica contando depois.
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sem páginas na edição usa a mediana; cópia que falha usa o endereço de fora", async () => {
    paginasDaEdicao.mockResolvedValue(null);
    enviar.mockResolvedValue(null);
    const { result } = abrir();
    await act(async () => void (await result.current.adicionar(ACHADO, "quero")));
    expect(criado()).toMatchObject({ pages: 323, cover: CAPA_DE_FORA });

    baixarCapa.mockResolvedValue(null);
    await act(async () => void (await result.current.adicionar(ACHADO, "quero")));
    expect(criado(1)).toMatchObject({ cover: CAPA_DE_FORA });
    expect(enviar).toHaveBeenCalledTimes(1);

    baixarCapa.mockResolvedValue(ARQUIVO);
    enviar.mockRejectedValue(new Error("offline"));
    await act(async () => void (await result.current.adicionar(ACHADO, "quero")));
    expect(criado(2)).toMatchObject({ cover: CAPA_DE_FORA });
  });

  it("sem edição e sem capa não pede nada", async () => {
    const { result } = abrir();
    await act(async () => void (await result.current.adicionar({ ...ACHADO, edicao: null, capa: null, paginas: null }, "quero")));
    expect(paginasDaEdicao).not.toHaveBeenCalled();
    expect(baixarCapa).not.toHaveBeenCalled();
    expect(criado()).toMatchObject({ pages: null, cover: null });
  });

  it("espera 8 s no total e segue com o que tem", async () => {
    // As páginas chegaram; a capa, não.
    baixarCapa.mockImplementation(aoCancelar);
    const { result } = abrir();
    act(() => void result.current.adicionar(ACHADO, "quero"));
    await passar(7999);
    expect(criar).not.toHaveBeenCalled();
    expect(result.current.ocupado).toBe("/works/OL1W");
    await passar(1);
    expect(criado()).toMatchObject({ pages: 328, cover: CAPA_DE_FORA });
    expect(result.current.ocupado).toBeNull();

    // A capa chegou; as páginas, não.
    paginasDaEdicao.mockImplementation(aoCancelar);
    baixarCapa.mockResolvedValue(ARQUIVO);
    act(() => void result.current.adicionar(ACHADO, "quero"));
    await passar(8000);
    expect(criado(1)).toMatchObject({ pages: 323, cover: "flow-arquivo:u1/capa.webp" });
  });

  it("os 8 s contam baixar e enviar juntos, e a cópia que chega depois é apagada", async () => {
    baixarCapa.mockImplementation(() => new Promise((ok) => setTimeout(() => ok(ARQUIVO), 5000)));
    enviar.mockImplementation(() => new Promise((ok) => setTimeout(() => ok("flow-arquivo:u1/tarde.webp"), 5000)));
    const { result } = abrir();
    act(() => void result.current.adicionar(ACHADO, "quero"));
    await passar(8000);
    expect(criado()).toMatchObject({ pages: 328, cover: CAPA_DE_FORA });
    expect(apagar).not.toHaveBeenCalled();
    await passar(2000);
    expect(apagar.mock.calls).toEqual([["flow-arquivo:u1/tarde.webp"]]);
  });

  it("duas chamadas seguidas criam um livro só", async () => {
    const { result } = abrir();
    let r: (Pagina | null)[] = [];
    await act(async () => {
      r = await Promise.all([
        result.current.adicionar(ACHADO, "quero"),
        result.current.adicionar(ACHADO, "quero"),
        result.current.aMao("Outro", "quero"),
      ]);
    });
    expect(criar).toHaveBeenCalledTimes(1);
    expect(r).toEqual([expect.objectContaining({ id: "n1" }), null, null]);
  });

  it("livro que já está na lista não é criado de novo", async () => {
    const lido = pagina({ id: "l1", title: "HABITOS ATÔMICOS", author: "james clear", status: "concluido" });
    const { result } = abrir([lido]);
    let r: Pagina | null = null;
    await act(async () => {
      r = await result.current.adicionar(ACHADO, "quero");
    });
    expect(r).toBe(lido);
    expect(criar).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
  });

  it("criar que falha apaga a capa enviada", async () => {
    criar.mockResolvedValue(null);
    const { result } = abrir();
    let r: Pagina | null = pagina({});
    await act(async () => {
      r = await result.current.adicionar(ACHADO, "quero");
    });
    expect(r).toBeNull();
    expect(apagar.mock.calls).toEqual([["flow-arquivo:u1/capa.webp"]]);
    expect(result.current.ocupado).toBeNull();

    // A capa de fora não é nossa para apagar.
    enviar.mockResolvedValue(null);
    await act(async () => void (await result.current.adicionar(ACHADO, "quero")));
    expect(apagar).toHaveBeenCalledTimes(1);
  });
});

describe("useNovoLivro: à mão", () => {
  it("cria com o que foi digitado, ou Sem título", async () => {
    const { result } = abrir();
    await act(async () => void (await result.current.aMao("", "quero")));
    await act(async () => void (await result.current.aMao(" O [livro] ", "concluido")));
    expect(criado()).toEqual({ kind: "livro", title: "Sem título", status: "quero" });
    expect(criado(1)).toEqual({ kind: "livro", title: "O livro", status: "concluido" });
    expect(criado(1, ["O livro"]).title).toBe("O livro (2)");
  });

  it("ocupado diz que é o livro à mão", async () => {
    let solta!: (p: Pagina | null) => void;
    criar.mockImplementation(() => new Promise((ok) => (solta = ok)));
    const { result } = abrir();
    act(() => void result.current.aMao("X", "quero"));
    expect(result.current.ocupado).toBe("a-mao");
    await act(async () => solta(null));
    expect(result.current.ocupado).toBeNull();
  });
});
