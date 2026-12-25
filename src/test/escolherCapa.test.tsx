import { act, fireEvent, render, screen } from "@testing-library/react";
import { EscolherCapa } from "@/modules/conhecimento/components/EscolherCapa";
import { imagemDoTexto } from "@/modules/conhecimento/lib/imagemColada";

// A janelinha da capa: colar a imagem copiada, colar o link dela ou escolher um arquivo.

const PNG = () => new File(["x"], "image.png", { type: "image/png" });
/** O que o navegador entrega ao colar. */
const copiado = ({ files = [], texto = "" }: { files?: File[]; texto?: string }) => ({
  clipboardData: { files, items: [], getData: (tipo: string) => (tipo === "text/plain" ? texto : "") },
});

/** As imagens que a tela tenta abrir: o jsdom não carrega nenhuma, o teste decide. */
let abertas: { src: string; referrerPolicy: string; onload: (() => void) | null; onerror: (() => void) | null }[] = [];
class ImagemFalsa {
  src = "";
  referrerPolicy = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    abertas.push(this);
  }
}

beforeEach(() => {
  abertas = [];
  vi.stubGlobal("Image", ImagemFalsa);
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "clipboard");
});

function abrir() {
  const onEscolher = vi.fn();
  const tela = render(
    <EscolherCapa onEscolher={onEscolher}>
      <button type="button">Adicionar capa</button>
    </EscolherCapa>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Adicionar capa" }));
  return { onEscolher, ...tela };
}
const campo = () => screen.getByRole("textbox", { name: "Imagem ou link da imagem" });
const fechou = () => expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
const comClipboard = (read: () => Promise<unknown>) =>
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { read } });
const clicar = (nome: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: nome }));
  });

describe("EscolherCapa", () => {
  it("abre pronta para colar: o campo já está em foco", () => {
    abrir();
    expect(campo()).toHaveFocus();
  });

  it("colar a imagem copiada escolhe e fecha, mesmo com texto junto", () => {
    const { onEscolher } = abrir();
    const foto = PNG();
    fireEvent.paste(campo(), copiado({ files: [foto], texto: "https://exemplo.com/pagina" }));
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith(foto);
    fechou();
  });

  it("colar um link confere a imagem antes de aceitar, sem mandar o endereço de origem", async () => {
    const { onEscolher } = abrir();
    fireEvent.paste(campo(), copiado({ texto: " https://exemplo.com/foto \n" }));
    expect(screen.getByRole("status")).toHaveTextContent("Conferindo o link…");
    expect(onEscolher).not.toHaveBeenCalled();
    expect(abertas).toHaveLength(1);
    expect(abertas[0]).toMatchObject({ src: "https://exemplo.com/foto", referrerPolicy: "no-referrer" });
    await act(async () => abertas[0].onload?.());
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith("https://exemplo.com/foto");
    fechou();
  });

  it("um link que não é de imagem fica na janelinha com o aviso", async () => {
    const { onEscolher } = abrir();
    fireEvent.paste(campo(), copiado({ texto: "https://exemplo.com/artigo" }));
    await act(async () => abertas[0].onerror?.());
    expect(screen.getByRole("alert")).toHaveTextContent("Esse link não abre uma imagem");
    expect(campo()).toHaveValue("https://exemplo.com/artigo");
    expect(onEscolher).not.toHaveBeenCalled();
    // Digitar de novo tira o aviso.
    fireEvent.change(campo(), { target: { value: "https://exemplo.com/a" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("o link digitado vale com Enter, e o campo vazio não faz nada", async () => {
    const { onEscolher } = abrir();
    fireEvent.keyDown(campo(), { key: "Enter" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(campo(), { target: { value: "http://exemplo.com/f.jpg" } });
    fireEvent.keyDown(campo(), { key: "Enter" });
    await act(async () => abertas[0].onload?.());
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith("https://exemplo.com/f.jpg");
  });

  it("fechar durante a conferência desiste do link", async () => {
    const { onEscolher } = abrir();
    fireEvent.paste(campo(), copiado({ texto: "https://exemplo.com/lenta.jpg" }));
    fireEvent.keyDown(campo(), { key: "Escape" });
    fechou();
    await act(async () => abertas[0].onload?.());
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("texto solto e tipo que o Flow não guarda avisam na própria janelinha", () => {
    const { onEscolher } = abrir();
    fireEvent.paste(campo(), copiado({ texto: "uma frase qualquer" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Isso não é uma imagem nem o link de uma.");
    fireEvent.paste(campo(), copiado({ files: [new File(["x"], "a.svg", { type: "image/svg+xml" })] }));
    expect(screen.getByRole("alert")).toHaveTextContent("Só imagens PNG, JPG, WebP ou GIF.");
    fireEvent.paste(campo(), copiado({ texto: "outra frase" }));
    fireEvent.paste(campo(), copiado({ files: [new File(["x"], "a.pdf", { type: "application/pdf" })] }));
    expect(screen.getByRole("alert")).toHaveTextContent("Só imagens PNG, JPG, WebP ou GIF.");
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("escolher um arquivo continua valendo", () => {
    const { onEscolher, container } = abrir();
    const seletor = container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const pedir = vi.spyOn(seletor, "click");
    fireEvent.click(screen.getByRole("button", { name: "Escolher arquivo" }));
    expect(pedir).toHaveBeenCalledOnce();
    const foto = PNG();
    fireEvent.change(seletor, { target: { files: [foto] } });
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith(foto);
    fechou();
  });

  it("o botão Colar lê a imagem copiada (o caminho do celular)", async () => {
    const getType = vi.fn(async () => new Blob(["x"], { type: "image/png" }));
    comClipboard(async () => [{ types: ["text/html", "image/png"], getType }]);
    const { onEscolher } = abrir();
    await clicar("Colar");
    expect(getType).toHaveBeenCalledWith("image/png");
    expect(onEscolher).toHaveBeenCalledOnce();
    expect(onEscolher.mock.calls[0][0]).toBeInstanceOf(File);
    expect(onEscolher.mock.calls[0][0]).toMatchObject({ type: "image/png" });
  });

  it("o botão Colar também aceita o link copiado", async () => {
    comClipboard(async () => [{ types: ["text/plain"], getType: async () => ({ text: async () => "https://exemplo.com/f.png" }) }]);
    const { onEscolher } = abrir();
    await clicar("Colar");
    await act(async () => abertas[0].onload?.());
    expect(onEscolher).toHaveBeenCalledExactlyOnceWith("https://exemplo.com/f.png");
  });

  it("nada copiado, ou o navegador não deixa ler: avisa o que fazer", async () => {
    const read = vi.fn(async (): Promise<unknown> => []);
    comClipboard(read);
    const { onEscolher } = abrir();
    await clicar("Colar");
    expect(screen.getByRole("alert")).toHaveTextContent("Não há imagem copiada.");
    read.mockRejectedValueOnce(new DOMException("não", "NotAllowedError"));
    await clicar("Colar");
    expect(screen.getByRole("alert")).toHaveTextContent("O navegador não deixou ler o que você copiou.");
    expect(onEscolher).not.toHaveBeenCalled();
  });

  it("sem a leitura do que foi copiado, o botão Colar não aparece", () => {
    abrir();
    expect(screen.queryByRole("button", { name: "Colar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Escolher arquivo" })).toBeInTheDocument();
  });
});

describe("imagemDoTexto", () => {
  it("aceita link https (o http vira https) e a imagem escrita no próprio endereço", async () => {
    expect(imagemDoTexto("  https://a.com/b.png ")).toBe("https://a.com/b.png");
    expect(imagemDoTexto("http://a.com/b.png")).toBe("https://a.com/b.png");
    // O teclado do celular começa com maiúscula, e o banco só aceita minúscula.
    expect(imagemDoTexto("Https://a.com/B.png")).toBe("https://a.com/B.png");
    // "Copiar endereço da imagem" no Google Imagens dá isto.
    const arquivo = imagemDoTexto(`data:image/jpeg;base64,${btoa("foto")}`) as File;
    expect(arquivo).toBeInstanceOf(File);
    expect(arquivo.type).toBe("image/jpeg");
    expect(arquivo.size).toBe(4);
  });

  it("recusa o resto", () => {
    for (const texto of ["", "uma frase", "a.com/b.png", "https://a.com/b c.png", "javascript:alert(1)", "data:text/html;base64,YQ==", "data:image/png;base64,***"])
      expect(imagemDoTexto(texto)).toBeNull();
  });
});
