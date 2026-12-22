import { act, renderHook, waitFor } from "@testing-library/react";
import { vi } from "vitest";

type Chamada = { table: string; op: string; payload: unknown; options: unknown; columns: unknown; filters: Record<string, unknown> };
const db = vi.hoisted(() => ({
  calls: [] as Chamada[],
  rows: {} as Record<string, Record<string, unknown>[]>,
  responder: null as null | ((c: Chamada) => unknown),
  rpc: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const padrao = (c: Chamada) => {
    if (c.op === "select") return { data: db.rows[c.table] ?? [], error: null };
    if (c.op === "insert") return { data: c.payload, error: null };
    return { data: null, error: null };
  };
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
            const c = chamada ?? { table, op: "select", payload: null, options: null, columns: null, filters: {} };
            return Promise.resolve(db.responder?.(c) ?? padrao(c)).then(resolve, reject);
          };
        }
        return (...args: unknown[]) => {
          if (["select", "insert", "update", "delete", "upsert"].includes(prop)) {
            if (!chamada) {
              chamada = { table, op: prop, payload: args[0], options: args[1], columns: prop === "select" ? args[0] : null, filters: {} };
              db.calls.push(chamada);
            } else if (prop === "select") chamada.columns = args[0];
          }
          if (chamada && prop === "range") chamada.filters.range = args[0];
          if (chamada && ["eq", "is", "gte", "lte"].includes(prop)) chamada.filters[`${prop}:${args[0]}`] = args[1];
          return builder;
        };
      },
    });
    return builder;
  };
  return { supabase: { from: (table: string) => make(table), rpc: (...a: unknown[]) => db.rpc(...a) } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));

import { MODELO } from "@/modules/conhecimento/editor/modelos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { textoSimples } from "@/modules/conhecimento/lib/textos";
import { PAGINA_COLUNAS, usePaginas } from "@/modules/conhecimento/hooks/usePaginas";

const pagina = (extra: Record<string, unknown> = {}) => ({
  id: "p1", kind: "conteudo", title: "Sem título", subject_id: null, tags: [], cover: null, source: null, status: "quero",
  url: null, author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  completed_at: null, created_at: "2026-12-01T00:00:00Z", updated_at: "2026-12-01T00:00:00Z", ...extra,
});
const ERRO = "Não deu para salvar. Tente de novo.";

beforeEach(() => {
  db.calls = [];
  db.rows = {};
  db.responder = null;
  db.rpc.mockReset();
  toastError.mockReset();
});

describe("usePaginas", () => {
  it("lê notes sem content e note_links", async () => {
    db.rows = { notes: [pagina()], note_links: [{ from_note_id: "p1", to_title: "X" }] };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const lida = db.calls.find((c) => c.table === "notes" && c.op === "select");
    expect(lida?.columns).toBe(PAGINA_COLUNAS);
    expect(PAGINA_COLUNAS).not.toContain("content");
    expect(db.calls.some((c) => c.table === "note_links" && c.op === "select")).toBe(true);
    expect(result.current.paginas).toHaveLength(1);
    expect(result.current.links).toHaveLength(1);
  });

  it("criar com 'Sem título' já existente insere o próximo, sem user_id", async () => {
    db.rows = { notes: [pagina()] };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.criar({ kind: "conteudo" });
    });
    const ins = db.calls.find((c) => c.table === "notes" && c.op === "insert");
    expect(ins?.payload).toEqual({ kind: "conteudo", title: "Sem título 2", content: MODELO.conteudo, status: "quero" });
  });

  it("atualizar muda na hora e volta ao anterior com erro", async () => {
    db.rows = { notes: [pagina()] };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    db.responder = (c) => (c.op === "update" ? { data: null, error: { code: "500" } } : null);
    let ok = true;
    let p!: Promise<boolean>;
    act(() => {
      p = result.current.atualizar("p1", { status: "concluido" });
    });
    expect(result.current.paginas[0].status).toBe("concluido");
    await act(async () => {
      ok = await p;
    });
    expect(ok).toBe(false);
    expect(result.current.paginas[0].status).toBe("quero");
    expect(toastError).toHaveBeenCalledWith(ERRO);
  });

  it("url do YouTube sem capa manda a capa; com capa não manda", async () => {
    db.rows = { notes: [pagina(), pagina({ id: "p2", title: "B", cover: "https://x/c.jpg" })] };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const url = "https://youtu.be/abc123XYZ_-";
    await act(async () => {
      await result.current.atualizar("p1", { url });
      await result.current.atualizar("p2", { url });
    });
    const ups = db.calls.filter((c) => c.table === "notes" && c.op === "update");
    expect(ups[0].payload).toEqual({ url, cover: "https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg" });
    expect(ups[1].payload).toEqual({ url });
  });
});

describe("usePaginas: leitura e prévia", () => {
  it("lê os links em páginas de 1000", async () => {
    db.rows = { notes: [pagina()] };
    db.responder = (c) => {
      if (c.table !== "note_links") return null;
      const n = c.filters.range === 0 ? 1000 : 1;
      return { data: Array.from({ length: n }, (_, i) => ({ from_note_id: "p1", to_title: `T${c.filters.range}-${i}` })), error: null };
    };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.links).toHaveLength(1001);
  });

  it("previa lê só o content, conta citações e guarda até recarregar", async () => {
    db.rows = {
      notes: [pagina({ id: "a", title: "Alvo", kind: "nota" }), pagina({ id: "b", title: "Outra" })],
      note_links: [{ from_note_id: "b", to_title: "Alvo" }],
    };
    db.responder = (c) => (c.table === "notes" && c.columns === "content" ? { data: { content: "# Alvo\n\nTexto **simples**" }, error: null } : null);
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const lidas = () => db.calls.filter((c) => c.columns === "content" && c.filters["eq:id"] === "a").length;
    let p: Awaited<ReturnType<typeof result.current.previa>> = null;
    await act(async () => {
      p = await result.current.previa("a");
    });
    expect(p).toEqual({ title: "Alvo", kind: "nota", trecho: textoSimples("# Alvo\n\nTexto **simples**"), citadoEm: 1 });
    await act(async () => {
      await result.current.previa("a");
    });
    expect(lidas()).toBe(1);
    await act(async () => {
      await result.current.recarregar();
      await result.current.previa("a");
    });
    expect(lidas()).toBe(2);
  });
});

describe("usePaginas: correções", () => {
  it("nota nasce sem status", async () => {
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.criar({ kind: "nota" });
    });
    const ins = db.calls.find((c) => c.table === "notes" && c.op === "insert");
    expect(ins?.payload).toEqual({ kind: "nota", title: "Sem título", content: MODELO.nota });
  });

  it("atualizar invalida a prévia guardada", async () => {
    db.rows = { notes: [pagina({ id: "a", title: "Alvo" })] };
    db.responder = (c) => (c.table === "notes" && c.columns === "content" ? { data: { content: "texto" }, error: null } : null);
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const lidas = () => db.calls.filter((c) => c.columns === "content").length;
    await act(async () => {
      await result.current.previa("a");
      await result.current.atualizar("a", { tags: ["x"] });
      await result.current.previa("a");
    });
    expect(lidas()).toBe(2);
  });

  it("prévia em andamento durante recarregar não grava dado velho", async () => {
    db.rows = { notes: [pagina({ id: "a", title: "Alvo" })] };
    let solta!: () => void;
    const trava = new Promise<void>((r) => (solta = r));
    db.responder = (c) => (c.table === "notes" && c.columns === "content" ? trava.then(() => ({ data: { content: "texto" }, error: null })) : null);
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    const lidas = () => db.calls.filter((c) => c.columns === "content").length;
    let emVoo!: Promise<unknown>;
    act(() => {
      emVoo = result.current.previa("a");
    });
    await act(async () => {
      await result.current.recarregar();
    });
    solta();
    await act(async () => {
      await emVoo;
      await result.current.previa("a");
    });
    expect(lidas()).toBe(2);
  });
});

describe("useAssuntos", () => {
  it("nome repetido mostra o aviso e devolve null", async () => {
    const { result } = renderHook(() => useAssuntos());
    await waitFor(() => expect(result.current.loading).toBe(false));
    db.responder = (c) => (c.op === "insert" ? { data: null, error: { code: "23505" } } : null);
    let r: unknown = "x";
    await act(async () => {
      r = await result.current.criar("Gestão");
    });
    expect(r).toBeNull();
    expect(toastError).toHaveBeenCalledWith("Já existe um assunto com esse nome.");
  });
});

describe("funções estáveis", () => {
  it("usePaginas e useAssuntos devolvem as mesmas funções a cada render", async () => {
    db.rows = { notes: [pagina()], knowledge_subjects: [] };
    const p = renderHook(() => usePaginas());
    const a = renderHook(() => useAssuntos());
    await waitFor(() => expect(p.result.current.loading).toBe(false));
    await waitFor(() => expect(a.result.current.loading).toBe(false));
    const antesP = { ...p.result.current };
    const antesA = { ...a.result.current };
    p.rerender();
    a.rerender();
    for (const k of ["criar", "atualizar", "buscar", "previa", "recarregar"] as const) expect(p.result.current[k]).toBe(antesP[k]);
    for (const k of ["criar", "renomear", "apagar", "reordenar", "recarregar"] as const) expect(a.result.current[k]).toBe(antesA[k]);
  });
});
