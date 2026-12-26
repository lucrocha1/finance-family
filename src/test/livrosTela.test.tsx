import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { useIsMobile } from "@/hooks/use-mobile";
import { CapaDoLivro } from "@/modules/conhecimento/components/CapaDoLivro";
import { Estrelas } from "@/modules/conhecimento/components/Estrelas";
import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { useBuscaDeLivros } from "@/modules/conhecimento/hooks/useBuscaDeLivros";
import { useNovoLivro } from "@/modules/conhecimento/hooks/useNovoLivro";
import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { LivroAchado } from "@/modules/conhecimento/lib/openLibrary";
import type { Pagina, Status } from "@/modules/conhecimento/lib/tipos";
import LivrosPage from "@/modules/conhecimento/pages/Livros";

// A tela Livros e a janela "Novo livro", com os hooks do módulo no lugar do banco e da Open Library.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useBuscaDeLivros", () => ({ useBuscaDeLivros: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useNovoLivro", () => ({ useNovoLivro: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }));

const pagina = (over: Partial<Pagina>): Pagina => ({
  id: "p", kind: "livro", title: "Livro", subject_id: null, tags: [], cover: null, source: null, status: "quero",
  url: null, author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  college_course_id: null, class_day: null, completed_at: null, created_at: "2026-12-01T10:00:00", updated_at: "2026-12-01T10:00:00", ...over,
});

const BREVIDADE = pagina({ id: "l1", title: "Sobre a brevidade da vida", author: "Sêneca", status: "em_andamento", started_on: "2026-12-02", pages: 112, subject_id: "a1" });
const PSICOLOGIA = pagina({ id: "l2", title: "A Psicologia Financeira", author: "Morgan Housel", status: "em_andamento", started_on: "2026-12-10", pages: 304, subject_id: "a2" });
const INVESTIDOR = pagina({ id: "l3", title: "O Investidor Inteligente", author: "Benjamin Graham", pages: 576, subject_id: "a2", created_at: "2026-11-01T10:00:00" });
const CARTAS = pagina({ id: "l4", title: "Cartas a Lucílio", author: "Sêneca", pages: 720, subject_id: "a1", created_at: "2026-11-20T10:00:00" });
const MEDITACOES = pagina({ id: "l5", title: "Meditações", author: "Marco Aurélio", status: "concluido", finished_on: "2026-11-28", rating: 5, pages: 256, subject_id: "a1" });
const PORQUE = pagina({ id: "l6", title: "Comece pelo Porquê", author: "Simon Sinek", status: "concluido", finished_on: "2026-07-20", rating: 4, pages: 1200 });
const ANTIGO = pagina({ id: "l7", title: "Dom Casmurro", status: "concluido", finished_on: "2025-03-01", pages: 200 });
const FRASES = [
  pagina({ id: "f1", kind: "frase", title: "F1", status: null, quote: "um", source_note_id: "l5" }),
  pagina({ id: "f2", kind: "frase", title: "F2", status: null, quote: "dois", source_note_id: "l5" }),
  pagina({ id: "f3", kind: "frase", title: "F3", status: null, quote: "três" }),
];
const TUDO = [BREVIDADE, PSICOLOGIA, INVESTIDOR, CARTAS, MEDITACOES, PORQUE, ANTIGO, ...FRASES];
const ASSUNTOS = [
  { id: "a1", name: "Filosofia", position: 0 },
  { id: "a2", name: "Finanças", position: 1 },
  { id: "a3", name: "Sem livro nenhum", position: 2 },
];

const achado = (over: Partial<LivroAchado>): LivroAchado => ({
  chave: "/works/OL1W", edicao: "/books/OL1M", title: "O Poder do Hábito", author: "Charles Duhigg", ano: 2012, paginas: 408, capa: 77, ...over,
});

function mockPaginas(paginas: Pagina[] = TUDO, over: Record<string, unknown> = {}) {
  const api = {
    paginas, links: [], loading: false, criar: vi.fn(async () => null), atualizar: vi.fn(async () => true),
    buscar: vi.fn(async () => []), previa: vi.fn(async () => null), recarregar: vi.fn(async () => {}), ...over,
  };
  vi.mocked(usePaginas).mockReturnValue(api as unknown as ReturnType<typeof usePaginas>);
  return api;
}

type Busca = ReturnType<typeof useBuscaDeLivros>;
/** A busca de mentira só responde depois de três letras, como a de verdade. */
function mockBusca(resposta: Partial<Busca> = {}) {
  const tentarDeNovo = vi.fn();
  vi.mocked(useBuscaDeLivros).mockImplementation((q) =>
    q.trim().length < 3 ? { estado: "parado", livros: [], tentarDeNovo } : { estado: "pronto", livros: [], tentarDeNovo, ...resposta },
  );
  return tentarDeNovo;
}

/** Como o hook de verdade: `ocupado` enquanto a gravação não termina. */
function mockNovoLivro() {
  const api = {
    adicionar: vi.fn(async (_l: LivroAchado, _s: Status): Promise<Pagina | null> => null),
    aMao: vi.fn(async (_t: string, _s: Status): Promise<Pagina | null> => null),
  };
  vi.mocked(useNovoLivro).mockImplementation(() => {
    const [ocupado, setOcupado] = useState<string | null>(null);
    const rodar = async (chave: string, tarefa: () => Promise<Pagina | null>) => {
      setOcupado(chave);
      try {
        return await tarefa();
      } finally {
        setOcupado(null);
      }
    };
    return {
      ocupado,
      adicionar: (l: LivroAchado, s: Status) => rodar(l.chave, () => api.adicionar(l, s)),
      aMao: (t: string, s: Status) => rodar("a-mao", () => api.aMao(t, s)),
    };
  });
  return api;
}

function adiado<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((ok) => (resolver = ok));
  return { promessa, resolver };
}

const Endereco = () => {
  const l = useLocation();
  return (
    <>
      <output data-testid="endereco">{l.pathname}</output>
      <output data-testid="estado">{JSON.stringify(l.state)}</output>
    </>
  );
};

const arvore = () => (
  <MemoryRouter initialEntries={["/conhecimento/livros"]}>
    <Routes>
      <Route path="/conhecimento/livros" element={<LivrosPage />} />
      <Route path="*" element={null} />
    </Routes>
    <Endereco />
  </MemoryRouter>
);
const renderizar = () => render(arvore());

const secao = (nome: string) => screen.getByRole("region", { name: nome });
const titulos = (nome: string) => within(secao(nome)).getAllByRole("link").map((a) => a.getAttribute("href"));
const numero = (rotulo: string) => within(screen.getByRole("group", { name: "Resumo" })).getByText(rotulo).parentElement!;
const buscar = (texto: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Buscar livro ou autor" }), { target: { value: texto } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T15:00:00Z"));
  localStorage.clear();
  vi.clearAllMocks();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  vi.mocked(useAssuntos).mockReturnValue({
    assuntos: ASSUNTOS, loading: false,
    renomear: vi.fn(async () => true), apagar: vi.fn(async () => true), reordenar: vi.fn(async () => {}),
  } as unknown as ReturnType<typeof useAssuntos>);
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.mocked(useArquivos).mockReturnValue({
    urlDe: (src: string | null | undefined) => (src && src.startsWith("https://") ? src : undefined),
  } as unknown as ReturnType<typeof useArquivos>);
  mockPaginas();
  mockBusca();
  mockNovoLivro();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Livros", () => {
  it("o contador mostra os cinco números e não muda com busca nem assunto", () => {
    renderizar();
    const conferir = () => {
      expect(numero("Lidos em 2026")).toHaveTextContent("Lidos em 20262");
      expect(numero("Lendo agora")).toHaveTextContent("Lendo agora2");
      expect(numero("Quero ler")).toHaveTextContent("Quero ler2");
      expect(numero("Páginas lidas em 2026")).toHaveTextContent("Páginas lidas em 20261.456");
      expect(numero("Frases guardadas")).toHaveTextContent("Frases guardadas3");
    };
    conferir();
    buscar("meditações");
    conferir();
    fireEvent.click(screen.getByRole("button", { name: "Finanças" }));
    conferir();
  });

  it("a Estante tem Lendo, Quero ler e Lidos, nas ordens do desenho", () => {
    renderizar();
    expect(screen.getAllByRole("button", { expanded: true }).map((b) => b.textContent)).toEqual(["Lendo · 2", "Quero ler · 2", "Lidos · 3"]);
    expect(titulos("Lendo")).toEqual(["/conhecimento/livros/l2", "/conhecimento/livros/l1"]);
    expect(titulos("Quero ler")).toEqual(["/conhecimento/livros/l4", "/conhecimento/livros/l3"]);
    expect(titulos("Lidos")).toEqual(["/conhecimento/livros/l5", "/conhecimento/livros/l6", "/conhecimento/livros/l7"]);
  });

  it("cada livro tem a linha do status: desde quando, páginas ou estrelas com a data", () => {
    renderizar();
    expect(within(secao("Lendo")).getByText("Desde 02/12/2026")).toBeInTheDocument();
    expect(within(secao("Quero ler")).getByText("576 páginas")).toBeInTheDocument();
    const lido = within(secao("Lidos")).getByRole("link", { name: /Meditações/ });
    expect(within(lido).getByRole("img", { name: "Nota 5 de 5" })).toBeInTheDocument();
    expect(lido).toHaveTextContent("28/11/2026");
    expect(lido).toHaveTextContent("Marco Aurélio");
  });

  it("fechar uma seção é lembrado, e seção sem livro some", () => {
    const { unmount } = renderizar();
    fireEvent.click(screen.getByRole("button", { name: "Lidos · 3" }));
    expect(screen.queryByRole("link", { name: /Meditações/ })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem("flow.conhecimento.livros.fechados")!)).toEqual(["concluido"]);
    unmount();
    mockPaginas([BREVIDADE, MEDITACOES]);
    renderizar();
    expect(screen.getByRole("button", { name: "Lidos · 1" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Quero ler" })).not.toBeInTheDocument();
  });

  it("busca e assunto valem para as três vistas; só aparecem assuntos com livro", () => {
    renderizar();
    expect(screen.queryByRole("button", { name: "Sem livro nenhum" })).not.toBeInTheDocument();
    buscar("seneca");
    fireEvent.click(screen.getByRole("button", { name: "Filosofia" }));
    const conferir = () => {
      expect(screen.getByRole("link", { name: /Cartas a Lucílio/ })).toBeInTheDocument();
      expect(screen.getByRole("link", { name: /brevidade/ })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /Meditações/ })).not.toBeInTheDocument();
    };
    conferir();
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    conferir();
    fireEvent.click(screen.getByRole("button", { name: "Tabela" }));
    conferir();
    fireEvent.click(screen.getByRole("button", { name: "Finanças" }));
    expect(screen.getByText("Nenhum livro com esses filtros.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Todos" }));
    expect(screen.getByRole("link", { name: /brevidade/ })).toBeInTheDocument();
    expect(localStorage.getItem("flow.conhecimento.livros.vista")).toBe("tabela");
  });

  it("no Quadro, soltar em Lendo muda o status", () => {
    const api = mockPaginas();
    localStorage.setItem("flow.conhecimento.livros.vista", "quadro");
    renderizar();
    const carta = screen.getByRole("link", { name: /Investidor/ }).closest("[draggable='true']")!;
    const coluna = secao("Lendo");
    const dataTransfer = { setData: vi.fn(), getData: vi.fn(() => ""), effectAllowed: "", dropEffect: "" };
    fireEvent.dragStart(carta, { dataTransfer });
    fireEvent.dragOver(coluna, { dataTransfer });
    fireEvent.drop(coluna, { dataTransfer });
    expect(api.atualizar).toHaveBeenCalledWith("l3", { status: "em_andamento" });
  });

  it("no celular não há Quadro, e a vista salva vira a Estante", () => {
    vi.mocked(useIsMobile).mockReturnValue(true);
    localStorage.setItem("flow.conhecimento.livros.vista", "quadro");
    renderizar();
    expect(screen.queryByRole("button", { name: "Quadro" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Lendo · 2" })).toBeInTheDocument();
  });

  it("a Tabela tem as sete colunas, com a contagem de frases", () => {
    localStorage.setItem("flow.conhecimento.livros.vista", "tabela");
    renderizar();
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Livro", "Autor", "Páginas", "Status", "Nota", "Terminou", "Frases"]);
    const celulas = (nome: RegExp) => within(screen.getByRole("row", { name: nome })).getAllByRole("cell").map((c) => c.textContent);
    expect(celulas(/Meditações/).slice(0, 3)).toEqual(["Marco Aurélio", "256", "Lido"]);
    expect(celulas(/Meditações/).slice(4)).toEqual(["28/11/2026", "2"]);
    expect(within(screen.getByRole("row", { name: /Meditações/ })).getByRole("img", { name: "Nota 5 de 5" })).toBeInTheDocument();
    expect(celulas(/Porquê/)[1]).toBe("1.200");
    expect(celulas(/Casmurro/)[0]).toBe("—");
    expect(celulas(/Cartas/)).toEqual(["Sêneca", "720", "Quero ler", "—", "—", "0"]);
  });

  it("na Tabela, só número e data saem na fonte de número, e o título comprido corta", () => {
    localStorage.setItem("flow.conhecimento.livros.vista", "tabela");
    renderizar();
    const linha = within(screen.getByRole("row", { name: /Meditações/ }));
    expect(linha.getAllByRole("cell").map((c) => c.classList.contains("tabular-nums"))).toEqual([false, true, false, false, true, true]);
    expect(linha.getByRole("link", { name: "Meditações" })).toHaveClass("block", "max-w-xs", "truncate");
  });

  it("sem livros mostra o vazio com Novo livro", () => {
    mockPaginas(FRASES);
    renderizar();
    expect(screen.getByText("Nenhum livro ainda")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Novo livro" }));
    expect(screen.getByRole("dialog", { name: "Novo livro" })).toBeInTheDocument();
  });

  it("falha ao ler não diz que não há livros, e Tentar de novo lê outra vez", async () => {
    const api = mockPaginas([], { erro: true });
    renderizar();
    expect(screen.getByText("Não deu para carregar")).toBeInTheDocument();
    expect(screen.queryByText(/^Nenhum livro/)).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    });
    expect(api.recarregar).toHaveBeenCalledTimes(1);
  });

  it("o menu abre os Assuntos", async () => {
    renderizar();
    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Assuntos" }));
    expect(screen.getByRole("dialog", { name: "Assuntos" })).toBeInTheDocument();
  });
});

describe("Novo livro", () => {
  const HABITOS = achado({ chave: "/works/OL2W", title: "Meditações", author: "Marco Aurélio", ano: 2019, paginas: 256, capa: null });
  const PODER = achado({});

  function abrir() {
    const tela = renderizar();
    fireEvent.click(screen.getByRole("button", { name: "Novo livro" }));
    return tela;
  }
  const digitar = (texto: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Nome do livro ou autor" }), { target: { value: texto } });
  const janela = () => screen.getByRole("dialog", { name: "Novo livro" });
  const semJanela = () => expect(screen.queryByRole("dialog", { name: "Novo livro" })).not.toBeInTheDocument();
  const entraEm = (nome: string) => fireEvent.click(within(screen.getByRole("group", { name: "Entra em" })).getByRole("button", { name: nome }));
  const escolher = () => fireEvent.click(screen.getByRole("button", { name: "Escolher O Poder do Hábito" }));
  /** O que o toast ofereceu em "Abrir". */
  const clicarEmAbrir = (mock: typeof toast.success) => {
    const acao = vi.mocked(mock).mock.calls[0][1]!.action as { label: string; onClick: () => void };
    expect(acao.label).toBe("Abrir");
    act(() => acao.onClick());
  };

  it("o foco começa na busca, e Quero ler é o padrão", () => {
    abrir();
    expect(screen.getByRole("searchbox", { name: "Nome do livro ou autor" })).toHaveFocus();
    expect(within(screen.getByRole("group", { name: "Entra em" })).getByRole("button", { name: "Quero ler" })).toHaveAttribute("aria-pressed", "true");
  });

  it("mostra os resultados com capa, autor, ano e páginas, sem mandar o endereço de origem", () => {
    mockBusca({ livros: [PODER] });
    abrir();
    digitar("hábito");
    const item = within(janela()).getByRole("listitem");
    expect(item).toHaveTextContent("O Poder do Hábito");
    expect(item).toHaveTextContent("Charles Duhigg · 2012 · 408 páginas");
    const capa = item.querySelector("img")!;
    expect(capa).toHaveAttribute("src", "https://covers.openlibrary.org/b/id/77-M.jpg?default=false");
    expect(capa).toHaveAttribute("loading", "lazy");
    expect(capa).toHaveAttribute("referrerpolicy", "no-referrer");
    fireEvent.error(capa);
    expect(item.querySelector("img")).toBeNull();
  });

  it("livro repetido diz onde está e abre a página dele", () => {
    mockBusca({ livros: [HABITOS] });
    abrir();
    digitar("meditações");
    expect(within(janela()).queryByRole("button", { name: /^Escolher/ })).not.toBeInTheDocument();
    fireEvent.click(within(janela()).getByRole("button", { name: /Já está em Lidos/ }));
    semJanela();
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/livros/l5");
  });

  it("Escolher como Lido mostra Adicionando…, não deixa fechar e avisa com Abrir", async () => {
    const api = mockNovoLivro();
    const gravacao = adiado<Pagina | null>();
    api.adicionar.mockReturnValue(gravacao.promessa);
    mockBusca({ livros: [PODER, HABITOS] });
    abrir();
    digitar("hábito");
    entraEm("Lido");
    escolher();
    expect(api.adicionar).toHaveBeenCalledWith(PODER, "concluido");
    expect(screen.getByRole("button", { name: "Adicionando…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Já está em Lidos/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Preencher à mão" })).toBeDisabled();
    fireEvent.keyDown(janela(), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(janela()).toBeInTheDocument();

    await act(async () => gravacao.resolver(pagina({ id: "novo", title: "O Poder do Hábito", status: "concluido" })));
    semJanela();
    expect(toast.success).toHaveBeenCalledWith("«O Poder do Hábito» entrou na estante.", expect.anything());
    clicarEmAbrir(toast.success);
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/livros/novo");
  });

  it("se o livro já existia, o aviso diz onde está em vez de dizer que entrou", async () => {
    const api = mockNovoLivro();
    api.adicionar.mockResolvedValue(MEDITACOES);
    mockBusca({ livros: [PODER] });
    abrir();
    digitar("hábito");
    await act(async () => escolher());
    semJanela();
    expect(toast.success).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith("«Meditações» já está em Lidos.", expect.anything());
    clicarEmAbrir(toast.info);
    expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/livros/l5");
  });

  it("se a gravação falha, a janela fica aberta", async () => {
    mockBusca({ livros: [PODER] });
    abrir();
    digitar("hábito");
    await act(async () => escolher());
    expect(janela()).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Escolher O Poder do Hábito" })).toBeEnabled();
  });

  it("o primeiro livro da estante não derruba a janela no meio da gravação", () => {
    mockPaginas([]);
    const api = mockNovoLivro();
    api.adicionar.mockReturnValue(new Promise<Pagina | null>(() => {}));
    mockBusca({ livros: [PODER] });
    const { rerender } = abrir();
    digitar("hábito");
    escolher();
    // A lista já tem o livro novo antes de a gravação devolver.
    mockPaginas([pagina({ id: "novo", title: "Outro" })]);
    rerender(arvore());
    expect(screen.getByRole("button", { name: "Adicionando…" })).toBeInTheDocument();
  });

  it("buscando avisa, sem dizer que não achou", () => {
    mockBusca({ estado: "buscando" });
    abrir();
    digitar("hábito");
    expect(within(janela()).getByRole("status")).toHaveTextContent("Buscando…");
    expect(janela()).not.toHaveTextContent("Nada encontrado");
  });

  it("erro na busca oferece tentar de novo e preencher à mão", () => {
    const tentar = mockBusca({ estado: "erro" });
    abrir();
    digitar("hábito");
    expect(within(janela()).getByRole("status")).toHaveTextContent("A busca de livros não respondeu");
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(tentar).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Preencher à mão" })).toBeEnabled();
  });

  it("nada encontrado diz isso e oferece preencher à mão", () => {
    abrir();
    digitar("xyzw");
    expect(within(janela()).getByRole("status")).toHaveTextContent("Nada encontrado com esse nome.");
    expect(screen.getByRole("button", { name: "Preencher à mão" })).toBeEnabled();
  });

  it("Preencher à mão cria com o que foi digitado e abre a página no título", async () => {
    const api = mockNovoLivro();
    api.aMao.mockResolvedValue(pagina({ id: "mao", title: "Meu livro" }));
    abrir();
    digitar("  Meu livro ");
    entraEm("Lendo");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Preencher à mão" }));
    });
    expect(api.aMao).toHaveBeenCalledWith("Meu livro", "em_andamento");
    await waitFor(() => expect(screen.getByTestId("endereco")).toHaveTextContent("/conhecimento/livros/mao"));
    expect(screen.getByTestId("estado")).toHaveTextContent('{"focoNoTitulo":true}');
  });

  it("reabrir começa do zero", () => {
    abrir();
    digitar("hábito");
    entraEm("Lido");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("button", { name: "Novo livro" }));
    expect(screen.getByRole("searchbox", { name: "Nome do livro ou autor" })).toHaveValue("");
    expect(within(screen.getByRole("group", { name: "Entra em" })).getByRole("button", { name: "Quero ler" })).toHaveAttribute("aria-pressed", "true");
  });
});

describe("Capa e estrelas", () => {
  const urlDe = (src: string | null) => src ?? undefined;

  it("sem capa ou com a imagem quebrada, título e autor; a imagem de fora não manda o endereço de origem", () => {
    const { container, rerender } = render(<CapaDoLivro pagina={{ title: "Ensaios", author: null, cover: null }} urlDe={urlDe} />);
    expect(container).toHaveTextContent("Ensaios");
    expect(container.querySelector("img")).toBeNull();
    rerender(<CapaDoLivro pagina={{ title: "Ensaios", author: "Montaigne", cover: "https://exemplo.com/c.jpg" }} urlDe={urlDe} />);
    const img = container.querySelector("img")!;
    expect(img).toHaveAttribute("referrerpolicy", "no-referrer");
    expect(container).not.toHaveTextContent("Ensaios");
    fireEvent.error(img);
    expect(container.querySelector("img")).toBeNull();
    expect(container).toHaveTextContent("Montaigne");
  });

  it("com onMudar são cinco botões, e tocar na estrela marcada tira a nota", () => {
    const onMudar = vi.fn();
    render(<Estrelas valor={3} onMudar={onMudar} />);
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["1 estrela", "2 estrelas", "3 estrelas", "4 estrelas", "5 estrelas"]);
    expect(screen.getByRole("button", { name: "3 estrelas" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "5 estrelas" }));
    expect(onMudar).toHaveBeenLastCalledWith(5);
    fireEvent.click(screen.getByRole("button", { name: "3 estrelas" }));
    expect(onMudar).toHaveBeenLastCalledWith(null);
  });

  it("sem onMudar é só a leitura da nota, e sem nota não há nada", () => {
    const { container, rerender } = render(<Estrelas valor={4} />);
    expect(screen.getByRole("img", { name: "Nota 4 de 5" })).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    rerender(<Estrelas valor={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});
