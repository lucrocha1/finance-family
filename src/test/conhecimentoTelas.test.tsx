import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { Link, Pagina } from "@/modules/conhecimento/lib/tipos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useIsMobile } from "@/hooks/use-mobile";
import AprendizadoPage from "@/modules/conhecimento/pages/Aprendizado";
import GrafoPage from "@/modules/conhecimento/pages/Grafo";
import NotasPage from "@/modules/conhecimento/pages/Notas";

// As telas do módulo Conhecimento, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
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
  vi.mocked(useIsMobile).mockReturnValue(false);
  // Endereço de internet vira ele mesmo; arquivo do banco ainda sem endereço assinado.
  vi.mocked(useArquivos).mockReturnValue({
    urlDe: (src: string | null | undefined) => (src && src.startsWith("https://") ? src : undefined),
  } as unknown as ReturnType<typeof useArquivos>);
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

describe("Aprendizado", () => {
  const K1 = pagina({ id: "k1", kind: "conteudo", title: "Curso de SQL", source: "curso", status: "quero", subject_id: "a1", created_at: "2026-11-05T10:00:00" });
  const K2 = pagina({ id: "k2", kind: "conteudo", title: "Vídeo de Python", source: "video", status: "em_andamento", subject_id: "a1" });
  const K3 = pagina({ id: "k3", kind: "conteudo", title: "Artigo de Economia", source: "artigo", status: "concluido", subject_id: "a2" });
  const K4 = pagina({ id: "k4", kind: "conteudo", title: "Podcast solto", source: "podcast", status: "quero" });
  const NOTA = pagina({ id: "n9", kind: "nota", title: "Nota de SQL", subject_id: "a1" });
  const ASSUNTOS = [
    { id: "a1", name: "Dados", position: 0 },
    { id: "a2", name: "Economia", position: 1 },
  ];

  function mockAssuntos() {
    const api = {
      assuntos: ASSUNTOS, loading: false,
      criar: vi.fn(), renomear: vi.fn(async () => true), apagar: vi.fn(async () => true), reordenar: vi.fn(async () => {}), recarregar: vi.fn(),
    };
    vi.mocked(useAssuntos).mockReturnValue(api as unknown as ReturnType<typeof useAssuntos>);
    return api;
  }

  function renderizar() {
    return render(
      <MemoryRouter initialEntries={["/conhecimento/aprendizado"]}>
        <Routes>
          <Route path="/conhecimento/aprendizado" element={<AprendizadoPage />} />
          <Route path="*" element={null} />
        </Routes>
        <Endereco />
      </MemoryRouter>,
    );
  }

  beforeEach(() => {
    mockAssuntos();
    mockPaginas({ paginas: [K1, K2, K3, K4, NOTA], links: [] });
  });

  it("Por assunto agrupa com a contagem e Sem assunto no fim", () => {
    renderizar();
    const cabecas = screen.getAllByRole("button", { expanded: true }).map((b) => b.textContent);
    expect(cabecas).toEqual(["Dados · 2", "Economia · 1", "Sem assunto · 1"]);
    expect(screen.getByText("Curso de SQL")).toBeInTheDocument();
    expect(screen.queryByText("Nota de SQL")).not.toBeInTheDocument();
  });

  it("fechar um grupo é lembrado", () => {
    const { unmount } = renderizar();
    fireEvent.click(screen.getByRole("button", { name: "Dados · 2" }));
    expect(screen.queryByText("Curso de SQL")).not.toBeInTheDocument();
    expect(screen.getByText("Artigo de Economia")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("flow.conhecimento.aprendizado.fechados")!)).toEqual(["a1"]);
    unmount();
    renderizar();
    expect(screen.queryByText("Curso de SQL")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dados · 2" })).toHaveAttribute("aria-expanded", "false");
  });

  it("valores salvos inválidos voltam ao padrão", () => {
    localStorage.setItem("flow.conhecimento.aprendizado.vista", "lixo");
    localStorage.setItem("flow.conhecimento.aprendizado.fechados", "{não é json");
    renderizar();
    expect(screen.getByRole("button", { name: "Dados · 2" })).toHaveAttribute("aria-expanded", "true");
  });

  it("chip de fonte filtra as três vistas", () => {
    renderizar();
    fireEvent.click(screen.getByRole("button", { name: "Vídeo" }));
    expect(screen.getByText("Vídeo de Python")).toBeInTheDocument();
    expect(screen.queryByText("Curso de SQL")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    expect(screen.getByText("Vídeo de Python")).toBeInTheDocument();
    expect(screen.queryByText("Curso de SQL")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getByRole("link", { name: "Vídeo de Python" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Curso de SQL" })).not.toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.aprendizado.vista")).toBe("todos");
  });

  it("a busca filtra por título e a tabela mostra a data", () => {
    localStorage.setItem("flow.conhecimento.aprendizado.vista", "todos");
    renderizar();
    expect(screen.getByText("05/11/2026")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "economia" } });
    expect(screen.getByRole("link", { name: "Artigo de Economia" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Curso de SQL" })).not.toBeInTheDocument();
  });

  it("Quadro move o status", () => {
    const api = mockPaginas({ paginas: [K1, K2, K3, K4, NOTA], links: [] });
    localStorage.setItem("flow.conhecimento.aprendizado.vista", "quadro");
    renderizar();
    const carta = screen.getByText("Curso de SQL").closest("[draggable]")!;
    const coluna = screen.getByRole("region", { name: "Concluído" });
    const dataTransfer = { setData: vi.fn(), getData: vi.fn(() => ""), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(carta, { dataTransfer });
    fireEvent.dragOver(coluna, { dataTransfer });
    fireEvent.drop(coluna, { dataTransfer });
    expect(api.atualizar).toHaveBeenCalledWith("k1", { status: "concluido" });
  });

  it("no celular não há Quadro", () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    localStorage.setItem("flow.conhecimento.aprendizado.vista", "quadro");
    renderizar();
    expect(screen.queryByRole("button", { name: "Quadro" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dados · 2" })).toBeInTheDocument();
  });

  it("capa tipográfica sem imagem e imagem com capa", () => {
    const comCapa = pagina({ id: "k5", kind: "conteudo", title: "Com capa", source: "video", status: "quero", cover: "https://exemplo.com/c.png" });
    const noBanco = pagina({ id: "k6", kind: "conteudo", title: "Capa no banco", source: "curso", status: "quero", cover: "flow-arquivo:u/c.png" });
    mockPaginas({ paginas: [K1, comCapa, noBanco], links: [] });
    const { container } = renderizar();
    const imagens = container.querySelectorAll("img");
    expect(imagens).toHaveLength(1);
    expect(imagens[0]).toHaveAttribute("src", "https://exemplo.com/c.png");
    // Sem imagem (ou com ela ainda sem endereço) o título aparece escrito na capa.
    expect(screen.getAllByText("Curso de SQL").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Capa no banco").length).toBeGreaterThan(0);
    // Imagem que não carrega volta à capa tipográfica.
    fireEvent.error(imagens[0]);
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("apagar assunto avisa quantas páginas", async () => {
    const api = mockAssuntos();
    renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Assuntos" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Apagar Dados" }));
    expect(await screen.findByText("As 3 páginas deste assunto ficam sem assunto.")).toBeInTheDocument();
    expect(api.apagar).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Apagar" }));
    expect(api.apagar).toHaveBeenCalledWith("a1");
  });

  it("Novo conteúdo abre a página com foco no título e não navega se falhar", async () => {
    const api = mockPaginas({ paginas: [K1], links: [], criar: vi.fn(async () => null) });
    renderizar();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Novo conteúdo" }));
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "conteudo" });
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/aprendizado");
    api.criar.mockResolvedValueOnce(pagina({ id: "novo", kind: "conteudo", title: "Sem título" }) as never);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Novo conteúdo" }));
    });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/aprendizado/novo"));
    expect(screen.getByTestId("estado")).toHaveTextContent('{"focoNoTitulo":true}');
  });

  it("sem conteúdos mostra o vazio", () => {
    mockPaginas({ paginas: [NOTA], links: [] });
    renderizar();
    expect(screen.getByText("Nenhum conteúdo ainda")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo conteúdo" })).toBeInTheDocument();
  });

  it("renomear e clicar em Subir logo depois faz as duas coisas", async () => {
    const api = mockAssuntos();
    const { rerender } = renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Assuntos" }));
    const dialogo = await screen.findByRole("dialog");
    const campo = within(dialogo).getByLabelText("Nome do assunto Economia");
    const subir = within(dialogo).getByRole("button", { name: "Subir Economia" });
    fireEvent.change(campo, { target: { value: "Economia 2" } });
    fireEvent.blur(campo);
    expect(api.renomear).toHaveBeenCalledWith("a2", "Economia 2");
    // O nome novo chega do hook: a linha não pode ser refeita, senão o clique se perde.
    vi.mocked(useAssuntos).mockReturnValue({ ...api, assuntos: [ASSUNTOS[0], { ...ASSUNTOS[1], name: "Economia 2" }] } as unknown as ReturnType<typeof useAssuntos>);
    rerender(
      <MemoryRouter initialEntries={["/conhecimento/aprendizado"]}>
        <Routes>
          <Route path="/conhecimento/aprendizado" element={<AprendizadoPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(subir.isConnected).toBe(true);
    fireEvent.click(subir);
    expect(api.reordenar).toHaveBeenCalledWith(["a2", "a1"]);
  });

  it("o cartão mostra as ligações e o status e a fonte entram no nome do link", () => {
    mockPaginas({
      paginas: [K1, K2, K3],
      links: [{ from_note_id: "k1", to_title: "Vídeo de Python" }, { from_note_id: "k3", to_title: "Curso de SQL" }],
    });
    renderizar();
    const link = screen.getByRole("link", { name: /Curso de SQL/ });
    expect(link).toHaveTextContent("2 ligações");
    expect(link).toHaveAccessibleName(/Curso/);
    expect(link).toHaveAccessibleName(/Quero estudar/);
    expect(screen.getByRole("link", { name: /Vídeo de Python/ })).toHaveTextContent("1 ligação");
  });

  it("Todas fica ativa sem filtro e limpa o filtro de fonte", () => {
    renderizar();
    const todas = screen.getByRole("button", { name: "Todas" });
    expect(todas).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Vídeo" }));
    expect(todas).toHaveAttribute("aria-pressed", "false");
    expect(screen.queryByText("Curso de SQL")).not.toBeInTheDocument();
    fireEvent.click(todas);
    expect(todas).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Curso de SQL")).toBeInTheDocument();
  });
});
