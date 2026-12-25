import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/core";
import { NodeSelection } from "@tiptap/pm/state";
import { createRef } from "react";
import { EditorDeTexto, type ComandosDoEditor } from "@/modules/conhecimento/editor/EditorDeTexto";
import { MENU_DE_BLOCOS } from "@/modules/conhecimento/editor/MenuDeBlocos";
import { cabeFraseInteira, sugerirLinks } from "@/modules/conhecimento/editor/SugestaoDeLinks";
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
    expect(opcoes.map((o) => o.textContent)).toEqual(["DiscursoConceito", "Discussão em grupoConceito", "Criar «disc»"]);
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
    expect(cartao).toHaveTextContent("Conceito");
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

  it.each(["- ", "* ", "+ "])("colar só o marcador %j no meio de um texto põe o marcador", (marcador) => {
    montar({ markdown: "antesdepois" });
    act(() => {
      oEditor().commands.focus();
      oEditor().commands.setTextSelection(6);
    });
    fireEvent.paste(oTexto(), {
      clipboardData: { types: ["text/plain"], files: [], getData: (t: string) => (t === "text/plain" ? marcador : "") },
    });
    expect(oEditor().getText()).toBe(`antes${marcador}depois`);
    // com texto depois dele, continua sendo uma lista
    act(() => {
      oEditor().commands.setContent("");
    });
    fireEvent.paste(oTexto(), {
      clipboardData: { types: ["text/plain"], files: [], getData: (t: string) => (t === "text/plain" ? `${marcador}a` : "") },
    });
    expect(oEditor().getJSON().content?.[0].type).toBe("bulletList");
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

const NOME = "Conhece-te a ti mesmo";
const FRASE: PaginaResumo = { id: "f1", title: NOME, kind: "frase", quote: "Conhece-te a ti mesmo.\nSempre.", author: "Sócrates" };
const COM_FRASE = [...PAGINAS, FRASE];

describe("a frase citada no editor", () => {
  const montarCom = (markdown: string, mais: Partial<Props> = {}) => montar({ markdown, paginas: COM_FRASE, ...mais });
  const oBloco = () => document.querySelector(".ProseMirror [data-frase-citada]") as HTMLElement;
  const tipos = () => oEditor().getJSON().content?.map((n) => n.type);

  /** Digita letra por letra, como a pessoa: cada uma passa pelas regras de digitação e pela busca do `[[`. */
  const digitar = (texto: string) =>
    act(() => {
      const { view } = oEditor();
      for (const letra of texto) {
        const { from, to } = view.state.selection;
        const padrao = () => view.state.tr.insertText(letra, from, to);
        if (!view.someProp("handleTextInput", (f) => f(view, from, to, letra, padrao))) view.dispatch(padrao());
      }
    });
  const cursorEm = (onde: number | "start" | "end") =>
    act(() => {
      oEditor().commands.focus(onde);
    });
  /** O fim do texto dado, para pôr o cursor ali. */
  const depoisDe = (texto: string) => {
    let pos = -1;
    oEditor().state.doc.descendants((no, p) => {
      if (no.isText && no.text?.includes(texto)) pos = p + no.text.indexOf(texto) + texto.length;
    });
    return pos;
  };
  const escolher = async (nome: RegExp) => fireEvent.mouseDown(await screen.findByRole("option", { name: nome }));
  /** Em que bloco o cursor está (o caminho de tipos, de fora para dentro) e o texto dele. */
  const cursor = () => {
    const { $from, empty } = oEditor().state.selection;
    const caminho = Array.from({ length: $from.depth }, (_, i) => $from.node(i + 1).type.name).join(" > ");
    return { caminho, texto: $from.parent.textContent, offset: $from.parentOffset, empty };
  };

  describe("na tela", () => {
    it("mostra a frase entre aspas, com a quebra de linha, e a origem; clicar abre", () => {
      const { p } = montarCom(`![[${NOME}]]`);
      const frase = within(oBloco()).getByText(/Conhece-te/);
      expect(frase.textContent).toBe("“Conhece-te a ti mesmo.\nSempre.”");
      expect(frase).toHaveClass("italic", "whitespace-pre-wrap");
      expect(within(oBloco()).getByText("Sócrates")).toHaveClass("text-muted-foreground");
      expect(oBloco()).toHaveClass("glass-inner");
      fireEvent.click(frase);
      expect(p.onAbrirLink).toHaveBeenCalledTimes(1);
      expect(p.onAbrirLink).toHaveBeenCalledWith(NOME);
    });

    it("sem origem diz isso", () => {
      montarCom(`![[${NOME}]]`, { paginas: [{ ...FRASE, author: null }] });
      expect(within(oBloco()).getByText("Sem origem")).toHaveClass("text-faint");
    });

    it("a frase é texto, nunca HTML", () => {
      montarCom(`![[${NOME}]]`, { paginas: [{ ...FRASE, quote: "<img src=x> & <b>y</b>", author: "<i>z</i>" }] });
      expect(oBloco()).toHaveTextContent("“<img src=x> & <b>y</b>”");
      expect(oBloco()).toHaveTextContent("<i>z</i>");
      expect(oBloco().querySelector("img, b, i")).toBeNull();
    });

    it("o nome de outra página aparece como link e abre", () => {
      const { p } = montarCom("![[discurso]]");
      const link = within(oBloco()).getByText("Discurso");
      expect(link).toHaveClass("text-data");
      expect(oBloco()).not.toHaveTextContent("“");
      expect(oBloco()).not.toHaveTextContent("Sem origem");
      fireEvent.click(link);
      expect(p.onAbrirLink).toHaveBeenCalledWith("discurso");
    });

    it("o nome que não existe fica pontilhado, e clicar não faz nada", () => {
      const { p } = montarCom("![[Sumiu]]");
      const nome = within(oBloco()).getByText("Sumiu");
      expect(nome).toHaveClass("text-data/60", "decoration-dashed");
      expect(oBloco()).not.toHaveClass("cursor-pointer");
      fireEvent.click(nome);
      expect(p.onAbrirLink).not.toHaveBeenCalled();
    });

    it("corrigir a frase muda o bloco sem mudar o texto da nota", () => {
      const { p, rerender } = montarCom(`![[${NOME}]]`);
      const mudar = (paginas: PaginaResumo[]) => rerender(<EditorDeTexto {...p} paginas={paginas} />);
      mudar([...PAGINAS, { ...FRASE, quote: "Conhece a ti mesmo.", author: null }]);
      expect(oBloco()).toHaveTextContent("“Conhece a ti mesmo.”Sem origem");
      // Apagada, sobra o nome, que não abre; de volta, a frase reaparece.
      mudar(PAGINAS);
      expect(within(oBloco()).getByText(NOME)).toHaveClass("decoration-dashed");
      expect(oBloco()).toHaveTextContent(new RegExp(`^${NOME}$`));
      fireEvent.click(oBloco());
      expect(p.onAbrirLink).not.toHaveBeenCalled();
      mudar(COM_FRASE);
      expect(oBloco()).toHaveTextContent("Sempre.”Sócrates");
      expect(oBloco()).toHaveClass("cursor-pointer");
      expect(p.onMudar).not.toHaveBeenCalled();
    });

    it("a frase corrigida numa seção fechada continua escondida", () => {
      const { p, rerender } = montarCom(`# A\n\n![[${NOME}]]`);
      fireEvent.click(screen.getByRole("button", { name: "Fechar seção" }));
      expect(oBloco()).not.toBeVisible();
      rerender(<EditorDeTexto {...p} paginas={[...PAGINAS, { ...FRASE, quote: "Outra." }]} />);
      expect(oBloco()).toHaveTextContent("Outra.");
      expect(oBloco()).not.toBeVisible();
    });

    it("abrir e fechar a nota não grava", async () => {
      const { p, unmount } = montarCom(`antes\n![[${NOME}]]\n\n![[Sumiu]]`);
      await act(async () => {
        oEditor().commands.focus("end");
        await new Promise((r) => setTimeout(r, 20));
      });
      unmount();
      expect(p.onMudar).not.toHaveBeenCalled();
    });

    it("seleciona, arrasta e apaga como a imagem", () => {
      const { p } = montarCom(`antes\n\n![[${NOME}]]\n\nfim`);
      expect(oBloco().draggable).toBe(true);
      fireEvent.mouseMove(oBloco());
      const alca = screen.getByRole("button", { name: "Arrastar bloco" });
      fireEvent.mouseDown(alca);
      expect((oEditor().state.selection as NodeSelection).node.type.name).toBe("fraseCitada");
      expect(oBloco()).toHaveClass("ProseMirror-selectednode", "glass-inner");
      fireEvent.keyDown(oTexto(), { key: "Backspace" });
      expect(p.onMudar).toHaveBeenLastCalledWith("antes\n\nfim");
    });
  });

  describe("na busca do [[", () => {
    it("acha a frase pelo texto dela, depois das páginas achadas pelo título", () => {
      const ids = (paginas: PaginaResumo[], q: string) =>
        sugerirLinks(paginas, q).map((i) => (i.tipo === "pagina" ? i.pagina.id : i.tipo));
      expect(ids(COM_FRASE, "sempre")).toEqual(["f1", "criar"]);
      expect(ids(COM_FRASE, "SÉMPRE")).toEqual(["f1", "criar"]);
      // A quebra de linha da frase vale como espaço.
      expect(ids(COM_FRASE, "mesmo. sempre")).toEqual(["f1", "criar"]);
      expect(ids([FRASE, { id: "s", title: "Para sempre", kind: "nota" }], "sempre")).toEqual(["s", "f1", "criar"]);
      // Achada pelos dois, aparece uma vez.
      expect(ids(COM_FRASE, "conhece-te")).toEqual(["f1", "criar"]);
      const muitas = Array.from({ length: 7 }, (_, i): PaginaResumo => ({ id: `n${i}`, title: `Sempre ${i}`, kind: "nota" }));
      expect(ids([FRASE, { ...FRASE, id: "f2", title: "Outra" }, ...muitas], "sempre")).toEqual([
        ...muitas.map((n) => n.id), "f1", "criar",
      ]);
    });

    it("o item da frase mostra o texto dela numa linha", async () => {
      montarCom("");
      cursorEm("end");
      digitar("[[sempre");
      const item = await screen.findByRole("option", { name: /Frase$/ });
      expect(item.textContent).toBe("Conhece-te a ti mesmo. Sempre.Frase");
    });

    it("numa linha vazia entra a frase inteira, com um parágrafo embaixo", async () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar("[[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`![[${NOME}]]`);
      expect(tipos()).toEqual(["fraseCitada", "paragraph"]);
      expect(cursor()).toEqual({ caminho: "paragraph", texto: "", offset: 0, empty: true });
      digitar("É de Delfos.");
      expect(p.onMudar).toHaveBeenLastCalledWith(`![[${NOME}]]\n\nÉ de Delfos.`);
    });

    it("no meio de um texto, parte o parágrafo", async () => {
      const { p } = montarCom("Veja  agora **mesmo**");
      cursorEm(6);
      digitar("[[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`Veja\n\n![[${NOME}]]\n\nagora **mesmo**`);
      expect(cursor()).toEqual({ caminho: "paragraph", texto: "agora mesmo", offset: 0, empty: true });
    });

    it("no fim de um texto, sobra um parágrafo vazio para continuar", async () => {
      const { p } = montarCom("Veja\n\nfim");
      cursorEm(5);
      digitar(" [[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`Veja\n\n![[${NOME}]]\n\nfim`);
      expect(oEditor().getJSON().content?.[0].content).toEqual([{ type: "text", text: "Veja" }]);
      expect(tipos()).toEqual(["paragraph", "fraseCitada", "paragraph", "paragraph"]);
      expect(cursor()).toMatchObject({ texto: "", offset: 0 });
    });

    it("o ! já digitado antes do [[ sai junto", async () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar("![[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`![[${NOME}]]`);
      expect(tipos()).toEqual(["fraseCitada", "paragraph"]);
    });

    it("no meio do texto, o ! solto sai e o da palavra fica", async () => {
      const { p } = montarCom("Veja\n\nOlha!");
      cursorEm(depoisDe("Veja"));
      digitar(" ![[sempre");
      await escolher(/Frase$/);
      cursorEm("end");
      digitar("[[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`Veja\n\n![[${NOME}]]\n\nOlha!\n\n![[${NOME}]]`);
    });

    it("numa linha vazia dentro de um parágrafo, a quebra de linha vira a separação", async () => {
      const { p } = montarCom("antes\n\nfim");
      cursorEm(6);
      act(() => {
        oEditor().commands.setHardBreak();
      });
      digitar("![[sempre");
      await escolher(/Frase$/);
      expect(p.onMudar).toHaveBeenLastCalledWith(`antes\n\n![[${NOME}]]\n\nfim`);
    });

    it("em item de lista com texto, entra abaixo do texto", async () => {
      for (const [marcador, recuo, outro] of [
        ["- ", "  ", "- outro"],
        ["1. ", "   ", "2. outro"],
        ["- [ ] ", "  ", "- [ ] outro"],
      ]) {
        const { p, unmount } = montarCom(`${marcador}texto\n${outro}`);
        cursorEm(depoisDe("texto"));
        digitar(" [[sempre");
        await escolher(/Frase$/);
        expect(p.onMudar).toHaveBeenLastCalledWith(`${marcador}texto\n${recuo}![[${NOME}]]\n${outro}`);
        expect(cursor().caminho).toMatch(/Item > paragraph$/);
        digitar("depois");
        expect(p.onMudar).toHaveBeenLastCalledWith(
          `${marcador}texto\n${recuo}![[${NOME}]]\n\n${recuo}depois\n${outro}`,
        );
        unmount();
      }
    });

    it("em título e em item vazio, entra o link simples", async () => {
      const casos = [
        ["# Título", " [[sempre", `# Título [[${NOME}]]`],
        ["- a\n- ", "[[sempre", `- a\n- [[${NOME}]]`],
        ["- a\n- ", "![[sempre", `- a\n- ![[${NOME}]]`],
        ["- [ ] a\n- [ ] ", "[[sempre", `- [ ] a\n- [ ] [[${NOME}]]`],
      ];
      for (const [md, texto, esperado] of casos) {
        const { p, unmount } = montarCom(md);
        // O item vazio, no fim da lista (depois dela vem o parágrafo que o editor acrescenta).
        const itens = oTexto().querySelectorAll("li p, h1");
        cursorEm(oEditor().view.posAtDOM(itens[itens.length - 1], itens[itens.length - 1].childNodes.length));
        digitar(texto);
        await escolher(/Frase$/);
        expect(p.onMudar).toHaveBeenLastCalledWith(esperado);
        unmount();
      }
    });

    it("em citação e em destaque, entra a frase inteira dentro deles", async () => {
      for (const [md, esperado] of [
        ["> texto", `> texto\n>\n> ![[${NOME}]]`],
        ["> [!nota]\n> texto", `> [!nota]\n> texto\n>\n> ![[${NOME}]]`],
      ]) {
        const { p, unmount } = montarCom(md);
        cursorEm(depoisDe("texto"));
        digitar(" [[sempre");
        await escolher(/Frase$/);
        expect(p.onMudar).toHaveBeenLastCalledWith(esperado);
        await act(async () => unmount());
      }
    });

    it("cabeFraseInteira", () => {
      montarCom("# T\n\n- a\n\n  b\n- [[Discurso]]");
      const cabe = (pos: number) => cabeFraseInteira(oEditor().state, pos);
      expect(cabe(depoisDe("T"))).toBe(false);
      expect(cabe(depoisDe("a"))).toBe(true);
      // Antes do texto do item não há nada: a frase ficaria na linha do marcador.
      expect(cabe(depoisDe("a") - 1)).toBe(false);
      expect(cabe(depoisDe("b") - 1)).toBe(true);
      const link = oEditor().view.posAtDOM(screen.getByText("Discurso").parentElement as HTMLElement, 0);
      expect([cabe(link), cabe(link + 1)]).toEqual([false, true]);
    });

    it("escolher uma nota continua inserindo o link", async () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar("[[discur");
      await escolher(/^Discurso/);
      expect(p.onMudar).toHaveBeenLastCalledWith("[[Discurso]]");
      digitar(" e ![[discur");
      await escolher(/^Discurso/);
      expect(p.onMudar).toHaveBeenLastCalledWith("[[Discurso]] e ![[Discurso]]");
    });

    it("com o ! sozinho na linha, a nota também entra como bloco; o nome novo fica o link, em que dá para clicar", async () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar("![[discur");
      await escolher(/^Discurso/);
      digitar("![[Nova");
      await escolher(/^Criar/);
      expect(p.onMudar).toHaveBeenLastCalledWith("![[Discurso]]\n\n\\![[Nova]]");
      expect(tipos()).toEqual(["fraseCitada", "paragraph"]);
      fireEvent.click(document.querySelector('[data-wiki-link][data-titulo="Nova"]')!);
      expect(p.onAbrirLink).toHaveBeenCalledWith("Nova");
    });

    it("desfazer devolve o que estava escrito", async () => {
      const { p } = montarCom("Veja agora");
      cursorEm(depoisDe("Veja"));
      digitar(" [[sempre");
      await act(async () => {
        await new Promise((r) => setTimeout(r, 0));
      });
      await escolher(/Frase$/);
      expect(tipos()).toEqual(["paragraph", "fraseCitada", "paragraph"]);
      act(() => {
        oEditor().commands.undo();
      });
      expect(tipos()).toEqual(["paragraph"]);
      expect(oEditor().state.doc.textContent).toMatch(/^Veja( \[\[sempre)? agora$/);
      act(() => {
        oEditor().commands.redo();
      });
      expect(p.onMudar).toHaveBeenLastCalledWith(`Veja\n\n![[${NOME}]]\n\nagora`);
    });
  });

  describe("digitada inteira", () => {
    it("numa linha vazia vira o bloco, também com nome que não existe", () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar(`![[${NOME}]]`);
      expect(tipos()).toEqual(["fraseCitada", "paragraph"]);
      expect(cursor()).toMatchObject({ caminho: "paragraph", texto: "" });
      digitar("![[Sumiu#x|y]]");
      expect(p.onMudar).toHaveBeenLastCalledWith(`![[${NOME}]]\n\n![[Sumiu#x|y]]`);
      expect(tipos()).toEqual(["fraseCitada", "fraseCitada", "paragraph"]);
    });

    it("na linha vazia depois de uma quebra de linha também", () => {
      const { p } = montarCom("antes");
      cursorEm("end");
      act(() => {
        oEditor().commands.setHardBreak();
      });
      digitar("![[Sumiu]]");
      expect(p.onMudar).toHaveBeenLastCalledWith("antes\n\n![[Sumiu]]");
    });

    it("no meio de um texto dá ! e link", () => {
      const { p } = montarCom("Veja  agora");
      cursorEm(6);
      digitar("![[Discurso]]");
      expect(p.onMudar).toHaveBeenLastCalledWith("Veja ![[Discurso]] agora");
      expect(tipos()).toEqual(["paragraph"]);
    });

    it("com texto depois do cursor também dá ! e link", () => {
      const { p } = montarCom("agora");
      cursorEm("start");
      digitar("![[Discurso]]");
      expect(p.onMudar).toHaveBeenLastCalledWith("![[Discurso]]agora");
    });

    it("em título, em item vazio e em código não vira bloco", () => {
      const { p, unmount } = montarCom("- a");
      act(() => {
        oEditor().commands.setTextSelection({ from: 3, to: 4 });
      });
      digitar("![[Discurso]]");
      expect(p.onMudar).toHaveBeenLastCalledWith("- ![[Discurso]]");
      unmount();
      const codigo = montarCom("```\n\n```");
      cursorEm(1);
      digitar("![[Discurso]]");
      expect(codigo.p.onMudar).toHaveBeenLastCalledWith("```\n![[Discurso]]\n```");
      codigo.unmount();
      const titulo = montarCom("# a");
      act(() => {
        oEditor().commands.setTextSelection({ from: 1, to: 2 });
      });
      digitar("![[Discurso]]");
      expect(titulo.p.onMudar).toHaveBeenLastCalledWith("# ![[Discurso]]");
    });

    it("sem o ! continua dando link", () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar(`[[${NOME}]]`);
      expect(p.onMudar).toHaveBeenLastCalledWith(`[[${NOME}]]`);
    });

    it("o último ] pode substituir uma seleção", () => {
      const { p } = montarCom("");
      cursorEm("end");
      digitar("![[Sumiu]xyz");
      act(() => {
        const { to } = oEditor().state.selection;
        oEditor().commands.setTextSelection({ from: to - 3, to });
      });
      digitar("]");
      expect(p.onMudar).toHaveBeenLastCalledWith("![[Sumiu]]");
    });

    it("Backspace logo depois e desfazer devolvem o texto digitado", () => {
      const { p } = montarCom("antes");
      cursorEm("end");
      fireEvent.keyDown(oTexto(), { key: "Enter" });
      digitar("![[Sumiu]]");
      expect(tipos()).toEqual(["paragraph", "fraseCitada", "paragraph"]);
      fireEvent.keyDown(oTexto(), { key: "Backspace" });
      expect(tipos()).toEqual(["paragraph", "paragraph"]);
      expect(cursor()).toMatchObject({ texto: "![[Sumiu]]", offset: 10 });
      // Continuar escrevendo não volta a converter.
      digitar(" ");
      expect(tipos()).toEqual(["paragraph", "paragraph"]);
      expect(p.onMudar).toHaveBeenLastCalledWith("antes\n\n!\\[\\[Sumiu\\]\\] ");
    });
  });

  describe("na prévia do link", () => {
    const parar = async (previa: Previa) => {
      montarCom(`Veja [[${previa.title}]]`, { previa: vi.fn(async () => previa) });
      fireEvent.mouseOver(screen.getByText(previa.title));
      const cartao = await screen.findByRole("tooltip");
      await waitFor(() => expect(cartao).toHaveTextContent("Citado em"));
      return cartao;
    };

    it("a frase mostra o texto e a origem", async () => {
      const cartao = await parar({ title: NOME, kind: "frase", trecho: FRASE.quote ?? "", citadoEm: 2, detalhe: "Sócrates" });
      expect(within(cartao).getByText(/Sempre/).textContent).toBe("“Conhece-te a ti mesmo.\nSempre.”");
      expect(within(cartao).getByText("Sócrates")).toHaveClass("text-muted-foreground");
    });

    it("a frase sem origem diz isso", async () => {
      const cartao = await parar({ title: NOME, kind: "frase", trecho: "Sempre.", citadoEm: 0, detalhe: null });
      expect(within(cartao).getByText("Sem origem")).toHaveClass("text-faint");
    });

    it("outra página mostra o autor, quando há", async () => {
      const livro = await parar({ title: "Discurso", kind: "livro", trecho: "Notas.", citadoEm: 1, detalhe: "Platão" });
      expect(within(livro).getByText("Platão")).toBeInTheDocument();
      expect(livro).toHaveTextContent("Notas.");
      expect(livro).not.toHaveTextContent("“");
    });

    it("sem autor não sobra nada no lugar", async () => {
      const livro = await parar({ title: "Discurso", kind: "livro", trecho: "Notas.", citadoEm: 1, detalhe: null });
      expect(livro.textContent).toBe("DiscursoLivroNotas.Citado em 1");
    });
  });
});
