import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { createRef } from "react";
import { EditorDeTexto, type ComandosDoEditor } from "@/modules/conhecimento/editor/EditorDeTexto";
import { MENU_DE_BLOCOS } from "@/modules/conhecimento/editor/MenuDeBlocos";
import type { PaginaResumo, Previa } from "@/modules/conhecimento/lib/tipos";

// O jsdom não tem layout: o ProseMirror mede a seleção com Range.getClientRects e acha posições com
// elementFromPoint. Sem medida, tudo fica em 0 (as mudanças são feitas por comandos do editor).
beforeAll(() => {
  const vazio = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) });
  Range.prototype.getBoundingClientRect = vazio;
  Range.prototype.getClientRects = () =>
    ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
});

beforeEach(() => localStorage.clear());

const PAGINAS: PaginaResumo[] = [
  { id: "p2", title: "Discurso", kind: "nota" },
  { id: "p3", title: "Persuasão", kind: "conteudo" },
  { id: "p4", title: "Discussão em grupo", kind: "nota" },
];

type Props = Parameters<typeof EditorDeTexto>[0];

function props(mais: Partial<Props> = {}): Props {
  return {
    paginaId: "p1",
    markdown: "",
    onMudar: vi.fn(),
    paginas: PAGINAS,
    onAbrirLink: vi.fn(),
    previa: vi.fn(async () => null),
    enviarImagem: vi.fn(async () => null),
    urlDe: vi.fn(() => undefined),
    ...mais,
  };
}

function montar(mais: Partial<Props> = {}) {
  const p = props(mais);
  const tela = render(<EditorDeTexto {...p} />);
  return { ...tela, p };
}

const oEditor = (): Editor => (document.querySelector(".ProseMirror") as unknown as { editor: Editor }).editor;
const oTexto = () => document.querySelector(".ProseMirror") as HTMLElement;

describe("EditorDeTexto", () => {
  it("mostra o texto do Markdown", () => {
    montar({ markdown: "# Fundamentos\n\n- [[Discurso]] é o uso da linguagem" });
    expect(screen.getByRole("heading", { level: 1, name: /Fundamentos/ })).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Discurso é o uso da linguagem");
    const link = screen.getByText("Discurso");
    expect(link).toHaveClass("text-data");
    expect(link).not.toHaveClass("decoration-dashed");
  });

  it("o realce é cinza: ciano fica para o link", () => {
    montar({ markdown: "Um ==realce== e [[Discurso]]" });
    expect(screen.getByText("realce").tagName).toBe("MARK");
    const texto = screen.getByRole("textbox", { name: "Texto da página" });
    expect(texto.className).toContain("[&_mark]:bg-white/10");
    expect(texto.className).not.toMatch(/\[&_mark\]:bg-data/);
  });

  it("link sem destino fica pontilhado", () => {
    montar({ markdown: "Veja [[Nada]] e [[Discurso]]" });
    const link = screen.getByText("Nada");
    expect(link).toHaveClass("text-data/60", "underline", "decoration-dashed");
    expect(link).not.toHaveClass("text-data");
  });

  it("link ganha destino quando a página passa a existir", () => {
    const { p, rerender } = montar({ markdown: "Veja [[Nada]]" });
    rerender(<EditorDeTexto {...p} paginas={[...PAGINAS, { id: "p9", title: "nada", kind: "nota" }]} />);
    expect(screen.getByText("Nada")).toHaveClass("text-data");
    expect(p.onMudar).not.toHaveBeenCalled();
  });

  it("clicar no link abre", () => {
    const { p } = montar({ markdown: "Veja [[Discurso]] agora" });
    fireEvent.click(screen.getByText("Discurso"));
    expect(p.onAbrirLink).toHaveBeenCalledWith("Discurso");
  });

  it("não chama onMudar ao montar", async () => {
    // Fora da forma (`*`) e terminando em título: focar o editor acrescenta o parágrafo do fim, que não
    // muda o Markdown; nada pode ser gravado sem uma edição de verdade.
    const { p } = montar({ markdown: "* a\n\n# Fim" });
    act(() => {
      oEditor().commands.focus("end");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(p.onMudar).not.toHaveBeenCalled();
    // Um parágrafo vazio no fim (Enter no fim do texto) muda o documento, mas não o Markdown.
    act(() => {
      oEditor().commands.insertContentAt(oEditor().state.doc.content.size, { type: "paragraph" });
    });
    expect(oEditor().state.doc.childCount).toBe(4);
    expect(p.onMudar).not.toHaveBeenCalled();
  });

  it("mudança da pessoa vira Markdown", () => {
    const { p } = montar({ markdown: "* Olá" });
    act(() => {
      oEditor().chain().focus("end").insertContent(" mundo").run();
    });
    expect(p.onMudar).toHaveBeenLastCalledWith("- Olá mundo");
  });

  it("fechar um título esconde a seção e lembra", () => {
    const md = "# A\n\ntexto a\n\n## A1\n\ntexto a1\n\n# B\n\ntexto b";
    const { unmount } = montar({ markdown: md });
    const [setaDoA] = screen.getAllByRole("button", { name: "Fechar seção" });
    fireEvent.click(setaDoA);
    expect(screen.getByText("texto a")).not.toBeVisible();
    expect(screen.getByText("texto a1")).not.toBeVisible();
    expect(screen.getByText("texto b")).toBeVisible();
    expect(JSON.parse(localStorage.getItem("flow.conhecimento.dobras.p1") ?? "null")).toEqual([0]);
    unmount();

    montar({ markdown: md });
    expect(screen.getByText("texto a")).not.toBeVisible();
    expect(screen.getByText("texto b")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Abrir seção" }));
    expect(screen.getByText("texto a")).toBeVisible();
    expect(localStorage.getItem("flow.conhecimento.dobras.p1")).toBeNull();
  });

  it("irParaTitulo abre o título fechado", () => {
    localStorage.setItem("flow.conhecimento.dobras.p1", "[0,1]");
    const comandos = createRef<ComandosDoEditor>();
    render(<EditorDeTexto {...props({ markdown: "# A\n\n## A1\n\ntexto a1\n\n# B" })} comandos={comandos} />);
    expect(screen.getByText("texto a1")).not.toBeVisible();
    act(() => comandos.current?.irParaTitulo(1));
    // A1 abre, e o A (que esconde o A1) também.
    expect(screen.getByText("texto a1")).toBeVisible();
    expect(localStorage.getItem("flow.conhecimento.dobras.p1")).toBeNull();
  });

  it("menu de blocos tem os itens", async () => {
    expect(MENU_DE_BLOCOS.map((i) => i.id)).toEqual([
      "texto", "titulo1", "titulo2", "titulo3", "topicos", "numerada", "tarefas", "destaque", "citacao",
      "divisoria", "imagem", "codigo",
    ]);
    const { p } = montar({ markdown: "" });
    act(() => {
      oEditor().chain().focus().insertContent("/").run();
    });
    const menu = await screen.findByRole("listbox", { name: "Blocos" });
    expect(within(menu).getAllByRole("option")).toHaveLength(12);

    act(() => {
      oEditor().commands.insertContent("tit");
    });
    await waitFor(() => expect(within(screen.getByRole("listbox", { name: "Blocos" })).getAllByRole("option")).toHaveLength(3));
    fireEvent.mouseDown(screen.getByRole("option", { name: /Título 2/ }));
    expect(oEditor().getJSON().content?.[0]).toMatchObject({ type: "heading", attrs: { level: 2 } });
    expect(screen.queryByRole("listbox", { name: "Blocos" })).not.toBeInTheDocument();
    expect(oEditor().state.doc.textContent).toBe("");
    expect(p.onMudar).toHaveBeenCalled();
  });

  it("Imagem no menu abre o seletor de arquivo e a imagem escolhida entra", async () => {
    const enviarImagem = vi.fn(async () => "flow-arquivo:u1/escolhida.png");
    const { p, container } = montar({ markdown: "", enviarImagem });
    const seletor = container.querySelector('input[type="file"]') as HTMLInputElement;
    const abrir = vi.spyOn(seletor, "click").mockImplementation(() => {});
    act(() => {
      oEditor().chain().focus().insertContent("/ima").run();
    });
    fireEvent.mouseDown(await screen.findByRole("option", { name: /Imagem/ }));
    expect(abrir).toHaveBeenCalled();
    const foto = new File(["x"], "escolhida.png", { type: "image/png" });
    fireEvent.change(seletor, { target: { files: [foto] } });
    await waitFor(() => expect(p.onMudar).toHaveBeenLastCalledWith("![](flow-arquivo:u1/escolhida.png)"));
    expect(enviarImagem).toHaveBeenCalledWith(foto);
  });

  it("[[ sugere páginas pelo título e, por último, Criar", async () => {
    const { p } = montar({ markdown: "Veja" });
    // A pessoa digita o [[ e depois o começo do título.
    act(() => {
      oEditor().chain().focus("end").insertContent(" [[").run();
    });
    act(() => {
      oEditor().commands.insertContent("disc");
    });
    const lista = await screen.findByRole("listbox", { name: "Páginas" });
    await waitFor(() => expect(within(lista).getAllByRole("option")).toHaveLength(3));
    const opcoes = within(lista).getAllByRole("option");
    expect(opcoes.map((o) => o.textContent)).toEqual(["DiscursoNota", "Discussão em grupoNota", "Criar «disc»"]);
    expect(opcoes[0]).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(oTexto(), { key: "ArrowDown" });
    fireEvent.keyDown(oTexto(), { key: "Enter" });
    expect(p.onMudar).toHaveBeenLastCalledWith("Veja [[Discussão em grupo]]");
  });

  it("[[ esquecido no texto não toma o Enter nem o Tab", async () => {
    const { p } = montar({ markdown: "Use [[ para criar links" });
    // O cursor chega depois do [[ sem digitar: a busca não volta.
    act(() => {
      oEditor().commands.focus("end");
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole("listbox", { name: "Páginas" })).not.toBeInTheDocument();
    fireEvent.keyDown(oTexto(), { key: "Enter" });
    expect(oEditor().getJSON().content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "Use [[ para criar links" }] },
      { type: "paragraph" },
    ]);

    // Digitando depois de um [[ antigo, a lista pode aparecer, mas sem nada escolhido: Enter e Tab seguem
    // para o texto. Só as setas (ou o mouse) escolhem.
    act(() => {
      oEditor().chain().setContent("<p>Use [[ para criar links</p>").focus("end").run();
    });
    act(() => {
      oEditor().commands.insertContent(".");
    });
    const opcoes = await screen.findAllByRole("option");
    expect(opcoes.every((o) => o.getAttribute("aria-selected") === "false")).toBe(true);
    fireEvent.keyDown(oTexto(), { key: "Tab" });
    fireEvent.keyDown(oTexto(), { key: "Enter" });
    const json = JSON.stringify(oEditor().getJSON());
    expect(json).not.toContain("wikiLink");
    expect(oEditor().getJSON().content?.[0]).toEqual({
      type: "paragraph",
      content: [{ type: "text", text: "Use [[ para criar links." }],
    });
    expect(p.onMudar).toHaveBeenLastCalledWith("Use \\[\\[ para criar links.");
  });

  it("consulta longa demais não mostra sugestão", async () => {
    montar({ markdown: "" });
    act(() => {
      oEditor().chain().focus().insertContent("[[").run();
    });
    act(() => {
      oEditor().commands.insertContent("a".repeat(80));
    });
    expect(await screen.findByRole("option", { name: `Criar «${"a".repeat(80)}»` })).toBeInTheDocument();
    await act(async () => {
      oEditor().commands.insertContent("a");
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole("listbox", { name: "Páginas" })).not.toBeInTheDocument();
    expect(oEditor().state.doc.textContent).toBe(`[[${"a".repeat(81)}`);
  });

  it("Criar «q» insere o link sem destino, sem os caracteres proibidos", async () => {
    const { p } = montar({ markdown: "" });
    act(() => {
      oEditor().chain().focus().insertContent("[[Nova").run();
    });
    expect(await screen.findByRole("option", { name: "Criar «Nova»" })).toBeInTheDocument();
    // # é âncora: com ele a busca não sugere nada (nem Criar), até a pessoa voltar ao título.
    await act(async () => {
      oEditor().commands.insertContent(" #ideia");
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole("listbox", { name: "Páginas" })).not.toBeInTheDocument();
    act(() => {
      const { to } = oEditor().state.selection;
      oEditor().chain().deleteRange({ from: to - 7, to }).insertContent(" ideia").run();
    });
    fireEvent.mouseDown(await screen.findByRole("option", { name: "Criar «Nova ideia»" }));
    expect(p.onMudar).toHaveBeenLastCalledWith("[[Nova ideia]]");
    expect(screen.getByText("Nova ideia")).toHaveClass("decoration-dashed");
  });

  it("[[Título]] digitado inteiro vira link", () => {
    const { p } = montar({ markdown: "" });
    act(() => {
      oEditor().chain().focus().insertContent("[[Discurso]").run();
    });
    // A regra de digitação olha o caractere que entra; insertContent não passa por ela.
    act(() => {
      const view = oEditor().view;
      const { from } = view.state.selection;
      view.someProp("handleTextInput", (f) => f(view, from, from, "]", () => view.state.tr.insertText("]")));
    });
    expect(oEditor().getJSON().content?.[0].content?.[0]).toMatchObject({ type: "wikiLink", attrs: { titulo: "Discurso" } });
    expect(p.onMudar).toHaveBeenLastCalledWith("[[Discurso]]");
  });

  it("parar o mouse no link mostra a prévia", async () => {
    const previa = vi.fn(async (): Promise<Previa | null> => ({
      title: "Discurso",
      kind: "nota",
      trecho: "O uso da linguagem num contexto.",
      citadoEm: 3,
    }));
    montar({ markdown: "Veja [[Discurso]]", previa });
    const link = screen.getByText("Discurso");
    fireEvent.mouseOver(link);
    const cartao = await screen.findByRole("tooltip");
    await waitFor(() => expect(cartao).toHaveTextContent("O uso da linguagem num contexto."));
    expect(previa).toHaveBeenCalledWith("Discurso");
    expect(cartao).toHaveTextContent("Nota");
    expect(cartao).toHaveTextContent("Citado em 3");
    fireEvent.mouseOut(link, { relatedTarget: document.body });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("título não ganha quebra de linha", () => {
    const { p } = montar({ markdown: "# Título\n\ntexto" });
    act(() => {
      oEditor().commands.setTextSelection(3);
    });
    fireEvent.keyDown(oTexto(), { key: "Enter", shiftKey: true });
    expect(oEditor().getJSON().content?.[0].content).toEqual([{ type: "text", text: "Título" }]);
    // Por outro caminho (colar, comando), a quebra vira espaço.
    act(() => {
      oEditor().commands.insertContent({ type: "hardBreak" });
    });
    expect(oEditor().getJSON().content?.[0].content).toEqual([{ type: "text", text: "Tí tulo" }]);
    expect(p.onMudar).toHaveBeenLastCalledWith("# Tí tulo\n\ntexto");
  });

  it("colar Markdown passa pelo contrato", () => {
    const { p } = montar({ markdown: "" });
    act(() => {
      oEditor().commands.focus();
    });
    const colar = (texto: string) =>
      fireEvent.paste(oTexto(), {
        clipboardData: { types: ["text/plain"], files: [], getData: (t: string) => (t === "text/plain" ? texto : "") },
      });
    colar("## Colado\n\n- a\n- b");
    expect(p.onMudar).toHaveBeenLastCalledWith("## Colado\n\n- a\n- b");
    act(() => {
      oEditor().commands.setContent("<p></p>");
      oEditor().commands.focus();
    });
    // HTML no meio do texto e [^nota] ficam crus, iguais (o leitor do TipTap faria nós fora do esquema).
    colar("texto <sup>x</sup> e [^1]");
    expect(p.onMudar).toHaveBeenLastCalledWith("texto <sup>x</sup> e [^1]");
    expect(oEditor().getJSON().content?.map((n) => n.type)).toContain("markdownCru");
  });

  it("copiar e colar a frase citada preserva o nome, a âncora e o texto", () => {
    const { p } = montar({ markdown: "![[Ação#x|y]]\n\nfim" });
    act(() => {
      oEditor().commands.setNodeSelection(0);
    });
    const dados = new Map<string, string>();
    const clipboardData = {
      types: ["text/html", "text/plain"],
      files: [],
      clearData: () => dados.clear(),
      setData: (t: string, v: string) => dados.set(t, v),
      getData: (t: string) => dados.get(t) ?? "",
    };
    fireEvent.copy(oTexto(), { clipboardData });
    expect(dados.get("text/html")).toContain("data-frase-citada");
    act(() => {
      oEditor().commands.focus("end");
    });
    fireEvent.paste(oTexto(), { clipboardData });
    expect(p.onMudar).toHaveBeenLastCalledWith("![[Ação#x|y]]\n\nfim\n\n![[Ação#x|y]]");
  });

  it("colar o Markdown da frase citada cria o bloco", () => {
    const { p } = montar({ markdown: "" });
    act(() => {
      oEditor().commands.focus();
    });
    const texto = "antes\n![[Ação#x|y]]\n- ![[B]]";
    fireEvent.paste(oTexto(), {
      clipboardData: { types: ["text/plain"], files: [], getData: (t: string) => (t === "text/plain" ? texto : "") },
    });
    expect(p.onMudar).toHaveBeenLastCalledWith("antes\n\n![[Ação#x|y]]\n\n- ![[B]]");
  });

  it("a frase citada segue a regra do link: nome sem os caracteres proibidos, e sem nome o bloco sai", () => {
    const { p } = montar({ markdown: "> texto" });
    const citar = (titulo: string) =>
      act(() => {
        oEditor().commands.insertContentAt(oEditor().state.doc.content.size, { type: "fraseCitada", attrs: { titulo } });
      });
    citar(" A [b]|c#d^ ");
    expect(p.onMudar).toHaveBeenLastCalledWith("> texto\n\n![[A bcd]]");
    citar("[]");
    expect(p.onMudar).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(oEditor().getJSON()).match(/fraseCitada/g)).toHaveLength(1);
  });

  it("a frase sem nome que era o único bloco de uma citação sai com ela", () => {
    montar({ markdown: "> ![[A]]" });
    act(() => {
      oEditor().view.dispatch(oEditor().state.tr.setNodeMarkup(1, undefined, { titulo: "#" }));
    });
    expect(oEditor().getMarkdown()).toBe("");
    expect(() => oEditor().state.doc.check()).not.toThrow();
  });

  it("colar uma imagem envia e insere", async () => {
    const enviarImagem = vi.fn(async () => "flow-arquivo:u1/foto.png");
    const { p } = montar({ markdown: "", enviarImagem });
    act(() => {
      oEditor().commands.focus();
    });
    const foto = new File(["x"], "foto.png", { type: "image/png" });
    fireEvent.paste(oTexto(), { clipboardData: { types: ["Files"], files: [foto], getData: () => "" } });
    await waitFor(() => expect(p.onMudar).toHaveBeenLastCalledWith("![](flow-arquivo:u1/foto.png)"));
    expect(enviarImagem).toHaveBeenCalledWith(foto);
  });

  it("imagem espera o link assinado e nunca aparece quebrada", () => {
    const { p, rerender, container } = montar({ markdown: "![foto](flow-arquivo:u1/a.png)" });
    const img = container.querySelector("img") as HTMLImageElement;
    expect(img).not.toBeVisible();
    expect(screen.getByText("Carregando imagem…")).toBeVisible();
    expect(p.urlDe).toHaveBeenCalledWith("flow-arquivo:u1/a.png");

    rerender(<EditorDeTexto {...p} urlDe={() => "https://assinado/a.png"} />);
    expect(img).toBeVisible();
    expect(img.getAttribute("src")).toBe("https://assinado/a.png");
    expect(img.alt).toBe("foto");
    fireEvent.error(img);
    expect(img).not.toBeVisible();
    expect(screen.getByText("Imagem indisponível")).toBeVisible();
  });

  it("destaque mostra o ícone do tipo; atenção é amarelo e o desconhecido vira nota", async () => {
    montar({ markdown: "> [!atencao] Cuidado\n> com isso\n\n> [!xyz]\n> outro\n\n> [!toString]\n> mais um" });
    expect(await screen.findByDisplayValue("Cuidado")).toBeInTheDocument();
    expect(screen.getByText("com isso")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Destaque: Atenção/ })).toHaveClass("text-warning");
    const notas = screen.getAllByRole("button", { name: /^Destaque: Nota/ });
    expect(notas).toHaveLength(2);
    for (const nota of notas) expect(nota).toHaveClass("text-muted-foreground");
  });

  it("o ícone do destaque muda o tipo, e o menu volta o destaque a texto", async () => {
    const { p } = montar({ markdown: "> [!nota]\n> dentro\n\nfora" });
    fireEvent.keyDown(await screen.findByRole("button", { name: /^Destaque: Nota/ }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Atenção" }));
    expect(p.onMudar).toHaveBeenLastCalledWith("> [!atencao]\n> dentro\n\nfora");
    fireEvent.keyDown(await screen.findByRole("button", { name: /^Destaque: Atenção/ }), { key: "Enter" });
    const voltar = await screen.findByRole("menuitem", { name: "Voltar a texto" });
    // O destaque sai da tela (a vista em React desmonta depois do clique).
    await act(async () => {
      fireEvent.click(voltar);
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(p.onMudar).toHaveBeenLastCalledWith("dentro\n\nfora");
  });

  it("Markdown cru aparece em fonte mono e se edita como texto", () => {
    const tabela = "| a | b |\n|---|---|\n| 1 | 2 |";
    const { p } = montar({ markdown: `antes\n\n${tabela}` });
    const area = screen.getByRole("textbox", { name: "Markdown cru" }) as HTMLTextAreaElement;
    expect(area.value).toBe(tabela);
    expect(area).toHaveClass("font-mono");
    fireEvent.input(area, { target: { value: `${tabela}\n| 3 | 4 |` } });
    expect(p.onMudar).toHaveBeenLastCalledWith(`antes\n\n${tabela}\n| 3 | 4 |`);
  });

  it("a alça fica quando o mouse vai do texto para ela, e sai quando ele sai do editor", () => {
    const { container } = montar({ markdown: "primeiro\n\nsegundo" });
    const raiz = container.firstChild as HTMLElement;
    fireEvent.mouseMove(screen.getByText("segundo"));
    const alca = screen.getByRole("button", { name: "Arrastar bloco" });
    // A coluna da alça encosta no texto: o mouse passa direto do texto para ela.
    expect(alca).toHaveClass("-left-6", "w-6");
    fireEvent.mouseLeave(raiz, { relatedTarget: alca });
    expect(screen.getByRole("button", { name: "Arrastar bloco" })).toBe(alca);
    fireEvent.mouseMove(alca);
    expect(screen.getByRole("button", { name: "Arrastar bloco" })).toBe(alca);
    fireEvent.mouseLeave(raiz, { relatedTarget: document.body });
    expect(screen.queryByRole("button", { name: "Arrastar bloco" })).not.toBeInTheDocument();
  });

  it("a alça seleciona o bloco e o arrasta como nó", () => {
    montar({ markdown: "primeiro\n\nsegundo" });
    fireEvent.mouseMove(screen.getByText("segundo"));
    const alca = screen.getByRole("button", { name: "Arrastar bloco" });
    fireEvent.mouseDown(alca);
    const sel = oEditor().state.selection;
    expect(sel).toBeInstanceOf(NodeSelection);
    expect((sel as NodeSelection).node.textContent).toBe("segundo");

    const dados = new Map<string, string>();
    const dataTransfer = {
      setData: (t: string, v: string) => dados.set(t, v),
      clearData: () => dados.clear(),
      setDragImage: () => {},
      effectAllowed: "",
    };
    fireEvent.dragStart(alca, { dataTransfer });
    expect(oEditor().view.dragging?.move).toBe(true);
    expect(oEditor().view.dragging?.slice.content.firstChild?.textContent).toBe("segundo");
    expect(dados.get("text/plain")).toBe("segundo");
  });
});
