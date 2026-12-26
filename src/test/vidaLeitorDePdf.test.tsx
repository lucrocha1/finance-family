import { act, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import LeitorDePdf from "@/modules/vida/components/documentos/LeitorDePdf";

// O leitor com o pdf.js de mentira: o que ele pede, o que desenha e o que solta. O PDF de verdade é conferido à mão,
// no site compilado.
const h = vi.hoisted(() => ({
  opcoes: null as null | Record<string, unknown>,
  abrir: (() => Promise.reject(new Error("x"))) as () => Promise<unknown>,
  fechou: vi.fn(async () => {}),
  terminou: vi.fn(),
  /** O desenho de cada página: pronto na hora, a não ser que o teste segure. */
  desenho: (() => Promise.resolve()) as () => Promise<void>,
  erroDoTrabalhador: null as null | (() => void),
}));
vi.mock("pdfjs-dist/legacy/build/pdf.mjs", () => ({
  getDocument: (o: Record<string, unknown>) => {
    h.opcoes = o;
    return { promise: h.abrir(), destroy: h.fechou };
  },
  PDFWorker: { create: () => ({ destroy: () => {} }) },
}));
vi.mock("pdfjs-dist/legacy/build/pdf.worker.mjs?worker", () => ({
  default: class {
    terminate = h.terminou;
    addEventListener(_: string, f: () => void) {
      h.erroDoTrabalhador = f;
    }
  },
}));

type Alvo = { ver: (sim: boolean) => void; el: Element };
let alvos: Alvo[] = [];
const desenhos: { n: number; largura: number; altura: number; cancelar: ReturnType<typeof vi.fn> }[] = [];
const paginas = (total: number, largura = 600, altura = 800) => async () => ({
  numPages: total,
  getPage: async (n: number) => ({
    getViewport: ({ scale }: { scale: number }) => ({ width: largura * scale, height: altura * scale }),
    render: ({ canvas }: { canvas: HTMLCanvasElement }) => {
      const cancelar = vi.fn();
      desenhos.push({ n, largura: canvas.width, altura: canvas.height, cancelar });
      return { promise: h.desenho(), cancel: cancelar };
    },
    cleanup: () => true,
  }),
});
const BYTES = new Uint8Array([1, 2, 3]);
const telas = () => screen.getAllByRole("img").map((c) => c as HTMLCanvasElement);

beforeEach(() => {
  alvos = [];
  desenhos.length = 0;
  vi.clearAllMocks();
  h.erroDoTrabalhador = null;
  h.desenho = () => Promise.resolve();
  Object.defineProperty(window, "devicePixelRatio", { configurable: true, value: 3 });
  globalThis.IntersectionObserver = class {
    constructor(private f: (e: { isIntersecting: boolean }[]) => void) {}
    observe(el: Element) {
      alvos.push({ el, ver: (sim) => act(() => this.f([{ isIntersecting: sim }])) });
    }
    disconnect() {}
  } as never;
  globalThis.ResizeObserver = class {
    constructor(private f: (e: { contentRect: { width: number } }[]) => void) {}
    observe() {
      this.f([{ contentRect: { width: 390 } }]);
    }
    disconnect() {}
  } as never;
});

it("com senha, e estragado: diz qual dos dois", async () => {
  h.abrir = () => Promise.reject(Object.assign(new Error("x"), { name: "PasswordException" }));
  const { unmount } = render(<LeitorDePdf bytes={BYTES} grande={false} />);
  expect(await screen.findByText("Este PDF tem senha. Baixe para abrir.")).toBeInTheDocument();
  unmount();
  h.abrir = () => Promise.reject(Object.assign(new Error("x"), { name: "InvalidPDFException" }));
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  expect(await screen.findByText("Não deu para mostrar este PDF.")).toBeInTheDocument();
});

it("o trabalhador do leitor não carregou (sem internet): diz, em vez de ficar abrindo", async () => {
  h.abrir = () => new Promise(() => {});
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  expect(screen.getByText("Abrindo…")).toBeInTheDocument();
  act(() => h.erroDoTrabalhador!());
  expect(screen.getByText("Não deu para mostrar este PDF.")).toBeInTheDocument();
});

it("sem WebAssembly, que a proteção do site não deixa, e com uma cópia dos bytes", async () => {
  h.abrir = paginas(1);
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  await screen.findByRole("img", { name: "Página 1 de 1" });
  expect(h.opcoes).toMatchObject({ useWasm: false, wasmUrl: expect.stringMatching(/\/$/) });
  // O leitor leva os bytes embora: com os originais, baixar depois sairia vazio.
  expect(h.opcoes!.data).toEqual(BYTES);
  expect(h.opcoes!.data).not.toBe(BYTES);
});

it("desenha só as páginas perto da vista, com até 2 pontos por pixel, e solta as que saem", async () => {
  h.abrir = paginas(3);
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  await screen.findByRole("img", { name: "Página 3 de 3" });
  expect(alvos).toHaveLength(3);
  expect(desenhos).toEqual([]);
  alvos[1].ver(true);
  await waitFor(() => expect(desenhos).toMatchObject([{ n: 2, largura: 780, altura: 1040 }]));
  alvos[1].ver(false);
  expect(desenhos[0].cancelar).toHaveBeenCalled();
  expect(telas()[1].width).toBe(0);
});

it("a página pesada diz que está abrindo até o desenho terminar, em vez de ficar em branco", async () => {
  let terminar = () => {};
  h.desenho = () => new Promise((ok) => (terminar = ok));
  h.abrir = paginas(2);
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  await screen.findByRole("img", { name: "Página 1 de 2" });
  expect(screen.queryByText("Abrindo…")).toBeNull();
  alvos[0].ver(true);
  await waitFor(() => expect(desenhos).toHaveLength(1));
  // Só ela: a outra está longe da vista.
  expect(screen.getAllByText("Abrindo…")).toHaveLength(1);
  expect(telas()[0]).toHaveClass("opacity-0");
  await act(async () => terminar());
  expect(screen.queryByText("Abrindo…")).toBeNull();
  expect(telas()[0]).not.toHaveClass("opacity-0");
});

it("a página que não deu para desenhar diz isso, e não que está abrindo", async () => {
  h.desenho = () => Promise.reject(new Error("x"));
  h.abrir = paginas(1);
  render(<LeitorDePdf bytes={BYTES} grande={false} />);
  await screen.findByRole("img", { name: "Página 1 de 1" });
  alvos[0].ver(true);
  expect(await screen.findByText("Não deu para mostrar esta página.")).toBeInTheDocument();
  expect(screen.queryByText("Abrindo…")).toBeNull();
});

it("no tamanho maior a página dobra, sem passar do que o iPhone aguenta numa tela", async () => {
  h.abrir = paginas(1, 600, 60_000);
  render(<LeitorDePdf bytes={BYTES} grande />);
  await screen.findByRole("img", { name: "Página 1 de 1" });
  alvos[0].ver(true);
  await waitFor(() => expect(desenhos).toHaveLength(1));
  expect(desenhos[0].largura * desenhos[0].altura).toBeLessThanOrEqual(16_000_000);
  expect(telas()[0].parentElement!.style.width).toBe("780px");
});

it("fechou: o leitor e o trabalhador param", async () => {
  h.abrir = paginas(1);
  const { unmount } = render(<LeitorDePdf bytes={BYTES} grande={false} />);
  await screen.findByRole("img", { name: "Página 1 de 1" });
  unmount();
  expect(h.fechou).toHaveBeenCalled();
  await waitFor(() => expect(h.terminou).toHaveBeenCalled());
});
