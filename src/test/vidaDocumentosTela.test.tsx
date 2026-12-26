import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { abrirComSenha, cifrarDocumento, type ConteudoDoDocumento, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import DocumentosPage from "@/modules/vida/pages/Documentos";
import { banco } from "./vidaBancoFalso";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// A tela inteira, com a criptografia de verdade e o banco em memória. Dados inventados, em 25/12/2026.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu", email: "voce@exemplo.com" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const id = (n: number) => `20000000-0000-4000-8000-00000000000${n}`;
const arquivo = (n: number, nome: string, tipo: "image/jpeg" | "application/pdf" = "image/jpeg") => ({
  id: `30000000-0000-4000-8000-00000000000${n}`, nome, tipo, tamanho: 230_000,
});
const conteudo = (extra: Partial<ConteudoDoDocumento> = {}): ConteudoDoDocumento => ({ numero: "", emissao: null, notas: "", arquivos: [], ...extra });
const CNH = conteudo({ numero: "98765432100", emissao: "2017-01-17", notas: "Categoria AB", arquivos: [arquivo(1, "Frente"), arquivo(2, "Verso")] });
const SEGREDOS = ["98765432100", "FX123456", "17/01/2017", "Categoria AB", "Frente", "Verso", "Apólice"];

let sessao: SessaoDoCofre;
let linhas: Record<string, unknown>[];
const linha = async (n: number, name: string, kind: string, expires_on: string | null, remind_before: string[], place: string | null, c = conteudo()) => ({
  id: id(n), vault_id: REGISTRO_FIXO.id, user_id: "eu", version: 1, name, kind, expires_on, remind_before, place,
  files: c.arquivos.map((a) => a.id), ...(await cifrarDocumento(c, id(n), 1, sessao)),
});

let cofre: ReturnType<typeof useCofre>;
let endereco = "";
const Espia = () => {
  cofre = useCofre();
  endereco = useLocation().search;
  return null;
};
const montar = async (rota = "/vida/documentos") => {
  const r = render(
    <MemoryRouter initialEntries={[rota]}>
      <CofreProvider>
        <Espia />
        <DocumentosPage />
      </CofreProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.querySelector(".animate-pulse")).toBeNull());
  return r;
};
const destravar = async () => {
  act(() => cofre.abrir(sessao));
  await screen.findByText("Cofre destravado");
};
const clicar = (nome: string | RegExp, onde: { getByRole: typeof screen.getByRole } = screen) => fireEvent.click(onde.getByRole("button", { name: nome }));
const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const painel = (nome: string) => within(screen.getByRole("complementary", { name: nome }));
const daSecao = (titulo: string) =>
  within(screen.getByRole("region", { name: titulo })).getAllByRole("button").map((b) => b.querySelector("strong")!.textContent);
const titulos = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const semSegredo = () => {
  const html = document.documentElement.outerHTML;
  for (const s of SEGREDOS) expect(html).not.toContain(s);
};
const largo = (sim: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: sim, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
const verVisibilidade = (estado: "hidden" | "visible") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: estado });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};
const noDia = (iso: string) => vi.setSystemTime(new Date(`${iso}T12:00:00`));

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
  linhas = await Promise.all([
    linha(1, "Seguro do celular", "seguro", "2026-12-18", ["30d"], null, conteudo({ arquivos: [arquivo(3, "Apólice", "application/pdf")] })),
    linha(2, "CNH", "cnh", "2027-01-17", ["30d", "60d"], "Na carteira", CNH),
    linha(3, "Passaporte", "passaporte", "2031-08-14", ["60d", "8m"], "Gaveta do quarto", conteudo({ numero: "FX123456" })),
    linha(4, "Contrato do aluguel", "contrato", "2027-03-26", [], "Pasta azul, no escritório"),
    linha(5, "Certidão de nascimento", "certidao", null, [], "Casa dos meus pais"),
  ]);
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  noDia("2026-12-25");
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.documents = linhas.map((l) => ({ ...l }));
  vi.clearAllMocks();
  largo(true);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
});
afterEach(() => vi.useRealTimers());

describe("vazios e erros", () => {
  it("sem cofre: convida a criar", async () => {
    banco.zerar();
    await montar();
    expect(screen.getByText("Crie o cofre para guardar os seus documentos")).toBeInTheDocument();
    clicar("Criar o cofre");
    expect(screen.getByRole("dialog", { name: "Criar o cofre" })).toBeInTheDocument();
  });

  it("não deu para ler: diz por quê e tenta de novo", async () => {
    banco.falhar["documents.select"] = "500";
    await montar();
    expect(screen.getByText("Não deu para abrir os documentos. Eles precisam de internet.")).toBeInTheDocument();
    banco.falhar = {};
    clicar("Tentar de novo");
    expect(await screen.findByText("Cofre trancado")).toBeInTheDocument();
  });

  it("nenhum documento, e nenhum encontrado", async () => {
    banco.documents = [];
    const { unmount } = await montar();
    expect(screen.getByText("Nenhum documento ainda")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Guardar o primeiro" })).toBeInTheDocument();
    unmount();
    banco.documents = linhas;
    await montar();
    digitar("Buscar documentos", "geladeira");
    expect(screen.getByText("Nenhum documento encontrado")).toBeInTheDocument();
    clicar("Limpar busca");
    expect(titulos()).toHaveLength(4);
  });
});

describe("a lista", () => {
  it("trancada já diz o que vence, e nada do que é secreto está no HTML", async () => {
    await montar();
    expect(titulos()).toEqual(["Vencido · 1", "Vence em breve · 1", "Em dia · 2", "Não vence · 1"]);
    expect(daSecao("Em dia")).toEqual(["Contrato do aluguel", "Passaporte"]);
    const cnh = screen.getByRole("button", { name: /^CNH/ });
    expect(cnh).toHaveTextContent("Na carteira");
    expect(cnh).toHaveTextContent("2 arquivos");
    expect(cnh).toHaveTextContent("em 23 dias");
    expect(cnh).toHaveTextContent("17/01/2027");
    expect(within(cnh).getByText("em 23 dias")).toHaveClass("text-warning");
    const seguro = screen.getByRole("button", { name: /^Seguro do celular/ });
    expect(within(seguro).getByText("há 7 dias")).toHaveClass("text-destructive");
    // Sem lugar anotado, o tipo.
    expect(within(seguro).getByText("Seguro")).toBeInTheDocument();
    expect(seguro).toHaveTextContent("1 arquivo");
    expect(screen.getByText("Nome, vencimento e lugar ficam à vista. Número, arquivos e notas estão cifrados.")).toBeInTheDocument();
    semSegredo();
  });

  it("busca por nome, lugar e tipo, e o filtro Vencendo", async () => {
    await montar();
    digitar("Buscar documentos", "ESCRITORIO");
    expect(screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"))).toEqual(["Cofre", "Em dia"]);
    digitar("Buscar documentos", "certidao");
    expect(daSecao("Não vence")).toEqual(["Certidão de nascimento"]);
    digitar("Buscar documentos", "");
    clicar("Vencendo · 2");
    expect(titulos()).toEqual(["Vencido · 1", "Vence em breve · 1"]);
  });

  it("nada vencendo: o filtro some", async () => {
    banco.documents = linhas.slice(2);
    await montar();
    expect(screen.queryByRole("button", { name: /Vencendo/ })).toBeNull();
    expect(titulos()).toEqual(["Em dia · 2", "Não vence · 1"]);
  });

  it("em Vencendo, saiu o último que vencia: volta a mostrar todos", async () => {
    await montar();
    clicar("Vencendo · 2");
    expect(titulos()).toEqual(["Vencido · 1", "Vence em breve · 1"]);
    banco.documents = linhas.slice(2);
    verVisibilidade("visible");
    await waitFor(() => expect(titulos()).toEqual(["Em dia · 2", "Não vence · 1"]));
  });

  it("virou o dia com o app aberto: o que chegou a 90 dias muda de seção", async () => {
    await montar();
    expect(daSecao("Vence em breve")).toEqual(["CNH"]);
    noDia("2026-12-26");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(daSecao("Vence em breve")).toEqual(["CNH", "Contrato do aluguel"]);
  });
});

describe("o painel", () => {
  it("abre trancado pelo endereço do aviso, e destravar completa", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    const p = painel("CNH");
    expect(p.getByText("Vence em 23 dias")).toHaveClass("text-warning");
    expect(p.getByText("Na carteira")).toBeInTheDocument();
    expect(p.getByText("60 dias, 30 dias antes e no dia")).toBeInTheDocument();
    expect(p.getByText("Destrave o cofre para ver o número, os arquivos e as notas.")).toBeInTheDocument();
    semSegredo();
    clicar("Destravar", p);
    expect(screen.getByLabelText("Senha do cofre")).toHaveFocus();
    await destravar();
    expect(await p.findByText("Categoria AB")).toBeInTheDocument();
    expect(p.getByText("17/01/2017")).toBeInTheDocument();
    expect(p.getByText("Frente")).toBeInTheDocument();
    expect(screen.getByText("É o mesmo cofre dos Logins. Tranca depois de 15 minutos sem uso.")).toBeInTheDocument();
  });

  it("o número fica escondido até pedir, e copiar não o mostra", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    await destravar();
    const p = painel("CNH");
    await p.findByText("Número");
    expect(document.body.innerHTML).not.toContain("98765432100");
    clicar("Copiar o número", p);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Número copiado.", expect.anything()));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith("98765432100");
    clicar("Ver o número", p);
    expect(p.getByText("98765432100")).toBeInTheDocument();
  });

  it("esconder o app, ou passar a outro documento, volta a esconder o número", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    await destravar();
    await painel("CNH").findByText("Categoria AB");
    clicar("Ver o número", painel("CNH"));
    verVisibilidade("hidden");
    expect(document.body.innerHTML).not.toContain("98765432100");
    verVisibilidade("visible");
    clicar("Ver o número", painel("CNH"));
    clicar(/^Passaporte/);
    expect(painel("Passaporte").getByRole("button", { name: "Ver o número" })).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("FX123456");
    expect(screen.getByRole("button", { name: /^Passaporte/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /^CNH/ })).not.toHaveAttribute("aria-current");
  });

  it("trancar com ele aberto: o painel e o endereço ficam, e o que é secreto sai na hora", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    await destravar();
    await painel("CNH").findByText("Categoria AB");
    clicar("Ver o número", painel("CNH"));
    act(() => cofre.trancar());
    expect(painel("CNH").getByText("Vence em 23 dias")).toBeInTheDocument();
    expect(endereco).toBe(`?documento=${id(2)}`);
    semSegredo();
  });

  it("campo vazio não aparece, e o que não vence não tem vencimento nem Já renovei", async () => {
    await montar(`/vida/documentos?documento=${id(5)}`);
    await destravar();
    const p = painel("Certidão de nascimento");
    await waitFor(() => expect(p.queryByText(/Destrave o cofre/)).toBeNull());
    for (const rotulo of ["Número", "Emissão", "Notas", "Avisar", /Vencimento/]) expect(p.queryByText(rotulo)).toBeNull();
    expect(p.queryByRole("button", { name: "Já renovei" })).toBeNull();
    expect(p.getByText("Casa dos meus pais")).toBeInTheDocument();
  });

  it("um documento que não abre: diz, e só deixa excluir", async () => {
    banco.documents = banco.documents.map((l) => (l.id === id(2) ? { ...l, version: 9 } : l));
    await montar(`/vida/documentos?documento=${id(2)}`);
    await destravar();
    const p = painel("CNH");
    expect(await p.findByText("Este documento não abriu: o que está guardado foi danificado ou trocado fora do Flow.")).toBeInTheDocument();
    for (const nome of ["Editar", "Já renovei"]) expect(p.queryByRole("button", { name: nome })).toBeNull();
    expect(p.getByRole("button", { name: "Excluir documento" })).toBeInTheDocument();
  });

  it("um id que não existe sai do endereço; fechar também o tira", async () => {
    const { unmount } = await montar(`/vida/documentos?documento=${id(9)}`);
    await waitFor(() => expect(endereco).toBe(""));
    unmount();
    await montar();
    clicar(/^CNH/);
    expect(endereco).toBe(`?documento=${id(2)}`);
    clicar("Fechar", painel("CNH"));
    await waitFor(() => expect(endereco).toBe(""));
  });

  it("excluir trancado: pede a senha, segue, pergunta pelo nome com a conta dos arquivos, e apaga", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    clicar("Excluir documento", painel("CNH"));
    expect(screen.getByLabelText("Senha do cofre")).toHaveFocus();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await destravar();
    const pergunta = within(await screen.findByRole("alertdialog", { name: "Excluir CNH?" }));
    expect(pergunta.getByText("Os 2 arquivos vão junto. Não tem volta.")).toBeInTheDocument();
    clicar("Excluir", pergunta);
    await waitFor(() => expect(banco.documents).toHaveLength(4));
    await waitFor(() => expect(endereco).toBe(""));
    expect(toast.success).toHaveBeenCalledWith("Documento excluído.");
  });

  it("trancar com a pergunta aberta: ela some, e destravar não a traz de volta", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    await destravar();
    clicar("Excluir documento", painel("CNH"));
    expect(screen.getByRole("alertdialog", { name: "Excluir CNH?" })).toBeInTheDocument();
    act(() => cofre.trancar());
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await destravar();
    await painel("CNH").findByText("Categoria AB");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(banco.documents).toHaveLength(5);
  });
});

describe("no celular", () => {
  beforeEach(() => largo(false));

  it("trancado é uma linha só; Destravar abre o campo já com o foco", async () => {
    await montar();
    expect(screen.getByText("Só para número e arquivos.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Senha do cofre")).toBeNull();
    clicar("Destravar");
    expect(screen.getByLabelText("Senha do cofre")).toHaveFocus();
  });

  it("Novo documento trancado também abre o campo", async () => {
    await montar();
    clicar("Novo documento");
    expect(screen.getByLabelText("Senha do cofre")).toHaveFocus();
  });

  it("o painel ocupa a tela, e a senha se digita nele mesmo", async () => {
    await montar(`/vida/documentos?documento=${id(2)}`);
    const p = within(screen.getByRole("dialog", { name: "CNH" }));
    clicar("Excluir documento", p);
    expect(p.getByLabelText("Senha do cofre")).toHaveFocus();
    fireEvent.change(p.getByLabelText("Senha do cofre"), { target: { value: SENHA_FIXA } });
    clicar("Destravar", p);
    expect(await screen.findByRole("alertdialog", { name: "Excluir CNH?" })).toBeInTheDocument();
  });
});

it("apagar o cofre diz o que vai junto, também o que está na outra tela", async () => {
  banco.logins = [1, 2, 3].map((n) => ({ id: `l${n}`, vault_id: REGISTRO_FIXO.id }));
  await montar();
  await destravar();
  fireEvent.keyDown(screen.getByRole("button", { name: "Opções do cofre" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Apagar o cofre/ }));
  expect(await screen.findByText(/Isto apaga o cofre, 3 logins e 5 documentos com os arquivos deles\./)).toBeInTheDocument();
});
