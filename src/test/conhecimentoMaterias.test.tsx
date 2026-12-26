import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

// A matéria da faculdade no Conhecimento: o campo na página, o filtro em Notas e o ponto no Second Brain.
// Os hooks são os de verdade, sobre um banco em memória.

type Linha = Record<string, unknown>;
type Chamada = { table: string; op: string; payload: Linha | null; columns: string; filtros: [string, unknown][] };
const db = vi.hoisted(() => ({
  tabelas: {} as Record<string, Linha[]>,
  chamadas: [] as Chamada[],
  comErro: new Set<string>(),
}));
const toastError = vi.hoisted(() => vi.fn());

vi.mock("@/integrations/supabase/client", () => {
  const from = (table: string) => {
    const c: Chamada = { table, op: "select", payload: null, columns: "", filtros: [] };
    db.chamadas.push(c);
    let uma = false;
    const responder = () => {
      if (db.comErro.has(table)) return { data: null, error: { message: "falhou" } };
      const linhas = (db.tabelas[table] ?? []).filter((l) =>
        c.filtros.every(([k, v]) => (Array.isArray(v) ? v.includes(l[k]) : l[k] === v)),
      );
      if (c.op === "update") for (const l of linhas) Object.assign(l, c.payload);
      const copia = linhas.map((l) => ({ ...l }));
      return { data: uma ? (copia[0] ?? null) : copia, error: null };
    };
    const q: Record<string, unknown> = {
      select: (colunas: string) => ((c.columns = colunas), q),
      update: (payload: Linha) => ((c.op = "update"), (c.payload = payload), q),
      eq: (k: string, v: unknown) => (c.filtros.push([k, v]), q),
      in: (k: string, v: unknown[]) => (c.filtros.push([k, v]), q),
      single: () => ((uma = true), q),
      maybeSingle: () => ((uma = true), q),
      then: (ok: (v: unknown) => void, falha: (e: unknown) => void) => Promise.resolve().then(responder).then(ok, falha),
    };
    for (const nada of ["order", "range", "is", "limit"]) q[nada] = () => q;
    return q;
  };
  return { supabase: { from, rpc: async () => ({ data: [], error: null }), storage: { from: () => ({}) } } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: Object.assign(vi.fn(), { error: toastError, success: vi.fn() }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({
  useArquivos: () => ({ urlDe: () => undefined, enviar: vi.fn(), apagar: vi.fn() }),
}));
vi.mock("@/modules/conhecimento/editor/EditorDeTexto", () => ({ EditorDeTexto: () => null }));

// Movimento reduzido: o grafo assenta de uma vez, sem quadros de animação.
vi.stubGlobal("matchMedia", (q: string) => ({
  matches: q.includes("prefers-reduced-motion"), media: q, onchange: null,
  addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
}));

import { useMaterias } from "@/modules/conhecimento/hooks/useMaterias";
import { PAGINA_COLUNAS } from "@/modules/conhecimento/hooks/usePaginas";
import { caminhoDoNo, NO_LABEL } from "@/modules/conhecimento/lib/nomes";
import { montarRede } from "@/modules/conhecimento/lib/rede";
import type { MateriaResumo, PaginaResumo } from "@/modules/conhecimento/lib/tipos";
import GrafoPage from "@/modules/conhecimento/pages/Grafo";
import NotasPage from "@/modules/conhecimento/pages/Notas";
import PaginaPage from "@/modules/conhecimento/pages/Pagina";

const pagina = (over: Linha): Linha => ({
  id: "p", kind: "nota", title: "Página", subject_id: null, tags: [], cover: null, source: null, status: null, url: null,
  author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  completed_at: null, created_at: "2027-03-01T10:00:00", updated_at: "2027-03-01T10:00:00", content: "Texto",
  college_course_id: null, class_day: null, ...over,
});

const semear = () => {
  db.tabelas = {
    notes: [
      pagina({ id: "aula", title: "Aula de Contabilidade", college_course_id: "cont", class_day: "2027-04-07" }),
      pagina({ id: "solta", title: "Ideia solta" }),
      pagina({ id: "curso", kind: "conteudo", title: "Curso de Excel", college_course_id: "cont", status: "quero" }),
      pagina({ id: "livro", kind: "livro", title: "Contabilidade básica", status: "quero" }),
      pagina({ id: "frase", kind: "frase", title: "Uma frase", quote: "Frase." }),
    ],
    note_links: [{ from_note_id: "aula", to_title: "Ideia solta" }],
    // Um semestre já montado para depois: o de hoje vem antes dele, mesmo sendo mais velho.
    college_terms: [
      { id: "s2", starts_on: "2027-08-16", ends_on: "2027-12-15" },
      { id: "s1", starts_on: "2027-02-22", ends_on: "2027-07-03" },
      { id: "s0", starts_on: "2026-08-01", ends_on: "2026-12-15" },
    ],
    college_courses: [
      { id: "velha", term_id: "s0", name: "Álgebra Linear", short_name: "Álgebra" },
      { id: "futura", term_id: "s2", name: "Introdução ao Direito", short_name: "Direito" },
      { id: "cont", term_id: "s1", name: "Contabilidade Introdutória", short_name: "Contabilidade" },
      { id: "comp", term_id: "s1", name: "Computação", short_name: "Computação" },
    ],
  };
};

beforeEach(() => {
  cleanup();
  localStorage.clear();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-04-14T15:00:00Z"));
  semear();
  db.chamadas = [];
  db.comErro = new Set();
  toastError.mockReset();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});
afterEach(() => {
  vi.useRealTimers();
});

const Endereco = () => <output data-testid="endereco">{useLocation().pathname}</output>;
const tela = (caminho: string, rota: string, elemento: ReactNode) =>
  render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path={rota} element={elemento} />
        <Route path="*" element={null} />
      </Routes>
      <Endereco />
    </MemoryRouter>,
  );
/** Deixa as leituras pendentes terminarem. */
const assentar = () => act(() => new Promise<void>((ok) => setTimeout(ok, 0)));
const endereco = () => screen.getByTestId("endereco").textContent;
const gravacoes = () => db.chamadas.filter((c) => c.op === "update").map((c) => c.payload);
const escolher = async (combo: HTMLElement, opcao: string) => {
  fireEvent.click(combo);
  fireEvent.click(await screen.findByRole("option", { name: opcao }));
  await assentar();
};
const opcoes = async (combo: HTMLElement) => {
  fireEvent.click(combo);
  const nomes = (await screen.findAllByRole("option")).map((o) => o.textContent);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  return nomes;
};

describe("a rede com matérias", () => {
  const PAGINAS: PaginaResumo[] = [
    { id: "a", title: "A", kind: "nota", college_course_id: "cont" },
    { id: "b", title: "B", kind: "conteudo", college_course_id: "cont" },
    // Página lida sem as colunas novas.
    { id: "c", title: "C", kind: "nota" },
  ];
  const LINKS = [{ from_note_id: "a", to_title: "C" }];
  const MATERIAS: MateriaResumo[] = [
    { id: "cont", name: "Contabilidade Introdutória", short_name: "Contabilidade", atual: true },
    { id: "comp", name: "Computação", short_name: "Computação", atual: true },
  ];

  it("só entra a matéria que tem página, com o nome curto e uma aresta por página", () => {
    const rede = montarRede(PAGINAS, LINKS, MATERIAS);
    expect(rede.nos.filter((n) => n.kind === "materia")).toEqual([{ id: "cont", title: "Contabilidade", kind: "materia", ligacoes: 2 }]);
    expect(rede.arestas).toEqual([
      { de: "a", para: "c" },
      { de: "a", para: "cont" },
      { de: "b", para: "cont" },
    ]);
  });

  it("sem o terceiro argumento, só as ligações entre páginas", () => {
    const rede = montarRede(PAGINAS, LINKS);
    expect(rede.nos.map((n) => [n.id, n.ligacoes])).toEqual([["a", 1], ["b", 0], ["c", 1]]);
    expect(rede.arestas).toEqual([{ de: "a", para: "c" }]);
  });

  it("o nome e o endereço do ponto", () => {
    expect(NO_LABEL.materia).toBe("Matéria");
    expect(NO_LABEL.nota).toBe("Nota");
    expect(caminhoDoNo({ id: "cont", kind: "materia" })).toBe("/fea/materias/cont");
    expect(caminhoDoNo({ id: "a", kind: "conteudo" })).toBe("/conhecimento/aprendizado/a");
  });

  it("as páginas são lidas com as duas colunas", () => {
    expect(PAGINA_COLUNAS.split(", ")).toEqual(expect.arrayContaining(["college_course_id", "class_day"]));
  });
});

describe("useMaterias", () => {
  const ler = async () => {
    const r = renderHook(() => useMaterias());
    await assentar();
    return r.result.current.materias;
  };

  it("as do semestre de hoje vêm primeiro e marcadas", async () => {
    expect((await ler()).map((m) => [m.short_name, m.atual])).toEqual([
      ["Computação", true],
      ["Contabilidade", true],
      ["Direito", false],
      ["Álgebra", false],
    ]);
  });

  it("fora de qualquer semestre nenhuma é atual, do mais novo para o mais antigo", async () => {
    vi.setSystemTime(new Date("2027-08-10T15:00:00Z"));
    expect((await ler()).map((m) => [m.short_name, m.atual])).toEqual([
      ["Direito", false],
      ["Computação", false],
      ["Contabilidade", false],
      ["Álgebra", false],
    ]);
  });

  it.each(["college_courses", "college_terms"])("erro ao ler %s: lista vazia, sem aviso", async (tabela) => {
    db.comErro.add(tabela);
    expect(await ler()).toEqual([]);
    expect(toastError).not.toHaveBeenCalled();
  });
});

describe("o campo na página", () => {
  const abrir = async (id: string, area = "notas") => {
    tela(`/conhecimento/${area}/${id}`, "/conhecimento/:area/:id", <PaginaPage />);
    await screen.findByRole("group", { name: "Campos da página" });
    await assentar();
  };
  const campos = () => screen.getByRole("group", { name: "Campos da página" });
  const campo = () => within(campos()).queryByRole("combobox", { name: "Matéria" });
  const aulaDe = () => within(campos()).queryByLabelText("Aula de");

  it("sem matérias não há campo", async () => {
    db.tabelas.college_courses = [];
    await abrir("aula");
    expect(campo()).not.toBeInTheDocument();
    expect(aulaDe()).not.toBeInTheDocument();
  });

  it("erro ao ler as matérias não derruba a página nem avisa", async () => {
    db.comErro.add("college_courses");
    await abrir("aula");
    expect(campo()).not.toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
  });

  it.each([
    ["solta", "notas"],
    ["curso", "aprendizado"],
    ["livro", "livros"],
  ])("aparece em %s", async (id, area) => {
    await abrir(id, area);
    expect(campo()).toBeInTheDocument();
  });

  it("não aparece na frase", async () => {
    await abrir("frase", "frases");
    expect(campo()).not.toBeInTheDocument();
  });

  it("escolher grava a matéria, e aparecem o caminho até ela e Aula de", async () => {
    await abrir("solta");
    expect(within(campos()).queryByRole("link", { name: "Abrir a matéria" })).not.toBeInTheDocument();
    expect(aulaDe()).not.toBeInTheDocument();
    expect(await opcoes(campo()!)).toEqual(["Sem matéria", "Computação", "Contabilidade", "Direito", "Álgebra"]);
    await escolher(campo()!, "Contabilidade");
    expect(gravacoes()).toEqual([{ college_course_id: "cont" }]);
    expect(within(campos()).getByRole("link", { name: "Abrir a matéria" })).toHaveAttribute("href", "/fea/materias/cont");

    fireEvent.change(aulaDe()!, { target: { value: "2027-04-14" } });
    fireEvent.blur(aulaDe()!);
    await assentar();
    expect(gravacoes().at(-1)).toEqual({ class_day: "2027-04-14" });
  });

  it("trocar de matéria mantém o dia; tirar limpa as duas colunas numa gravação só", async () => {
    await abrir("aula");
    expect(aulaDe()).toHaveValue("2027-04-07");
    await escolher(campo()!, "Computação");
    expect(gravacoes()).toEqual([{ college_course_id: "comp" }]);
    expect(aulaDe()).toHaveValue("2027-04-07");
    await escolher(campo()!, "Sem matéria");
    expect(gravacoes().at(-1)).toEqual({ college_course_id: null, class_day: null });
    expect(gravacoes()).toHaveLength(2);
    expect(aulaDe()).not.toBeInTheDocument();
  });

  it("conteúdo com matéria e sem dia não mostra Aula de", async () => {
    await abrir("curso", "aprendizado");
    expect(within(campos()).getByRole("link", { name: "Abrir a matéria" })).toBeInTheDocument();
    expect(aulaDe()).not.toBeInTheDocument();
  });

  it("conteúdo que nasceu de uma anotação mostra o dia que tem", async () => {
    db.tabelas.notes = db.tabelas.notes.map((n) => (n.id === "curso" ? { ...n, class_day: "2027-04-07" } : n));
    await abrir("curso", "aprendizado");
    expect(aulaDe()).toHaveValue("2027-04-07");
  });

  const mudarParaConteudo = async () => {
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Mudar para conteúdo" }));
    await assentar();
  };

  it("mudar a nota para conteúdo guarda a matéria e o dia da aula", async () => {
    await abrir("aula");
    await mudarParaConteudo();
    expect(gravacoes()).toEqual([{ kind: "conteudo", status: "quero" }]);
    expect(db.tabelas.notes[0]).toMatchObject({ college_course_id: "cont", class_day: "2027-04-07" });
    expect(aulaDe()).toHaveValue("2027-04-07");
  });
});

describe("o filtro em Notas", () => {
  const abrir = async () => {
    tela("/conhecimento/notas", "/conhecimento/notas", <NotasPage />);
    await screen.findByRole("searchbox", { name: "Buscar nas notas" });
    await assentar();
  };
  const filtro = () => screen.queryByRole("combobox", { name: "Matéria" });
  const linha = (titulo: string) => screen.queryByRole("button", { name: new RegExp(titulo) });

  it("sem matérias não há filtro", async () => {
    db.tabelas.college_courses = [];
    await abrir();
    expect(filtro()).not.toBeInTheDocument();
    expect(linha("Aula de Contabilidade")).toBeInTheDocument();
  });

  it("a linha mostra o nome curto, e as ligações são só entre páginas", async () => {
    await abrir();
    expect(linha("Aula de Contabilidade")).toHaveTextContent("Contabilidade1 ligação");
    expect(linha("Ideia solta")).not.toHaveTextContent("Contabilidade");
  });

  it("Sem matéria esconde as anotações de aula; cada matéria mostra só as dela", async () => {
    await abrir();
    expect(await opcoes(filtro()!)).toEqual(["Todas as matérias", "Sem matéria", "Computação", "Contabilidade", "Direito", "Álgebra"]);
    await escolher(filtro()!, "Sem matéria");
    expect(linha("Aula de Contabilidade")).not.toBeInTheDocument();
    expect(linha("Ideia solta")).toBeInTheDocument();
    await escolher(filtro()!, "Contabilidade");
    expect(linha("Aula de Contabilidade")).toBeInTheDocument();
    expect(linha("Ideia solta")).not.toBeInTheDocument();
  });
});

describe("o ponto no Second Brain", () => {
  const abrir = async () => {
    tela("/conhecimento/grafo", "/conhecimento/grafo", <GrafoPage />);
    await screen.findByRole("group", { name: "Second Brain" });
    await assentar();
  };
  const ponto = () => screen.queryByRole("button", { name: /^Contabilidade, Matéria,/ });
  const chip = () => screen.queryByRole("button", { name: "Matérias" });
  const lateral = () => screen.getByRole("complementary", { name: "Página em destaque" });

  it("é um hexágono ligado às páginas dela, e não conta como página", async () => {
    await abrir();
    expect(ponto()).toHaveAccessibleName("Contabilidade, Matéria, 2 ligações");
    expect(ponto()!.querySelector("polygon")).toHaveAttribute("data-forma", "materia");
    expect(screen.getByText("5 páginas · 3 ligações")).toBeInTheDocument();
    // Matéria sem página não vira ponto.
    expect(screen.queryByRole("button", { name: /^Computação,/ })).not.toBeInTheDocument();
  });

  it("o chip Matérias esconde o ponto e guarda a escolha", async () => {
    await abrir();
    expect(chip()).toHaveAttribute("aria-pressed", "true");
    expect(chip()!.querySelector("[data-forma='materia']")).toBeInTheDocument();
    fireEvent.click(chip()!);
    expect(ponto()).not.toBeInTheDocument();
    expect(chip()).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem("flow.conhecimento.grafo.escondidos")).toBe("materia");
    expect(screen.getByText("5 páginas · 1 ligação")).toBeInTheDocument();
  });

  it("sem ponto não há chip", async () => {
    db.tabelas.notes = db.tabelas.notes.map((n) => ({ ...n, college_course_id: null }));
    await abrir();
    expect(chip()).not.toBeInTheDocument();
  });

  it("a busca de páginas não acende a matéria", async () => {
    await abrir();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar no Second Brain" }), { target: { value: "contabilidade" } });
    expect(ponto()).toHaveClass("opacity-20");
    expect(screen.getByRole("button", { name: /^Aula de Contabilidade,/ })).not.toHaveClass("opacity-20");
  });

  it("clicar seleciona sem buscar texto, e Abrir vai para a matéria", async () => {
    await abrir();
    db.chamadas = [];
    fireEvent.click(ponto()!);
    await assentar();
    expect(ponto()).toHaveAttribute("aria-current", "true");
    expect(db.chamadas).toEqual([]);
    expect(within(lateral()).getByRole("heading", { name: "Contabilidade" })).toBeInTheDocument();
    expect(within(lateral()).getByText("Matéria")).toBeInTheDocument();
    expect(within(lateral()).getByText("Citado em · 2")).toBeInTheDocument();
    fireEvent.click(within(lateral()).getByRole("button", { name: "Abrir" }));
    expect(endereco()).toBe("/fea/materias/cont");
  });

  it("duplo clique no ponto também abre a matéria", async () => {
    await abrir();
    fireEvent.doubleClick(ponto()!);
    expect(endereco()).toBe("/fea/materias/cont");
  });
});

describe("o grafo pequeno da página", () => {
  it("mostra a matéria, fora de Liga para, e tocar nela abre a FEA", async () => {
    tela("/conhecimento/notas/aula", "/conhecimento/notas/:id", <PaginaPage />);
    const grafo = await screen.findByRole("group", { name: "Second Brain desta página" });
    await assentar();
    const ponto = within(grafo).getByRole("button", { name: /^Contabilidade, Matéria,/ });
    expect(screen.getByRole("region", { name: /^Liga para/ })).not.toHaveTextContent("Contabilidade");
    fireEvent.click(ponto);
    await waitFor(() => expect(endereco()).toBe("/fea/materias/cont"));
  });
});
