import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useBuscaDeLivros } from "@/modules/conhecimento/hooks/useBuscaDeLivros";
import {
  baixarCapa,
  buscarLivros,
  lerResultados,
  paginasDaEdicao,
  urlDaBusca,
  urlDaCapa,
} from "@/modules/conhecimento/lib/openLibrary";

// Resposta real do serviço, de 22/12/2026.
const REAL = {
  docs: [
    {
      author_name: ["James Clear"],
      cover_i: 12539702,
      first_publish_year: 2016,
      key: "/works/OL17930368W",
      number_of_pages_median: 323,
      title: "Atomic Habits",
      editions: {
        docs: [{ key: "/books/OL40216430M", title: "Hábitos Atômicos", cover_i: 15087154, language: ["por"] }],
      },
    },
  ],
};

const ACHADO = {
  chave: "/works/OL17930368W",
  edicao: "/books/OL40216430M",
  title: "Hábitos Atômicos",
  author: "James Clear",
  ano: 2016,
  paginas: 323,
  capa: 15087154,
};

const fetchFalso = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const doc = (extra: object) => ({ docs: [{ key: "/works/OL1W", title: "Livro", ...extra }] });
const um = (extra: object) => lerResultados(doc(extra))[0];
const sinal = () => new AbortController().signal;
// Todo pedido sai sem cookie e sem dizer de onde veio.
const PRIVADO = { credentials: "omit", referrerPolicy: "no-referrer" };

beforeEach(() => {
  fetchFalso.mockReset();
  vi.stubGlobal("fetch", fetchFalso);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("urlDaBusca", () => {
  it("manda só o que foi digitado, com os campos que trazem a edição", () => {
    const url = new URL(urlDaBusca("hábitos & cia"));
    expect(url.origin + url.pathname).toBe("https://openlibrary.org/search.json");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      q: "hábitos & cia",
      lang: "pt",
      limit: "6",
      fields:
        "key,title,author_name,number_of_pages_median,cover_i,first_publish_year,editions,editions.key,editions.title,editions.language,editions.cover_i",
    });
    expect(url.search).toContain("h%C3%A1bitos");
    expect(url.search).toContain("%26");
  });
});

describe("lerResultados", () => {
  it("usa o título e a capa da edição", () => {
    expect(lerResultados(REAL)).toEqual([ACHADO]);
  });

  it("sem edição usa a obra; edição sem capa usa a capa da obra", () => {
    expect(um({ title: "Atomic Habits", cover_i: 7 })).toMatchObject({ edicao: null, title: "Atomic Habits", capa: 7 });
    expect(um({ cover_i: 7, editions: { docs: [{ key: "/books/OL2M", title: "Outro" }] } })).toMatchObject({
      edicao: "/books/OL2M",
      title: "Outro",
      capa: 7,
    });
  });

  it("junta os autores, corta em 200 e aceita não ter autor", () => {
    expect(um({ author_name: ["A", "B"] }).author).toBe("A, B");
    expect(um({ author_name: ["x".repeat(150), "y".repeat(150)] }).author).toBe(`${"x".repeat(150)}, ${"y".repeat(48)}`);
    expect(um({}).author).toBeNull();
    expect(um({ author_name: [] }).author).toBeNull();
  });

  it.each([0, 99999, "300", 12.5])("descarta páginas %s", (paginas) => {
    expect(um({ number_of_pages_median: paginas }).paginas).toBeNull();
  });

  it("o que falta fica nulo", () => {
    expect(um({})).toEqual({
      chave: "/works/OL1W",
      edicao: null,
      title: "Livro",
      author: null,
      ano: null,
      paginas: null,
      capa: null,
    });
  });

  it("passa o título pela regra de títulos", () => {
    expect(um({ title: "Guia [2] #1" }).title).toBe("Guia 2 1");
  });

  it("tira o item sem chave ou sem título e para no sexto", () => {
    const docs = [
      { title: "Sem chave" },
      { key: "/works/OL0W" },
      { key: "/works/OL0W", title: "  " },
      null,
      ...Array.from({ length: 8 }, (_, i) => ({ key: `/works/OL${i + 1}W`, title: `Livro ${i + 1}` })),
    ];
    expect(lerResultados({ docs }).map((l) => l.title)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Livro ${n}`));
  });

  it.each([{}, null, { docs: "x" }])("resposta estranha %j dá lista vazia", (corpo) => {
    expect(lerResultados(corpo)).toEqual([]);
  });
});

describe("pedidos", () => {
  it("buscarLivros devolve os livros", async () => {
    fetchFalso.mockResolvedValue(json(REAL));
    const s = sinal();
    await expect(buscarLivros("hábitos", s)).resolves.toEqual([ACHADO]);
    expect(fetchFalso).toHaveBeenCalledWith(urlDaBusca("hábitos"), { ...PRIVADO, signal: s });
  });

  it("buscarLivros lança com erro do servidor, corpo que não é JSON e cancelamento", async () => {
    fetchFalso.mockResolvedValueOnce(json(REAL, 500));
    await expect(buscarLivros("abc", sinal())).rejects.toThrow();
    fetchFalso.mockResolvedValueOnce(new Response("<html>"));
    await expect(buscarLivros("abc", sinal())).rejects.toThrow();
    fetchFalso.mockRejectedValueOnce(new DOMException("cancelado", "AbortError"));
    await expect(buscarLivros("abc", sinal())).rejects.toThrow("cancelado");
  });

  it("buscarLivros lança quando a resposta não traz a lista; a lista vazia é nada achado", async () => {
    for (const corpo of [{ error: "tente mais tarde" }, { docs: null }, { docs: {} }, null, []]) {
      fetchFalso.mockResolvedValueOnce(json(corpo));
      await expect(buscarLivros("abc", sinal())).rejects.toThrow("sem a lista");
    }
    fetchFalso.mockResolvedValueOnce(json({ docs: [] }));
    await expect(buscarLivros("abc", sinal())).resolves.toEqual([]);
  });

  it("paginasDaEdicao lê o número de páginas da edição", async () => {
    fetchFalso.mockResolvedValue(json({ number_of_pages: 320 }));
    const s = sinal();
    await expect(paginasDaEdicao("/books/OL40216430M", s)).resolves.toBe(320);
    expect(fetchFalso).toHaveBeenCalledWith("https://openlibrary.org/books/OL40216430M.json", { ...PRIVADO, signal: s });
  });

  it("paginasDaEdicao dá null sem páginas, com 404, erro ou cancelamento", async () => {
    fetchFalso.mockResolvedValueOnce(json({}));
    fetchFalso.mockResolvedValueOnce(json({ number_of_pages: 320 }, 404));
    fetchFalso.mockRejectedValueOnce(new TypeError("sem rede"));
    fetchFalso.mockRejectedValueOnce(new DOMException("cancelado", "AbortError"));
    for (let i = 0; i < 4; i++) await expect(paginasDaEdicao("/books/OL1M", sinal())).resolves.toBeNull();
    expect(fetchFalso).toHaveBeenCalledTimes(4);
  });

  it.each(["/works/OL1W", "/books/../search", "https://outro.site/books/OL1M", "/books/OL1M?x=1", ""])(
    "paginasDaEdicao não pede nada com a chave %j",
    async (edicao) => {
      await expect(paginasDaEdicao(edicao, sinal())).resolves.toBeNull();
      expect(fetchFalso).not.toHaveBeenCalled();
    },
  );

  it("urlDaCapa pede 404 quando não há capa", () => {
    expect(urlDaCapa(15087154, "M")).toBe("https://covers.openlibrary.org/b/id/15087154-M.jpg?default=false");
  });

  it("baixarCapa devolve o arquivo com o tipo da resposta", async () => {
    fetchFalso.mockResolvedValue(new Response("imagem", { headers: { "content-type": "image/jpeg" } }));
    const s = sinal();
    const arquivo = await baixarCapa(15087154, s);
    expect(arquivo).toBeInstanceOf(File);
    expect(arquivo?.type).toBe("image/jpeg");
    expect(arquivo?.size).toBe(6);
    expect(fetchFalso).toHaveBeenCalledWith("https://covers.openlibrary.org/b/id/15087154-L.jpg?default=false", {
      ...PRIVADO,
      signal: s,
    });
  });

  it("baixarCapa dá null com 404, o que não é imagem, erro ou cancelamento", async () => {
    fetchFalso.mockResolvedValueOnce(new Response("x", { status: 404, headers: { "content-type": "image/jpeg" } }));
    fetchFalso.mockResolvedValueOnce(new Response("<html>", { headers: { "content-type": "text/html" } }));
    fetchFalso.mockRejectedValueOnce(new TypeError("sem rede"));
    fetchFalso.mockRejectedValueOnce(new DOMException("cancelado", "AbortError"));
    for (let i = 0; i < 4; i++) await expect(baixarCapa(1, sinal())).resolves.toBeNull();
  });
});

describe("useBuscaDeLivros", () => {
  type Pedido = { q: string; sinal: AbortSignal; responder(corpo: unknown, status?: number): void };
  let pedidos: Pedido[];

  beforeEach(() => {
    vi.useFakeTimers();
    pedidos = [];
    // Como o fetch de verdade: cancelar o sinal rejeita o pedido.
    fetchFalso.mockImplementation(
      (url, init) =>
        new Promise<Response>((ok, falha) => {
          const sinalDoPedido = init.signal as AbortSignal;
          sinalDoPedido.addEventListener("abort", () => falha(new DOMException("cancelado", "AbortError")));
          pedidos.push({
            q: new URL(url).searchParams.get("q") ?? "",
            sinal: sinalDoPedido,
            responder: (corpo, status) => ok(json(corpo, status)),
          });
        }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const montar = (q = "") => renderHook(({ q }) => useBuscaDeLivros(q), { initialProps: { q } });
  const passar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
  const responder = (i: number, corpo: unknown, status?: number) =>
    act(async () => {
      pedidos[i].responder(corpo, status);
      await vi.advanceTimersByTimeAsync(0);
    });

  it("não busca com 2 letras", async () => {
    const { result } = montar(" ab ");
    await passar(5000);
    expect(pedidos).toHaveLength(0);
    expect(result.current).toMatchObject({ estado: "parado", livros: [] });
  });

  it("busca uma vez só, 400 ms depois da última tecla", async () => {
    const { result, rerender } = montar("háb");
    expect(result.current.estado).toBe("buscando");
    await passar(300);
    rerender({ q: "hábi" });
    await passar(399);
    expect(pedidos).toHaveLength(0);
    await passar(1);
    expect(pedidos.map((p) => p.q)).toEqual(["hábi"]);
    await responder(0, REAL);
    expect(result.current).toMatchObject({ estado: "pronto", livros: [ACHADO] });
    await passar(20_000);
    expect(pedidos).toHaveLength(1);
    expect(result.current.estado).toBe("pronto");
  });

  it("cancela a consulta antiga e ignora a resposta dela", async () => {
    // Um serviço que responde mesmo cancelado, para a ordem não depender do cancelamento.
    const resolver: ((r: Response) => void)[] = [];
    const sinais: AbortSignal[] = [];
    fetchFalso.mockImplementation((_url, init) => {
      sinais.push(init.signal as AbortSignal);
      return new Promise<Response>((ok) => resolver.push(ok));
    });
    const { result, rerender } = montar("abc");
    await passar(400);
    rerender({ q: "abcd" });
    expect(sinais[0].aborted).toBe(true);
    await passar(400);
    await act(async () => {
      resolver[1](json(doc({ title: "Novo" })));
      await vi.advanceTimersByTimeAsync(0);
      resolver[0](json(doc({ title: "Velho" })));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.livros.map((l) => l.title)).toEqual(["Novo"]);
  });

  it("enquanto a busca nova não volta, não mostra os livros da anterior", async () => {
    const { result, rerender } = montar("abc");
    await passar(400);
    await responder(0, REAL);
    rerender({ q: "abcd" });
    expect(result.current).toMatchObject({ estado: "buscando", livros: [] });
  });

  it("10 s sem resposta vira erro", async () => {
    const { result } = montar("abc");
    await passar(400);
    await passar(9999);
    expect(result.current.estado).toBe("buscando");
    await passar(1);
    expect(result.current).toMatchObject({ estado: "erro", livros: [] });
    expect(pedidos[0].sinal.aborted).toBe(true);
  });

  it("tentarDeNovo busca na hora", async () => {
    const { result, rerender } = montar("abc");
    await passar(400);
    await responder(0, {}, 500);
    expect(result.current.estado).toBe("erro");
    await act(async () => result.current.tentarDeNovo());
    expect(pedidos).toHaveLength(2);
    expect(result.current.estado).toBe("buscando");
    await responder(1, REAL);
    expect(result.current.estado).toBe("pronto");
    // Só a tentativa é na hora: digitar volta a esperar.
    rerender({ q: "abcd" });
    await passar(399);
    expect(pedidos).toHaveLength(2);
  });

  it("apagar o texto volta a parado", async () => {
    const { result, rerender } = montar("abc");
    await passar(400);
    await responder(0, REAL);
    rerender({ q: "" });
    expect(result.current).toMatchObject({ estado: "parado", livros: [] });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sair da tela no meio cancela o pedido, sem aviso e sem relógio ligado", async () => {
    const erro = vi.spyOn(console, "error");
    const { unmount } = montar("abc");
    await passar(400);
    unmount();
    expect(pedidos[0].sinal.aborted).toBe(true);
    await passar(20_000);
    expect(vi.getTimerCount()).toBe(0);
    expect(erro).not.toHaveBeenCalled();
    erro.mockRestore();
  });
});
