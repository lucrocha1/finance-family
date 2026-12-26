import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { abrirComSenha, cifrarArquivo, cifrarDocumento, type ArquivoGuardado, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import DocumentosPage from "@/modules/vida/pages/Documentos";
import { banco } from "./vidaBancoFalso";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// Os arquivos no painel e em tela cheia, com a criptografia de verdade e o banco em memória. Só o leitor de PDF é de
// mentira (o de verdade: vidaLeitorDePdf.test.tsx). Dados inventados, em 25/12/2026.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu", email: "voce@exemplo.com" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock("@/modules/vida/components/documentos/LeitorDePdf", () => ({
  default: ({ bytes, grande }: { bytes: Uint8Array; grande: boolean }) => <p>{`PDF de ${bytes.length} bytes${grande ? ", maior" : ""}`}</p>,
}));

const DOC = "20000000-0000-4000-8000-000000000001";
const OUTRO = "20000000-0000-4000-8000-000000000002";
const id = (n: number) => `30000000-0000-4000-8000-00000000000${n}`;
const FRENTE: ArquivoGuardado = { id: id(1), nome: "Frente", tipo: "image/jpeg", tamanho: 4 };
const VERSO: ArquivoGuardado = { ...FRENTE, id: id(2), nome: "Verso" };
const EXAME: ArquivoGuardado = { id: id(3), nome: "Exame", tipo: "application/pdf", tamanho: 230_000 };

let sessao: SessaoDoCofre;
let linhas: Record<string, unknown>[];
let cifrados: [string, Uint8Array][];
const linha = async (docId: string, name: string, arquivos: ArquivoGuardado[]) => ({
  id: docId, vault_id: REGISTRO_FIXO.id, user_id: "eu", version: 1, name, kind: "cnh", expires_on: "2027-01-17", remind_before: ["30d"],
  place: null, files: arquivos.map((a) => a.id), ...(await cifrarDocumento({ numero: "", emissao: null, notas: "", arquivos }, docId, 1, sessao)),
});

/** Os endereços de foto que ainda existem. */
const vivos = new Set<string>();
let buscas = 0;
let cofre: ReturnType<typeof useCofre>;
const Espia = () => {
  cofre = useCofre();
  return null;
};
const montar = async (antesDeAbrir = () => {}) => {
  const r = render(
    <MemoryRouter initialEntries={[`/vida/documentos?documento=${DOC}`]}>
      <CofreProvider>
        <Espia />
        <DocumentosPage />
      </CofreProvider>
    </MemoryRouter>,
  );
  await screen.findByText("Cofre trancado");
  antesDeAbrir();
  act(() => cofre.abrir(sessao));
  await screen.findByRole("list", { name: "Arquivos" });
  return r;
};
const clicar = (nome: string | RegExp, el: { getByRole: typeof screen.getByRole } = screen) => fireEvent.click(el.getByRole("button", { name: nome }));
const fotos = () => within(screen.getByRole("list", { name: "Arquivos" })).queryAllByRole("presentation", { hidden: true }).filter((e) => e.tagName === "IMG");
const comFotos = (n: number) => waitFor(() => expect(fotos()).toHaveLength(n));
const tela = (nome: string) => within(screen.getByRole("dialog", { name: nome }));
const aparelho = (celular: boolean) => {
  // Tela larga nos dois: aqui só importa o toque.
  window.matchMedia = ((query: string) => ({ matches: query.includes("coarse") ? celular : true, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
/** O que estava a caminho chega, e o que vier depois dele (decifrar, mostrar, avisar) tem tempo de acontecer. */
const chegar = (soltar: () => void) =>
  act(async () => {
    banco.espera = null;
    soltar();
    await new Promise((ok) => setTimeout(ok, 150));
  });
const compartilhar = vi.fn<(d: { files: File[] }) => Promise<void>>();
const baixados: string[] = [];

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
  linhas = [await linha(DOC, "CNH", [FRENTE, VERSO, EXAME]), await linha(OUTRO, "RG", [])];
  const de = async (a: ArquivoGuardado, n: number): Promise<[string, Uint8Array]> => [
    `eu/${REGISTRO_FIXO.id}/${a.id}`, new Uint8Array(await cifrarArquivo(new Uint8Array(n).fill(7), DOC, a.id, sessao)),
  ];
  cifrados = [await de(FRENTE, 4), await de(VERSO, 5), await de(EXAME, 6)];
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-25T12:00:00"));
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.documents = linhas.map((l) => ({ ...l }));
  for (const [onde, bytes] of cifrados) banco.arquivos.set(onde, bytes);
  buscas = 0;
  banco.antesDe["storage.download"] = () => void buscas++;
  vivos.clear();
  let n = 0;
  URL.createObjectURL = vi.fn(() => {
    const url = `blob:${++n}`;
    vivos.add(url);
    return url;
  });
  URL.revokeObjectURL = vi.fn((url: string) => void vivos.delete(url));
  baixados.length = 0;
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    baixados.push(this.download);
  });
  vi.clearAllMocks();
  compartilhar.mockReset().mockResolvedValue();
  Object.assign(navigator, { canShare: () => true, share: compartilhar });
  aparelho(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("no painel", () => {
  it("as fotos aparecem sozinhas; o PDF diz o tamanho e só é buscado no toque", async () => {
    await montar();
    await comFotos(2);
    expect(buscas).toBe(2);
    expect(screen.getByRole("button", { name: "Abrir Exame" })).toHaveTextContent("225 KB");
    clicar("Abrir Exame");
    expect(await tela("Exame").findByText("PDF de 6 bytes")).toBeInTheDocument();
    expect(buscas).toBe(3);
    // Já está aqui: abrir de novo não busca.
    clicar("Fechar", tela("Exame"));
    clicar("Abrir Exame");
    await tela("Exame").findByText("PDF de 6 bytes");
    expect(buscas).toBe(3);
  });

  it("uma que não veio diz, e Tentar de novo busca só ela", async () => {
    banco.naoChegar["storage.download"] = 1;
    await montar();
    await comFotos(1);
    expect(await screen.findByText("Não abriu")).toBeInTheDocument();
    clicar("Tentar abrir Frente de novo");
    await comFotos(2);
    expect(screen.queryByText("Não abriu")).toBeNull();
    expect(buscas).toBe(3);
  });

  it("passar a outro documento, ou sair da tela, libera as fotos", async () => {
    const { unmount } = await montar();
    await comFotos(2);
    expect(vivos.size).toBe(2);
    clicar(/^RG/);
    expect(vivos.size).toBe(0);
    clicar(/^CNH/);
    await comFotos(2);
    unmount();
    expect(vivos.size).toBe(0);
  });

  it("trancar com a foto ainda a caminho: ela não aparece nem fica na memória", async () => {
    let soltar = () => {};
    await montar(() => (banco.espera = new Promise((ok) => (soltar = ok))));
    act(() => cofre.trancar());
    await chegar(soltar);
    expect(vivos.size).toBe(0);
    expect(screen.getByText("Destrave o cofre para ver o número, os arquivos e as notas.")).toBeInTheDocument();
  });

  it("passar a outro documento com a foto ainda a caminho: ela não fica na memória", async () => {
    let soltar = () => {};
    await montar(() => (banco.espera = new Promise((ok) => (soltar = ok))));
    clicar(/^RG/);
    await chegar(soltar);
    expect(buscas).toBe(2);
    expect(vivos.size).toBe(0);
  });
});

describe("em tela cheia", () => {
  it("a foto cabe na tela, e um toque alterna para o tamanho maior", async () => {
    await montar();
    await comFotos(2);
    clicar("Abrir Verso");
    const foto = tela("Verso").getByRole("img", { name: "Verso" });
    const maior = tela("Verso").getByRole("button", { name: "Tamanho maior" });
    expect(maior).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(foto);
    expect(maior).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(maior);
    expect(maior).toHaveAttribute("aria-pressed", "false");
    clicar("Fechar", tela("Verso"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("trancar tira a foto da tela na hora e libera tudo; o painel fica trancado", async () => {
    await montar();
    await comFotos(2);
    clicar("Abrir Frente");
    act(() => cofre.trancar());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(vivos.size).toBe(0);
    expect(document.body.innerHTML).not.toContain("Frente");
    expect(screen.getByRole("complementary", { name: "CNH" })).toBeInTheDocument();
  });

  it("o PDF que não veio diz, e dá para tentar de novo ali mesmo", async () => {
    await montar();
    await comFotos(2);
    banco.falhar["storage.download"] = "x";
    clicar("Abrir Exame");
    expect(await tela("Exame").findByText("Não abriu")).toBeInTheDocument();
    banco.falhar = {};
    clicar("Tentar de novo", tela("Exame"));
    expect(await tela("Exame").findByText("PDF de 6 bytes")).toBeInTheDocument();
  });

  it("no computador, baixa com o nome do documento", async () => {
    await montar();
    await comFotos(2);
    clicar("Abrir Frente");
    clicar("Baixar ou compartilhar", tela("Frente"));
    await waitFor(() => expect(baixados).toEqual(["CNH - Frente.jpg"]));
    expect(compartilhar).not.toHaveBeenCalled();
  });
});

describe("baixar ou compartilhar todos", () => {
  const nomes = () => compartilhar.mock.calls.at(-1)![0].files.map((f) => f.name);
  const TODOS = ["CNH - Frente.jpg", "CNH - Verso.jpg", "CNH - Exame.pdf"];

  it("no celular, se ainda falta buscar: Preparando…, e um segundo toque compartilha", async () => {
    aparelho(true);
    await montar();
    await comFotos(2);
    compartilhar.mockRejectedValueOnce(new DOMException("x", "NotAllowedError"));
    clicar("Baixar ou compartilhar");
    expect(screen.getByRole("button", { name: "Preparando…" })).toBeDisabled();
    clicar(await screen.findByRole("button", { name: "Compartilhar agora" }).then(() => "Compartilhar agora"));
    await screen.findByRole("button", { name: "Baixar ou compartilhar" });
    expect(compartilhar).toHaveBeenCalledTimes(2);
    expect(nomes()).toEqual(TODOS);
    expect(buscas).toBe(3);
  });

  it("cancelar a folha não é erro", async () => {
    aparelho(true);
    await montar();
    await comFotos(2);
    compartilhar.mockRejectedValueOnce(new DOMException("x", "AbortError"));
    clicar("Baixar ou compartilhar");
    await waitFor(() => expect(compartilhar).toHaveBeenCalled());
    await screen.findByRole("button", { name: "Baixar ou compartilhar" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("no computador, baixa todos", async () => {
    await montar();
    await comFotos(2);
    clicar("Baixar ou compartilhar");
    await waitFor(() => expect(baixados).toEqual(TODOS));
  });

  it("um não veio: não entrega pela metade, e o aviso não diz o nome dele", async () => {
    await montar();
    await comFotos(2);
    banco.falhar["storage.download"] = "x";
    clicar("Baixar ou compartilhar");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para buscar todos os arquivos. Tente de novo."));
    expect(baixados).toEqual([]);
  });

  it("trancou enquanto preparava: nada sai", async () => {
    await montar();
    await comFotos(2);
    let soltar = () => {};
    banco.espera = new Promise((ok) => (soltar = ok));
    clicar("Baixar ou compartilhar");
    act(() => cofre.trancar());
    await chegar(soltar);
    expect(baixados).toEqual([]);
    expect(toast.error).not.toHaveBeenCalled();
  });
});
