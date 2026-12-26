import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ArquivoRecusado,
  PDF_MAXIMO,
  entregar,
  medidas,
  nomeInicial,
  nomeParaBaixar,
  paraEntregar,
  prepararArquivo,
  tamanhoLegivel,
} from "@/modules/vida/lib/arquivos";

// Preparar uma foto ou um PDF antes de cifrar, dar nome, baixar e compartilhar. O jsdom não desenha: a imagem e
// o canvas são de mentira, e o que se confere é o que o código pede a eles.
const JPG = [0xff, 0xd8, 0xff, 0xe1];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const WEBP = [...[..."RIFF"].map((c) => c.charCodeAt(0)), 1, 2, 3, 4, ...[..."WEBP"].map((c) => c.charCodeAt(0))];
const HEIC = [0, 0, 0, 24, ...[..."ftypheic"].map((c) => c.charCodeAt(0))];
const PDF = [..."%PDF-1.7\n"].map((c) => c.charCodeAt(0));

const arquivo = (bytes: number[], nome = "a", type = "") => {
  const conteudo = new Uint8Array(bytes);
  const f = new File([conteudo], nome, { type });
  // O File do jsdom não sabe se ler.
  const ler = (b: Uint8Array) => () => Promise.resolve(b.slice().buffer);
  return Object.assign(f, {
    arrayBuffer: ler(conteudo),
    slice: (de = 0, ate = conteudo.length) => ({ arrayBuffer: ler(conteudo.slice(de, ate)) }) as Blob,
  });
};
const recusa = async (f: File) => {
  const e = await prepararArquivo(f).then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(ArquivoRecusado);
  return (e as Error).message;
};

/** A imagem que o navegador "abre", e o que o canvas mostra depois de desenhada. */
const tela = { abre: true, largura: 3000, altura: 2000, pixel: (i: number) => i % 7, feitos: [] as string[], medida: "", lidas: 0 };
beforeEach(() => {
  Object.assign(tela, { abre: true, largura: 3000, altura: 2000, pixel: (i: number) => i % 7, feitos: [], medida: "", lidas: 0 });
  URL.createObjectURL = vi.fn(() => "blob:foto");
  URL.revokeObjectURL = vi.fn();
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    configurable: true,
    value: () => (tela.abre ? Promise.resolve() : Promise.reject(new DOMException("x", "EncodingError"))),
  });
  Object.defineProperty(HTMLImageElement.prototype, "naturalWidth", { configurable: true, get: () => tela.largura });
  Object.defineProperty(HTMLImageElement.prototype, "naturalHeight", { configurable: true, get: () => tela.altura });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    const ctx = {
      set fillStyle(cor: string) { tela.feitos.push(`cor ${cor}`); },
      fillRect: (...a: number[]) => void tela.feitos.push(`fundo ${a.join(",")}`),
      drawImage: (_: unknown, ...a: number[]) => { tela.medida = a.slice(2).join("x"); tela.feitos.push("foto"); },
      getImageData: (_x: number, y: number, l: number, a: number) => {
        tela.lidas += a;
        const px = new Uint32Array(l * a).map((_, i) => tela.pixel(y * l + i));
        return { data: new Uint8ClampedArray(px.buffer) };
      },
    };
    return ctx as unknown as CanvasRenderingContext2D;
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((ok, tipo, qualidade) => {
    tela.feitos.push(`${tipo} ${qualidade}`);
    ok(arquivo([...JPG, 9, 9], "saida", "image/jpeg"));
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("preparar", () => {
  it("a foto é regravada em JPEG, menor e com fundo branco, sem nada do arquivo original", async () => {
    for (const [nome, bytes] of [["jpg", JPG], ["png", PNG], ["webp", WEBP], ["heic", HEIC]] as const) {
      tela.feitos = [];
      const r = await prepararArquivo(arquivo([...bytes], nome));
      expect(r.tipo, nome).toBe("image/jpeg");
      expect([...r.bytes], nome).toEqual([...JPG, 9, 9]);
      expect(tela.medida, nome).toBe("2400x1600");
      expect(tela.feitos, nome).toEqual(["cor #fff", "fundo 0,0,2400,1600", "foto", "image/jpeg 0.9"]);
    }
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(4);
  });

  it("o tipo vem do conteúdo, não do nome", async () => {
    expect((await prepararArquivo(arquivo([...PDF, 1], "foto.jpg", "image/jpeg"))).tipo).toBe("application/pdf");
    expect(await recusa(arquivo([60, 115, 118, 103], "foto.jpg", "image/jpeg"))).toBe("Só foto ou PDF.");
  });

  it("o PDF vai como está, até 10 MB", async () => {
    const r = await prepararArquivo(arquivo([...PDF, 1, 2, 3], "a.pdf"));
    expect(r).toEqual({ tipo: "application/pdf", bytes: new Uint8Array([...PDF, 1, 2, 3]) });
    // Alguns scanners põem um pouco de lixo antes da marca.
    expect((await prepararArquivo(arquivo([0xef, 0xbb, 0xbf, ...PDF], "a.pdf"))).tipo).toBe("application/pdf");
    const grande = (tamanho: number) => Object.defineProperty(arquivo(PDF, "a.pdf"), "size", { value: tamanho });
    expect(await recusa(grande(PDF_MAXIMO + 200_000))).toBe("O PDF tem 10,2 MB, e cabem 10 MB.");
    expect(await recusa(grande(PDF_MAXIMO + 1))).toBe("O PDF passa de 10 MB.");
    await expect(prepararArquivo(grande(PDF_MAXIMO))).resolves.toBeTruthy();
  });

  it("diz por que recusou", async () => {
    expect(await recusa(arquivo([71, 73, 70, 56], "a.gif", "image/gif"))).toBe("Só foto ou PDF.");
    expect(await recusa(arquivo([], "a.jpg"))).toBe("O arquivo está vazio.");
    tela.abre = false;
    expect(await recusa(arquivo(HEIC, "a.heic"))).toBe("Este navegador não abre foto HEIC. Mande pelo iPhone ou converta para JPG.");
    expect(await recusa(arquivo(JPG, "a.jpg"))).toBe("Não deu para abrir esta foto. Tente outra.");
  });

  it("foto que saiu de uma cor só é recusada; uma diferença no fim basta para aceitar", async () => {
    tela.pixel = () => 0xffffffff;
    expect(await recusa(arquivo(JPG))).toBe("A foto saiu em branco. Tente de novo.");
    expect(tela.lidas).toBe(1600);
    tela.pixel = (i) => (i === 2400 * 1600 - 1 ? 1 : 0);
    await expect(prepararArquivo(arquivo(JPG))).resolves.toBeTruthy();
    // Diferente logo no começo: não lê a foto inteira.
    tela.lidas = 0;
    tela.pixel = (i) => i % 5;
    await prepararArquivo(arquivo(JPG));
    expect(tela.lidas).toBeLessThan(200);
  });

  it("não regravou: não sobe", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((ok) => ok(null));
    expect(await recusa(arquivo(JPG))).toBe("A foto saiu em branco. Tente de novo.");
  });

  it("o tamanho nunca é zero nem maior que o original", () => {
    expect(medidas(12000, 800)).toEqual({ largura: 2400, altura: 160 });
    expect(medidas(1, 5000)).toEqual({ largura: 1, altura: 2400 });
    expect(medidas(20000, 3)).toEqual({ largura: 2400, altura: 1 });
    expect(medidas(300, 200)).toEqual({ largura: 300, altura: 200 });
  });
});

describe("nomes", () => {
  const nome = (arquivo: string, extra: Partial<Parameters<typeof nomeInicial>[1]> = {}) =>
    nomeInicial(arquivo, { foto: true, tipo: "outro", fotosAntes: 0, daCamera: false, usados: [], ...extra });

  it("as duas primeiras fotos de CNH e Identidade são Frente e Verso; um PDF fica com o nome dele", () => {
    for (const tipo of ["cnh", "identidade"] as const) {
      expect(nome("IMG_1.jpg", { tipo })).toBe("Frente");
      expect(nome("image.jpg", { tipo, daCamera: true, fotosAntes: 1, usados: ["Frente"] })).toBe("Verso");
      expect(nome("IMG_3.jpg", { tipo, fotosAntes: 2, usados: ["Frente", "Verso"] })).toBe("IMG_3");
    }
    expect(nome("CNH-e.pdf", { tipo: "cnh", foto: false })).toBe("CNH-e");
    expect(nome("IMG_1.jpg", { tipo: "passaporte" })).toBe("IMG_1");
  });

  it("tirou a Frente para fotografar de novo: a nova é a Frente, também com o Verso já lá", () => {
    expect(nome("image.jpg", { tipo: "cnh", daCamera: true, fotosAntes: 1, usados: ["Verso"] })).toBe("Frente");
    expect(nome("image.jpg", { tipo: "cnh", daCamera: true, fotosAntes: 1, usados: ["Frente"] })).toBe("Verso");
    // A primeira ganhou outro nome: a segunda continua sendo o verso.
    expect(nome("image.jpg", { tipo: "cnh", daCamera: true, fotosAntes: 1, usados: ["CNH aberta"] })).toBe("Verso");
  });

  it("a da câmera é Foto 1, Foto 2", () => {
    expect(nome("image.jpg", { daCamera: true })).toBe("Foto 1");
    expect(nome("image.jpg", { daCamera: true, fotosAntes: 1, usados: ["Foto 1"] })).toBe("Foto 2");
    expect(nome("image.jpg", { daCamera: true, fotosAntes: 3, usados: ["Foto 2"] })).toBe("Foto 1");
  });

  it("nome estranho, vazio, comprido ou repetido", () => {
    expect(nome(".pdf", { foto: false })).toBe("Arquivo 1");
    expect(nome("  .jpg")).toBe("Foto 1");
    expect([...nome(`${"🪪".repeat(300)}.jpg`)]).toHaveLength(30);
    expect(nome(`${"a".repeat(300)}.jpg`)).toBe("a".repeat(60));
    expect(nome("v1.2 final.pdf", { foto: false })).toBe("v1.2 final");
    expect(nome("contrato.pdf", { foto: false, usados: ["contrato"] })).toBe("contrato 2");
    expect(nome(`${"a".repeat(80)}.jpg`, { usados: ["a".repeat(60)] })).toBe(`${"a".repeat(58)} 2`);
  });

  it("para baixar: documento e arquivo, sem o que o sistema recusa", () => {
    const de = (d: string, n: string, tipo: "image/jpeg" | "application/pdf" = "image/jpeg") => nomeParaBaixar(d, { nome: n, tipo });
    expect(de("CNH", "Frente")).toBe("CNH - Frente.jpg");
    expect(de("Contrato", "Assinado", "application/pdf")).toBe("Contrato - Assinado.pdf");
    expect(de("../a:b", 'c/d\\e*?"<>|')).toBe("a-b - c-d-e.jpg");
    expect(de("Linha\nnova\u202e", " fim. ")).toBe("Linha nova - fim.jpg");
    expect(de("Identidade 🪪", "Verso")).toBe("Identidade 🪪 - Verso.jpg");
    expect(de("...", "///")).toBe("Documento.jpg");
    expect(de("N".repeat(80), "a".repeat(60)).length).toBeLessThanOrEqual(150);
  });

  it("o tamanho em palavras", () => {
    expect([0, 900, 340 * 1024, 1024 * 1024, 1.25 * 1024 * 1024, 10 * 1024 * 1024].map(tamanhoLegivel)).toEqual([
      "1 KB", "1 KB", "340 KB", "1 MB", "1,3 MB", "10 MB",
    ]);
  });
});

describe("entregar", () => {
  const f = () => paraEntregar("CNH", { nome: "Frente", tipo: "image/jpeg" }, new Uint8Array(JPG));
  const aparelho = (toque: boolean, share?: (d: ShareData) => Promise<void>, canShare = () => true) => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("coarse") && toque }));
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: share && canShare });
  };
  const baixados = () => {
    const nomes: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      nomes.push(`${this.download} ${this.href}`);
    });
    return nomes;
  };

  it("no celular abre a folha do sistema, com o nome e o tipo certos", async () => {
    const share = vi.fn(() => Promise.resolve());
    aparelho(true, share);
    const nomes = baixados();
    expect(await entregar([f()])).toBe("feito");
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }];
    expect(files.map((x) => [x.name, x.type])).toEqual([["CNH - Frente.jpg", "image/jpeg"]]);
    expect(nomes).toEqual([]);
  });

  it("dois com o mesmo nome saem com nomes diferentes: na mesma pasta, um cobriria o outro", async () => {
    const share = vi.fn(() => Promise.resolve());
    aparelho(true, share);
    const de = (nome: string, tipo: "image/jpeg" | "application/pdf" = "image/jpeg") => paraEntregar("CNH", { nome, tipo }, new Uint8Array(JPG));
    await entregar([de("Frente"), de("frente"), de("Frente 2"), de("Frente", "application/pdf"), de("Frente")]);
    const [{ files }] = share.mock.calls[0] as unknown as [{ files: File[] }];
    expect(files.map((x) => x.name)).toEqual(["CNH - Frente.jpg", "CNH - frente 2.jpg", "CNH - Frente 2 2.jpg", "CNH - Frente.pdf", "CNH - Frente 3.jpg"]);
    expect(files.map((x) => [x.type, x.size])).toEqual(Array.from({ length: 5 }, (_, i) => [i === 3 ? "application/pdf" : "image/jpeg", JPG.length]));
  });

  it("cancelar não é erro; sem o toque pede outro; o resto é erro", async () => {
    for (const [nome, esperado] of [["AbortError", "cancelou"], ["NotAllowedError", "toque"], ["DataError", "erro"]] as const) {
      aparelho(true, () => Promise.reject(new DOMException("x", nome)));
      expect(await entregar([f()]), nome).toBe(esperado);
    }
  });

  it("no computador, ou onde a folha não existe ou não aceita, baixa", async () => {
    vi.useFakeTimers();
    try {
      for (const preparar of [() => aparelho(false, vi.fn()), () => aparelho(true), () => aparelho(true, vi.fn(), () => false)]) {
        preparar();
        const nomes = baixados();
        const fim = entregar([f(), f()]);
        await vi.advanceTimersByTimeAsync(1_000);
        expect(await fim).toBe("feito");
        expect(nomes).toEqual(["CNH - Frente.jpg blob:foto", "CNH - Frente 2.jpg blob:foto"]);
      }
      await vi.advanceTimersByTimeAsync(60_000);
      expect(URL.revokeObjectURL).toHaveBeenCalledTimes(6);
    } finally {
      vi.useRealTimers();
    }
  });
});
