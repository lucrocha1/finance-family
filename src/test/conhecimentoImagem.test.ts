import { reduzirImagem } from "@/modules/conhecimento/lib/imagem";

// O jsdom não desenha: o canvas é um dublê que grava só os tipos que o navegador da vez sabe gravar.
const desenho = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "", globalCompositeOperation: "source-over" };
function navegador(grava: string[], { largura = 4000, altura = 3000 } = {}) {
  const abrir = vi.fn(async (_f: Blob, _opcoes?: ImageBitmapOptions) => ({ width: largura, height: altura, close: () => {} }));
  vi.stubGlobal("createImageBitmap", abrir);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(desenho as unknown as null);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((pronto, tipo = "image/png") =>
    pronto(new Blob(["x"], { type: grava.includes(tipo) ? tipo : "image/png" })),
  );
  return abrir;
}
const foto = (bytes: number) => {
  const f = new File(["x"], "image.png", { type: "image/png" });
  Object.defineProperty(f, "size", { value: bytes });
  return f;
};

beforeEach(() => {
  desenho.fillRect.mockClear();
  desenho.globalCompositeOperation = "source-over";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reduzirImagem", () => {
  it("grava em WebP, com a foto do celular já girada", async () => {
    const abrir = navegador(["image/webp", "image/jpeg"]);
    const f = foto(12_000_000);
    expect((await reduzirImagem(f)).type).toBe("image/webp");
    expect(abrir).toHaveBeenCalledWith(f, { imageOrientation: "from-image" });
    expect(desenho.fillRect).not.toHaveBeenCalled();
  });

  it("no iPhone, que não grava WebP, vai em JPEG, com o fundo atrás do que era transparente", async () => {
    navegador(["image/jpeg"]);
    expect((await reduzirImagem(foto(12_000_000))).type).toBe("image/jpeg");
    expect(desenho.globalCompositeOperation).toBe("destination-over");
    expect(desenho.fillRect).toHaveBeenCalledWith(0, 0, 1600, 1200);
  });

  it("sem nenhum dos dois, fica o arquivo original", async () => {
    navegador([]);
    const f = foto(12_000_000);
    expect(await reduzirImagem(f)).toBe(f);
  });

  it("dentro do tamanho, só a pesada demais é regravada", async () => {
    navegador(["image/webp"], { largura: 1500, altura: 1500 });
    const leve = foto(900_000);
    expect(await reduzirImagem(leve)).toBe(leve);
    expect((await reduzirImagem(foto(6_000_000))).type).toBe("image/webp");
  });
});
