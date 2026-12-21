import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { Link, Pagina } from "@/modules/conhecimento/lib/tipos";
import GrafoPage from "@/modules/conhecimento/pages/Grafo";

// As telas do módulo Conhecimento, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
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
  return <output data-testid="endereco">{l.pathname + l.search}</output>;
};

const no = (titulo: string) => screen.queryByRole("button", { name: new RegExp(`^${titulo},`) });

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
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
});
