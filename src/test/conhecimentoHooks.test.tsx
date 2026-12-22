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

describe("usePaginas: falha ao ler as páginas", () => {
  const falha = { data: null, error: { code: "500" } };
  const falhar = (tabela: string) => (c: Chamada) => (c.table === tabela && c.op === "select" ? falha : null);
  /** Guarda o que cada desenho mostrou: um aviso que pisca também conta. */
  const abrir = () => {
    const vistos: { loading: boolean; erro: boolean }[] = [];
    const tela = renderHook(() => {
      const p = usePaginas();
      vistos.push({ loading: p.loading, erro: p.erro });
      return p;
    });
    return { ...tela, vistos };
  };

  it("diz que falhou junto com o fim do carregando, e recarregar com sucesso tira", async () => {
    db.rows = { notes: [pagina()] };
    db.responder = falhar("notes");
    const { result, vistos } = abrir();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.erro).toBe(true);
    // Nem "falhou" enquanto carrega, nem um instante de lista vazia sem o aviso.
    expect(vistos.filter((v) => v.loading === v.erro)).toEqual([]);

    await act(async () => {
      await result.current.recarregar();
    });
    expect(result.current.erro).toBe(true);
    db.responder = null;
    await act(async () => {
      await result.current.recarregar();
    });
    expect(result.current.erro).toBe(false);
    expect(result.current.paginas).toHaveLength(1);
  });

  it("com a leitura boa, nunca diz que falhou; as ligações falharem não esconde as páginas", async () => {
    db.rows = { notes: [pagina()] };
    db.responder = falhar("note_links");
    const { result, vistos } = abrir();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(vistos.some((v) => v.erro)).toBe(false);
    expect(result.current.paginas).toHaveLength(1);
  });

  it("falha depois de uma leitura boa mantém a lista e não diz que falhou", async () => {
    db.rows = { notes: [pagina()] };
    const { result, vistos } = abrir();
    await waitFor(() => expect(result.current.loading).toBe(false));
    db.responder = falhar("notes");
    await act(async () => {
      await result.current.recarregar();
    });
    expect(toastError).toHaveBeenCalledWith("Não deu para carregar as páginas.");
    expect(result.current.paginas).toHaveLength(1);
    expect(vistos.some((v) => v.erro)).toBe(false);
  });

  it("a leitura antiga que falha por último não fala mais nada", async () => {
    db.rows = { notes: [pagina()] };
    let falharAPrimeira!: (v: unknown) => void;
    const primeira = new Promise((r) => (falharAPrimeira = r));
    let n = 0;
    db.responder = (c) => (c.table === "notes" && ++n === 1 ? primeira : null);
    const { result } = abrir();
    await act(async () => {
      await result.current.recarregar();
    });
    await act(async () => falharAPrimeira(falha));
    expect(result.current).toMatchObject({ loading: false, erro: false });
    expect(result.current.paginas).toHaveLength(1);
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

describe("usePaginas: livros e frases", () => {
  const abrirLista = async (notes: Record<string, unknown>[] = []) => {
    db.rows = { notes, note_links: [] };
    const { result } = renderHook(() => usePaginas());
    await waitFor(() => expect(result.current.loading).toBe(false));
    return result;
  };
  const inserts = () => db.calls.filter((c) => c.table === "notes" && c.op === "insert").map((c) => c.payload as Record<string, unknown>);
  const criar = async (result: Awaited<ReturnType<typeof abrirLista>>, n: Parameters<typeof result.current.criar>[0]) => {
    let r: Awaited<ReturnType<typeof result.current.criar>> = null;
    await act(async () => {
      r = await result.current.criar(n);
    });
    return r;
  };

  it("lê as colunas dos livros e das frases", () => {
    const colunas = PAGINA_COLUNAS.split(", ");
    for (const c of ["author", "quote", "place", "source_note_id", "started_on", "finished_on", "pages", "rating"]) {
      expect(colunas).toContain(c);
    }
  });

  it("livro nasce em Quero ler e sem texto; o status pedido prevalece; frase não manda status", async () => {
    const result = await abrirLista();
    await criar(result, { kind: "livro", title: "X" });
    await criar(result, { kind: "livro", title: "Y", status: "concluido" });
    await criar(result, { kind: "livro", title: "Z", status: undefined });
    await criar(result, { kind: "frase", title: "F", quote: "Uma frase" });
    expect(inserts()).toStrictEqual([
      { kind: "livro", title: "X", content: "", status: "quero" },
      { kind: "livro", title: "Y", content: "", status: "concluido" },
      { kind: "livro", title: "Z", content: "", status: "quero" },
      { kind: "frase", title: "F", content: "", quote: "Uma frase" },
    ]);
  });

  it("manda todos os campos que vierem", async () => {
    const result = await abrirLista();
    const livro = {
      subject_id: "s1", tags: ["estoicismo"], cover: "flow-arquivo:u1/c.webp", status: "em_andamento" as const, author: "Sêneca",
      pages: 96, rating: 5, started_on: "2026-12-01", finished_on: null,
    };
    const frase = { subject_id: "s1", quote: "Uma frase", source_note_id: "l1", place: "14", author: null };
    const conteudo = { source: "video" as const, url: "https://x/v", status: "concluido" as const };
    await criar(result, { kind: "livro", title: "L", ...livro });
    await criar(result, { kind: "frase", title: "F", ...frase });
    await criar(result, { kind: "conteudo", title: "C", ...conteudo });
    expect(inserts()).toStrictEqual([
      { kind: "livro", title: "L", content: "", ...livro },
      { kind: "frase", title: "F", content: "", ...frase },
      { kind: "conteudo", title: "C", content: MODELO.conteudo, ...conteudo },
    ]);
  });

  const emUso = { data: null, error: { code: "23505" } };

  it("nome em uso com título em função: relê a lista e tenta mais uma vez com os títulos novos", async () => {
    const result = await abrirLista([pagina({ title: "Duna" })]);
    // Outra aba criou uma página que esta lista ainda não tem.
    db.rows.notes = [pagina({ title: "Duna" }), pagina({ id: "p2", title: "Duna (2)" })];
    let n = 0;
    db.responder = (c) => (c.op === "insert" && ++n === 1 ? emUso : null);
    const title = vi.fn((titulos: string[]) => `Duna (${titulos.length + 1})`);
    const nova = await criar(result, { kind: "livro", title });
    expect(title.mock.calls).toEqual([[["Duna"]], [["Duna", "Duna (2)"]]]);
    expect(inserts().map((i) => i.title)).toEqual(["Duna (2)", "Duna (3)"]);
    expect(nova).toMatchObject({ title: "Duna (3)" });
    expect(result.current.paginas.map((p) => p.title)).toEqual(["Duna (3)", "Duna", "Duna (2)"]);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("nome em uso outra vez: avisa e devolve null", async () => {
    const result = await abrirLista();
    db.responder = (c) => (c.op === "insert" ? emUso : null);
    const title = vi.fn(() => "Duna");
    expect(await criar(result, { kind: "livro", title })).toBeNull();
    expect(title).toHaveBeenCalledTimes(2);
    expect(inserts()).toHaveLength(2);
    expect(toastError.mock.calls).toEqual([[ERRO]]);
  });

  it("título em texto, ou outro erro, não tenta de novo", async () => {
    const result = await abrirLista();
    db.responder = (c) => (c.op === "insert" ? emUso : null);
    expect(await criar(result, { kind: "nota", title: "Duna" })).toBeNull();
    db.responder = (c) => (c.op === "insert" ? { data: null, error: { code: "500" } } : null);
    expect(await criar(result, { kind: "livro", title: () => "Duna" })).toBeNull();
    expect(inserts()).toHaveLength(2);
    expect(toastError.mock.calls).toEqual([[ERRO], [ERRO]]);
  });

  it("mudar o status põe na lista as datas do banco; sem status, as datas não mudam", async () => {
    const livro = pagina({ id: "l1", kind: "livro", finished_on: "2020-01-05" });
    const result = await abrirLista([livro, pagina({ id: "l2", kind: "livro" })]);
    const datas = { started_on: "2026-12-22", finished_on: null, completed_at: null };
    db.responder = (c) => (c.op === "update" ? { data: [datas], error: null } : null);
    await act(async () => {
      await result.current.atualizar("l1", { status: "em_andamento" });
      await result.current.atualizar("l2", { rating: 4 });
    });
    const ups = db.calls.filter((c) => c.op === "update");
    expect(ups[0]).toMatchObject({ payload: { status: "em_andamento" }, columns: "started_on, finished_on, completed_at" });
    expect(result.current.paginas.find((p) => p.id === "l1")).toEqual({ ...livro, status: "em_andamento", ...datas });
    expect(result.current.paginas.find((p) => p.id === "l2")).toMatchObject({ rating: 4, started_on: null });
  });

  it("prévia da frase: o texto dela e a origem, sem ler o content", async () => {
    const result = await abrirLista([
      pagina({ id: "l1", kind: "livro", title: "Sobre a brevidade da vida", author: "Sêneca" }),
      pagina({ id: "f1", kind: "frase", title: "Não é", quote: "Não é que temos *pouco* tempo.", source_note_id: "l1", place: "14", status: null }),
      pagina({ id: "f2", kind: "frase", title: "Solta", quote: "Solta.", status: null }),
    ]);
    const previa = async (id: string) => {
      let p: Awaited<ReturnType<typeof result.current.previa>> = null;
      await act(async () => {
        p = await result.current.previa(id);
      });
      return p;
    };
    expect(await previa("f1")).toEqual({
      title: "Não é", kind: "frase", trecho: "Não é que temos *pouco* tempo.", citadoEm: 0, detalhe: "Sêneca · Sobre a brevidade da vida, p. 14",
    });
    expect(await previa("f2")).toEqual({ title: "Solta", kind: "frase", trecho: "Solta.", citadoEm: 0, detalhe: null });
    expect(db.calls.some((c) => c.columns === "content")).toBe(false);

    // No livro, o texto continua sendo o da página, com o autor.
    db.responder = (c) => (c.columns === "content" ? { data: { content: "Li **duas** vezes" }, error: null } : null);
    expect(await previa("l1")).toEqual({
      title: "Sobre a brevidade da vida", kind: "livro", trecho: "Li duas vezes", citadoEm: 0, detalhe: "Sêneca",
    });

    // As frases que vieram do livro não o citam: a prévia diz o mesmo que a página dele.
    await criar(result, { kind: "frase", title: "Outra", quote: "Outra.", source_note_id: "l1" });
    expect(await previa("l1")).toMatchObject({ citadoEm: 0 });
  });

  it("prévia da nota e do conteúdo: o autor, quando houver", async () => {
    const result = await abrirLista([
      pagina({ id: "n1", kind: "nota", title: "Com autor", status: null, author: "Taleb" }),
      pagina({ id: "c1", title: "Vídeo", author: "Naval" }),
      pagina({ id: "c2", title: "Sem autor" }),
      pagina({ id: "l1", kind: "livro", title: "Livro sem autor" }),
    ]);
    db.responder = (c) => (c.columns === "content" ? { data: { content: "Texto" }, error: null } : null);
    const previa = async (id: string) => {
      let p: Awaited<ReturnType<typeof result.current.previa>> = null;
      await act(async () => {
        p = await result.current.previa(id);
      });
      return p;
    };
    expect(await previa("n1")).toStrictEqual({ title: "Com autor", kind: "nota", trecho: "Texto", citadoEm: 0, detalhe: "Taleb" });
    expect(await previa("c1")).toStrictEqual({ title: "Vídeo", kind: "conteudo", trecho: "Texto", citadoEm: 0, detalhe: "Naval" });
    expect(await previa("c2")).toStrictEqual({ title: "Sem autor", kind: "conteudo", trecho: "Texto", citadoEm: 0 });
    expect(await previa("l1")).toStrictEqual({ title: "Livro sem autor", kind: "livro", trecho: "Texto", citadoEm: 0, detalhe: null });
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
