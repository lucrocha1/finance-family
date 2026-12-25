import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { Citacao, Link, Pagina, PaginaCompleta } from "@/modules/conhecimento/lib/tipos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useCitacoes } from "@/modules/conhecimento/hooks/useCitacoes";
import { usePagina } from "@/modules/conhecimento/hooks/usePagina";
import type { EditorDeTexto } from "@/modules/conhecimento/editor/EditorDeTexto";
import { useIsMobile } from "@/hooks/use-mobile";
import AprendizadoPage from "@/modules/conhecimento/pages/Aprendizado";
import GrafoPage from "@/modules/conhecimento/pages/Grafo";
import NotasPage from "@/modules/conhecimento/pages/Notas";
import PaginaPage from "@/modules/conhecimento/pages/Pagina";

// As telas do módulo Conhecimento, com os hooks do módulo no lugar do banco.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/usePagina", () => ({ usePagina: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useCitacoes", () => ({ useCitacoes: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// O editor de verdade (TipTap) tem os próprios testes: aqui ele é uma caixa de texto que avisa a mudança,
// guarda as props que recebeu e conta quantas vezes foi montado.
type PropsDoEditor = Parameters<typeof EditorDeTexto>[0];
const editorMock = vi.hoisted(() => ({
  props: null as PropsDoEditor | null,
  montagens: 0,
  irParaTitulo: (_indice: number) => {},
}));
vi.mock("@/modules/conhecimento/editor/EditorDeTexto", async () => {
  const React = await import("react");
  function EditorDeTexto(props: PropsDoEditor) {
    editorMock.props = props;
    React.useImperativeHandle(props.comandos, () => ({ irParaTitulo: (i: number) => editorMock.irParaTitulo(i) }), []);
    React.useEffect(() => {
      editorMock.montagens++;
    }, []);
    return React.createElement("textarea", {
      "aria-label": "Texto da página",
      defaultValue: props.markdown,
      onChange: (e: { target: { value: string } }) => props.onMudar(e.target.value),
    });
  }
  return { EditorDeTexto };
});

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
  url: null, author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  completed_at: null, created_at: "2026-12-01T10:00:00", updated_at: "2026-12-01T10:00:00", ...over,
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

/** A leitura das páginas falhou: a tela diz isso, sem o vazio dela, e "Tentar de novo" lê outra vez. */
async function confereFalhaAoLer(renderizar: () => unknown, vazio: string) {
  let terminar!: () => void;
  const api = mockPaginas({ paginas: [], links: [], erro: true, recarregar: vi.fn(() => new Promise<void>((ok) => (terminar = ok))) });
  renderizar();
  expect(screen.getByText("Não deu para carregar")).toBeInTheDocument();
  expect(screen.queryByText(vazio)).not.toBeInTheDocument();
  expect(api.recarregar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(api.recarregar).toHaveBeenCalledTimes(1);
  // Enquanto lê, o botão espera; se falhar de novo, volta.
  expect(screen.getByRole("button", { name: "Carregando…" })).toBeDisabled();
  await act(async () => terminar());
  expect(screen.getByRole("button", { name: "Tentar de novo" })).toBeEnabled();
}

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
    expect(localStorage.getItem("flow.conhecimento.grafo.escondidos")).toBe("conteudo");
    // Ligar de novo devolve os pontos.
    fireEvent.click(screen.getByRole("button", { name: "Aprendizado" }));
    expect(no("Curso X")).toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.grafo.escondidos")).toBe("");
  });

  const L1 = pagina({ id: "l1", kind: "livro", title: "Meditações" });
  const F1 = pagina({ id: "f1", kind: "frase", title: "O obstáculo é o caminho", source_note_id: "l1" });
  const COM_LIVRO = { paginas: [N1, C1, L1, F1], links: [] };
  const chip = (nome: string) => within(screen.getByRole("group", { name: "Tipos" })).getByRole("button", { name: nome });

  it("a preferência antiga não esconde livros nem frases", () => {
    localStorage.setItem("flow.conhecimento.grafo.tipos", "nota,conteudo");
    mockPaginas(COM_LIVRO);
    renderizar();
    for (const nome of ["Conceitos", "Aprendizado", "Livros", "Frases"]) expect(chip(nome)).toHaveAttribute("aria-pressed", "true");
    for (const t of ["Alfa", "Curso X", "Meditações", "O obstáculo é o caminho"]) expect(no(t)).toBeInTheDocument();
    expect(chip("Livros").querySelector('[aria-hidden="true"][data-forma="livro"]')).not.toBeNull();
    expect(chip("Frases").querySelector('[aria-hidden="true"][data-forma="frase"]')).not.toBeNull();
  });

  it("desligar Frases tira os pontos delas e continua desligado ao reabrir", () => {
    mockPaginas(COM_LIVRO);
    const primeira = renderizar();
    fireEvent.click(chip("Frases"));
    expect(no("O obstáculo é o caminho")).not.toBeInTheDocument();
    expect(no("Meditações")).toBeInTheDocument();
    primeira.unmount();

    renderizar();
    expect(chip("Frases")).toHaveAttribute("aria-pressed", "false");
    expect(no("O obstáculo é o caminho")).not.toBeInTheDocument();
    expect(no("Meditações")).toBeInTheDocument();
  });

  it("valor estranho na preferência é ignorado; todos escondidos deixa a rede vazia", () => {
    localStorage.setItem("flow.conhecimento.grafo.escondidos", "xpto,,livro");
    mockPaginas(COM_LIVRO);
    renderizar();
    expect(no("Meditações")).not.toBeInTheDocument();
    expect(no("Alfa")).toBeInTheDocument();
    for (const nome of ["Conceitos", "Aprendizado", "Frases"]) fireEvent.click(chip(nome));
    expect(screen.getByText("0 páginas · 0 ligações")).toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.grafo.escondidos")).toBe("nota,conteudo,livro,frase");
    fireEvent.click(chip("Livros"));
    expect(no("Meditações")).toBeInTheDocument();
  });

  it("a frase aparece ligada ao livro e a lateral do livro a lista em Citado em", async () => {
    mockPaginas(COM_LIVRO);
    renderizar();
    expect(no("Meditações")).toHaveAccessibleName("Meditações, Livro, 1 ligação");
    await act(async () => {
      fireEvent.click(no("Meditações")!);
    });
    const lateral = screen.getByRole("complementary");
    expect(lateral).toHaveTextContent("Citado em · 1");
    const citada = within(lateral).getByRole("button", { name: /O obstáculo é o caminho/ });
    expect(citada).toHaveTextContent("Frase");
    expect(citada.querySelector('[data-forma="frase"]')).not.toBeNull();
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
    expect(screen.getByText("Escolha uma página no Second Brain.")).toBeInTheDocument();
    for (const t of ["Alfa", "Beta", "Gama", "Delta", "Curso X"]) expect(no(t)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(no("Alfa")!);
    });
    expect(screen.queryByText("Escolha uma página no Second Brain.")).not.toBeInTheDocument();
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
    fireEvent.change(screen.getByRole("searchbox", { name: "Buscar no Second Brain" }), { target: { value: "bet" } });
    expect(no("Beta")?.getAttribute("class")).toContain("brilho-dado");
    expect(no("Alfa")?.getAttribute("class")).toContain("opacity-20");
  });

  it("vazio", async () => {
    const api = mockPaginas({ paginas: [], links: [] });
    renderizar();
    expect(screen.getByText("Nada no Second Brain ainda")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Novo conteúdo" }));
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "conteudo" });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/aprendizado/novo"));
    // Como em Conceitos e Aprendizado, a página nova abre com o foco no título.
    expect(screen.getByTestId("estado")).toHaveTextContent('{"focoNoTitulo":true}');
  });

  it("vazio: clique duplo cria uma página só", async () => {
    let solta!: () => void;
    const criar = vi.fn(
      () => new Promise<Pagina>((r) => (solta = () => r(pagina({ id: "novo", kind: "nota", title: "Sem título" })))),
    );
    mockPaginas({ paginas: [], links: [], criar });
    renderizar();
    const nova = screen.getByRole("button", { name: "Novo conceito" });
    await act(async () => {
      fireEvent.click(nova);
      fireEvent.click(nova);
      fireEvent.click(screen.getByRole("button", { name: "Novo conteúdo" }));
    });
    expect(criar).toHaveBeenCalledTimes(1);
    await act(async () => {
      solta();
    });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/notas/novo"));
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

  it("falha ao ler não parece um grafo vazio", () => confereFalhaAoLer(renderizar, "Nada no Second Brain ainda"));

  it("carregando mostra o esqueleto", () => {
    mockPaginas({ loading: true });
    const { container } = renderizar();
    expect(screen.queryByRole("group", { name: "Second Brain" })).not.toBeInTheDocument();
    expect(container.querySelector(".animate-pulse")).not.toBeNull();
  });

  it("criar que falha não leva a lugar nenhum", async () => {
    const api = mockPaginas({ paginas: [], links: [], criar: vi.fn(async () => null) });
    renderizar();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Novo conceito" }));
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "nota" });
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/grafo");
  });
});

describe("Conceitos", () => {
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

  it("Tudo lista livro e frase com o tipo; a vista Conceitos não", () => {
    mockPaginas({
      paginas: [
        ...COM_TAGS,
        pagina({ id: "l1", kind: "livro", title: "Meditações" }),
        pagina({ id: "f1", kind: "frase", title: "O obstáculo é o caminho", source_note_id: "l1" }),
      ],
    });
    renderizar();
    expect(screen.queryByText("Meditações")).not.toBeInTheDocument();
    expect(screen.queryByText("O obstáculo é o caminho")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tudo" }));
    expect(screen.getByRole("button", { name: /Meditações/ })).toHaveTextContent("Livro");
    expect(screen.getByRole("button", { name: /O obstáculo é o caminho/ })).toHaveTextContent("Frase");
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
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar nos conceitos" }), { target: { value: "be" } });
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

  it("Novo conceito cria e abre com foco no título", async () => {
    const api = mockPaginas({ paginas: [], links: [] });
    renderizar();
    expect(screen.getByText("Nenhum conceito ainda")).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: "Novo conceito" })[0]);
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "nota" });
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/notas/novo"));
    expect(screen.getByTestId("estado")).toHaveTextContent('{"focoNoTitulo":true}');
  });

  it("só conteúdos na vista Conceitos mostra o vazio dos conceitos", () => {
    mockPaginas({ paginas: [COM_TAGS[2]] });
    renderizar();
    expect(screen.getByText("Nenhum conceito ainda")).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma página com esses filtros.")).not.toBeInTheDocument();
  });

  it("sem nenhum conceito, mas com livros e frases, o controle Conceitos | Tudo continua ali", () => {
    mockPaginas({
      paginas: [
        pagina({ id: "l1", kind: "livro", title: "Meditações", status: "quero" }),
        pagina({ id: "f1", kind: "frase", title: "O obstáculo é o caminho", quote: "O obstáculo é o caminho." }),
      ],
    });
    renderizar();
    expect(screen.getByText("Nenhum conceito ainda")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Novo conceito" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Tudo" }));
    expect(screen.queryByText("Nenhum conceito ainda")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Meditações/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Conceitos" }));
    expect(screen.getByText("Nenhum conceito ainda")).toBeInTheDocument();
  });

  it("falha ao ler não diz que não há conceitos", () => confereFalhaAoLer(renderizar, "Nenhum conceito ainda"));

  it("busca sem resultado diz que nada foi encontrado", async () => {
    vi.useFakeTimers();
    try {
      mockPaginas({ paginas: COM_TAGS });
      renderizar();
      fireEvent.change(screen.getByRole("searchbox", { name: "Buscar nos conceitos" }), { target: { value: "zzz" } });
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

  it("capa com o ícone da fonte sem imagem, e a imagem quando tem", () => {
    const comCapa = pagina({ id: "k5", kind: "conteudo", title: "Com capa", source: "video", status: "quero", cover: "https://exemplo.com/c.png" });
    const noBanco = pagina({ id: "k6", kind: "conteudo", title: "Capa no banco", source: "curso", status: "quero", cover: "flow-arquivo:u/c.png" });
    mockPaginas({ paginas: [K1, comCapa, noBanco], links: [] });
    const { container } = renderizar();
    const imagens = container.querySelectorAll("img");
    expect(imagens).toHaveLength(1);
    expect(imagens[0]).toHaveAttribute("src", "https://exemplo.com/c.png");
    // A capa pode ser um link de fora: o site de lá não fica sabendo de onde veio o pedido.
    expect(imagens[0]).toHaveAttribute("referrerpolicy", "no-referrer");
    // Sem imagem (ou com ela ainda sem endereço) a capa mostra o ícone e o nome da fonte.
    const capa = (titulo: RegExp) => screen.getByRole("link", { name: titulo }).querySelector(".aspect-video");
    expect(capa(/Curso de SQL/)).toHaveTextContent("Curso");
    expect(capa(/Capa no banco/)).toHaveTextContent("Curso");
    expect(capa(/Com capa/)).not.toHaveTextContent("Vídeo");
    // Imagem que não carrega volta à capa sem imagem.
    fireEvent.error(imagens[0]);
    expect(container.querySelectorAll("img")).toHaveLength(0);
    expect(capa(/Com capa/)).toHaveTextContent("Vídeo");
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

  it("falha ao ler não diz que não há conteúdos", () => confereFalhaAoLer(renderizar, "Nenhum conteúdo ainda"));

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

  it("o título do cartão fica embaixo da capa, não por cima dela", () => {
    const comCapa = pagina({ id: "k5", kind: "conteudo", title: "Com capa", source: "video", status: "quero", cover: "https://exemplo.com/c.png" });
    const semCapa = pagina({ id: "k6", kind: "conteudo", title: "Sem capa", source: "curso", status: "quero" });
    mockPaginas({ paginas: [comCapa, semCapa], links: [] });
    renderizar();
    for (const titulo of ["Com capa", "Sem capa"]) {
      const cartao = screen.getByRole("link", { name: new RegExp(titulo) });
      expect(within(cartao).getAllByText(titulo)).toHaveLength(1);
      expect(cartao.querySelector(".aspect-video")).not.toHaveTextContent(titulo);
    }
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

describe("Página", () => {
  const TEXTO = "# Ideia\n\nTexto com [[Beta]] e [[Fantasma]].\n\n## Detalhe";
  const NOTA: PaginaCompleta = { ...pagina({ id: "n1", title: "Alfa" }), content: TEXTO };
  const CONTEUDO: PaginaCompleta = {
    ...pagina({
      id: "c1", kind: "conteudo", title: "Curso X", source: "curso", status: "em_andamento",
      url: "https://exemplo.com/curso", tags: ["vendas"], subject_id: "s1",
    }),
    content: "",
  };
  const CITA: Citacao = { id: "n2", title: "Beta", kind: "nota", trecho: "Beta cita a Alfa aqui" };
  const MENCIONA: Citacao = { id: "n3", title: "Gama", kind: "nota", trecho: "Gama fala de alfa sem link" };

  function mockPagina(over: Record<string, unknown> = {}) {
    const api = {
      pagina: NOTA, loading: false, naoExiste: false, erroAoCarregar: false, estado: "salvo", versaoDoTexto: 0, conflito: null,
      mudarTexto: vi.fn(), salvarAgora: vi.fn(async () => {}), renomear: vi.fn(async (): Promise<string | null> => null),
      atualizar: vi.fn(async (_campos: Partial<Pagina>) => true), mudarTipo: vi.fn(async () => true), excluir: vi.fn(async () => true),
      resolverConflito: vi.fn(async () => {}), recarregar: vi.fn(async () => {}), ...over,
    };
    vi.mocked(usePagina).mockReturnValue(api as unknown as ReturnType<typeof usePagina>);
    return api;
  }

  function mockCitacoes(over: Record<string, unknown> = {}) {
    const api = { citadoEm: [] as Citacao[], mencoes: [] as Citacao[], loading: false, ligar: vi.fn(async () => true), recarregar: vi.fn(), ...over };
    vi.mocked(useCitacoes).mockReturnValue(api as unknown as ReturnType<typeof useCitacoes>);
    return api;
  }

  function mockArquivos() {
    const api = {
      urlDe: (src: string | null | undefined) => (src && src.startsWith("https://") ? src : undefined),
      enviar: vi.fn(async (): Promise<string | null> => "flow-arquivo:u/nova.png"),
      apagar: vi.fn(async () => {}),
    };
    vi.mocked(useArquivos).mockReturnValue(api as unknown as ReturnType<typeof useArquivos>);
    return api;
  }

  function mockAssuntos() {
    const api = {
      assuntos: [{ id: "s1", name: "Gestão", position: 0 }], loading: false,
      criar: vi.fn(async (name: string) => ({ id: "s2", name, position: 1 })),
    };
    vi.mocked(useAssuntos).mockReturnValue(api as unknown as ReturnType<typeof useAssuntos>);
    return api;
  }

  const arvore = (caminho = "/conhecimento/notas/n1", state?: unknown) => (
    <MemoryRouter initialEntries={[{ pathname: caminho, state }]}>
      <Routes>
        <Route path="/conhecimento/notas/:id" element={<PaginaPage />} />
        <Route path="/conhecimento/aprendizado/:id" element={<PaginaPage />} />
        <Route path="*" element={null} />
      </Routes>
      <Endereco />
    </MemoryRouter>
  );
  const renderizar = (caminho?: string, state?: unknown) => render(arvore(caminho, state));
  const endereco = () => screen.getByTestId("endereco");
  const campos = () => screen.getByRole("group", { name: "Campos da página" });
  const lateral = () => screen.getByRole("complementary", { name: "Ligações da página" });

  beforeEach(() => {
    editorMock.props = null;
    editorMock.montagens = 0;
    editorMock.irParaTitulo = vi.fn();
    mockPaginas();
    mockCitacoes();
    mockArquivos();
    mockAssuntos();
  });

  it("conteúdo mostra fonte, status e link; nota só assunto e tags", async () => {
    const api = mockPagina({ pagina: CONTEUDO });
    const { unmount } = renderizar("/conhecimento/aprendizado/c1");
    expect(within(campos()).getByRole("combobox", { name: "Fonte" })).toHaveTextContent("Curso");
    expect(within(campos()).getByRole("combobox", { name: "Status" })).toHaveTextContent("Estudando");
    expect(within(campos()).getByRole("button", { name: "Assunto" })).toHaveTextContent("Gestão");
    expect(within(campos()).getByText("01/12/2026")).toBeInTheDocument();
    const link = within(campos()).getByRole("link", { name: "exemplo.com/curso" });
    expect(link).toHaveAttribute("href", "https://exemplo.com/curso");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    // Editar o link grava pelo atualizar (que já traz a capa do YouTube); sem esquema vira https.
    fireEvent.click(within(campos()).getByRole("button", { name: "Editar link" }));
    const campoDoLink = within(campos()).getByRole("textbox", { name: "Link" });
    fireEvent.change(campoDoLink, { target: { value: "youtube.com/watch?v=abc" } });
    await act(async () => {
      fireEvent.keyDown(campoDoLink, { key: "Enter" });
    });
    expect(api.atualizar).toHaveBeenCalledWith({ url: "https://youtube.com/watch?v=abc" });
    // Esc desiste sem gravar, e a edição seguinte grava ao sair do campo.
    fireEvent.click(within(campos()).getByRole("button", { name: "Editar link" }));
    fireEvent.change(within(campos()).getByRole("textbox", { name: "Link" }), { target: { value: "outro.com" } });
    fireEvent.keyDown(within(campos()).getByRole("textbox", { name: "Link" }), { key: "Escape" });
    expect(within(campos()).queryByRole("textbox", { name: "Link" })).not.toBeInTheDocument();
    expect(api.atualizar).toHaveBeenCalledTimes(1);
    fireEvent.click(within(campos()).getByRole("button", { name: "Editar link" }));
    fireEvent.change(within(campos()).getByRole("textbox", { name: "Link" }), { target: { value: "outro.com" } });
    await act(async () => {
      fireEvent.blur(within(campos()).getByRole("textbox", { name: "Link" }));
    });
    expect(api.atualizar).toHaveBeenLastCalledWith({ url: "https://outro.com" });
    await act(async () => {
      fireEvent.click(within(campos()).getByRole("button", { name: "Tirar a tag vendas" }));
    });
    expect(api.atualizar).toHaveBeenCalledWith({ tags: [] });
    unmount();

    const daNota = mockPagina({ pagina: NOTA });
    renderizar();
    expect(within(campos()).getByText("Assunto")).toBeInTheDocument();
    expect(within(campos()).getByText("Tags")).toBeInTheDocument();
    expect(within(campos()).getByText("Criado em")).toBeInTheDocument();
    expect(within(campos()).queryByText("Fonte")).not.toBeInTheDocument();
    expect(within(campos()).queryByText("Status")).not.toBeInTheDocument();
    expect(within(campos()).queryByText("Link")).not.toBeInTheDocument();
    const novaTag = within(campos()).getByRole("textbox", { name: "Nova tag" });
    fireEvent.change(novaTag, { target: { value: "#Ideias Soltas" } });
    await act(async () => {
      fireEvent.keyDown(novaTag, { key: "Enter" });
    });
    expect(daNota.atualizar).toHaveBeenCalledWith({ tags: ["ideias-soltas"] });
  });

  it("nota e conteúdo têm o campo Autor, opcional, que grava e apaga", async () => {
    for (const [aberta, caminho] of [[NOTA, "/conhecimento/notas/n1"], [CONTEUDO, "/conhecimento/aprendizado/c1"]] as const) {
      const api = mockPagina({ pagina: aberta });
      const vazia = renderizar(caminho);
      expect(within(campos()).getByText("Autor")).toBeInTheDocument();
      const autor = within(campos()).getByRole("textbox", { name: "Autor" });
      expect(autor).toHaveValue("");
      expect(autor).toHaveAttribute("maxlength", "200");
      // Entrar e sair sem escrever não grava.
      act(() => autor.focus());
      act(() => autor.blur());
      expect(api.atualizar).not.toHaveBeenCalled();
      fireEvent.change(autor, { target: { value: " Naval Ravikant " } });
      await act(async () => {
        fireEvent.keyDown(autor, { key: "Enter" });
      });
      expect(api.atualizar.mock.calls).toEqual([[{ author: "Naval Ravikant" }]]);
      vazia.unmount();

      const comAutor = mockPagina({ pagina: { ...aberta, author: "Naval Ravikant" } });
      const preenchida = renderizar(caminho);
      const campo = within(campos()).getByRole("textbox", { name: "Autor" });
      expect(campo).toHaveValue("Naval Ravikant");
      fireEvent.change(campo, { target: { value: "" } });
      await act(async () => {
        fireEvent.blur(campo);
      });
      expect(comAutor.atualizar.mock.calls).toEqual([[{ author: null }]]);
      preenchida.unmount();
    }
  });

  it("o autor escrito e não gravado não passa para a página seguinte", () => {
    mockPagina({ pagina: NOTA });
    const { rerender } = renderizar();
    fireEvent.change(within(campos()).getByRole("textbox", { name: "Autor" }), { target: { value: "Pela metade" } });
    const outra = mockPagina({ pagina: { ...NOTA, id: "n2", title: "Beta" } });
    rerender(arvore());
    const autor = within(campos()).getByRole("textbox", { name: "Autor" });
    expect(autor).toHaveValue("");
    fireEvent.blur(autor);
    expect(outra.atualizar).not.toHaveBeenCalled();
  });

  it("o assunto cria um novo pelo nome e liga à página", async () => {
    const assuntos = mockAssuntos();
    const api = mockPagina({ pagina: NOTA });
    renderizar();
    fireEvent.click(within(campos()).getByRole("button", { name: "Assunto" }));
    const busca = await screen.findByRole("textbox", { name: "Buscar assunto" });
    fireEvent.change(busca, { target: { value: "gest" } });
    expect(screen.getByRole("button", { name: "Gestão" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Criar/ })).toBeInTheDocument();
    fireEvent.change(busca, { target: { value: "Marketing" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Criar «Marketing»" }));
    });
    expect(assuntos.criar).toHaveBeenCalledWith("Marketing");
    expect(api.atualizar).toHaveBeenCalledWith({ subject_id: "s2" });
  });

  it("endereço do tipo errado é trocado", async () => {
    mockPagina({ pagina: NOTA });
    renderizar("/conhecimento/aprendizado/n1");
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n1$/));
  });

  it("renomear com erro mostra a mensagem", async () => {
    const paginas = mockPaginas();
    const api = mockPagina({ renomear: vi.fn(async (): Promise<string | null> => "Já existe uma página com esse nome.") });
    renderizar();
    const titulo = screen.getByRole("textbox", { name: "Título da página" });
    expect(titulo).toHaveValue("Alfa");
    expect(titulo).not.toHaveFocus();
    // O que não passa na regra do título nem chega a ir para o banco.
    act(() => titulo.focus());
    fireEvent.change(titulo, { target: { value: "Com # no meio" } });
    fireEvent.blur(titulo);
    expect(screen.getByText("O título não pode ter [ ] | # ^.")).toBeInTheDocument();
    expect(api.renomear).not.toHaveBeenCalled();
    act(() => titulo.focus());
    fireEvent.change(titulo, { target: { value: "Beta" } });
    await act(async () => {
      fireEvent.keyDown(titulo, { key: "Enter" });
    });
    expect(api.renomear).toHaveBeenCalledTimes(1);
    expect(api.renomear).toHaveBeenCalledWith("Beta");
    expect(await screen.findByText("Já existe uma página com esse nome.")).toBeInTheDocument();
    expect(titulo).toHaveValue("Beta");
    expect(paginas.recarregar).not.toHaveBeenCalled();
    // Deu certo: o erro some e a lista de páginas é relida (os links das outras mudaram de nome).
    api.renomear.mockResolvedValueOnce(null);
    act(() => titulo.focus());
    fireEvent.change(titulo, { target: { value: "Alfa Nova" } });
    await act(async () => {
      fireEvent.keyDown(titulo, { key: "Enter" });
    });
    expect(api.renomear).toHaveBeenLastCalledWith("Alfa Nova");
    expect(screen.queryByText("Já existe uma página com esse nome.")).not.toBeInTheDocument();
    expect(paginas.recarregar).toHaveBeenCalled();
  });

  it("chegar de Novo conceito põe o foco no título", () => {
    mockPagina();
    renderizar("/conhecimento/notas/n1", { focoNoTitulo: true });
    expect(screen.getByRole("textbox", { name: "Título da página" })).toHaveFocus();
  });

  it("o pedido de foco no título sai do histórico depois de usado, sem reabrir o editor", async () => {
    mockPagina();
    renderizar("/conhecimento/notas/n1", { focoNoTitulo: true });
    const titulo = screen.getByRole("textbox", { name: "Título da página" });
    expect(titulo).toHaveFocus();
    await waitFor(() => expect(screen.getByTestId("estado")).toHaveTextContent("null"));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n1$/);
    expect(titulo).toHaveFocus();
    expect(screen.getByRole("textbox", { name: "Título da página" })).toBe(titulo);
    expect(editorMock.montagens).toBe(1);
  });

  it("endereço do tipo errado com foco no título: troca o endereço, foca e depois limpa", async () => {
    mockPagina({ pagina: NOTA });
    renderizar("/conhecimento/aprendizado/n1", { focoNoTitulo: true });
    expect(screen.getByRole("textbox", { name: "Título da página" })).toHaveFocus();
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n1$/));
    await waitFor(() => expect(screen.getByTestId("estado")).toHaveTextContent("null"));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n1$/);
    expect(screen.getByRole("textbox", { name: "Título da página" })).toHaveFocus();
  });

  it("trocar de página relê a lista de páginas (as ligações da anterior mudaram)", async () => {
    const api = mockPaginas();
    mockPagina();
    renderizar();
    expect(api.recarregar).not.toHaveBeenCalled();
    const grafo = within(lateral()).getByRole("group", { name: "Second Brain desta página" });
    await act(async () => {
      fireEvent.click(within(grafo).getByRole("button", { name: /^Beta,/ }));
    });
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n2$/);
    expect(api.recarregar).toHaveBeenCalledTimes(1);
  });

  it("link clicado com a lista ainda carregando não cria nem abre", async () => {
    const api = mockPaginas({ loading: true, paginas: [], links: [] });
    mockPagina();
    renderizar();
    await act(async () => {
      editorMock.props!.onAbrirLink("Nova ideia");
      editorMock.props!.onAbrirLink("Beta");
    });
    expect(api.criar).not.toHaveBeenCalled();
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n1$/);
  });

  it("link para página que não existe cria a nota e abre", async () => {
    const api = mockPaginas();
    mockPagina();
    renderizar();
    await act(async () => {
      editorMock.props!.onAbrirLink("Nova ideia");
    });
    expect(api.criar).toHaveBeenCalledWith({ kind: "nota", title: "Nova ideia" });
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/novo$/));
    // A que existe abre pelo título, sem criar.
    await act(async () => {
      editorMock.props!.onAbrirLink("curso x");
    });
    expect(api.criar).toHaveBeenCalledTimes(1);
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/aprendizado\/c1$/);
    // A prévia acha a página pelo título; sem página, nada.
    await editorMock.props!.previa("BETA");
    expect(api.previa).toHaveBeenCalledWith("n2");
    await expect(editorMock.props!.previa("Fantasma")).resolves.toBeNull();
    expect(api.previa).toHaveBeenCalledTimes(1);
  });

  it("lateral conta citado em, menções e liga para, e Ligar chama ligar", async () => {
    const api = mockPaginas();
    const citacoes = mockCitacoes({ citadoEm: [CITA], mencoes: [MENCIONA] });
    mockPagina();
    renderizar();
    const aside = lateral();
    expect(aside).toHaveTextContent("Citado em · 1");
    expect(aside).toHaveTextContent("Beta cita a Alfa aqui");
    expect(aside).toHaveTextContent("Menções sem link · 1");
    expect(aside).toHaveTextContent("Gama fala de alfa sem link");
    // Liga para vem do texto de agora: Beta existe, Fantasma não (apagado).
    expect(aside).toHaveTextContent("Liga para · 2");
    expect(within(aside).getByRole("button", { name: "Fantasma" })).toHaveClass("border-dashed");
    await act(async () => {
      fireEvent.click(within(aside).getByRole("button", { name: "Ligar" }));
    });
    expect(citacoes.ligar).toHaveBeenCalledWith("n3");
    expect(api.recarregar).toHaveBeenCalled();
    // Nesta página: clicar num título leva o editor até ele.
    fireEvent.click(within(aside).getByRole("button", { name: "Detalhe" }));
    expect(editorMock.irParaTitulo).toHaveBeenCalledWith(1);
    // Grafo local: a página e os vizinhos de 1 nível; clicar abre.
    const grafo = within(aside).getByRole("group", { name: "Second Brain desta página" });
    expect(within(grafo).getByRole("button", { name: /^Alfa,/ })).toBeInTheDocument();
    expect(within(grafo).queryByRole("button", { name: /^Gama,/ })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(grafo).getByRole("button", { name: /^Beta,/ }));
    });
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas\/n2$/);
  });

  it("no celular a lateral vai embaixo do texto, em seções recolhíveis", () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    mockCitacoes({ citadoEm: [CITA] });
    mockPagina();
    renderizar();
    const editor = screen.getByRole("textbox", { name: "Texto da página" });
    expect(editor.compareDocumentPosition(lateral()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const secao = within(lateral()).getByRole("button", { name: "Citado em · 1" });
    expect(secao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Beta cita a Alfa aqui")).not.toBeInTheDocument();
    fireEvent.click(secao);
    expect(secao).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Beta cita a Alfa aqui")).toBeInTheDocument();
  });

  it("sem as citações, a lateral diz que não deu para carregar em vez de dizer que ninguém cita", () => {
    mockCitacoes({ erro: true });
    mockPagina();
    const { unmount } = renderizar();
    const secao = within(lateral()).getByRole("region", { name: "Citado em" });
    expect(secao).toHaveTextContent("Não deu para carregar as citações.");
    expect(lateral()).not.toHaveTextContent("Citado em · 0");
    expect(lateral()).not.toHaveTextContent("Nenhuma página cita esta ainda.");
    unmount();
    mockCitacoes();
    renderizar();
    expect(within(lateral()).getByRole("region", { name: "Citado em · 0" })).toHaveTextContent("Nenhuma página cita esta ainda.");
  });

  it("excluir avisa quantas citam", async () => {
    mockCitacoes({ citadoEm: [CITA, { ...CITA, id: "c1", title: "Curso X" }] });
    const api = mockPagina();
    renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(dialogo).toHaveTextContent("2 páginas citam esta. Os links delas ficam sem destino.");
    expect(api.excluir).not.toHaveBeenCalled();
    const botao = within(dialogo).getByRole("button", { name: "Excluir" });
    expect(botao.className).toContain("bg-destructive-strong");
    await act(async () => {
      fireEvent.click(botao);
      fireEvent.click(botao);
    });
    expect(api.excluir).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/notas$/));
  });

  it("excluir sem citações não fala de links", async () => {
    mockPagina();
    renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(dialogo).toHaveTextContent("Nenhuma página cita esta.");
    expect(dialogo).not.toHaveTextContent("Os links");
  });

  it("mudar o tipo pelo menu", async () => {
    const api = mockPagina();
    renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    const item = await screen.findByRole("menuitem", { name: "Mudar para conteúdo" });
    await act(async () => {
      fireEvent.click(item);
    });
    expect(api.mudarTipo).toHaveBeenCalledWith("conteudo");
  });

  it("conflito mostra as duas escolhas", () => {
    const api = mockPagina({ conflito: { nova: { ...NOTA, content: "Texto que veio de fora" }, minha: "Meu texto daqui" } });
    renderizar();
    const dialogo = screen.getByRole("alertdialog", { name: "Esta página mudou em outro lugar" });
    expect(dialogo).toHaveTextContent("Texto que veio de fora");
    expect(dialogo).toHaveTextContent("Meu texto daqui");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Ver a versão nova" }));
    expect(api.resolverConflito).toHaveBeenCalledWith("nova");
    fireEvent.click(within(dialogo).getByRole("button", { name: "Manter a minha" }));
    expect(api.resolverConflito).toHaveBeenCalledWith("minha");
  });

  it("estado de gravação", () => {
    mockPagina({ estado: "salvo" });
    const { rerender } = renderizar();
    expect(screen.getByText("Salvo")).toBeInTheDocument();
    mockPagina({ estado: "salvando" });
    rerender(arvore());
    expect(screen.getByText("Salvando…")).toBeInTheDocument();
    expect(screen.queryByText("Salvo")).not.toBeInTheDocument();
    const api = mockPagina({ estado: "erro" });
    rerender(arvore());
    expect(screen.getByText("Não salvo")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(api.salvarAgora).toHaveBeenCalled();
  });

  it("o editor reabre só quando a versão do texto muda", () => {
    const api = mockPagina({ pagina: { ...NOTA, content: "primeiro" }, versaoDoTexto: 0 });
    const { rerender } = renderizar();
    const editor = () => screen.getByRole("textbox", { name: "Texto da página" });
    expect(editor()).toHaveValue("primeiro");
    expect(editorMock.montagens).toBe(1);
    fireEvent.change(editor(), { target: { value: "digitado" } });
    expect(api.mudarTexto).toHaveBeenCalledWith("digitado");
    // O texto que volta da gravação não remonta o editor.
    mockPagina({ pagina: { ...NOTA, content: "digitado" }, versaoDoTexto: 0 });
    rerender(arvore());
    expect(editorMock.montagens).toBe(1);
    // Uma versão nova (conflito resolvido, rascunho do aparelho) abre o texto novo.
    mockPagina({ pagina: { ...NOTA, content: "versão nova" }, versaoDoTexto: 1 });
    rerender(arvore());
    expect(editorMock.montagens).toBe(2);
    expect(editor()).toHaveValue("versão nova");
  });

  it("capa: colar uma imagem envia, e remover apaga o arquivo", async () => {
    const arquivos = mockArquivos();
    const api = mockPagina();
    const { unmount } = renderizar();
    const arquivo = new File(["x"], "capa.png", { type: "image/png" });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar capa" }));
    await act(async () => {
      fireEvent.paste(screen.getByRole("textbox", { name: "Imagem ou link da imagem" }), {
        clipboardData: { files: [arquivo], items: [], getData: () => "" },
      });
    });
    expect(arquivos.enviar).toHaveBeenCalledWith(arquivo);
    expect(api.atualizar).toHaveBeenCalledWith({ cover: "flow-arquivo:u/nova.png" });
    unmount();

    const comCapa = mockPagina({ pagina: { ...NOTA, cover: "flow-arquivo:u/velha.png" } });
    renderizar();
    expect(screen.queryByRole("button", { name: "Adicionar capa" })).not.toBeInTheDocument();
    // O arquivo ainda sem endereço assinado: nada de imagem quebrada.
    expect(document.querySelector("img")).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Remover capa" }));
    });
    expect(comCapa.atualizar).toHaveBeenCalledWith({ cover: null });
    expect(arquivos.apagar).toHaveBeenCalledWith("flow-arquivo:u/velha.png");
  });

  it("não existe", () => {
    mockPagina({ pagina: null, naoExiste: true });
    const { unmount } = renderizar("/conhecimento/aprendizado/x");
    expect(screen.getByText("Esta página não existe mais")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Ir para Aprendizado" }));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/aprendizado$/);
    unmount();
    // Some com a página na tela (excluída em outro lugar): o aviso ganha.
    mockPagina({ pagina: NOTA, naoExiste: true });
    renderizar();
    expect(screen.getByText("Esta página não existe mais")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Título da página" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir para Conceitos" })).toBeInTheDocument();
  });

  it("erro ao abrir oferece tentar de novo; com a página na tela, ela fica", () => {
    const api = mockPagina({ pagina: null, erroAoCarregar: true });
    const { unmount } = renderizar();
    expect(screen.getByText("Não deu para abrir a página")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(api.recarregar).toHaveBeenCalled();
    unmount();
    mockPagina({ pagina: NOTA, erroAoCarregar: true });
    renderizar();
    expect(screen.queryByText("Não deu para abrir a página")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Título da página" })).toHaveValue("Alfa");
  });

  it("carregando mostra o esqueleto", () => {
    mockPagina({ pagina: null, loading: true });
    const { container } = renderizar();
    expect(container.querySelector(".animate-pulse")).not.toBeNull();
    expect(screen.queryByRole("textbox", { name: "Título da página" })).not.toBeInTheDocument();
  });
});
