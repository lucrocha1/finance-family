import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { Link, Pagina } from "@/modules/conhecimento/lib/tipos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import GrafoPage from "@/modules/conhecimento/pages/Grafo";
import NotasPage from "@/modules/conhecimento/pages/Notas";

// As telas do módulo Conhecimento, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Movimento reduzido: o grafo assenta de uma vez, sem quadros de animação.
vi.stubGlobal(
  "matchMedia",
  vi.fn((q: string) => ({
    matches: q.includes("prefers-reduced-motion"), media: q, onchange: null,
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })),
);

const pagina = (over: Partial<Pagina>): Pagina => ({
  id: "p", kind: "nota", title: "Página", subject_id: null, tags: [], cover: null, source: null, status: null,
  url: null, completed_at: null, created_at: "2026-12-01T10:00:00", updated_at: "2026-12-01T10:00:00", ...over,
});

const N1 = pagina({ id: "n1", title: "Alfa" });
const N2 = pagina({ id: "n2", title: "Beta" });
const N3 = pagina({ id: "n3", title: "Gama" });
const N4 = pagina({ id: "n4", title: "Delta" });
const C1 = pagina({ id: "c1", kind: "conteudo", title: "Curso X", source: "curso" });
// Alfa liga a Beta e ao Curso X; Beta liga a Gama; Delta fica sozinha.
const LINKS: Link[] = [
  { from_note_id: "n1", to_title: "Beta" },
  { from_note_id: "n1", to_title: "Curso X" },
  { from_note_id: "n2", to_title: "Gama" },
];

function mockPaginas(over: Record<string, unknown> = {}) {
  const api = {
    paginas: [N1, N2, N3, N4, C1], links: LINKS, loading: false,
    criar: vi.fn(async (n: { kind: Pagina["kind"] }) => pagina({ id: "novo", kind: n.kind, title: "Sem título" })),
    atualizar: vi.fn(async () => true), buscar: vi.fn(async () => []),
    previa: vi.fn(async () => ({ title: "Alfa", kind: "nota" as const, trecho: "Um trecho da Alfa", citadoEm: 0 })),
    recarregar: vi.fn(async () => {}), ...over,
  };
  vi.mocked(usePaginas).mockReturnValue(api as unknown as ReturnType<typeof usePaginas>);
  return api;
}

const Endereco = () => {
  const l = useLocation();
  return (
    <>
      <output data-testid="endereco">{l.pathname + l.search}</output>
      <output data-testid="estado">{JSON.stringify(l.state)}</output>
    </>
  );
};

const no = (titulo: string) => screen.queryByRole("button", { name: new RegExp(`^${titulo},`) });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  vi.mocked(useAssuntos).mockReturnValue({ assuntos: [], loading: false } as unknown as ReturnType<typeof useAssuntos>);
});

describe("Grafo", () => {
  function renderizar() {
    return render(
      <MemoryRouter initialEntries={["/conhecimento/grafo"]}>
        <Routes>
          <Route path="/conhecimento/grafo" element={<GrafoPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Endereco />
      </MemoryRouter>,
    );
  }

  it("filtro de tipo tira os pontos", () => {
    mockPaginas();
    renderizar();
    expect(no("Curso X")).toBeInTheDocument();
    expect(no("Alfa")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aprendizado" }));
    expect(no("Curso X")).not.toBeInTheDocument();
    expect(no("Alfa")).toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.grafo.tipos")).toBe("nota");
  });

  it("ao redor da selecionada mostra só a vizinhança", async () => {
    mockPaginas();
    renderizar();
    await act(async () => {
      fireEvent.click(no("Alfa")!);
    });
    fireEvent.click(screen.getByRole("button", { name: "Ao redor da selecionada" }));
    expect(no("Alfa")).toBeInTheDocument();
    expect(no("Beta")).toBeInTheDocument();
    expect(no("Curso X")).toBeInTheDocument();
    expect(no("Gama")).not.toBeInTheDocument();
    expect(no("Delta")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "2 níveis" }));
    expect(no("Gama")).toBeInTheDocument();
    expect(no("Delta")).not.toBeInTheDocument();
  });

  it("ao redor sem selecionada mostra a rede e escolher leva à vizinhança", async () => {
    mockPaginas();
    localStorage.setItem("flow.conhecimento.grafo.modo", "ao-redor");
    renderizar();
    expect(screen.getByText("Escolha uma página no grafo.")).toBeInTheDocument();
    for (const t of ["Alfa", "Beta", "Gama", "Delta", "Curso X"]) expect(no(t)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(no("Alfa")!);
    });
    expect(screen.queryByText("Escolha uma página no grafo.")).not.toBeInTheDocument();
    for (const t of ["Alfa", "Beta", "Curso X"]) expect(no(t)).toBeInTheDocument();
    expect(no("Gama")).not.toBeInTheDocument();
    expect(no("Delta")).not.toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.grafo.modo")).toBe("ao-redor");
  });

  it("a lateral mostra a selecionada e abre", async () => {
    mockPaginas();
    renderizar();
    fireEvent.click(no("Alfa")!);
    const lateral = await screen.findByRole("complementary");
    expect(lateral).toHaveTextContent("Alfa");
    expect(lateral).toHaveTextContent("Liga para · 2");
    await waitFor(() => expect(lateral).toHaveTextContent("Um trecho da Alfa"));
    fireEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/notas/n1");
  });

  it("a busca acende só o que combina", () => {
    mockPaginas();
    renderizar();
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar no grafo" }), { target: { value: "bet" } });
    expect(no("Beta")?.getAttribute("class")).toContain("brilho-dado");
    expect(no("Alfa")?.getAttribute("class")).toContain("opacity-20");
  });

  it("vazio", async () => {
    const api = mockPaginas({ paginas: [], links: [] });
    renderizar();
    expect(screen.getByText("Nada no grafo ainda")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Novo conteúdo" }));
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "conteudo" });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/aprendizado/novo"));
  });

  it("a prévia não entra em laço quando a função muda a cada render", async () => {
    const chamadas = vi.fn(async (_id: string) => ({ title: "Alfa", kind: "nota" as const, trecho: "Trecho", citadoEm: 0 }));
    const api = mockPaginas();
    vi.mocked(usePaginas).mockImplementation(
      () => ({ ...api, previa: (id: string) => chamadas(id) }) as unknown as ReturnType<typeof usePaginas>,
    );
    renderizar();
    await act(async () => {
      fireEvent.click(no("Alfa")!);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(chamadas.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("passar o mouse mostra a prévia e só a última do varrido é buscada", async () => {
    vi.useFakeTimers();
    try {
      const api = mockPaginas();
      renderizar();
      for (const t of ["Alfa", "Beta", "Gama"]) fireEvent.pointerEnter(no(t)!);
      expect(api.previa).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(130);
      });
      expect(api.previa).toHaveBeenCalledTimes(1);
      expect(api.previa).toHaveBeenCalledWith("n3");
      const lateral = screen.getByRole("complementary");
      expect(lateral).toHaveTextContent("Gama");
      expect(lateral).toHaveTextContent("prévia");
    } finally {
      vi.useRealTimers();
    }
  });

  it("clicar em Liga para e Citado em seleciona", async () => {
    mockPaginas();
    renderizar();
    await act(async () => {
      fireEvent.click(no("Beta")!);
    });
    const lateral = await screen.findByRole("complementary");
    expect(lateral).toHaveTextContent("Citado em · 1");
    expect(lateral).toHaveTextContent("Liga para · 1");
    await act(async () => {
      fireEvent.click(within(lateral).getByRole("button", { name: /Gama/ }));
    });
    expect(screen.getByRole("complementary")).toHaveTextContent("selecionada");
    expect(no("Gama")).toHaveAttribute("aria-current", "true");
    await act(async () => {
      fireEvent.click(within(screen.getByRole("complementary")).getByRole("button", { name: /Beta/ }));
    });
    expect(no("Beta")).toHaveAttribute("aria-current", "true");
  });

  it("filtrar o tipo da selecionada tira a seleção", async () => {
    mockPaginas();
    renderizar();
    await act(async () => {
      fireEvent.click(no("Curso X")!);
    });
    expect(screen.getByRole("complementary")).toHaveTextContent("Curso X");
    fireEvent.click(screen.getByRole("button", { name: "Aprendizado" }));
    expect(screen.getByRole("complementary")).not.toHaveTextContent("Curso X");
  });

  it("carregando mostra o esqueleto", () => {
    mockPaginas({ loading: true });
    const { container } = renderizar();
    expect(screen.queryByRole("group", { name: "Grafo das páginas" })).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).not.toBeNull();
  });

  it("criar que falha não leva a lugar nenhum", async () => {
    const api = mockPaginas({ paginas: [], links: [], criar: vi.fn(async () => null) });
    renderizar();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Nova nota" }));
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "nota" });
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/grafo");
  });
});

describe("Notas", () => {
  const COM_TAGS = [
    pagina({ id: "n1", title: "Alfa", tags: ["vendas"], subject_id: "s1", updated_at: "2026-12-10T10:00:00" }),
    pagina({ id: "n2", title: "Beta", tags: ["escrita"], updated_at: "2026-12-05T10:00:00" }),
    pagina({ id: "c1", kind: "conteudo", title: "Curso X", source: "curso", updated_at: "2026-12-08T10:00:00" }),
  ];

  function renderizar() {
    return render(
      <MemoryRouter initialEntries={["/conhecimento/notas"]}>
        <Routes>
          <Route path="/conhecimento/notas" element={<NotasPage />} />
          <Route path="*" element={<Endereco />} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("lista só notas e, em Tudo, os conteúdos com o tipo", () => {
    mockPaginas({ paginas: COM_TAGS });
    renderizar();
    expect(screen.getByText("Alfa")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(screen.queryByText("Curso X")).not.toBeInTheDocument();
    expect(screen.getByText("2 ligações")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tudo" }));
    expect(screen.getByText("Curso X")).toBeInTheDocument();
    expect(screen.getByText("Conteúdo")).toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.notas.vista")).toBe("tudo");
  });

  it("buscar chama buscar e mostra o trecho", async () => {
    vi.useFakeTimers();
    try {
      const api = mockPaginas({
        paginas: COM_TAGS,
        buscar: vi.fn(async () => [
          { id: "n2", trecho: "um trecho da Beta" },
          { id: "c1", trecho: "trecho do curso" },
        ]),
      });
      renderizar();
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar nas notas" }), { target: { value: "be" } });
      expect(api.buscar).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(api.buscar).toHaveBeenCalledWith("be");
      expect(screen.getByText("um trecho da Beta")).toBeInTheDocument();
      expect(screen.queryByText("trecho do curso")).not.toBeInTheDocument();
      expect(screen.queryByText("Alfa")).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("filtro por tag", async () => {
    mockPaginas({ paginas: COM_TAGS });
    renderizar();
    fireEvent.click(screen.getByRole("combobox", { name: "Tag" }));
    fireEvent.click(await screen.findByRole("option", { name: "vendas" }));
    expect(screen.getByText("Alfa")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });

  it("Nova nota cria e abre com foco no título", async () => {
    const api = mockPaginas({ paginas: [], links: [] });
    renderizar();
    expect(screen.getByText("Nenhuma nota ainda")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Nova nota" })[0]);
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "nota" });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/notas/novo"));
    expect(screen.getByTestId("estado")).toHaveTextContent('{"focoNoTitulo":true}');
  });

  it("só conteúdos na vista Notas mostra o vazio das notas", () => {
    mockPaginas({ paginas: [COM_TAGS[2]] });
    renderizar();
    expect(screen.getByText("Nenhuma nota ainda")).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma página com esses filtros.")).not.toBeInTheDocument();
  });

  it("busca sem resultado diz que nada foi encontrado", async () => {
    vi.useFakeTimers();
    try {
      mockPaginas({ paginas: COM_TAGS });
      renderizar();
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar nas notas" }), { target: { value: "zzz" } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(250);
      });
      expect(screen.getByText("Nada encontrado para «zzz».")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("filtro por assunto mantém só as páginas dele", async () => {
    vi.mocked(useAssuntos).mockReturnValue({
      assuntos: [{ id: "s1", name: "Comunicação", position: 0 }], loading: false,
    } as unknown as ReturnType<typeof useAssuntos>);
    mockPaginas({ paginas: COM_TAGS });
    renderizar();
    fireEvent.click(screen.getByRole("combobox", { name: "Assunto" }));
    fireEvent.click(await screen.findByRole("option", { name: "Comunicação" }));
    expect(screen.getByText("Alfa")).toBeInTheDocument();
    expect(screen.queryByText("Beta")).not.toBeInTheDocument();
  });

  it("filtro que exclui tudo mostra o aviso dos filtros", async () => {
    vi.mocked(useAssuntos).mockReturnValue({
      assuntos: [{ id: "s1", name: "Comunicação", position: 0 }], loading: false,
    } as unknown as ReturnType<typeof useAssuntos>);
    mockPaginas({ paginas: COM_TAGS });
    renderizar();
    fireEvent.click(screen.getByRole("combobox", { name: "Tag" }));
    fireEvent.click(await screen.findByRole("option", { name: "escrita" }));
    fireEvent.click(screen.getByRole("combobox", { name: "Assunto" }));
    fireEvent.click(await screen.findByRole("option", { name: "Comunicação" }));
    expect(screen.getByText("Nenhuma página com esses filtros.")).toBeInTheDocument();
  });
});
