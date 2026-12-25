import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

type Chamada = { table: string; op: string; unico?: boolean; payload?: unknown; filters: Record<string, unknown>; selected?: unknown };
const db = vi.hoisted(() => ({
  calls: [] as Chamada[],
  rows: {} as Record<string, Record<string, unknown>[]>,
  atualizar: null as null | ((c: Chamada) => unknown),
  falhar: null as null | ((c: Chamada) => boolean),
  rpc: vi.fn(),
  signed: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());
const reduzir = vi.hoisted(() => vi.fn());
const auth = vi.hoisted(() => ({ user: { id: "u1" } as { id: string } | null }));

vi.mock("@/integrations/supabase/client", () => {
  const make = (table: string) => {
    const c: Chamada = { table, op: "select", filters: {} };
    db.calls.push(c);
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
            let r: unknown;
            if (db.falhar?.(c)) r = { data: null, error: { code: "500" } };
            else if (c.op === "update" && db.atualizar) r = db.atualizar(c);
            else if (c.op === "select") {
              let linhas = db.rows[table] ?? [];
              for (const [k, v] of Object.entries(c.filters)) {
                if (k.startsWith("eq:")) linhas = linhas.filter((l) => l[k.slice(3)] === v);
                if (k.startsWith("in:")) linhas = linhas.filter((l) => (v as unknown[]).includes(l[k.slice(3)]));
              }
              r = { data: c.unico ? (linhas[0] ?? null) : linhas, error: null };
            } else r = { data: null, error: null };
            return Promise.resolve(r).then(resolve, reject);
          };
        }
        return (...args: unknown[]) => {
          if (prop === "update") {
            c.op = "update";
            c.payload = args[0];
          } else if (prop === "single") c.unico = true;
          else if (prop === "select" && c.op === "update") c.selected = args[0];
          else if (["eq", "in"].includes(prop)) c.filters[`${prop}:${args[0]}`] = args[1];
          return builder;
        };
      },
    });
    return builder;
  };
  return {
    supabase: {
      from: (t: string) => make(t),
      rpc: (...a: unknown[]) => db.rpc(...a),
      storage: { from: () => ({ createSignedUrls: db.signed, upload: db.upload, remove: db.remove }) },
    },
  };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/components/ui/sonner", () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));
vi.mock("@/modules/conhecimento/lib/imagem", async (original) => ({
  ...(await original<typeof import("@/modules/conhecimento/lib/imagem")>()),
  reduzirImagem: reduzir,
}));

import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useCitacoes } from "@/modules/conhecimento/hooks/useCitacoes";
import { decidirReducao } from "@/modules/conhecimento/lib/imagem";

beforeEach(() => {
  db.calls = [];
  db.rows = {};
  db.atualizar = null;
  db.falhar = null;
  auth.user = { id: "u1" };
  db.rpc.mockReset();
  db.signed.mockReset();
  db.upload.mockReset().mockResolvedValue({ error: null });
  db.remove.mockReset().mockResolvedValue({ error: null });
  toastError.mockReset();
  reduzir.mockReset();
});

describe("useArquivos", () => {
  it("pede as URLs assinadas em lote, uma vez, e redesenha quando chegam", async () => {
    db.signed.mockResolvedValue({
      data: [
        { path: "u1/a.webp", signedUrl: "https://s/a", error: null },
        { path: "u1/b.webp", signedUrl: "https://s/b", error: null },
      ],
      error: null,
    });
    const { result } = renderHook(() => useArquivos());
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = result.current.urlDe("flow-arquivo:u1/a.webp");
      b = result.current.urlDe("flow-arquivo:u1/b.webp");
    });
    expect(a).toBeUndefined();
    expect(b).toBeUndefined();
    await waitFor(() => expect(db.signed).toHaveBeenCalledTimes(1));
    expect(db.signed).toHaveBeenCalledWith(["u1/a.webp", "u1/b.webp"], 3600);
    await waitFor(() => expect(result.current.urlDe("flow-arquivo:u1/a.webp")).toBe("https://s/a"));
    expect(result.current.urlDe("flow-arquivo:u1/b.webp")).toBe("https://s/b");
    expect(db.signed).toHaveBeenCalledTimes(1);
  });

  it("caminho que falha espera: não pede de novo a cada quadro", async () => {
    db.signed.mockRejectedValue(new Error("offline"));
    const { result, rerender } = renderHook(() => useArquivos());
    act(() => {
      result.current.urlDe("flow-arquivo:u1/falha.png");
    });
    await waitFor(() => expect(db.signed).toHaveBeenCalledTimes(1));
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 30));
      rerender();
      act(() => {
        result.current.urlDe("flow-arquivo:u1/falha.png");
      });
    }
    await new Promise((r) => setTimeout(r, 50));
    expect(db.signed).toHaveBeenCalledTimes(1);
  });

  it("objeto sumido (signedUrl nulo) também espera", async () => {
    db.signed.mockResolvedValue({ data: [{ path: "u1/sumiu.png", signedUrl: null, error: "not found" }], error: null });
    const { result } = renderHook(() => useArquivos());
    act(() => {
      result.current.urlDe("flow-arquivo:u1/sumiu.png");
    });
    await waitFor(() => expect(db.signed).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 100));
    act(() => {
      expect(result.current.urlDe("flow-arquivo:u1/sumiu.png")).toBeUndefined();
    });
    await new Promise((r) => setTimeout(r, 100));
    expect(db.signed).toHaveBeenCalledTimes(1);
  });

  it("https volta igual e sem pedido", () => {
    const { result } = renderHook(() => useArquivos());
    expect(result.current.urlDe("https://x/y.png")).toBe("https://x/y.png");
    expect(result.current.urlDe(null)).toBeUndefined();
    expect(db.signed).not.toHaveBeenCalled();
  });

  it("enviar recusa PDF com aviso e sem upload", async () => {
    const { result } = renderHook(() => useArquivos());
    let r: string | null = "x";
    await act(async () => {
      r = await result.current.enviar(new File(["a"], "a.pdf", { type: "application/pdf" }));
    });
    expect(r).toBeNull();
    expect(toastError).toHaveBeenCalledWith("Só imagens PNG, JPG, WebP ou GIF.");
    expect(db.upload).not.toHaveBeenCalled();
  });

  it("enviar PNG sobe sob o id do usuário e devolve flow-arquivo:", async () => {
    reduzir.mockResolvedValue(new Blob(["x"], { type: "image/webp" }));
    const { result } = renderHook(() => useArquivos());
    let r: string | null = null;
    await act(async () => {
      r = await result.current.enviar(new File(["a"], "a.png", { type: "image/png" }));
    });
    expect(db.upload).toHaveBeenCalledTimes(1);
    const caminho = db.upload.mock.calls[0][0] as string;
    expect(caminho.startsWith("u1/")).toBe(true);
    expect(caminho.endsWith(".webp")).toBe(true);
    expect(r).toBe(`flow-arquivo:${caminho}`);
  });

  it("uma foto copiada de 12 MB sobe se couber depois de encolher, e avisa se não couber", async () => {
    const { result } = renderHook(() => useArquivos());
    const grande = new File(["a"], "image.png", { type: "image/png" });
    Object.defineProperty(grande, "size", { value: 12_000_000 });
    const enviar = () => act(async () => void (await result.current.enviar(grande)));
    reduzir.mockResolvedValueOnce(new Blob(["x"], { type: "image/webp" }));
    await enviar();
    expect(db.upload).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
    reduzir.mockResolvedValueOnce({ size: 6_000_000, type: "image/webp" });
    await enviar();
    expect(db.upload).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith("A imagem passa de 5 MB.");
  });

  it("enviar com { avisar: false } devolve null sem toast em qualquer erro", async () => {
    const { result, rerender } = renderHook(() => useArquivos());
    const png = () => new File(["a"], "a.png", { type: "image/png" });
    const enviar = async (f: File, opcoes?: { avisar?: boolean }) => {
      let r: string | null = "x";
      await act(async () => {
        r = await result.current.enviar(f, opcoes);
      });
      return r;
    };
    // Tipo recusado, imagem grande depois de reduzida e falha do armazenamento.
    expect(await enviar(new File(["a"], "a.pdf", { type: "application/pdf" }), { avisar: false })).toBeNull();
    reduzir.mockResolvedValue({ size: 6 * 1024 * 1024, type: "image/webp" });
    expect(await enviar(png(), { avisar: false })).toBeNull();
    reduzir.mockResolvedValue(new Blob(["x"], { type: "image/webp" }));
    db.upload.mockResolvedValue({ error: { message: "fora" } });
    expect(await enviar(png(), { avisar: false })).toBeNull();
    // Sem sessão também.
    auth.user = null;
    rerender();
    expect(await enviar(png(), { avisar: false })).toBeNull();
    expect(toastError).not.toHaveBeenCalled();

    auth.user = { id: "u1" };
    rerender();
    expect(await enviar(png())).toBeNull();
    expect(await enviar(png(), {})).toBeNull();
    expect(toastError).toHaveBeenCalledTimes(2);
    expect(toastError).toHaveBeenCalledWith("Não deu para enviar a imagem. Tente de novo.");
  });
});

describe("decidirReducao", () => {
  it("GIF e imagem pequena ficam como estão; a grande encolhe pelo lado maior", () => {
    expect(decidirReducao(4000, 3000, "image/gif", 1600)).toBeNull();
    expect(decidirReducao(800, 600, "image/png", 1600)).toBeNull();
    expect(decidirReducao(1600, 900, "image/png", 1600)).toBeNull();
    expect(decidirReducao(3200, 1600, "image/jpeg", 1600)).toEqual({ largura: 1600, altura: 800 });
    expect(decidirReducao(1000, 4000, "image/jpeg", 1600)).toEqual({ largura: 400, altura: 1600 });
    // Pequena no tamanho e pesada demais para guardar: regravada em WebP com o mesmo tamanho.
    expect(decidirReducao(1500, 1500, "image/png", 1600, 6_000_000)).toEqual({ largura: 1500, altura: 1500 });
    expect(decidirReducao(1500, 1500, "image/gif", 1600, 6_000_000)).toBeNull();
  });
});

describe("useCitacoes", () => {
  const pagina = { id: "p1", title: "Ideia Central" };

  it("monta citadoEm com o trecho e lê as menções pela RPC", async () => {
    db.rows = {
      note_links: [{ from_note_id: "p2", to_title: "ideia central" }, { from_note_id: "p9", to_title: "outra" }],
      notes: [{ id: "p2", title: "Outra página", kind: "nota", content: "Texto antes da [[Ideia Central]] e depois." }],
    };
    db.rpc.mockResolvedValue({ data: [{ id: "p3", title: "Solta", kind: "nota", trecho: "fala de ideia central" }], error: null });
    const { result } = renderHook(() => useCitacoes(pagina));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.citadoEm).toHaveLength(1);
    expect(result.current.citadoEm[0]).toMatchObject({ id: "p2", title: "Outra página", kind: "nota" });
    expect(result.current.citadoEm[0].trecho).toContain("Ideia Central");
    expect(result.current.mencoes).toEqual([{ id: "p3", title: "Solta", kind: "nota", trecho: "fala de ideia central" }]);
    expect(db.rpc).toHaveBeenCalledWith("note_unlinked_mentions", { p_note_id: "p1" });
  });

  it("ligar grava o link com a trava de updated_at", async () => {
    db.rows = {
      note_links: [],
      notes: [{ id: "p3", title: "Solta", kind: "nota", content: "Fala da ideia central aqui.", updated_at: "T1" }],
    };
    db.rpc.mockResolvedValue({ data: [], error: null });
    db.atualizar = () => ({ data: [{ updated_at: "T2" }], error: null });
    const { result } = renderHook(() => useCitacoes(pagina));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let ok = false;
    await act(async () => {
      ok = await result.current.ligar("p3");
    });
    expect(ok).toBe(true);
    const u = db.calls.find((c) => c.op === "update");
    expect(u?.payload).toEqual({ content: "Fala da [[Ideia Central|ideia central]] aqui." });
    expect(u?.filters["eq:updated_at"]).toBe("T1");
    expect(u?.filters["eq:id"]).toBe("p3");
  });

  it("ligar tenta de novo uma vez quando a página mudou, e devolve false se a menção sumiu", async () => {
    db.rows = { note_links: [], notes: [{ id: "p3", title: "Solta", kind: "nota", content: "ideia central", updated_at: "T1" }] };
    db.rpc.mockResolvedValue({ data: [], error: null });
    let n = 0;
    db.atualizar = () => ({ data: ++n === 1 ? [] : [{ updated_at: "T2" }], error: null });
    const { result } = renderHook(() => useCitacoes(pagina));
    await waitFor(() => expect(result.current.loading).toBe(false));
    let ok = false;
    await act(async () => {
      ok = await result.current.ligar("p3");
    });
    expect(ok).toBe(true);
    expect(db.calls.filter((c) => c.op === "update")).toHaveLength(2);

    db.calls = [];
    toastError.mockReset();
    db.rows.notes[0].content = "nada aqui";
    await act(async () => {
      ok = await result.current.ligar("p3");
    });
    expect(ok).toBe(false);
    expect(db.calls.some((c) => c.op === "update")).toBe(false);
    expect(toastError).toHaveBeenCalledWith("A menção não está mais lá.");
    expect(db.rpc.mock.calls.length).toBeGreaterThan(1);
  });

  it("três mudanças rápidas de título geram uma só leitura, sem piscar", async () => {
    db.rows = { note_links: [], notes: [] };
    db.rpc.mockResolvedValue({ data: [], error: null });
    const { result, rerender } = renderHook(({ t }) => useCitacoes({ id: "p1", title: t }), { initialProps: { t: "A" } });
    await waitFor(() => expect(result.current.loading).toBe(false));
    const antes = db.rpc.mock.calls.length;
    rerender({ t: "Ab" });
    rerender({ t: "Abc" });
    rerender({ t: "Abcd" });
    expect(result.current.loading).toBe(false);
    await new Promise((r) => setTimeout(r, 500));
    expect(db.rpc.mock.calls.length).toBe(antes + 1);
    expect(result.current.loading).toBe(false);
  });

  describe("falha ao ler", () => {
    const LINHAS = {
      note_links: [{ from_note_id: "p2", to_title: "ideia central" }],
      notes: [{ id: "p2", title: "Outra página", kind: "nota", content: "Ver [[Ideia Central]] e depois." }],
    };
    const semRede = (c: Chamada) => c.table === "note_links";
    /** Abre e guarda o que cada desenho mostrou. */
    const abrir = async (opcoes?: Parameters<typeof useCitacoes>[1]) => {
      const vistos: { loading: boolean; erro: boolean }[] = [];
      const tela = renderHook(({ p }) => {
        const c = useCitacoes(p, opcoes);
        vistos.push({ loading: c.loading, erro: c.erro });
        return c;
      }, { initialProps: { p: pagina } });
      await waitFor(() => expect(tela.result.current.loading).toBe(false));
      return { ...tela, vistos };
    };
    beforeEach(() => {
      db.rows = structuredClone(LINHAS);
      db.rpc.mockResolvedValue({ data: [], error: null });
    });

    it("diz que falhou junto com o fim do carregando, e reler com sucesso tira", async () => {
      db.falhar = semRede;
      const { result, vistos } = await abrir();
      expect(result.current).toMatchObject({ erro: true, citadoEm: [] });
      expect(vistos.filter((v) => v.loading === v.erro)).toEqual([]);
      db.falhar = null;
      await act(async () => {
        await result.current.recarregar();
      });
      expect(result.current.erro).toBe(false);
      expect(result.current.citadoEm).toHaveLength(1);
    });

    it("falha ao reler a mesma página mantém o que estava na tela", async () => {
      const { result, vistos } = await abrir();
      db.falhar = semRede;
      await act(async () => {
        await result.current.recarregar();
      });
      expect(toastError).toHaveBeenCalledWith("Não deu para carregar as citações.");
      expect(result.current.citadoEm).toHaveLength(1);
      expect(vistos.some((v) => v.erro)).toBe(false);
    });

    it("na página seguinte, a falha não deixa na tela quem cita a anterior", async () => {
      const { result, rerender } = await abrir();
      expect(result.current.citadoEm).toHaveLength(1);
      db.falhar = semRede;
      rerender({ p: { id: "p7", title: "Sétima" } });
      await waitFor(() => expect(result.current.erro).toBe(true));
      expect(result.current).toMatchObject({ loading: false, citadoEm: [], mencoes: [] });
      // De volta à primeira, começa de novo: sem o aviso da outra.
      db.falhar = null;
      rerender({ p: pagina });
      expect(result.current).toMatchObject({ loading: true, erro: false });
      await waitFor(() => expect(result.current.citadoEm).toHaveLength(1));
      expect(result.current.erro).toBe(false);
    });

    it("sem pedir as menções, não as lê nem depende delas", async () => {
      db.rpc.mockResolvedValue({ data: null, error: { code: "500" } });
      const { result } = await abrir({ mencoes: false });
      expect(result.current).toMatchObject({ erro: false, mencoes: [] });
      expect(result.current.citadoEm).toHaveLength(1);
      expect(db.rpc).not.toHaveBeenCalled();
      expect(toastError).not.toHaveBeenCalled();
    });
  });
});

describe("funções estáveis", () => {
  it("useArquivos e useCitacoes devolvem as mesmas funções a cada render", async () => {
    db.rows = { note_links: [], notes: [] };
    db.rpc.mockResolvedValue({ data: [], error: null });
    const arquivos = renderHook(() => useArquivos());
    const pagina = { id: "p1", title: "Ideia Central" };
    const citacoes = renderHook(({ p }) => useCitacoes(p), { initialProps: { p: pagina } });
    await waitFor(() => expect(citacoes.result.current.loading).toBe(false));
    const antesA = { ...arquivos.result.current };
    const antesC = { ...citacoes.result.current };
    arquivos.rerender();
    // A tela passa um objeto novo a cada render, com a mesma página.
    citacoes.rerender({ p: { ...pagina } });
    for (const k of ["urlDe", "enviar", "apagar"] as const) expect(arquivos.result.current[k], k).toBe(antesA[k]);
    for (const k of ["ligar", "recarregar"] as const) expect(citacoes.result.current[k], k).toBe(antesC[k]);
  });
});
