import { useState } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useIsMobile } from "@/hooks/use-mobile";
import { FormularioDaFrase } from "@/modules/conhecimento/components/FormularioDaFrase";
import type { EditorDeTexto } from "@/modules/conhecimento/editor/EditorDeTexto";
import { useArquivos } from "@/modules/conhecimento/hooks/useArquivos";
import { useAssuntos } from "@/modules/conhecimento/hooks/useAssuntos";
import { useCitacoes } from "@/modules/conhecimento/hooks/useCitacoes";
import { usePagina } from "@/modules/conhecimento/hooks/usePagina";
import { usePaginas } from "@/modules/conhecimento/hooks/usePaginas";
import type { DadosDaFrase } from "@/modules/conhecimento/lib/frases";
import type { CamposDaPagina, Citacao, Link, NovaPagina, Pagina, PaginaCompleta } from "@/modules/conhecimento/lib/tipos";
import PaginaPage from "@/modules/conhecimento/pages/Pagina";

// A página do livro e as frases que vieram dele, com os hooks do módulo no lugar do banco. Os hooks de mentira
// guardam o que foi gravado, como os de verdade: a mudança aparece na hora e, com erro, volta.

vi.mock("@/modules/conhecimento/hooks/usePaginas", () => ({ usePaginas: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useAssuntos", () => ({ useAssuntos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useArquivos", () => ({ useArquivos: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/usePagina", () => ({ usePagina: vi.fn() }));
vi.mock("@/modules/conhecimento/hooks/useCitacoes", () => ({ useCitacoes: vi.fn() }));
// Sem faculdade: a matéria tem o teste dela, e este não fala com o banco.
vi.mock("@/modules/conhecimento/hooks/useMaterias", () => ({ useMaterias: () => ({ materias: [] }) }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

type PropsDoEditor = Parameters<typeof EditorDeTexto>[0];
const editorMock = vi.hoisted(() => ({ props: null as PropsDoEditor | null }));
vi.mock("@/modules/conhecimento/editor/EditorDeTexto", async () => {
  const React = await import("react");
  function EditorDeTexto(props: PropsDoEditor) {
    editorMock.props = props;
    return React.createElement("textarea", { "aria-label": "Texto da página", defaultValue: props.markdown });
  }
  return { EditorDeTexto };
});

const pagina = (over: Partial<Pagina>): Pagina => ({
  id: "p", kind: "nota", title: "Página", subject_id: null, tags: [], cover: null, source: null, status: null,
  url: null, author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  college_course_id: null, class_day: null, completed_at: null, created_at: "2026-12-01T10:00:00", updated_at: "2026-12-01T10:00:00", ...over,
});
const inteira = (p: Pagina, content = ""): PaginaCompleta => ({ ...p, content });

const LIVRO = pagina({
  id: "l1", kind: "livro", title: "Meditações", author: "Marco Aurélio", status: "concluido", rating: 4, pages: 256,
  started_on: "2026-11-03", finished_on: "2026-11-28", subject_id: "a1", tags: ["estoicismo"],
});
const CONTEUDO = pagina({ id: "c1", kind: "conteudo", title: "25 mandamentos", source: "video", status: "quero" });
const frase = (over: Partial<Pagina>) => pagina({ kind: "frase", source_note_id: "l1", ...over });
const COLMEIA = frase({ id: "f1", title: "Colmeia", quote: "O que não é bom para a colmeia não é bom para a abelha.", place: "118" });
const MENTE = frase({ id: "f2", title: "Mente", quote: "Você tem poder sobre a sua mente.\nNão sobre os acontecimentos.", place: "9" });
const SOLTA = frase({ id: "f3", title: "Solta", quote: "Sem página." });
const NOTA = pagina({ id: "n1", title: "Alfa" });

type Mudanca = Partial<CamposDaPagina>;

/** A página aberta: `atualizar` mostra a mudança na hora e, se a gravação falhar, desfaz. */
function mockPagina(inicial: PaginaCompleta, { doBanco = {}, ...over }: { doBanco?: Partial<Pagina> } & Record<string, unknown> = {}) {
  const api = {
    atualizar: vi.fn(async (_c: Mudanca): Promise<boolean> => true),
    renomear: vi.fn(async (): Promise<string | null> => null),
    mudarTipo: vi.fn(async () => true), excluir: vi.fn(async () => true),
    mudarTexto: vi.fn(), salvarAgora: vi.fn(async () => {}), resolverConflito: vi.fn(async () => {}), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(usePagina).mockImplementation(() => {
    const [p, setP] = useState<PaginaCompleta | null>(inicial);
    return {
      loading: false, naoExiste: false, erroAoCarregar: false, estado: "salvo", versaoDoTexto: 0, conflito: null, ...api, ...over,
      pagina: p,
      atualizar: async (campos: Mudanca) => {
        const antes = p;
        setP((x) => x && { ...x, ...campos });
        const ok = await api.atualizar(campos);
        setP((x) => (ok ? x && { ...x, ...doBanco } : antes));
        return ok;
      },
    } as unknown as ReturnType<typeof usePagina>;
  });
  return api;
}

/** A página como está, sem guardar mudança: para trocar a página aberta e desenhar de novo. */
const abrirParada = (p: PaginaCompleta, over: Record<string, unknown> = {}) =>
  vi.mocked(usePagina).mockReturnValue({
    pagina: p, loading: false, naoExiste: false, erroAoCarregar: false, estado: "salvo", versaoDoTexto: 0, conflito: null, ...over,
  } as unknown as ReturnType<typeof usePagina>);

/** A lista de páginas: a criada entra nela, como no hook de verdade. */
function mockPaginas(lista: Pagina[], links: Link[] = [], over: Record<string, unknown> = {}) {
  const criar = vi.fn(async (n: NovaPagina): Promise<Pagina | null> => {
    const { title, ...campos } = n;
    return pagina({ ...campos, id: `nova-${criar.mock.calls.length}`, title: typeof title === "function" ? title([]) : title });
  });
  const recarregar = vi.fn(async () => {});
  const previa = vi.fn(async () => null);
  vi.mocked(usePaginas).mockImplementation(() => {
    const [paginas, setPaginas] = useState(lista);
    return {
      paginas, links, loading: false, recarregar, previa, atualizar: vi.fn(), buscar: vi.fn(),
      criar: async (n: NovaPagina) => {
        const nova = await criar(n);
        if (nova) setPaginas((l) => [nova, ...l]);
        return nova;
      },
      ...over,
    } as unknown as ReturnType<typeof usePaginas>;
  });
  return { criar };
}

function mockCitacoes(over: Record<string, unknown> = {}) {
  vi.mocked(useCitacoes).mockReturnValue({
    citadoEm: [], mencoes: [], loading: false, ligar: vi.fn(async () => true), recarregar: vi.fn(), ...over,
  } as unknown as ReturnType<typeof useCitacoes>);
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

function adiado<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((ok) => (resolver = ok));
  return { promessa, resolver };
}

const Endereco = () => <output data-testid="endereco">{useLocation().pathname}</output>;
const arvore = (caminho = "/conhecimento/livros/l1") => (
  <MemoryRouter initialEntries={[caminho]}>
    <Routes>
      {["notas", "aprendizado", "livros", "frases"].map((tela) => (
        <Route key={tela} path={`/conhecimento/${tela}/:id`} element={<PaginaPage />} />
      ))}
      <Route path="*" element={null} />
    </Routes>
    <Endereco />
  </MemoryRouter>
);
const renderizar = (caminho?: string) => render(arvore(caminho));

const endereco = () => screen.getByTestId("endereco");
const campos = () => screen.getByRole("group", { name: "Campos da página" });
const campo = (nome: string) => screen.getByLabelText<HTMLInputElement>(nome);
const lateral = () => screen.getByRole("complementary", { name: "Ligações da página" });
/** Escreve num campo e sai dele. */
const preencher = async (el: HTMLElement, valor: string) => {
  fireEvent.focus(el);
  fireEvent.change(el, { target: { value: valor } });
  await act(async () => {
    fireEvent.blur(el);
  });
};
const clicar = async (el: HTMLElement) => {
  await act(async () => {
    fireEvent.click(el);
  });
};
/** O app sai da frente (outra aba, ou o telefone), sem o campo perder o foco. */
const esconder = async () => {
  Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
  try {
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  } finally {
    delete (document as unknown as Record<string, unknown>).visibilityState;
  }
};
const abrirExcluir = async () => {
  fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Excluir" }));
  return screen.findByRole("alertdialog");
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  // Em São Paulo ainda é dia 22.
  vi.setSystemTime(new Date("2026-12-23T01:00:00Z"));
  localStorage.clear();
  vi.clearAllMocks();
  editorMock.props = null;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
  vi.mocked(useIsMobile).mockReturnValue(false);
  vi.mocked(useAssuntos).mockReturnValue({
    assuntos: [{ id: "a1", name: "Filosofia", position: 0 }], loading: false, criar: vi.fn(async () => null),
  } as unknown as ReturnType<typeof useAssuntos>);
  mockPaginas([LIVRO]);
  mockCitacoes();
  mockArquivos();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Página do livro", () => {
  it("mostra a capa em pé, o título, o autor e os campos do livro", async () => {
    mockPagina(inteira({ ...LIVRO, cover: "https://capas.exemplo/1.jpg" }));
    renderizar();
    expect(document.querySelector("img")).toHaveAttribute("src", "https://capas.exemplo/1.jpg");
    expect(screen.getByRole("button", { name: "Trocar capa" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remover capa" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Adicionar capa" })).not.toBeInTheDocument();
    expect(campo("Título da página")).toHaveValue("Meditações");
    expect(campo("Autor")).toHaveValue("Marco Aurélio");

    const status = within(campos()).getByRole("group", { name: "Status" });
    expect(within(status).getAllByRole("button").map((b) => b.textContent)).toEqual(["Quero ler", "Lendo", "Lido"]);
    expect(within(status).getByRole("button", { pressed: true })).toHaveTextContent("Lido");
    for (const rotulo of ["Status", "Sua nota", "Páginas", "Começou", "Terminou", "Assunto", "Tags", "Criado em"]) {
      expect(within(campos()).getByText(rotulo)).toBeInTheDocument();
    }
    expect(within(campos()).getByRole("button", { name: "4 estrelas" })).toHaveAttribute("aria-pressed", "true");
    expect(campo("Páginas")).toHaveValue("256");
    expect(campo("Começou")).toHaveValue("2026-11-03");
    expect(campo("Terminou")).toHaveValue("2026-11-28");
    expect(within(campos()).getByRole("button", { name: "Assunto" })).toHaveTextContent("Filosofia");
    expect(within(campos()).getByText("estoicismo")).toBeInTheDocument();
    expect(within(campos()).getByText("01/12/2026")).toBeInTheDocument();
    expect(within(campos()).queryByText("Fonte")).not.toBeInTheDocument();
    expect(within(campos()).queryByText("Link")).not.toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("button", { name: "Mais opções" }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: "Excluir" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Mudar para/ })).not.toBeInTheDocument();
  });

  it("um livro sem nada preenchido mostra a capa tipográfica, Adicionar capa e os campos vazios", () => {
    mockPagina(inteira(pagina({ id: "l1", kind: "livro", title: "Dom Casmurro", status: "quero" })));
    renderizar();
    expect(document.querySelector("img")).toBeNull();
    // O título na capa desenhada, fora do campo do título e do caminho.
    expect(screen.getAllByText("Dom Casmurro").some((el) => el.closest('[aria-hidden="true"]'))).toBe(true);
    expect(screen.getAllByRole("button", { name: "Adicionar capa" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Remover capa" })).not.toBeInTheDocument();
    expect(campo("Autor")).toHaveValue("");
    expect(campo("Páginas")).toHaveValue("");
    expect(within(campos()).queryByRole("button", { name: /estrela/, pressed: true })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Frases deste livro · 0" })).toBeInTheDocument();
  });

  it("trocar e remover a capa apagam a antiga do armazenamento", async () => {
    const arquivos = mockArquivos();
    const api = mockPagina(inteira({ ...LIVRO, cover: "flow-arquivo:u/velha.png" }));
    renderizar();
    const arquivo = new File(["x"], "capa.png", { type: "image/png" });
    await clicar(screen.getByRole("button", { name: "Trocar capa" }));
    await act(async () => {
      fireEvent.paste(screen.getByRole("textbox", { name: "Imagem ou link da imagem" }), { clipboardData: { files: [arquivo], items: [], getData: () => "" } });
    });
    expect(arquivos.enviar).toHaveBeenCalledWith(arquivo);
    expect(api.atualizar).toHaveBeenLastCalledWith({ cover: "flow-arquivo:u/nova.png" });
    expect(arquivos.apagar).toHaveBeenLastCalledWith("flow-arquivo:u/velha.png");
    await clicar(screen.getByRole("button", { name: "Remover capa" }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ cover: null });
    expect(arquivos.apagar).toHaveBeenLastCalledWith("flow-arquivo:u/nova.png");
    expect(screen.getByRole("button", { name: "Adicionar capa" })).toBeInTheDocument();
  });

  it("Começou aparece em Lendo e Lido, Terminou só em Lido, e o status mostra as datas do banco", async () => {
    const api = mockPagina(inteira(pagina({ id: "l1", kind: "livro", title: "Mindset", status: "quero", finished_on: "2020-01-01" })), {
      doBanco: { started_on: "2026-12-22" },
    });
    renderizar();
    expect(screen.queryByLabelText("Começou")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Terminou")).not.toBeInTheDocument();
    await clicar(screen.getByRole("button", { name: "Lendo" }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ status: "em_andamento" });
    expect(campo("Começou")).toHaveValue("2026-12-22");
    expect(screen.queryByLabelText("Terminou")).not.toBeInTheDocument();
    await clicar(screen.getByRole("button", { name: "Lido" }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ status: "concluido" });
    expect(campo("Terminou")).toHaveValue("2020-01-01");
    // Tocar no status que já vale não grava de novo.
    await clicar(screen.getByRole("button", { name: "Lido" }));
    expect(api.atualizar).toHaveBeenCalledTimes(2);
  });

  it("a nota muda pela estrela, e tocar na marcada tira", async () => {
    const api = mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "2 estrelas" }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ rating: 2 });
    await clicar(screen.getByRole("button", { name: "2 estrelas" }));
    expect(api.atualizar).toHaveBeenLastCalledWith({ rating: null });
    expect(screen.queryByRole("button", { name: /estrela/, pressed: true })).not.toBeInTheDocument();
  });

  it("Páginas: fora da faixa mostra o erro e não grava; apagar manda nulo", async () => {
    const api = mockPagina(inteira(LIVRO));
    renderizar();
    const paginas = campo("Páginas");
    for (const errado of ["0", "20001", "abc", "3.5", "-4"]) {
      await preencher(paginas, errado);
      expect(screen.getByRole("alert")).toHaveTextContent("As páginas vão de 1 a 20.000.");
      expect(paginas).toHaveValue(errado);
      expect(paginas).toBeInvalid();
    }
    // Esc desiste: volta o número gravado.
    fireEvent.keyDown(paginas, { key: "Escape" });
    expect(paginas).toHaveValue("256");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(api.atualizar).not.toHaveBeenCalled();

    await preencher(paginas, " 1.200 ");
    expect(api.atualizar).toHaveBeenLastCalledWith({ pages: 1200 });
    await preencher(paginas, "20000");
    expect(api.atualizar).toHaveBeenLastCalledWith({ pages: 20000 });
    await preencher(paginas, "");
    expect(api.atualizar).toHaveBeenLastCalledWith({ pages: null });
    expect(api.atualizar).toHaveBeenCalledTimes(3);
  });

  it("Autor: Enter grava uma vez, Esc desiste, apagar manda nulo, e sair sem mudar não grava", async () => {
    const api = mockPagina(inteira(LIVRO));
    renderizar();
    const autor = campo("Autor");
    expect(autor).toHaveAttribute("maxlength", "200");
    act(() => autor.focus());
    act(() => autor.blur());
    await preencher(autor, "  Marco Aurélio ");
    expect(autor).toHaveValue("Marco Aurélio");
    act(() => autor.focus());
    fireEvent.change(autor, { target: { value: "Outro" } });
    fireEvent.keyDown(autor, { key: "Escape" });
    expect(autor).toHaveValue("Marco Aurélio");
    expect(autor).not.toHaveFocus();
    expect(api.atualizar).not.toHaveBeenCalled();

    act(() => autor.focus());
    fireEvent.change(autor, { target: { value: " Marcus Aurelius " } });
    await act(async () => {
      fireEvent.keyDown(autor, { key: "Enter" });
    });
    expect(autor).not.toHaveFocus();
    expect(api.atualizar.mock.calls).toEqual([[{ author: "Marcus Aurelius" }]]);
    await preencher(autor, "   ");
    expect(api.atualizar).toHaveBeenLastCalledWith({ author: null });
    expect(autor).toHaveValue("");
  });

  it("uma falha ao gravar volta o campo ao que era", async () => {
    const api = mockPagina(inteira(LIVRO));
    api.atualizar.mockResolvedValue(false);
    renderizar();
    await preencher(campo("Autor"), "Outro");
    await preencher(campo("Páginas"), "10");
    await preencher(campo("Terminou"), "2026-12-01");
    expect(campo("Autor")).toHaveValue("Marco Aurélio");
    expect(campo("Páginas")).toHaveValue("256");
    expect(campo("Terminou")).toHaveValue("2026-11-28");
  });

  it("as datas vão até hoje em São Paulo, e Terminou não vem antes de Começou", async () => {
    const api = mockPagina(inteira(LIVRO));
    renderizar();
    expect(campo("Começou")).toHaveAttribute("max", "2026-12-22");
    expect(campo("Terminou")).toHaveAttribute("max", "2026-12-22");
    await preencher(campo("Terminou"), "2026-11-02");
    expect(screen.getByRole("alert")).toHaveTextContent("Terminou não pode ser antes de Começou.");
    expect(campo("Terminou")).toHaveValue("2026-11-02");
    await preencher(campo("Terminou"), "2026-12-23");
    expect(screen.getByRole("alert")).toHaveTextContent("A data não pode ser depois de hoje.");
    expect(api.atualizar).not.toHaveBeenCalled();
    // Outro campo grava mesmo com o erro na tela.
    await preencher(campo("Páginas"), "300");
    expect(api.atualizar).toHaveBeenLastCalledWith({ pages: 300 });
    await preencher(campo("Terminou"), "2026-12-22");
    expect(api.atualizar).toHaveBeenLastCalledWith({ finished_on: "2026-12-22" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await preencher(campo("Começou"), "");
    expect(api.atualizar).toHaveBeenLastCalledWith({ started_on: null });
  });

  it("a data só grava ao sair do campo, e inteira", async () => {
    const api = mockPagina(inteira(LIVRO));
    renderizar();
    const terminou = campo("Terminou");
    act(() => terminou.focus());
    // Digitar o ano passa por 0002, 0020 e 0202, que o navegador já dá como datas.
    for (const parcial of ["0002-12-05", "0020-12-05", "0202-12-05", "2026-12-05"]) fireEvent.change(terminou, { target: { value: parcial } });
    expect(api.atualizar).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.keyDown(terminou, { key: "Enter" });
    });
    expect(api.atualizar.mock.calls).toEqual([[{ finished_on: "2026-12-05" }]]);

    await preencher(terminou, "0026-12-05");
    expect(screen.getByRole("alert")).toHaveTextContent("Complete a data.");
    // Só o dia preenchido: o navegador diz que o valor é vazio, mas não é apagar.
    Object.defineProperty(terminou, "validity", { configurable: true, value: { badInput: true } });
    await preencher(terminou, "");
    expect(screen.getByRole("alert")).toHaveTextContent("Complete a data.");
    expect(api.atualizar).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(terminou, { key: "Escape" });
    expect(terminou).toHaveValue("2026-12-05");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("a data recusada pela outra é conferida de novo quando a outra grava", () => {
    const ORDEM = "Terminou não pode ser antes de Começou.";
    const HOJE_NAS_DUAS = { ...LIVRO, started_on: "2026-12-22", finished_on: "2026-12-22" };

    it("Terminou primeiro, depois Começou: as duas gravam, uma vez cada", async () => {
      const api = mockPagina(inteira(HOJE_NAS_DUAS));
      renderizar();
      await preencher(campo("Terminou"), "2020-03-10");
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      await preencher(campo("Começou"), "2020-02-01");
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }], [{ finished_on: "2020-03-10" }]]);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(campo("Começou")).toHaveValue("2020-02-01");
      expect(campo("Terminou")).toHaveValue("2020-03-10");
      // Entrar e sair depois não grava de novo.
      await preencher(campo("Terminou"), "2020-03-10");
      expect(api.atualizar).toHaveBeenCalledTimes(2);
    });

    it("Começou primeiro, depois Terminou", async () => {
      const api = mockPagina(inteira(LIVRO));
      renderizar();
      await preencher(campo("Começou"), "2026-12-10");
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      await preencher(campo("Terminou"), "2026-12-20");
      expect(api.atualizar.mock.calls).toEqual([[{ finished_on: "2026-12-20" }], [{ started_on: "2026-12-10" }]]);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(campo("Começou")).toHaveValue("2026-12-10");
    });

    it("se a outra continua sem servir, ou o motivo é outro, a recusa fica", async () => {
      const api = mockPagina(inteira(HOJE_NAS_DUAS));
      renderizar();
      await preencher(campo("Terminou"), "2020-03-10");
      await preencher(campo("Começou"), "2020-05-01");
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      await preencher(campo("Terminou"), "2026-12-23");
      await preencher(campo("Começou"), "2020-04-01");
      expect(screen.getByRole("alert")).toHaveTextContent("A data não pode ser depois de hoje.");
      Object.defineProperty(campo("Terminou"), "validity", { configurable: true, value: { badInput: true } });
      await preencher(campo("Terminou"), "");
      await preencher(campo("Começou"), "2020-02-01");
      expect(screen.getByRole("alert")).toHaveTextContent("Complete a data.");
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-05-01" }], [{ started_on: "2020-04-01" }], [{ started_on: "2020-02-01" }]]);
    });

    it("espera a outra gravar; se ela falha e volta, a recusada não grava", async () => {
      const api = mockPagina(inteira(HOJE_NAS_DUAS));
      const { promessa, resolver } = adiado<boolean>();
      api.atualizar.mockReturnValueOnce(promessa);
      renderizar();
      await preencher(campo("Terminou"), "2020-03-10");
      await preencher(campo("Começou"), "2020-02-01");
      expect(campo("Começou")).toHaveValue("2020-02-01");
      // Passar pela recusada com o Tab, com a outra ainda a caminho, também não grava.
      act(() => campo("Terminou").focus());
      await act(async () => campo("Terminou").blur());
      expect(api.atualizar).toHaveBeenCalledTimes(1);
      await act(async () => {
        resolver(false);
        await promessa;
      });
      expect(campo("Começou")).toHaveValue("2026-12-22");
      expect(campo("Terminou")).toHaveValue("2020-03-10");
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }]]);
    });

    it("com o foco na recusada, ela só grava ao sair", async () => {
      const api = mockPagina(inteira(HOJE_NAS_DUAS));
      const { promessa, resolver } = adiado<boolean>();
      api.atualizar.mockReturnValueOnce(promessa);
      renderizar();
      await preencher(campo("Terminou"), "2020-03-10");
      await preencher(campo("Começou"), "2020-02-01");
      act(() => campo("Terminou").focus());
      await act(async () => {
        resolver(true);
        await promessa;
      });
      expect(api.atualizar).toHaveBeenCalledTimes(1);
      await act(async () => campo("Terminou").blur());
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }], [{ finished_on: "2020-03-10" }]]);
    });

    it("trocar de página com a outra a caminho não grava a recusada", async () => {
      const { promessa, resolver } = adiado<boolean>();
      const atualizar = vi.fn(() => promessa);
      abrirParada(inteira(HOJE_NAS_DUAS), { atualizar });
      const { rerender } = render(arvore());
      await preencher(campo("Terminou"), "2020-03-10");
      await preencher(campo("Começou"), "2020-02-01");
      abrirParada(inteira({ ...HOJE_NAS_DUAS, started_on: "2020-02-01" }), { atualizar });
      rerender(arvore());
      abrirParada(inteira({ ...LIVRO, id: "l2", title: "Cartas", started_on: "2019-01-01" }), { atualizar });
      rerender(arvore());
      await act(async () => {
        resolver(true);
        await promessa;
      });
      expect(campo("Título da página")).toHaveValue("Cartas");
      expect(atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }]]);
    });

    it("sair do Lido tira a conferência com Terminou: Começou grava, depois do status", async () => {
      const api = mockPagina(inteira(LIVRO));
      const { promessa, resolver } = adiado<boolean>();
      renderizar();
      await preencher(campo("Começou"), "2026-12-10");
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      api.atualizar.mockReturnValueOnce(promessa);
      await clicar(screen.getByRole("button", { name: "Lendo" }));
      // Com o status ainda a caminho, ele pode voltar a Lido, onde a data não vale.
      expect(api.atualizar.mock.calls).toEqual([[{ status: "em_andamento" }]]);
      await act(async () => {
        resolver(true);
        await promessa;
      });
      expect(api.atualizar.mock.calls).toEqual([[{ status: "em_andamento" }], [{ started_on: "2026-12-10" }]]);
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(campo("Começou")).toHaveValue("2026-12-10");
    });

    it("se o status não grava e volta a Lido, a recusa fica", async () => {
      const api = mockPagina(inteira(LIVRO));
      api.atualizar.mockResolvedValue(false);
      renderizar();
      await preencher(campo("Começou"), "2026-12-10");
      await clicar(screen.getByRole("button", { name: "Lendo" }));
      expect(screen.getByRole("button", { name: "Lido" })).toHaveAttribute("aria-pressed", "true");
      expect(api.atualizar.mock.calls).toEqual([[{ status: "em_andamento" }]]);
      expect(screen.getByRole("alert")).toHaveTextContent(ORDEM);
      expect(campo("Começou")).toHaveValue("2026-12-10");
    });
  });

  describe("o app escondido com um campo em foco", () => {
    const escrever = (el: HTMLElement, valor: string) => {
      act(() => el.focus());
      fireEvent.change(el, { target: { value: valor } });
    };

    it("grava o que já vale sem mexer no campo, e terminar e sair grava o resto uma vez", async () => {
      const api = mockPagina(inteira({ ...LIVRO, author: null }));
      renderizar();
      const autor = campo("Autor");
      escrever(autor, "Marco ");
      await esconder();
      expect(api.atualizar.mock.calls).toEqual([[{ author: "Marco" }]]);
      expect(autor).toHaveValue("Marco ");
      expect(autor).toHaveFocus();
      // Esconder de novo, sem ter escrito mais nada, não grava de novo.
      await esconder();
      fireEvent.change(autor, { target: { value: "Marco Aurélio" } });
      await act(async () => autor.blur());
      expect(api.atualizar.mock.calls).toEqual([[{ author: "Marco" }], [{ author: "Marco Aurélio" }]]);
      expect(autor).toHaveValue("Marco Aurélio");
    });

    it("com o app na frente, ou sem ter escrito nada, não grava", async () => {
      const api = mockPagina(inteira({ ...LIVRO, author: " Marco Aurélio" }));
      renderizar();
      act(() => campo("Autor").focus());
      await esconder();
      fireEvent.change(campo("Autor"), { target: { value: "Marco" } });
      await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
      expect(api.atualizar).not.toHaveBeenCalled();
    });

    it("esconder e perder o foco junto, com a gravação a caminho, grava uma vez", async () => {
      const api = mockPagina(inteira({ ...LIVRO, author: null }));
      const { promessa, resolver } = adiado<boolean>();
      api.atualizar.mockReturnValueOnce(promessa);
      renderizar();
      const autor = campo("Autor");
      escrever(autor, "Marco ");
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      try {
        // Os dois na mesma volta: a tela ainda não foi desenhada com o que o primeiro gravou.
        await act(async () => {
          document.dispatchEvent(new Event("visibilitychange"));
          autor.blur();
        });
      } finally {
        delete (document as unknown as Record<string, unknown>).visibilityState;
      }
      await act(async () => {
        resolver(true);
        await promessa;
      });
      expect(api.atualizar.mock.calls).toEqual([[{ author: "Marco" }]]);
      expect(autor).toHaveValue("Marco");
    });

    it("se a gravação falha, o que foi escrito fica no campo, e sair tenta de novo", async () => {
      const api = mockPagina(inteira({ ...LIVRO, author: null }));
      api.atualizar.mockResolvedValueOnce(false);
      renderizar();
      const autor = campo("Autor");
      escrever(autor, "Marco");
      await esconder();
      expect(autor).toHaveValue("Marco");
      await act(async () => autor.blur());
      expect(api.atualizar.mock.calls).toEqual([[{ author: "Marco" }], [{ author: "Marco" }]]);
      expect(autor).toHaveValue("Marco");
    });

    it("o que o campo recusaria não grava, e o erro só aparece ao sair", async () => {
      const api = mockPagina(inteira(LIVRO));
      renderizar();
      const terminou = campo("Terminou");
      const paginas = campo("Páginas");
      const casos: [HTMLInputElement, string, string][] = [
        [paginas, "20001", "As páginas vão de 1 a 20.000."],
        [terminou, "0202-12-05", "Complete a data."],
        [terminou, "2026-12-23", "A data não pode ser depois de hoje."],
        [terminou, "2026-11-02", "Terminou não pode ser antes de Começou."],
      ];
      for (const [el, valor, erro] of casos) {
        escrever(el, valor);
        await esconder();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(el).toHaveValue(valor);
        await act(async () => el.blur());
        expect(screen.getByRole("alert")).toHaveTextContent(erro);
        fireEvent.keyDown(el, { key: "Escape" });
      }
      // Pela metade, o navegador diz que o valor é vazio: não é apagar a data.
      Object.defineProperty(terminou, "validity", { configurable: true, value: { badInput: true } });
      escrever(terminou, "");
      await esconder();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(api.atualizar).not.toHaveBeenCalled();
    });

    it("a data inteira grava, e a recusada pela outra ainda espera a outra", async () => {
      const api = mockPagina(inteira(LIVRO));
      const { promessa, resolver } = adiado<boolean>();
      renderizar();
      await preencher(campo("Terminou"), "2020-03-10");
      api.atualizar.mockReturnValueOnce(promessa);
      escrever(campo("Começou"), "2020-02-01");
      await esconder();
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }]]);
      act(() => campo("Terminou").focus());
      await esconder();
      expect(api.atualizar).toHaveBeenCalledTimes(1);
      await act(async () => {
        resolver(true);
        await promessa;
      });
      await esconder();
      expect(api.atualizar.mock.calls).toEqual([[{ started_on: "2020-02-01" }], [{ finished_on: "2020-03-10" }]]);
    });

    it("sair da página com o campo aberto não grava: o valor poderia cair na seguinte", async () => {
      const atualizar = vi.fn(async () => true);
      abrirParada(inteira(LIVRO), { atualizar });
      const { rerender, unmount } = render(arvore());
      escrever(campo("Páginas"), "300");
      abrirParada(inteira({ ...LIVRO, id: "l2", title: "Cartas" }), { atualizar });
      rerender(arvore());
      expect(campo("Título da página")).toHaveValue("Cartas");
      expect(campo("Páginas")).toHaveValue("256");
      await esconder();
      unmount();
      await esconder();
      expect(atualizar).not.toHaveBeenCalled();
    });
  });

  it("uma data escondida pelo status não trava Começou", async () => {
    const api = mockPagina(inteira({ ...LIVRO, status: "em_andamento", finished_on: "2026-11-05" }));
    renderizar();
    await preencher(campo("Começou"), "2026-12-10");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(api.atualizar).toHaveBeenCalledWith({ started_on: "2026-12-10" });
  });

  it("excluir avisa das frases que ficam sem a origem, junto com quem cita", async () => {
    const cita: Citacao = { id: "n1", title: "Alfa", kind: "nota", trecho: "" };
    mockPaginas([LIVRO, COLMEIA, MENTE, NOTA]);
    const api = mockPagina(inteira(LIVRO));
    const primeira = renderizar();
    let dialogo = await abrirExcluir();
    expect(dialogo).toHaveTextContent("2 frases ficam sem a origem e guardam o autor.");
    expect(dialogo).not.toHaveTextContent("cita");
    await clicar(within(dialogo).getByRole("button", { name: "Excluir" }));
    expect(api.excluir).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(endereco()).toHaveTextContent(/^\/conhecimento\/livros$/));
    primeira.unmount();

    mockPaginas([LIVRO, COLMEIA, NOTA]);
    mockCitacoes({ citadoEm: [cita] });
    const segunda = renderizar();
    dialogo = await abrirExcluir();
    expect(dialogo).toHaveTextContent("1 página cita esta. Os links dela ficam sem destino.");
    expect(dialogo).toHaveTextContent("1 frase fica sem a origem e guarda o autor.");
    segunda.unmount();

    mockPaginas([LIVRO]);
    mockCitacoes();
    renderizar();
    expect(await abrirExcluir()).toHaveTextContent("Nenhuma página cita esta.");
  });

  it("enquanto as citações carregam, as frases de origem não contam como quem cita", async () => {
    mockPaginas([LIVRO, COLMEIA, NOTA], [{ from_note_id: "n1", to_title: "meditações" }]);
    mockCitacoes({ loading: true });
    mockPagina(inteira(LIVRO, "Reler [[Meditações]]."));
    renderizar();
    const dialogo = await abrirExcluir();
    expect(dialogo).toHaveTextContent("1 página cita esta.");
    expect(dialogo).toHaveTextContent("1 frase fica sem a origem");
  });

  describe("excluir sem ter lido tudo só afirma a contagem que tem", () => {
    const NAO_CONFERIU = "Não deu para conferir quem cita esta página.";
    const NINGUEM = "Nenhuma página cita esta.";

    it.each([
      ["as citações falharam", {}, { erro: true }],
      ["as citações carregam", {}, { loading: true }],
      ["a lista falhou", { erro: true }, {}],
      ["a lista carrega", { loading: true }, {}],
    ])("%s", async (_, lista, citacoes) => {
      mockPaginas([], [], lista);
      mockCitacoes(citacoes);
      mockPagina(inteira(LIVRO));
      renderizar();
      const dialogo = await abrirExcluir();
      expect(dialogo).toHaveTextContent(NAO_CONFERIU);
      expect(dialogo).not.toHaveTextContent(NINGUEM);
      // Excluir continua valendo: o aviso informa, não impede.
      expect(within(dialogo).getByRole("button", { name: "Excluir" })).toBeEnabled();
    });

    it("diz as frases que ficam sem a origem ao lado do que não conferiu", async () => {
      mockPaginas([LIVRO, COLMEIA, MENTE]);
      mockCitacoes({ erro: true });
      mockPagina(inteira(LIVRO));
      renderizar();
      const dialogo = await abrirExcluir();
      expect(dialogo).toHaveTextContent(`${NAO_CONFERIU} 2 frases ficam sem a origem e guardam o autor.`);
    });

    it("terminou de carregar com o aviso aberto: o texto passa a ser o certo", async () => {
      mockPaginas([LIVRO]);
      mockCitacoes({ loading: true });
      abrirParada(inteira(LIVRO));
      const { rerender } = render(arvore());
      const dialogo = await abrirExcluir();
      expect(dialogo).toHaveTextContent(NAO_CONFERIU);
      mockCitacoes({ citadoEm: [{ id: "n1", title: "Alfa", kind: "nota", trecho: "" }] });
      rerender(arvore());
      expect(dialogo).toHaveTextContent("1 página cita esta. Os links dela ficam sem destino.");
      expect(dialogo).not.toHaveTextContent(NAO_CONFERIU);
      mockCitacoes();
      rerender(arvore());
      expect(dialogo).toHaveTextContent(NINGUEM);
    });
  });

  it("endereço de livro que não existe oferece ir para Livros", () => {
    vi.mocked(usePagina).mockReturnValue({ pagina: null, naoExiste: true } as unknown as ReturnType<typeof usePagina>);
    renderizar("/conhecimento/livros/x");
    fireEvent.click(screen.getByRole("link", { name: "Ir para Livros" }));
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/livros$/);
  });
});

describe("Frases da origem", () => {
  const cartoes = (titulo: RegExp) => within(screen.getByRole("region", { name: titulo })).getAllByRole("button", { name: /“/ });

  it("no livro, na ordem da página, com o lugar e quantas páginas citam; clicar abre a frase", async () => {
    mockPaginas(
      [SOLTA, COLMEIA, LIVRO, MENTE, NOTA, frase({ id: "f9", title: "De outro", quote: "De outro livro.", source_note_id: "l2" })],
      [{ from_note_id: "n1", to_title: "mente" }, { from_note_id: "c1", to_title: "mente" }],
    );
    mockPagina(inteira(LIVRO));
    renderizar();
    expect(screen.getByRole("heading", { name: "Frases deste livro · 3" })).toBeInTheDocument();
    const lista = cartoes(/^Frases deste livro/);
    expect(lista.map((c) => c.textContent)).toEqual([
      expect.stringContaining("Você tem poder"), expect.stringContaining("colmeia"), expect.stringContaining("Sem página."),
    ]);
    expect(lista[0]).toHaveTextContent("p. 9");
    expect(lista[0]).toHaveTextContent("citada em 2");
    expect(lista[1]).toHaveTextContent("p. 118");
    expect(lista[2]).not.toHaveTextContent("p. ");
    await clicar(lista[0]);
    expect(endereco()).toHaveTextContent(/^\/conhecimento\/frases\/f2$/);
  });

  it("sem a lista de páginas, não diz que o livro tem 0 frases, e + Frase continua guardando", async () => {
    const { criar } = mockPaginas([], [], { erro: true });
    mockPagina(inteira(LIVRO));
    const { unmount } = renderizar();
    const secao = screen.getByRole("region", { name: "Frases deste livro" });
    expect(secao).toHaveTextContent("Não deu para carregar as frases.");
    await clicar(within(secao).getByRole("button", { name: "Frase" }));
    fireEvent.change(screen.getByLabelText("A frase"), { target: { value: "Uma frase" } });
    await clicar(screen.getByRole("button", { name: "Guardar frase" }));
    expect(criar).toHaveBeenCalledTimes(1);
    unmount();
    // Numa nota, a falta das frases não é novidade: quase nenhuma tem.
    mockPagina(inteira(NOTA));
    renderizar("/conhecimento/notas/n1");
    expect(screen.queryByRole("region", { name: /^Frases/ })).not.toBeInTheDocument();
  });

  it("citar no texto que está aberto já conta", () => {
    mockPaginas([LIVRO, MENTE]);
    mockPagina(inteira(LIVRO, "![[Mente]]"));
    renderizar();
    expect(cartoes(/^Frases deste livro/)[0]).toHaveTextContent("citada em 1");
  });

  it("no conteúdo, o lugar é o minuto; na nota, a seção só aparece com frases e sem + Frase", async () => {
    mockPaginas([CONTEUDO, frase({ id: "f1", quote: "Dinheiro é tempo.", source_note_id: "c1", place: "12:40" })]);
    mockPagina(inteira(CONTEUDO));
    const conteudo = renderizar("/conhecimento/aprendizado/c1");
    expect(screen.getByRole("heading", { name: "Frases deste conteúdo · 1" })).toBeInTheDocument();
    expect(cartoes(/^Frases deste conteúdo/)[0]).toHaveTextContent("aos 12:40");
    await clicar(screen.getByRole("button", { name: "Frase" }));
    expect(screen.getByLabelText("Minuto ou página (opcional)")).toBeInTheDocument();
    conteudo.unmount();

    mockPaginas([NOTA]);
    mockPagina(inteira(NOTA));
    const vazia = renderizar("/conhecimento/notas/n1");
    expect(screen.queryByRole("heading", { name: /^Frases/ })).not.toBeInTheDocument();
    vazia.unmount();

    // Um conteúdo que virou nota continua com as frases dele.
    mockPaginas([NOTA, frase({ id: "f1", quote: "Dinheiro é tempo.", source_note_id: "n1" })]);
    renderizar("/conhecimento/notas/n1");
    expect(screen.getByRole("heading", { name: "Frases desta nota · 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Frase" })).not.toBeInTheDocument();
  });

  it("guardar cria a frase ligada ao livro, limpa a frase e a página e mostra a nova na lista", async () => {
    const { criar } = mockPaginas([{ ...LIVRO, subject_id: null }, COLMEIA]);
    // O assunto mudou na tela depois que a lista foi lida: vale o da tela.
    mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "Frase" }));
    const texto = screen.getByLabelText("A frase");
    expect(texto).toHaveFocus();
    // A origem é o livro, sem escolha.
    const formulario = screen.getByRole("form", { name: "Nova frase" });
    expect(formulario).toHaveTextContent("De onde veio");
    expect(formulario).toHaveTextContent("Meditações");
    expect(within(formulario).queryByRole("button", { name: "De onde veio" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Quem disse (opcional)")).toHaveAttribute("placeholder", "Marco Aurélio");

    fireEvent.change(texto, { target: { value: "“Tudo o que ouvimos é uma opinião.”" } });
    fireEvent.change(screen.getByLabelText("Página (opcional)"), { target: { value: " 42 " } });
    fireEvent.change(screen.getByLabelText("Quem disse (opcional)"), { target: { value: "Epicteto" } });
    const guardar = screen.getByRole("button", { name: "Guardar frase" });
    act(() => guardar.focus());
    await clicar(guardar);
    expect(criar).toHaveBeenCalledTimes(1);
    const nova = criar.mock.calls[0][0];
    expect(nova).toMatchObject({
      kind: "frase", source_note_id: "l1", subject_id: "a1", quote: "Tudo o que ouvimos é uma opinião.", place: "42", author: "Epicteto",
    });
    expect((nova.title as (t: string[]) => string)([])).toBe("Tudo o que ouvimos é uma opinião");

    expect(texto).toHaveValue("");
    expect(screen.getByLabelText("Página (opcional)")).toHaveValue("");
    expect(screen.getByLabelText("Quem disse (opcional)")).toHaveValue("Epicteto");
    expect(texto).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Frases deste livro · 2" })).toBeInTheDocument();
    expect(cartoes(/^Frases deste livro/)[0]).toHaveTextContent("“Tudo o que ouvimos é uma opinião.”");
    // A ligação nova entra no grafo local.
    expect(within(lateral()).getByRole("button", { name: /^Tudo o que ouvimos/ })).toBeInTheDocument();

    await clicar(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Frase" })).toHaveFocus();
  });

  it("falha ao guardar mantém o que foi digitado; frase vazia não guarda", async () => {
    const { criar } = mockPaginas([LIVRO]);
    criar.mockResolvedValue(null);
    mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "Frase" }));
    const texto = screen.getByLabelText("A frase");
    for (const vazia of ["", "  \n ", "“ ”"]) {
      fireEvent.change(texto, { target: { value: vazia } });
      await clicar(screen.getByRole("button", { name: "Guardar frase" }));
      await act(async () => {
        fireEvent.submit(screen.getByRole("form"));
      });
    }
    expect(criar).not.toHaveBeenCalled();
    fireEvent.change(texto, { target: { value: "Uma frase" } });
    fireEvent.change(screen.getByLabelText("Página (opcional)"), { target: { value: "7" } });
    await clicar(screen.getByRole("button", { name: "Guardar frase" }));
    expect(criar).toHaveBeenCalledTimes(1);
    expect(texto).toHaveValue("Uma frase");
    expect(screen.getByLabelText("Página (opcional)")).toHaveValue("7");
    expect(screen.getByRole("button", { name: "Guardar frase" })).toBeEnabled();
  });

  it("Cancelar espera a gravação: se ela falha, o que foi digitado continua aqui", async () => {
    const { criar } = mockPaginas([LIVRO]);
    const { promessa, resolver } = adiado<Pagina | null>();
    criar.mockReturnValue(promessa);
    mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "Frase" }));
    fireEvent.change(screen.getByLabelText("A frase"), { target: { value: "Uma frase" } });
    await clicar(screen.getByRole("button", { name: "Guardar frase" }));
    await clicar(screen.getByRole("button", { name: "Cancelar" }));
    await act(async () => {
      resolver(null);
      await promessa;
    });
    expect(screen.getByLabelText("A frase")).toHaveValue("Uma frase");
    await clicar(screen.getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });

  it("clique duplo guarda uma, e o que se escreve enquanto guarda fica", async () => {
    const { criar } = mockPaginas([LIVRO]);
    const { promessa, resolver } = adiado<Pagina | null>();
    criar.mockReturnValue(promessa);
    mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "Frase" }));
    const texto = screen.getByLabelText("A frase");
    fireEvent.change(texto, { target: { value: "Primeira" } });
    const guardar = screen.getByRole("button", { name: "Guardar frase" });
    await act(async () => {
      fireEvent.click(guardar);
      fireEvent.click(guardar);
      fireEvent.submit(screen.getByRole("form"));
    });
    expect(criar).toHaveBeenCalledTimes(1);
    fireEvent.change(texto, { target: { value: "Segunda" } });
    await act(async () => {
      resolver(frase({ id: "nova", quote: "Primeira", title: "Primeira" }));
      await promessa;
    });
    expect(texto).toHaveValue("Segunda");
    expect(screen.getByRole("heading", { name: "Frases deste livro · 1" })).toBeInTheDocument();
  });

  it("quem já saiu do formulário não perde o foco quando a frase termina de guardar", async () => {
    const { criar } = mockPaginas([LIVRO]);
    const { promessa, resolver } = adiado<Pagina | null>();
    criar.mockReturnValue(promessa);
    mockPagina(inteira(LIVRO));
    renderizar();
    await clicar(screen.getByRole("button", { name: "Frase" }));
    fireEvent.change(screen.getByLabelText("A frase"), { target: { value: "Primeira" } });
    await clicar(screen.getByRole("button", { name: "Guardar frase" }));
    const editor = screen.getByRole("textbox", { name: "Texto da página" });
    act(() => editor.focus());
    await act(async () => {
      resolver(frase({ id: "nova", quote: "Primeira", title: "Primeira" }));
      await promessa;
    });
    expect(editor).toHaveFocus();
  });
});

describe("Trocar de livro com o formulário aberto", () => {
  it("fecha o formulário: a frase escrita não vai para o outro livro", async () => {
    const outro = pagina({ id: "l2", kind: "livro", title: "Cartas", status: "quero" });
    mockPaginas([LIVRO, outro]);
    abrirParada(inteira(LIVRO));
    const { rerender } = render(arvore());
    await clicar(screen.getByRole("button", { name: "Frase" }));
    fireEvent.change(screen.getByLabelText("A frase"), { target: { value: "Pela metade" } });
    abrirParada(inteira(outro));
    rerender(arvore());
    expect(campo("Título da página")).toHaveValue("Cartas");
    expect(screen.queryByRole("form")).not.toBeInTheDocument();
  });
});

describe("O formulário da frase fora de um livro", () => {
  const LISTA = [LIVRO, { ...CONTEUDO, title: "Vídeo de finanças", author: "Fulano" }, NOTA, COLMEIA];

  it("busca a origem entre livros e conteúdos, sem acento, e guarda com ela", async () => {
    const onGuardar = vi.fn(async (_d: DadosDaFrase) => true);
    render(<FormularioDaFrase origem={null} fixa={false} paginas={LISTA} onGuardar={onGuardar} onFechar={vi.fn()} />);
    expect(screen.getByLabelText("Página (opcional)")).toBeInTheDocument();
    const origem = screen.getByRole("button", { name: "De onde veio" });
    fireEvent.click(origem);
    const busca = await screen.findByRole("textbox", { name: "Buscar livro ou conteúdo" });
    const opcoes = () => within(busca.closest('[role="dialog"]') as HTMLElement).queryAllByRole("button").map((b) => b.textContent);
    expect(opcoes()).toEqual([expect.stringContaining("Meditações"), expect.stringContaining("Vídeo de finanças")]);
    fireEvent.change(busca, { target: { value: "FINANCAS" } });
    expect(opcoes()).toEqual([expect.stringContaining("Vídeo de finanças")]);
    fireEvent.change(busca, { target: { value: "xyz" } });
    expect(screen.getByText("Nada encontrado.")).toBeInTheDocument();
    fireEvent.change(busca, { target: { value: "video" } });
    fireEvent.keyDown(busca, { key: "Enter" });
    expect(origem).toHaveTextContent("Vídeo de finanças");
    expect(screen.getByLabelText("Quem disse (opcional)")).toHaveAttribute("placeholder", "Fulano");

    fireEvent.change(screen.getByLabelText("A frase"), { target: { value: "Uma frase" } });
    fireEvent.change(screen.getByLabelText("Minuto ou página (opcional)"), { target: { value: "12:40" } });
    await clicar(screen.getByRole("button", { name: "Guardar frase" }));
    expect(onGuardar).toHaveBeenCalledWith({ quote: "Uma frase", source_note_id: "c1", place: "12:40", author: "" });
    // A origem fica para a próxima, e dá para tirar.
    expect(origem).toHaveTextContent("Vídeo de finanças");
    fireEvent.click(origem);
    fireEvent.click(await screen.findByRole("button", { name: "Tirar a origem" }));
    expect(origem).toHaveTextContent("Vazio");
    expect(screen.getByLabelText("Página (opcional)")).toBeInTheDocument();
  });
});

describe("A página aberta por cima da lista", () => {
  it("a rede, a lateral e o editor leem a origem, a frase, o autor e o lugar da tela", () => {
    // A lista foi lida antes de a frase ganhar a origem e ser corrigida.
    mockPaginas([LIVRO, NOTA, frase({ id: "f1", title: "Mente", quote: "antiga", source_note_id: null })]);
    mockPagina(inteira(frase({ id: "f1", title: "Mente", quote: "corrigida", author: "Epicteto", place: "9", source_note_id: "l1" })));
    renderizar("/conhecimento/frases/f1");
    expect(editorMock.props!.paginas.find((p) => p.id === "f1")).toMatchObject({
      quote: "corrigida", author: "Epicteto", place: "9", source_note_id: "l1",
    });
    expect(within(lateral()).getByRole("button", { name: /^Meditações, Livro/ })).toBeInTheDocument();
    expect(within(lateral()).getByText("Liga para · 1")).toBeInTheDocument();
  });

  it("a fonte do conteúdo e o autor do livro mudados na tela chegam ao editor; a página fora da lista entra inteira", async () => {
    mockPaginas([CONTEUDO]);
    mockPagina(inteira({ ...CONTEUDO, source: "podcast", author: "Fulano" }));
    const conteudo = renderizar("/conhecimento/aprendizado/c1");
    expect(editorMock.props!.paginas).toEqual([{ ...CONTEUDO, source: "podcast", author: "Fulano", updated_at: expect.any(String) }]);
    conteudo.unmount();

    mockPaginas([]);
    mockPagina(inteira(LIVRO));
    renderizar();
    await preencher(campo("Autor"), "Outro autor");
    expect(editorMock.props!.paginas).toEqual([{ ...LIVRO, author: "Outro autor", updated_at: expect.any(String) }]);
  });

  it("escrever e gravar o texto não refaz a lista que o editor lê", () => {
    mockPaginas([LIVRO, NOTA]);
    abrirParada(inteira(LIVRO));
    const { rerender } = render(arvore());
    const antes = editorMock.props!.paginas;
    abrirParada({ ...inteira(LIVRO, "digitado"), updated_at: "2026-12-22T10:00:00" });
    rerender(arvore());
    expect(editorMock.props!.markdown).toBe("digitado");
    expect(editorMock.props!.paginas).toBe(antes);
  });
});
