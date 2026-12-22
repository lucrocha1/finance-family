import { act, cleanup, renderHook } from "@testing-library/react";
import { vi } from "vitest";

type Linha = Record<string, unknown>;
type Chamada = { table: string; op: string; payload: unknown; columns: unknown; filters: Record<string, unknown>; single: boolean };
const db = vi.hoisted(() => ({
  calls: [] as Chamada[],
  notas: {} as Record<string, Linha>,
  relogio: 1,
  // Enquanto houver trava, os updates esperam: a gravação fica "a caminho".
  trava: null as Promise<void> | null,
  responder: null as null | ((c: Chamada) => unknown),
  // O que um gatilho do banco muda na linha gravada.
  gatilho: null as null | ((nova: Linha) => Linha),
  rpc: vi.fn(),
  remove: vi.fn(),
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  // Um banco em memória: o update confere o updated_at como o filtro do PostgREST e o gatilho dá um novo.
  const padrao = (c: Chamada) => {
    const id = c.filters["eq:id"] as string;
    const n = db.notas[id] ?? null;
    if ("eq:source_note_id" in c.filters) {
      const frases = Object.values(db.notas).filter(
        (l) => l.source_note_id === c.filters["eq:source_note_id"] && (!("is:author" in c.filters) || l.author === null),
      );
      if (c.op === "update") for (const f of frases) db.notas[f.id as string] = { ...f, ...(c.payload as Linha) };
      return { data: c.op === "select" ? frases.map((f) => ({ ...f })) : null, error: null };
    }
    if (c.op === "select") return { data: c.single ? (n ? { ...n } : null) : n ? [{ ...n }] : [], error: null };
    if (c.op === "update") {
      if (!n || ("eq:updated_at" in c.filters && c.filters["eq:updated_at"] !== n.updated_at)) return { data: [], error: null };
      const nova = { ...n, ...(c.payload as Linha), updated_at: `t${++db.relogio}` };
      db.notas[id] = db.gatilho?.(nova) ?? nova;
      return { data: [{ ...db.notas[id] }], error: null };
    }
    if (c.op === "delete") {
      delete db.notas[id];
      return { data: null, error: null };
    }
    return { data: null, error: null };
  };
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy({}, {
      get: (_t, prop: string) => {
        if (prop === "then") {
          return (resolve: (v: unknown) => void, reject: (e: unknown) => void) => {
            const c = chamada ?? { table, op: "select", payload: null, columns: null, filters: {}, single: false };
            const espera = c.op === "update" ? db.trava : null;
            return Promise.resolve(espera)
              .then(() => db.responder?.(c) ?? padrao(c))
              .then(resolve, reject);
          };
        }
        return (...args: unknown[]) => {
          if (["select", "insert", "update", "delete", "upsert"].includes(prop)) {
            if (!chamada) {
              chamada = { table, op: prop, payload: args[0], columns: prop === "select" ? args[0] : null, filters: {}, single: false };
              db.calls.push(chamada);
            } else if (prop === "select") chamada.columns = args[0];
          }
          if (chamada && (prop === "single" || prop === "maybeSingle")) chamada.single = true;
          if (chamada && ["eq", "is"].includes(prop)) chamada.filters[`${prop}:${args[0]}`] = args[1];
          return builder;
        };
      },
    });
    return builder;
  };
  return {
    supabase: {
      from: (table: string) => make(table),
      rpc: (...a: unknown[]) => db.rpc(...a),
      storage: { from: (bucket: string) => ({ remove: (caminhos: string[]) => db.remove(bucket, caminhos) }) },
    },
  };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));

import { usePagina } from "@/modules/conhecimento/hooks/usePagina";
import { guardarRascunho, lerRascunho } from "@/modules/conhecimento/lib/rascunho";

const ERRO = "Não deu para salvar. Tente de novo.";
const PAGINA = {
  id: "p1", kind: "nota", title: "Discurso", subject_id: null, tags: [], cover: null, source: null, status: null, url: null,
  author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  completed_at: null, created_at: "2026-12-01T00:00:00Z", updated_at: "t1", content: "Texto do banco",
};

const updates = () => db.calls.filter((c) => c.table === "notes" && c.op === "update");
const leituras = () => db.calls.filter((c) => c.table === "notes" && c.op === "select").length;
const passar = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const abrir = async (id: string | undefined = "p1") => {
  const r = renderHook(({ id }: { id: string | undefined }) => usePagina(id), { initialProps: { id } });
  await passar(0);
  return r;
};
const esconder = async () => {
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  try {
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(0);
    });
  } finally {
    delete (document as unknown as Record<string, unknown>).visibilityState;
  }
};
const segurarGravacao = () => {
  let solta!: () => void;
  db.trava = new Promise<void>((r) => (solta = r));
  return async () => {
    await act(async () => {
      solta();
      await vi.advanceTimersByTimeAsync(0);
    });
  };
};
// Outro aparelho (ou o Claude) grava a página enquanto ela está aberta aqui.
const mudarEmOutroLugar = (extra: Linha) => {
  db.notas.p1 = { ...db.notas.p1, ...extra, updated_at: "t7" };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
  localStorage.clear();
  db.calls = [];
  db.notas = { p1: { ...PAGINA } };
  db.relogio = 1;
  db.trava = null;
  db.responder = null;
  db.gatilho = null;
  db.remove.mockReset();
  db.remove.mockResolvedValue({ data: [], error: null });
  db.rpc.mockReset();
  db.rpc.mockImplementation(async (_nome: string, args: { p_note_id: string; p_title: string }) => {
    const n = db.notas[args.p_note_id];
    if (!n) return { data: null, error: { code: "P0002", message: "Página não encontrada." } };
    db.notas[args.p_note_id] = { ...n, title: args.p_title, updated_at: `t${++db.relogio}` };
    return { data: { ...db.notas[args.p_note_id] }, error: null };
  });
  toastError.mockReset();
});
afterEach(async () => {
  cleanup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000);
  });
  vi.useRealTimers();
});

describe("usePagina: salvar", () => {
  it("grava 1 s depois de parar de digitar, com a base", async () => {
    const { result } = await abrir();
    expect(result.current.loading).toBe(false);
    expect(result.current.pagina?.content).toBe("Texto do banco");
    expect(db.calls[0].columns).toContain("content");
    expect(result.current.estado).toBe("salvo");

    act(() => result.current.mudarTexto("A"));
    expect(result.current.estado).toBe("pendente");
    expect(result.current.pagina?.content).toBe("A");
    await passar(500);
    act(() => result.current.mudarTexto("AB"));
    await passar(999);
    expect(updates()).toHaveLength(0);
    await passar(1);

    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { content: "AB" }, columns: "updated_at", filters: { "eq:id": "p1", "eq:updated_at": "t1" } });
    expect(db.notas.p1).toMatchObject({ content: "AB", updated_at: "t2" });
    expect(result.current.estado).toBe("salvo");
    expect(result.current.pagina?.updated_at).toBe("t2");
    expect(lerRascunho("p1")).toBeNull();
    expect(result.current.versaoDoTexto).toBe(0);
  });

  it("não grava ao abrir e sair sem mudar", async () => {
    const { unmount } = await abrir();
    await esconder();
    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });
    unmount();
    await passar(3000);
    expect(updates()).toHaveLength(0);
    expect(localStorage.getItem("flow.conhecimento.rascunho.p1")).toBeNull();
  });

  it("mudança durante a gravação usa a base nova", async () => {
    const { result } = await abrir();
    const soltar = segurarGravacao();
    act(() => result.current.mudarTexto("A"));
    await passar(1000);
    expect(updates()).toHaveLength(1);
    expect(result.current.estado).toBe("salvando");

    db.trava = null;
    act(() => result.current.mudarTexto("AB"));
    expect(result.current.estado).toBe("salvando");
    await soltar();

    expect(db.notas.p1).toMatchObject({ content: "A", updated_at: "t2" });
    // O que ainda não chegou ao banco já está no aparelho, com a base nova.
    expect(lerRascunho("p1")).toEqual({ content: "AB", base: "t2" });
    expect(result.current.estado).toBe("pendente");

    await passar(1000);
    expect(updates()).toHaveLength(2);
    expect(updates()[1]).toMatchObject({ payload: { content: "AB" }, filters: { "eq:updated_at": "t2" } });
    expect(result.current.conflito).toBeNull();
    expect(db.notas.p1).toMatchObject({ content: "AB", updated_at: "t3" });
    expect(result.current.estado).toBe("salvo");
    expect(lerRascunho("p1")).toBeNull();
  });

  it("uma gravação por vez: pedir de novo durante a gravação espera a primeira", async () => {
    const { result } = await abrir();
    const soltar = segurarGravacao();
    act(() => result.current.mudarTexto("A"));
    await passar(1000);
    db.trava = null;
    act(() => result.current.mudarTexto("AB"));
    let terminou = false;
    act(() => {
      void result.current.salvarAgora().then(() => (terminou = true));
    });
    await esconder();
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(terminou).toBe(false);

    await soltar();
    expect(terminou).toBe(true);
    expect(updates()).toHaveLength(2);
    expect(updates()[1]).toMatchObject({ payload: { content: "AB" }, filters: { "eq:updated_at": "t2" } });
    expect(db.notas.p1).toMatchObject({ content: "AB", updated_at: "t3" });
    expect(result.current.conflito).toBeNull();
    expect(result.current.estado).toBe("salvo");
  });

  it("esconder o app grava na hora", async () => {
    const { result } = await abrir();
    const soltar = segurarGravacao();
    act(() => result.current.mudarTexto("A"));
    act(() => result.current.mudarTexto("AB"));
    // O rascunho vai no máximo a cada 300 ms: o segundo toque ainda não foi.
    expect(lerRascunho("p1")).toEqual({ content: "A", base: "t1" });

    await esconder();
    expect(lerRascunho("p1")).toEqual({ content: "AB", base: "t1" });
    expect(updates()).toHaveLength(1);
    expect(updates()[0].payload).toEqual({ content: "AB" });

    await soltar();
    expect(lerRascunho("p1")).toBeNull();
    expect(result.current.estado).toBe("salvo");
  });

  it("sair da tela grava na hora", async () => {
    const { result, unmount } = await abrir();
    act(() => result.current.mudarTexto("Último parágrafo"));
    unmount();
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(db.notas.p1.content).toBe("Último parágrafo");
    expect(lerRascunho("p1")).toBeNull();
  });

  it("rascunho no máximo a cada 300 ms", async () => {
    const { result } = await abrir();
    act(() => result.current.mudarTexto("A"));
    expect(lerRascunho("p1")?.content).toBe("A");
    await passar(100);
    act(() => result.current.mudarTexto("AB"));
    act(() => result.current.mudarTexto("ABC"));
    expect(lerRascunho("p1")?.content).toBe("A");
    await passar(200);
    expect(lerRascunho("p1")).toEqual({ content: "ABC", base: "t1" });
  });

  it("erro ao gravar mantém o texto e o rascunho", async () => {
    const { result } = await abrir();
    db.responder = (c) => (c.op === "update" ? { data: null, error: { code: "500", message: "rede" } } : null);
    act(() => result.current.mudarTexto("Não perca isto"));
    await passar(1000);
    expect(result.current.estado).toBe("erro");
    expect(toastError).toHaveBeenCalledWith(ERRO);
    expect(result.current.pagina?.content).toBe("Não perca isto");
    expect(lerRascunho("p1")).toEqual({ content: "Não perca isto", base: "t1" });
    expect(db.notas.p1.content).toBe("Texto do banco");

    db.responder = null;
    await act(async () => {
      await result.current.salvarAgora();
    });
    expect(result.current.estado).toBe("salvo");
    expect(db.notas.p1.content).toBe("Não perca isto");
    expect(lerRascunho("p1")).toBeNull();
  });
});

describe("usePagina: conflito e rascunho", () => {
  const abrirComConflito = async () => {
    const r = await abrir();
    mudarEmOutroLugar({ content: "Do outro aparelho" });
    act(() => r.result.current.mudarTexto("Minha versão"));
    await passar(1000);
    return r;
  };

  it("banco mudou: conflito em vez de sobrescrever", async () => {
    const { result } = await abrirComConflito();
    expect(updates()).toHaveLength(1);
    expect(leituras()).toBe(2);
    expect(db.notas.p1.content).toBe("Do outro aparelho");
    expect(result.current.conflito?.nova.content).toBe("Do outro aparelho");
    expect(result.current.conflito?.minha).toBe("Minha versão");
    expect(result.current.pagina?.content).toBe("Minha versão");
    // Fechar o app agora: o rascunho continua preso à base antiga, então reabrir avisa de novo.
    expect(lerRascunho("p1")).toEqual({ content: "Minha versão", base: "t1" });
    await passar(5000);
    expect(updates()).toHaveLength(1);
  });

  it("Manter a minha grava sobre a nova", async () => {
    const { result } = await abrirComConflito();
    const versao = result.current.versaoDoTexto;
    await act(async () => {
      await result.current.resolverConflito("minha");
    });
    expect(updates()).toHaveLength(2);
    expect(updates()[1]).toMatchObject({ payload: { content: "Minha versão" }, filters: { "eq:updated_at": "t7" } });
    expect(db.notas.p1.content).toBe("Minha versão");
    expect(result.current.conflito).toBeNull();
    expect(result.current.estado).toBe("salvo");
    expect(result.current.versaoDoTexto).toBe(versao);
    expect(lerRascunho("p1")).toBeNull();
  });

  it("Ver a nova troca o texto", async () => {
    const { result } = await abrirComConflito();
    const versao = result.current.versaoDoTexto;
    await act(async () => {
      await result.current.resolverConflito("nova");
    });
    expect(result.current.conflito).toBeNull();
    expect(result.current.pagina?.content).toBe("Do outro aparelho");
    expect(result.current.versaoDoTexto).toBe(versao + 1);
    expect(result.current.estado).toBe("salvo");
    expect(lerRascunho("p1")).toBeNull();
    await passar(3000);
    expect(updates()).toHaveLength(1);
    expect(db.notas.p1.content).toBe("Do outro aparelho");
  });

  it("banco mudou só nos campos: grava sem conflito", async () => {
    const { result } = await abrir();
    mudarEmOutroLugar({ tags: ["retorica"] });
    act(() => result.current.mudarTexto("Minha versão"));
    await passar(1000);
    expect(result.current.conflito).toBeNull();
    expect(updates()).toHaveLength(2);
    expect(updates()[1].filters["eq:updated_at"]).toBe("t7");
    expect(db.notas.p1).toMatchObject({ content: "Minha versão", tags: ["retorica"] });
    expect(result.current.pagina?.tags).toEqual(["retorica"]);
    expect(result.current.estado).toBe("salvo");
  });

  it("campo mudado na fila não volta atrás quando a gravação relê a página", async () => {
    const { result } = await abrir();
    mudarEmOutroLugar({ tags: ["de-fora"] });
    const soltar = segurarGravacao();
    act(() => result.current.mudarTexto("Minha versão"));
    await passar(1000);
    db.trava = null;
    let campo!: Promise<boolean>;
    act(() => {
      campo = result.current.atualizar({ subject_id: "s1" });
    });
    expect(result.current.pagina?.subject_id).toBe("s1");
    await soltar();
    // A releitura trouxe as tags de fora sem desfazer o assunto que ainda estava na fila.
    expect(result.current.pagina).toMatchObject({ subject_id: "s1", tags: ["de-fora"], content: "Minha versão" });
    await act(async () => {
      expect(await campo).toBe(true);
    });
    expect(result.current.pagina).toMatchObject({ subject_id: "s1", tags: ["de-fora"] });
    expect(db.notas.p1).toMatchObject({ subject_id: "s1", tags: ["de-fora"], content: "Minha versão" });
    expect(result.current.conflito).toBeNull();
  });

  it("rascunho volta quando o banco não mudou", async () => {
    guardarRascunho("p1", { content: "Do rascunho", base: "t1" });
    const { result } = await abrir();
    expect(result.current.versaoDoTexto).toBe(1);
    expect(result.current.pagina?.content).toBe("Do rascunho");
    expect(result.current.conflito).toBeNull();
    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { content: "Do rascunho" }, filters: { "eq:updated_at": "t1" } });
    expect(db.notas.p1.content).toBe("Do rascunho");
    expect(lerRascunho("p1")).toBeNull();
    expect(result.current.estado).toBe("salvo");
  });

  it("rascunho com banco mudado vira conflito", async () => {
    guardarRascunho("p1", { content: "Do rascunho", base: "t0" });
    const { result } = await abrir();
    expect(result.current.conflito).toEqual({ nova: expect.objectContaining({ content: "Texto do banco", updated_at: "t1" }), minha: "Do rascunho" });
    expect(updates()).toHaveLength(0);
    expect(lerRascunho("p1")).toEqual({ content: "Do rascunho", base: "t0" });

    await act(async () => {
      await result.current.resolverConflito("minha");
    });
    expect(updates()[0]).toMatchObject({ payload: { content: "Do rascunho" }, filters: { "eq:updated_at": "t1" } });
    expect(lerRascunho("p1")).toBeNull();
  });

  describe("conflito aberto: título e campos não deixam a base andar", () => {
    const textos = () => updates().filter((c) => "content" in (c.payload as object));
    const abrirComRascunhoEmConflito = async () => {
      guardarRascunho("p1", { content: "Minha", base: "t0" });
      const r = await abrir();
      expect(r.result.current.conflito?.minha).toBe("Minha");
      return r;
    };
    const reabrirAindaAvisa = async (unmount: () => void) => {
      await esconder();
      expect(lerRascunho("p1")).toEqual({ content: "Minha", base: "t0" });
      unmount();
      await passar(3000);
      const { result } = await abrir();
      expect(result.current.conflito).toEqual({ nova: expect.objectContaining({ content: "Texto do banco" }), minha: "Minha" });
      await passar(3000);
      expect(textos()).toHaveLength(0);
      expect(db.notas.p1.content).toBe("Texto do banco");
    };

    it("gravar um campo e reabrir continua avisando", async () => {
      const { result, unmount } = await abrirComRascunhoEmConflito();
      await act(async () => {
        expect(await result.current.atualizar({ tags: ["x"] })).toBe(true);
      });
      expect(db.notas.p1.updated_at).toBe("t2");
      await reabrirAindaAvisa(unmount);
    });

    it("renomear e reabrir continua avisando", async () => {
      const { result, unmount } = await abrirComRascunhoEmConflito();
      await act(async () => {
        expect(await result.current.renomear("Discurso persuasivo")).toBeNull();
      });
      expect(db.notas.p1.updated_at).toBe("t2");
      await reabrirAindaAvisa(unmount);
    });

    it("gravar um campo e recarregar continua avisando", async () => {
      const { result } = await abrirComRascunhoEmConflito();
      await act(async () => {
        await result.current.atualizar({ tags: ["x"] });
      });
      await act(async () => {
        await result.current.recarregar();
      });
      await passar(3000);
      expect(result.current.conflito).toEqual({ nova: expect.objectContaining({ content: "Texto do banco", tags: ["x"] }), minha: "Minha" });
      expect(textos()).toHaveLength(0);
      expect(db.notas.p1.content).toBe("Texto do banco");
    });

    // O texto mudou de novo em outro lugar com o aviso aberto: o campo gravado agora volta com esse texto
    // novo, que a pessoa ainda não viu. A versão do aviso não anda, senão a escolha sobrescreveria o texto
    // novo sem perguntar.
    const terceiroComAvisoAberto = async () => {
      const r = await abrirComRascunhoEmConflito();
      mudarEmOutroLugar({ content: "Terceiro" });
      await act(async () => {
        expect(await r.result.current.atualizar({ tags: ["x"] })).toBe(true);
      });
      expect(db.notas.p1).toMatchObject({ content: "Terceiro", tags: ["x"] });
      return r;
    };

    it("Manter a minha depois de outro texto de fora avisa de novo, sem sobrescrever", async () => {
      const { result } = await terceiroComAvisoAberto();
      await act(async () => {
        await result.current.resolverConflito("minha");
      });
      expect(result.current.conflito).toEqual({ nova: expect.objectContaining({ content: "Terceiro" }), minha: "Minha" });
      expect(db.notas.p1.content).toBe("Terceiro");
    });

    it("Ver a nova (já velha) e digitar avisa de novo, sem gravar", async () => {
      const { result } = await terceiroComAvisoAberto();
      await act(async () => {
        await result.current.resolverConflito("nova");
      });
      act(() => result.current.mudarTexto("Digitado depois"));
      await passar(1000);
      expect(result.current.conflito).toEqual({
        nova: expect.objectContaining({ content: "Terceiro" }),
        minha: "Digitado depois",
      });
      expect(db.notas.p1.content).toBe("Terceiro");
    });

    it("o campo gravado com o aviso aberto continua depois da escolha", async () => {
      const { result } = await abrirComRascunhoEmConflito();
      await act(async () => {
        await result.current.atualizar({ tags: ["x"] });
      });
      await act(async () => {
        await result.current.resolverConflito("nova");
      });
      expect(result.current.pagina).toMatchObject({ content: "Texto do banco", tags: ["x"], updated_at: "t2" });
      act(() => result.current.mudarTexto("Depois"));
      await passar(1000);
      expect(textos()).toHaveLength(1);
      expect(textos()[0].filters["eq:updated_at"]).toBe("t2");
      expect(db.notas.p1).toMatchObject({ content: "Depois", tags: ["x"] });
    });
  });

  it("rascunho igual ao banco some sem gravar", async () => {
    guardarRascunho("p1", { content: "Texto do banco", base: "t0" });
    const { result } = await abrir();
    expect(result.current.conflito).toBeNull();
    expect(result.current.versaoDoTexto).toBe(0);
    expect(lerRascunho("p1")).toBeNull();
    await passar(3000);
    expect(updates()).toHaveLength(0);
  });

  it("trocar de página grava a anterior com a base dela", async () => {
    db.notas.p2 = { ...PAGINA, id: "p2", title: "Outra", content: "Texto da outra", updated_at: "t5" };
    const { result, rerender } = await abrir();
    act(() => result.current.mudarTexto("Fim da primeira"));
    rerender({ id: "p2" });
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { content: "Fim da primeira" }, filters: { "eq:id": "p1", "eq:updated_at": "t1" } });
    expect(result.current.pagina).toMatchObject({ id: "p2", content: "Texto da outra" });
    expect(result.current.estado).toBe("salvo");

    act(() => result.current.mudarTexto("Na segunda"));
    await passar(1000);
    expect(updates()[1]).toMatchObject({ payload: { content: "Na segunda" }, filters: { "eq:id": "p2", "eq:updated_at": "t5" } });
  });

  it("voltar à página durante uma gravação antiga não apaga o rascunho novo", async () => {
    db.notas.p2 = { ...PAGINA, id: "p2", title: "Outra", content: "Texto da outra", updated_at: "t5" };
    const { result, rerender } = await abrir();
    const soltar = segurarGravacao();
    act(() => result.current.mudarTexto("A"));
    await passar(1000);
    db.trava = null;
    rerender({ id: "p2" });
    await passar(0);
    rerender({ id: "p1" });
    await passar(0);
    // A volta achou o rascunho "A" com a base do banco e já gravou.
    expect(result.current.pagina?.content).toBe("A");
    expect(db.notas.p1).toMatchObject({ content: "A", updated_at: "t2" });

    act(() => result.current.mudarTexto("AB"));
    await passar(300);
    expect(lerRascunho("p1")).toEqual({ content: "AB", base: "t2" });
    // A gravação da primeira visita termina agora: o banco já tem o "A" dela, então não há conflito,
    // e o rascunho da visita nova continua.
    await soltar();
    expect(lerRascunho("p1")).toEqual({ content: "AB", base: "t2" });
    expect(result.current.conflito).toBeNull();
    await passar(1000);
    expect(db.notas.p1).toMatchObject({ content: "AB", updated_at: "t3" });
    expect(lerRascunho("p1")).toBeNull();
  });
});

describe("usePagina: título, campos, tipo e excluir", () => {
  it("renomear com nome repetido devolve a mensagem", async () => {
    const { result } = await abrir();
    db.rpc.mockResolvedValueOnce({ data: null, error: { code: "23505", message: "duplicate key" } });
    let msg: string | null = null;
    await act(async () => {
      msg = await result.current.renomear("Retórica");
    });
    expect(msg).toBe("Já existe uma página com esse nome.");
    expect(db.rpc).toHaveBeenCalledWith("rename_note", { p_note_id: "p1", p_title: "Retórica" });
    expect(result.current.pagina?.title).toBe("Discurso");

    db.rpc.mockResolvedValueOnce({ data: null, error: { code: "P0002", message: "Página não encontrada." } });
    await act(async () => {
      msg = await result.current.renomear("Outro");
    });
    expect(msg).toBe("Esta página não existe mais.");
  });

  it("renomear e gravar campos atualizam a base", async () => {
    const { result } = await abrir();
    let msg: string | null = "x";
    await act(async () => {
      msg = await result.current.renomear("Discurso persuasivo");
    });
    expect(msg).toBeNull();
    expect(result.current.pagina?.title).toBe("Discurso persuasivo");

    let ok = false;
    await act(async () => {
      ok = await result.current.atualizar({ tags: ["retorica"] });
    });
    expect(ok).toBe(true);
    expect(updates()[0].payload).toEqual({ tags: ["retorica"] });
    expect(result.current.pagina?.tags).toEqual(["retorica"]);
    expect(db.notas.p1.updated_at).toBe("t3");

    act(() => result.current.mudarTexto("Depois"));
    await passar(1000);
    expect(updates()[1]).toMatchObject({ payload: { content: "Depois" }, filters: { "eq:updated_at": "t3" } });
    expect(result.current.conflito).toBeNull();
  });

  it("virar nota limpa status e fonte", async () => {
    db.notas.p1 = { ...PAGINA, kind: "conteudo", status: "concluido", source: "curso" };
    const { result } = await abrir();
    let ok = false;
    await act(async () => {
      ok = await result.current.mudarTipo("nota");
    });
    expect(ok).toBe(true);
    expect(updates()[0].payload).toEqual({ kind: "nota", status: null, source: null });
    expect(result.current.pagina).toMatchObject({ kind: "nota", status: null, source: null });

    await act(async () => {
      ok = await result.current.mudarTipo("conteudo");
    });
    expect(updates()[1].payload).toEqual({ kind: "conteudo", status: "quero" });
    expect(result.current.pagina).toMatchObject({ kind: "conteudo", status: "quero" });
  });

  it("campo com erro volta ao anterior", async () => {
    const { result } = await abrir();
    db.responder = (c) => (c.op === "update" ? { data: null, error: { code: "500", message: "rede" } } : null);
    let ok = true;
    await act(async () => {
      ok = await result.current.atualizar({ tags: ["x"] });
    });
    expect(ok).toBe(false);
    expect(result.current.pagina?.tags).toEqual([]);
    expect(toastError).toHaveBeenCalledWith(ERRO);
  });

  it("gravar um campo com o texto salvo não apaga o rascunho que outra aba deixou", async () => {
    const { result } = await abrir();
    // A outra aba tem a mesma página com o texto que não gravou: ele só existe no aparelho.
    guardarRascunho("p1", { content: "Da outra aba", base: "t0" });
    let ok = false;
    await act(async () => {
      ok = await result.current.atualizar({ tags: ["x"] });
    });
    expect(ok).toBe(true);
    expect(lerRascunho("p1")).toEqual({ content: "Da outra aba", base: "t0" });
  });

  it("excluir apaga a capa do armazenamento, e uma falha nele não desfaz", async () => {
    db.notas.p1 = { ...PAGINA, cover: "flow-arquivo:u1/capa.png" };
    db.remove.mockResolvedValue({ data: null, error: { message: "storage fora" } });
    const { result } = await abrir();
    act(() => result.current.mudarTexto("Rascunho que vai junto"));
    let ok = false;
    await act(async () => {
      ok = await result.current.excluir();
    });
    expect(ok).toBe(true);
    expect(db.calls.some((c) => c.op === "delete" && c.filters["eq:id"] === "p1")).toBe(true);
    expect(db.notas.p1).toBeUndefined();
    expect(db.remove).toHaveBeenCalledWith("conhecimento", ["u1/capa.png"]);
    expect(lerRascunho("p1")).toBeNull();
    await passar(3000);
    expect(updates()).toHaveLength(0);
  });

  it("excluir com capa de fora não mexe no armazenamento", async () => {
    db.notas.p1 = { ...PAGINA, cover: "https://i.ytimg.com/vi/x/hqdefault.jpg" };
    const { result } = await abrir();
    await act(async () => {
      await result.current.excluir();
    });
    expect(db.remove).not.toHaveBeenCalled();
  });

  it("erro ao abrir avisa, sem dizer que a página não existe", async () => {
    db.responder = (c) => (c.op === "select" ? { data: null, error: { code: "500", message: "rede" } } : null);
    const { result } = await abrir();
    expect(result.current.erroAoCarregar).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.naoExiste).toBe(false);
    expect(result.current.pagina).toBeNull();
  });

  it("recarregar depois do erro abre a página e devolve o rascunho", async () => {
    guardarRascunho("p1", { content: "Do rascunho", base: "t1" });
    db.responder = (c) => (c.op === "select" ? { data: null, error: { code: "500", message: "rede" } } : null);
    const { result } = await abrir();
    expect(result.current.erroAoCarregar).toBe(true);
    expect(lerRascunho("p1")).toEqual({ content: "Do rascunho", base: "t1" });

    db.responder = null;
    await act(async () => {
      await result.current.recarregar();
    });
    expect(result.current.erroAoCarregar).toBe(false);
    expect(result.current.loading).toBe(false);
    expect(result.current.pagina?.content).toBe("Do rascunho");
    expect(result.current.versaoDoTexto).toBe(1);
    await passar(0);
    expect(updates()[0]).toMatchObject({ payload: { content: "Do rascunho" }, filters: { "eq:updated_at": "t1" } });
    expect(lerRascunho("p1")).toBeNull();
    expect(result.current.estado).toBe("salvo");
  });

  it("recarregar com a página aberta não perde o que foi digitado", async () => {
    const { result } = await abrir();
    act(() => result.current.mudarTexto("Ainda não gravado"));
    await act(async () => {
      await result.current.recarregar();
    });
    await passar(0);
    expect(result.current.pagina?.content).toBe("Ainda não gravado");
    expect(result.current.versaoDoTexto).toBe(0);
    expect(db.notas.p1.content).toBe("Ainda não gravado");

    // Com o banco mudado em outro lugar, a releitura avisa em vez de trocar o texto.
    mudarEmOutroLugar({ content: "Do outro aparelho" });
    act(() => result.current.mudarTexto("Mais um pouco"));
    await act(async () => {
      await result.current.recarregar();
    });
    expect(result.current.conflito).toEqual({ nova: expect.objectContaining({ content: "Do outro aparelho" }), minha: "Mais um pouco" });
    expect(result.current.pagina?.content).toBe("Mais um pouco");
    expect(db.notas.p1.content).toBe("Do outro aparelho");
  });

  it("página que não existe", async () => {
    db.notas = {};
    const { result } = await abrir("sumiu");
    expect(result.current.naoExiste).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.pagina).toBeNull();
  });
});

describe("usePagina: a frase", () => {
  const FRASE = { ...PAGINA, kind: "frase", title: "A frase do banco", quote: "A frase do banco", content: "" };
  const frases = () => updates().filter((c) => "quote" in (c.payload as object));
  const abrirFrase = async () => {
    db.notas.p1 = { ...FRASE };
    return abrir();
  };
  const semRede = () => {
    db.responder = (c) => (c.op === "update" ? { data: null, error: { code: "500", message: "rede" } } : null);
  };

  it("muda na tela na hora e grava 1 s depois da última tecla", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarFrase("Nova"));
    expect(result.current.pagina?.quote).toBe("Nova");
    expect(result.current.estado).toBe("pendente");
    await passar(500);
    // O espaço do fim é de quem ainda está digitando: não vai para o banco nem some do campo.
    act(() => result.current.mudarFrase("Nova frase "));
    await passar(999);
    expect(updates()).toHaveLength(0);
    await passar(1);

    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { quote: "Nova frase" } });
    expect(updates()[0].filters).toEqual({ "eq:id": "p1" });
    expect(db.notas.p1.quote).toBe("Nova frase");
    expect(result.current.pagina?.quote).toBe("Nova frase ");
    expect(result.current.estado).toBe("salvo");

    act(() => result.current.sairDaFrase());
    expect(result.current.pagina?.quote).toBe("Nova frase");
    await passar(3000);
    expect(updates()).toHaveLength(1);
  });

  it("sair do campo grava na hora, sem as aspas das pontas", async () => {
    const { result } = await abrirFrase();
    const soltar = segurarGravacao();
    act(() => result.current.mudarFrase(' "Nova frase" '));
    act(() => result.current.sairDaFrase());
    expect(result.current.pagina?.quote).toBe("Nova frase");
    await passar(0);
    expect(updates().map((c) => c.payload)).toEqual([{ quote: "Nova frase" }]);
    expect(result.current.estado).toBe("salvando");
    await soltar();
    expect(result.current.estado).toBe("salvo");
    expect(result.current.pagina?.quote).toBe("Nova frase");
    await passar(3000);
    expect(updates()).toHaveLength(1);
  });

  it("trocar de página antes de 1 s grava na página antiga", async () => {
    const { result, rerender } = await abrirFrase();
    db.notas.p2 = { ...FRASE, id: "p2", title: "Outra", quote: "A outra frase", updated_at: "t5" };
    act(() => result.current.mudarFrase("nova"));
    rerender({ id: "p2" });
    await passar(3000);
    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { quote: "nova" }, filters: { "eq:id": "p1" } });
    expect(db.notas.p1.quote).toBe("nova");
    expect(db.notas.p2.quote).toBe("A outra frase");
    expect(result.current.pagina).toMatchObject({ id: "p2", quote: "A outra frase" });
    expect(result.current.estado).toBe("salvo");
  });

  it.each([
    ["desmontar", async (unmount: () => void) => unmount()],
    ["pagehide", () => act(async () => void window.dispatchEvent(new Event("pagehide")))],
    ["esconder o app", async () => esconder()],
  ])("%s grava na hora, uma vez", async (_nome, sair) => {
    const { result, unmount } = await abrirFrase();
    act(() => result.current.mudarFrase("nova"));
    await sair(unmount);
    await passar(0);
    expect(updates()).toHaveLength(1);
    expect(updates()[0]).toMatchObject({ payload: { quote: "nova" }, filters: { "eq:id": "p1" } });
    await passar(3000);
    expect(updates()).toHaveLength(1);
  });

  it("vazia não grava, e sair do campo traz a gravada de volta", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarFrase("Nova"));
    act(() => result.current.mudarFrase('  "" '));
    expect(result.current.estado).toBe("salvo");
    await passar(3000);
    await esconder();
    expect(updates()).toHaveLength(0);
    expect(result.current.pagina?.quote).toBe('  "" ');
    act(() => result.current.sairDaFrase());
    expect(result.current.pagina?.quote).toBe("A frase do banco");
    await passar(3000);
    expect(updates()).toHaveLength(0);
  });

  it("igual à gravada não grava", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.sairDaFrase());
    act(() => result.current.mudarFrase("A frase do banco!"));
    act(() => result.current.mudarFrase("“A frase do banco” "));
    await passar(3000);
    act(() => result.current.sairDaFrase());
    await passar(3000);
    expect(updates()).toHaveLength(0);
    expect(result.current.pagina?.quote).toBe("A frase do banco");
    expect(result.current.estado).toBe("salvo");
  });

  it("erro avisa e mantém o que foi digitado; salvarAgora tenta de novo", async () => {
    const { result } = await abrirFrase();
    semRede();
    act(() => result.current.mudarFrase("Não perca isto "));
    await passar(1000);
    expect(toastError).toHaveBeenCalledTimes(1);
    expect(toastError).toHaveBeenCalledWith(ERRO);
    expect(result.current.estado).toBe("erro");
    expect(result.current.pagina?.quote).toBe("Não perca isto ");

    // Sair do campo tenta de novo, e a pessoa que pede para gravar é avisada outra vez.
    await act(async () => {
      result.current.sairDaFrase();
      await result.current.salvarAgora();
    });
    expect(toastError.mock.calls.length).toBeGreaterThan(1);
    expect(result.current.pagina?.quote).toBe("Não perca isto");
    expect(result.current.estado).toBe("erro");

    db.responder = null;
    await act(async () => {
      await result.current.salvarAgora();
    });
    expect(db.notas.p1.quote).toBe("Não perca isto");
    expect(result.current.estado).toBe("salvo");
  });

  it("a gravação que falha depois de sair do campo devolve a frase digitada", async () => {
    const { result } = await abrirFrase();
    semRede();
    const soltar = segurarGravacao();
    act(() => result.current.mudarFrase("Não perca isto"));
    await passar(1000);
    act(() => result.current.sairDaFrase());
    expect(result.current.pagina?.quote).toBe("Não perca isto");
    await soltar();
    expect(result.current.pagina?.quote).toBe("Não perca isto");
    expect(result.current.estado).toBe("erro");
  });

  it("página excluída em outro lugar: avisa e a frase fica na tela", async () => {
    const { result } = await abrirFrase();
    delete db.notas.p1;
    act(() => result.current.mudarFrase("Nova"));
    await passar(1000);
    expect(toastError).toHaveBeenCalledWith("Esta página não existe mais.");
    expect(result.current.pagina?.quote).toBe("Nova");
    expect(result.current.estado).toBe("erro");
  });

  it("o que foi digitado durante a gravação grava depois, mesmo voltando à frase antiga", async () => {
    const { result } = await abrirFrase();
    const soltar = segurarGravacao();
    act(() => result.current.mudarFrase("Nova"));
    await passar(1000);
    db.trava = null;
    act(() => result.current.mudarFrase("A frase do banco"));
    await passar(1000);
    expect(updates()).toHaveLength(1);
    await soltar();
    expect(updates().map((c) => c.payload)).toEqual([{ quote: "Nova" }, { quote: "A frase do banco" }]);
    expect(db.notas.p1.quote).toBe("A frase do banco");
    expect(result.current.pagina?.quote).toBe("A frase do banco");
    expect(result.current.estado).toBe("salvo");
  });

  it("gravar a frase não mexe no texto pendente nem cria conflito falso com ele", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarTexto("O que penso"));
    act(() => result.current.mudarFrase("Nova"));
    act(() => result.current.sairDaFrase());
    await passar(0);
    expect(updates().map((c) => c.payload)).toEqual([{ quote: "Nova" }]);
    expect(result.current.pagina?.content).toBe("O que penso");
    expect(result.current.estado).toBe("pendente");
    // Fechar o app agora: o rascunho já tem a base que a frase deixou no banco, e reabrir não avisa.
    expect(lerRascunho("p1")).toEqual({ content: "O que penso", base: "t2" });

    await passar(1000);
    expect(updates()[1]).toMatchObject({ payload: { content: "O que penso" }, filters: { "eq:updated_at": "t2" } });
    expect(result.current.conflito).toBeNull();
    expect(db.notas.p1).toMatchObject({ quote: "Nova", content: "O que penso" });
    expect(result.current.estado).toBe("salvo");
  });

  it("frase e texto pendentes ao esconder: a frase vai primeiro, porque o texto tem rascunho", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarTexto("O que penso"));
    act(() => result.current.mudarFrase("Nova"));
    await esconder();
    await passar(0);
    expect(updates().map((c) => c.payload)).toEqual([{ quote: "Nova" }, { content: "O que penso" }]);
    expect(db.notas.p1).toMatchObject({ quote: "Nova", content: "O que penso" });
    expect(result.current.conflito).toBeNull();
  });

  it("um erro da frase continua à vista depois que o texto grava", async () => {
    const { result } = await abrirFrase();
    db.responder = (c) => (c.op === "update" && "quote" in (c.payload as object) ? { data: null, error: { code: "500" } } : null);
    act(() => result.current.mudarFrase("Nova"));
    act(() => result.current.mudarTexto("O que penso"));
    await passar(1000);
    expect(db.notas.p1.content).toBe("O que penso");
    expect(result.current.estado).toBe("erro");
  });

  describe("reler a página não desfaz a frase digitada", () => {
    it("recarregar", async () => {
      const { result } = await abrirFrase();
      act(() => result.current.mudarFrase("Digitada"));
      mudarEmOutroLugar({ quote: "De fora", tags: ["x"] });
      await act(async () => {
        await result.current.recarregar();
      });
      expect(result.current.pagina).toMatchObject({ quote: "Digitada", tags: ["x"] });
      await passar(1000);
      // Vale a última gravação (chamada 22).
      expect(db.notas.p1.quote).toBe("Digitada");
      expect(result.current.estado).toBe("salvo");
    });

    it("a releitura da gravação do texto", async () => {
      const { result } = await abrirFrase();
      mudarEmOutroLugar({ quote: "De fora", tags: ["x"] });
      act(() => result.current.mudarTexto("O que penso"));
      await passar(500);
      act(() => result.current.mudarFrase("Digitada"));
      await passar(500);
      expect(db.notas.p1).toMatchObject({ content: "O que penso", quote: "De fora" });
      expect(result.current.pagina).toMatchObject({ quote: "Digitada", tags: ["x"] });
      await passar(500);
      expect(db.notas.p1.quote).toBe("Digitada");
    });

    it.each(["nova", "minha"] as const)("a escolha do conflito (%s)", async (escolha) => {
      const { result } = await abrirFrase();
      mudarEmOutroLugar({ content: "De fora", quote: "Frase de fora" });
      act(() => result.current.mudarTexto("O que penso"));
      await passar(1000);
      expect(result.current.conflito).not.toBeNull();
      act(() => result.current.mudarFrase("Digitada"));
      await act(async () => {
        await result.current.resolverConflito(escolha);
      });
      expect(result.current.pagina?.quote).toBe("Digitada");
      await passar(1000);
      expect(db.notas.p1).toMatchObject({ quote: "Digitada", content: escolha === "nova" ? "De fora" : "O que penso" });
      expect(result.current.conflito).toBeNull();
      expect(result.current.estado).toBe("salvo");
    });

    it("recarregar depois de um erro tenta gravar de novo", async () => {
      const { result } = await abrirFrase();
      semRede();
      act(() => result.current.mudarFrase("Digitada"));
      await passar(1000);
      db.responder = null;
      await act(async () => {
        await result.current.recarregar();
      });
      await passar(0);
      expect(db.notas.p1.quote).toBe("Digitada");
      expect(result.current.estado).toBe("salvo");
    });
  });

  it("frase já gravada: a releitura mostra a de fora, sem gravar por cima", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarFrase("Nova "));
    await passar(1000);
    mudarEmOutroLugar({ quote: "De fora" });
    await act(async () => {
      await result.current.recarregar();
    });
    await esconder();
    act(() => result.current.sairDaFrase());
    await passar(3000);
    expect(frases()).toHaveLength(1);
    expect(result.current.pagina?.quote).toBe("De fora");
    expect(db.notas.p1.quote).toBe("De fora");
  });

  it("frase gravada com o aviso de conflito aberto continua depois da escolha", async () => {
    guardarRascunho("p1", { content: "Minha", base: "t0" });
    const { result } = await abrirFrase();
    expect(result.current.conflito?.minha).toBe("Minha");
    // O texto mudou de novo lá fora: a versão do aviso não anda, mas a frase gravada aqui conta.
    mudarEmOutroLugar({ content: "Terceiro" });
    act(() => result.current.mudarFrase("Nova"));
    act(() => result.current.sairDaFrase());
    await passar(0);
    expect(db.notas.p1).toMatchObject({ quote: "Nova", content: "Terceiro" });
    await act(async () => {
      await result.current.resolverConflito("nova");
    });
    expect(result.current.pagina?.quote).toBe("Nova");
  });

  it("excluir descarta a frase pendente", async () => {
    const { result } = await abrirFrase();
    act(() => result.current.mudarFrase("Nova"));
    let ok = false;
    await act(async () => {
      ok = await result.current.excluir();
    });
    act(() => result.current.sairDaFrase());
    await esconder();
    await passar(3000);
    expect(ok).toBe(true);
    expect(updates()).toHaveLength(0);
    expect(db.calls[db.calls.length - 1].op).toBe("delete");
  });

  it.each([
    ["dá certo, nada é gravado depois", null, []],
    ["falha, a frase grava", { code: "500" }, [{ quote: "Nova" }]],
  ])("a espera da frase vence durante o delete: se ele %s", async (_nome, error, gravadas) => {
    const { result } = await abrirFrase();
    let responder!: () => void;
    const demora = new Promise<void>((ok) => (responder = ok));
    db.responder = (c) => (c.op === "delete" ? demora.then(() => ({ data: null, error })) : null);
    act(() => result.current.mudarFrase("Nova"));
    let ok!: Promise<boolean>;
    act(() => {
      ok = result.current.excluir();
    });
    await passar(1500);
    expect(updates()).toHaveLength(0);
    await act(async () => responder());
    await passar(3000);
    expect(await ok).toBe(error === null);
    expect(updates().map((c) => c.payload)).toEqual(gravadas);
  });
});

describe("usePagina: livros", () => {
  const LIVRO = { ...PAGINA, kind: "livro", title: "Sobre a brevidade da vida", author: "Sêneca", status: "quero", content: "" };
  const abrirLivro = async (extra: Linha = {}) => {
    db.notas.p1 = { ...LIVRO, ...extra };
    return abrir();
  };
  const atualizarNaTela = async (r: Awaited<ReturnType<typeof abrir>>["result"], campos: Parameters<typeof r.current.atualizar>[0]) => {
    let ok = false;
    await act(async () => {
      ok = await r.current.atualizar(campos);
    });
    return ok;
  };

  it("mudar o status traz as datas do banco; mudar uma data manda só ela", async () => {
    const { result } = await abrirLivro();
    db.gatilho = (n) => (n.status === "em_andamento" && !n.started_on ? { ...n, started_on: "2026-12-21" } : n);
    expect(await atualizarNaTela(result, { status: "em_andamento" })).toBe(true);
    expect(updates()[0]).toMatchObject({
      payload: { status: "em_andamento" },
      columns: "updated_at, content, completed_at, started_on, finished_on",
    });
    expect(result.current.pagina).toMatchObject({ status: "em_andamento", started_on: "2026-12-21", finished_on: null });

    db.gatilho = (n) => ({ ...n, finished_on: "2026-12-21", completed_at: "2026-12-21T12:00:00Z" });
    await atualizarNaTela(result, { status: "concluido" });
    expect(result.current.pagina).toMatchObject({ finished_on: "2026-12-21", completed_at: "2026-12-21T12:00:00Z" });

    db.gatilho = null;
    await atualizarNaTela(result, { started_on: "2026-12-02" });
    expect(updates()[2].payload).toEqual({ started_on: "2026-12-02" });
    expect(result.current.pagina).toMatchObject({ started_on: "2026-12-02", finished_on: "2026-12-21" });
  });

  it("a data mudada na fila não volta atrás com a resposta do status", async () => {
    const { result } = await abrirLivro();
    db.gatilho = (n) => (n.started_on ? n : { ...n, started_on: "2026-12-21" });
    const soltar = segurarGravacao();
    let status!: Promise<boolean>;
    act(() => {
      status = result.current.atualizar({ status: "em_andamento" });
    });
    await passar(0);
    db.trava = new Promise(() => undefined);
    act(() => void result.current.atualizar({ started_on: "2026-12-02" }));
    await soltar();
    expect(await status).toBe(true);
    // A resposta do status trouxe 21/12, e a data escolhida ainda está a caminho do banco.
    expect(db.notas.p1.started_on).toBe("2026-12-21");
    expect(result.current.pagina).toMatchObject({ status: "em_andamento", started_on: "2026-12-02" });
  });

  it("a data que falha logo atrás do status volta para a que o banco pôs", async () => {
    const { result } = await abrirLivro();
    db.gatilho = (n) => ({ ...n, started_on: "2026-12-21" });
    db.responder = (c) => (c.op === "update" && "started_on" in (c.payload as object) ? { data: null, error: { code: "500" } } : null);
    let gravou: boolean[] = [];
    await act(async () => {
      gravou = await Promise.all([
        result.current.atualizar({ status: "em_andamento" }),
        result.current.atualizar({ started_on: "2026-12-02" }),
      ]);
    });
    expect(gravou).toEqual([true, false]);
    expect(result.current.pagina).toMatchObject({ status: "em_andamento", started_on: "2026-12-21" });
  });

  it("duas notas seguidas que falham voltam para a do banco", async () => {
    const { result } = await abrirLivro({ rating: 1 });
    const falhas: (() => void)[] = [];
    db.responder = (c) =>
      c.op === "update" ? new Promise((ok) => falhas.push(() => ok({ data: null, error: { code: "500" } }))) : null;
    act(() => {
      void result.current.atualizar({ rating: 3 });
      void result.current.atualizar({ rating: 4 });
    });
    await passar(0);
    await act(async () => falhas[0]());
    await passar(0);
    // A primeira falhou, mas a segunda ainda está a caminho.
    expect(result.current.pagina?.rating).toBe(4);
    await act(async () => falhas[1]());
    await passar(0);
    expect(updates().map((c) => c.payload)).toEqual([{ rating: 3 }, { rating: 4 }]);
    expect(result.current.pagina?.rating).toBe(1);
  });

  it("com o aviso de conflito aberto, as datas do banco continuam depois da escolha", async () => {
    guardarRascunho("p1", { content: "Minha", base: "t0" });
    const { result } = await abrirLivro();
    db.gatilho = (n) => ({ ...n, started_on: "2026-12-21" });
    await atualizarNaTela(result, { status: "em_andamento" });
    await act(async () => {
      await result.current.resolverConflito("nova");
    });
    expect(result.current.pagina).toMatchObject({ status: "em_andamento", started_on: "2026-12-21" });
  });

  it("livro e frase não mudam de tipo", async () => {
    const { result, rerender } = await abrirLivro();
    db.notas.p2 = { ...PAGINA, id: "p2", kind: "frase", quote: "Uma frase" };
    db.notas.p3 = { ...PAGINA, id: "p3" };
    const mudar = async (kind: "nota" | "conteudo" | "livro" | "frase") => {
      let ok = true;
      await act(async () => {
        ok = await result.current.mudarTipo(kind);
      });
      return ok;
    };
    expect(await mudar("nota")).toBe(false);
    rerender({ id: "p2" });
    await passar(0);
    expect(await mudar("conteudo")).toBe(false);
    // E nenhuma nota vira livro ou frase.
    rerender({ id: "p3" });
    await passar(0);
    expect(await mudar("livro")).toBe(false);
    expect(await mudar("frase")).toBe(false);
    expect(updates()).toHaveLength(0);
    expect(result.current.pagina?.kind).toBe("nota");
  });
});

describe("usePagina: excluir a origem de frases", () => {
  const excluirPagina = async (extra: Linha) => {
    db.notas = {
      p1: { ...PAGINA, title: "Sobre a brevidade da vida", ...extra },
      f1: { ...PAGINA, id: "f1", kind: "frase", quote: "Uma", source_note_id: "p1" },
      f2: { ...PAGINA, id: "f2", kind: "frase", quote: "Outra", source_note_id: "p1", author: "Lucílio" },
    };
    const { result } = await abrir();
    db.calls = [];
    let ok = false;
    await act(async () => {
      ok = await result.current.excluir();
    });
    return ok;
  };
  const passos = () => db.calls.map((c) => c.op);

  it("livro com autor: guarda o autor nas frases sem quem disse e depois apaga", async () => {
    expect(await excluirPagina({ kind: "livro", status: "quero", author: "Sêneca" })).toBe(true);
    expect(passos()).toEqual(["update", "delete"]);
    expect(db.calls[0]).toMatchObject({ table: "notes", payload: { author: "Sêneca" } });
    expect(db.calls[0].filters).toEqual({ "eq:source_note_id": "p1", "is:author": null });
    expect(db.notas.f1.author).toBe("Sêneca");
    expect(db.notas.f2.author).toBe("Lucílio");
    expect(db.notas.p1).toBeUndefined();
  });

  it.each([
    ["livro sem autor", { kind: "livro", status: "quero" }],
    ["conteúdo", { kind: "conteudo", status: "quero" }],
  ])("%s: guarda o título", async (_nome, extra) => {
    expect(await excluirPagina(extra)).toBe(true);
    expect(passos()).toEqual(["update", "delete"]);
    expect(db.notas.f1.author).toBe("Sobre a brevidade da vida");
  });

  it("nota que já foi conteúdo também guarda o título", async () => {
    expect(await excluirPagina({ kind: "nota" })).toBe(true);
    expect(passos()).toEqual(["select", "update", "delete"]);
    expect(db.notas.f1.author).toBe("Sobre a brevidade da vida");
  });

  it("frase não mexe nas outras", async () => {
    expect(await excluirPagina({ kind: "frase", quote: "Esta" })).toBe(true);
    expect(passos()).toEqual(["delete"]);
  });

  it.each([
    ["livro", "update"],
    ["nota", "select"],
  ])("%s: se não der para guardar o autor, avisa e não apaga", async (kind, op) => {
    db.responder = (c) => (c.op === op && "eq:source_note_id" in c.filters ? { data: null, error: { code: "500" } } : null);
    expect(await excluirPagina({ kind, status: kind === "livro" ? "quero" : null })).toBe(false);
    expect(passos()).toEqual([op]);
    expect(toastError).toHaveBeenCalledWith(ERRO);
    expect(db.notas.p1).toBeDefined();
  });
});
