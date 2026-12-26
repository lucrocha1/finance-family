import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { prepararArquivo } from "@/modules/vida/lib/arquivos";
import { abrirComSenha, cifrarDocumento, decifrarDocumento, type ConteudoDoDocumento, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import DocumentosPage from "@/modules/vida/pages/Documentos";
import { banco } from "./vidaBancoFalso";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// Novo, Editar e Já renovei, na tela inteira, com a criptografia de verdade e o banco em memória. Só o preparo da
// foto é de mentira: o jsdom não desenha. Dados inventados, em 25/12/2026.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu", email: "voce@exemplo.com" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock("@/modules/vida/lib/arquivos", async (original) => {
  const real = await original<typeof import("@/modules/vida/lib/arquivos")>();
  return {
    ...real,
    prepararArquivo: vi.fn(async (f: File) => {
      if (f.name.endsWith(".txt")) throw new real.ArquivoRecusado("Só foto ou PDF.");
      return { tipo: f.name.endsWith(".pdf") ? ("application/pdf" as const) : ("image/jpeg" as const), bytes: new Uint8Array([1, 2, 3, f.name.length]) };
    }),
  };
});

const DOC = "20000000-0000-4000-8000-000000000001";
const FRENTE = { id: "30000000-0000-4000-8000-000000000001", nome: "Frente", tipo: "image/jpeg" as const, tamanho: 4 };
const VERSO = { ...FRENTE, id: "30000000-0000-4000-8000-000000000002", nome: "Verso" };
const CNH: ConteudoDoDocumento = { numero: "98765432100", emissao: "2017-01-17", notas: "Categoria AB", arquivos: [FRENTE, VERSO] };

let sessao: SessaoDoCofre;
const linha = async (versao: number, c = CNH, extra: Record<string, unknown> = {}) => ({
  id: DOC, vault_id: REGISTRO_FIXO.id, user_id: "eu", version: versao, name: "CNH", kind: "cnh", expires_on: "2027-01-17", remind_before: ["30d", "60d"],
  place: "Na carteira", files: c.arquivos.map((a) => a.id), ...(await cifrarDocumento(c, DOC, versao, sessao)), ...extra,
});
const onde = (id: string) => `eu/${REGISTRO_FIXO.id}/${id}`;
const guardados = () => [...banco.arquivos.keys()].map((c) => c.split("/")[2]);
const noBanco = async (n = 0) => {
  const l = banco.documents[n] as never as Parameters<typeof decifrarDocumento>[0] & Record<string, unknown>;
  return { ...l, dentro: await decifrarDocumento(l, sessao) };
};
const nomes = async (n = 0) => (await noBanco(n)).dentro.arquivos.map((a) => a.nome);

let cofre: ReturnType<typeof useCofre>;
const Espia = () => {
  cofre = useCofre();
  return null;
};
const montar = async (rota = "/vida/documentos") => {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <CofreProvider>
        <Espia />
        <DocumentosPage />
      </CofreProvider>
    </MemoryRouter>,
  );
  await screen.findByText("Cofre trancado");
  act(() => cofre.abrir(sessao));
  await screen.findByText("Cofre destravado");
};
const clicar = (nome: string | RegExp, el: { getByRole: typeof screen.getByRole } = screen) => fireEvent.click(el.getByRole("button", { name: nome }));
const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const campo = (rotulo: string) => screen.getByLabelText<HTMLInputElement>(rotulo);
const janela = (nome: string) => within(screen.getByRole("dialog", { name: nome }));
const pressionados = () =>
  within(screen.getByRole("group", { name: "Avisar antes" })).getAllByRole("button", { pressed: true }).map((b) => b.textContent);
const arquivo = (nome: string) => new File(["x"], nome);
/** Escolhe e espera o preparo. */
const escolher = async (...nomesDosArquivos: string[]) => {
  const antes = screen.queryAllByLabelText("Nome do arquivo").length;
  const cabem = nomesDosArquivos.filter((n) => !n.endsWith(".txt")).length;
  fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: nomesDosArquivos.map(arquivo) } });
  await waitFor(() => expect(screen.queryAllByLabelText("Nome do arquivo")).toHaveLength(antes + cabem));
  await waitFor(() => expect(screen.queryByText("Preparando…")).toBeNull());
};
const nomesNoFormulario = () => screen.queryAllByLabelText<HTMLInputElement>("Nome do arquivo").map((c) => c.value);
const salvo = (texto = "Documento salvo.") => waitFor(() => expect(toast.success).toHaveBeenCalledWith(texto));
const novo = async () => {
  await montar();
  clicar("Novo documento");
  await screen.findByRole("dialog", { name: "Novo documento" });
};
const editar = async () => {
  await montar(`/vida/documentos?documento=${DOC}`);
  await screen.findByText("Categoria AB");
  clicar("Editar");
  await screen.findByRole("dialog", { name: "Editar documento" });
};
const renovar = async () => {
  await montar(`/vida/documentos?documento=${DOC}`);
  await screen.findByText("Categoria AB");
  clicar("Já renovei");
  await screen.findByRole("dialog", { name: "Já renovei: CNH" });
};
const avisosFixos = () => vi.mocked(toast.info).mock.calls.filter(([, o]) => o?.duration === Infinity).map(([t]) => t);
const DUVIDA = "Não deu para saber se salvou. Confira quando a conexão voltar.";

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
});
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-25T12:00:00"));
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.documents = [await linha(1)];
  for (const a of CNH.arquivos) banco.arquivos.set(onde(a.id), new Uint8Array(4));
  vi.clearAllMocks();
  window.matchMedia = ((query: string) => ({ matches: true, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
});
afterEach(() => {
  vi.useRealTimers();
  expect(banco.violacoes).toEqual([]);
});

describe("novo: o que já vem preenchido", () => {
  beforeEach(() => {
    banco.documents = [];
  });

  it("os campos na ordem do desenho", async () => {
    await novo();
    const rotulos = ["Nome", "Número (opcional)", "Emissão (opcional)", "Vencimento", "Este documento não vence", "Onde está o original (opcional)", "Escolher arquivos", "Notas (opcional)"];
    const campos = rotulos.map((r) => campo(r));
    for (let i = 1; i < campos.length; i++) expect(campos[i - 1].compareDocumentPosition(campos[i]) & Node.DOCUMENT_POSITION_FOLLOWING, rotulos[i]).toBeTruthy();
  });

  it("nome, avisos e 'não vence' seguem o tipo, até ele mexer em cada um", async () => {
    await novo();
    clicar("Passaporte");
    expect(campo("Nome").value).toBe("Passaporte");
    expect(pressionados()).toEqual(["60 dias", "8 meses"]);
    expect(screen.getByText("Para passaporte já vem com 8 meses, porque muitos países pedem 6 meses de validade na viagem.")).toBeInTheDocument();
    clicar("Certidão");
    expect(campo("Este documento não vence").checked).toBe(true);
    expect(campo("Vencimento").disabled).toBe(true);
    expect(screen.queryByRole("group", { name: "Avisar antes" })).toBeNull();
    clicar("Outro");
    expect(campo("Nome").value).toBe("");
    clicar("CNH");
    expect(pressionados()).toEqual(["30 dias", "60 dias"]);
    clicar("90 dias");
    digitar("Nome", "Minha CNH");
    clicar("Seguro");
    expect(campo("Nome").value).toBe("Minha CNH");
    expect(pressionados()).toEqual(["30 dias", "60 dias", "90 dias"]);
  });

  it("com a data já digitada, passar para Certidão não a desliga", async () => {
    await novo();
    digitar("Vencimento", "2030-01-17");
    clicar("Certidão");
    expect(campo("Este documento não vence").checked).toBe(false);
    expect(campo("Vencimento").value).toBe("2030-01-17");
  });

  it("salvo com uma busca ligada: ela sai, e o documento novo aparece", async () => {
    await montar();
    digitar("Buscar documentos", "zebra");
    clicar("Novo documento");
    await screen.findByRole("dialog", { name: "Novo documento" });
    digitar("Vencimento", "2030-01-17");
    clicar("Salvar documento");
    await salvo();
    expect(campo("Buscar documentos").value).toBe("");
    expect(screen.getByRole("region", { name: "Em dia" })).toHaveTextContent("Identidade");
  });

  it("falta a data, ou ficou pela metade: diz, leva até o campo e não grava", async () => {
    await novo();
    clicar("Salvar documento");
    expect(screen.getByText("Diga a data, ou marque que não vence.")).toBeInTheDocument();
    expect(campo("Vencimento")).toHaveFocus();
    Object.defineProperty(campo("Vencimento"), "validity", { configurable: true, value: { badInput: true } });
    clicar("Salvar documento");
    expect(screen.getByText("Complete a data.")).toBeInTheDocument();
    expect(banco.enviados).toEqual([]);
  });

  it("vencimento no passado: avisa e aceita", async () => {
    await novo();
    digitar("Vencimento", "2026-12-24");
    expect(screen.getByText("Este documento já venceu.")).toBeInTheDocument();
    clicar("Salvar documento");
    await salvo();
    expect(await noBanco()).toMatchObject({ name: "Identidade", kind: "identidade", expires_on: "2026-12-24", version: 1 });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region", { name: "Vencido" })).toHaveTextContent("Identidade");
  });
});

describe("os arquivos", () => {
  beforeEach(() => {
    banco.documents = [];
  });

  it("salvar com dois toques manda um só, e mostra quantos faltam enviar", async () => {
    await novo();
    clicar("CNH");
    digitar("Vencimento", "2030-01-17");
    await escolher("IMG_1.jpg", "IMG_2.jpg");
    expect(nomesNoFormulario()).toEqual(["Frente", "Verso"]);
    let soltar = () => {};
    banco.espera = new Promise((ok) => (soltar = ok));
    // Os dois antes de a tela se redesenhar, como dois toques seguidos.
    act(() => {
      const form = screen.getByRole("dialog").querySelector("form")!;
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(await screen.findByRole("button", { name: "Enviando 1 de 2…" })).toBeDisabled();
    await waitFor(() => expect(banco.enviados.filter((e) => e.op === "upload")).toHaveLength(1));
    banco.espera = null;
    soltar();
    await salvo();
    expect(banco.documents).toHaveLength(1);
    expect(await nomes()).toEqual(["Frente", "Verso"]);
    expect(guardados().filter((id) => (banco.documents[0].files as string[]).includes(id))).toHaveLength(2);
  });

  it("o mesmo arquivo duas vezes vira dois nomes, e dá para escolher de novo o que tirou", async () => {
    await novo();
    await escolher("Apólice.pdf");
    await escolher("Apólice.pdf");
    expect(nomesNoFormulario()).toEqual(["Apólice", "Apólice 2"]);
    clicar("Tirar Apólice 2");
    expect(nomesNoFormulario()).toEqual(["Apólice"]);
    await escolher("Apólice.pdf");
    expect(nomesNoFormulario()).toEqual(["Apólice", "Apólice 2"]);
  });

  it("um recusado diz por quê, e os outros entram", async () => {
    await novo();
    await escolher("lista.txt", "Apólice.pdf");
    expect(screen.getByText("“lista.txt”: Só foto ou PDF.")).toBeInTheDocument();
    expect(nomesNoFormulario()).toEqual(["Apólice"]);
  });

  it("arrastar para o quadro também põe, e soltar fora dele não tira a pessoa da tela", async () => {
    await novo();
    fireEvent.drop(screen.getByTestId("soltar-arquivos"), { dataTransfer: { files: [arquivo("Contrato.pdf")], types: ["Files"] } });
    await waitFor(() => expect(nomesNoFormulario()).toEqual(["Contrato"]));
    // fireEvent devolve falso quando o evento foi impedido.
    expect(fireEvent.drop(document.body, { dataTransfer: { files: [arquivo("x.pdf")] } })).toBe(false);
    expect(nomesNoFormulario()).toEqual(["Contrato"]);
  });

  it("enquanto um arquivo é preparado, não salva", async () => {
    await novo();
    digitar("Vencimento", "2030-01-17");
    let pronto = () => {};
    vi.mocked(prepararArquivo).mockImplementationOnce(async () => {
      await new Promise<void>((ok) => (pronto = ok));
      return { tipo: "application/pdf", bytes: new Uint8Array([1]) };
    });
    fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: [arquivo("Grande.pdf")] } });
    expect(await screen.findByText("Preparando…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar documento" })).toBeDisabled();
    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!);
    await act(async () => pronto());
    await waitFor(() => expect(nomesNoFormulario()).toEqual(["Grande"]));
    expect(banco.documents).toEqual([]);
    expect(banco.enviados).toEqual([]);
  });

  it("fechar com um arquivo sendo preparado, e Voltar: ele entra, o recado do que não entrou aparece, e dá para salvar", async () => {
    await novo();
    digitar("Vencimento", "2030-01-17");
    let pronto = () => {};
    vi.mocked(prepararArquivo).mockImplementationOnce(async () => {
      await new Promise<void>((ok) => (pronto = ok));
      return { tipo: "image/jpeg", bytes: new Uint8Array([1]) };
    });
    fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: [arquivo("a.jpg"), arquivo("b.txt")] } });
    await screen.findByText("Preparando…");
    clicar("Cancelar");
    await act(async () => pronto());
    clicar("Voltar", within(screen.getByRole("alertdialog")));
    await waitFor(() => expect(nomesNoFormulario()).toEqual(["Frente"]));
    await waitFor(() => expect(screen.queryByText("Preparando…")).toBeNull());
    expect(screen.getByText("“b.txt”: Só foto ou PDF.")).toBeInTheDocument();
    clicar("Salvar documento");
    await salvo();
    expect(await nomes()).toEqual(["Frente"]);
  });

  it("trancou com vários para preparar: para no que estava, sem abrir os outros", async () => {
    await novo();
    let pronto = () => {};
    vi.mocked(prepararArquivo).mockImplementationOnce(async () => {
      await new Promise<void>((ok) => (pronto = ok));
      return { tipo: "image/jpeg", bytes: new Uint8Array([1]) };
    });
    fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: [arquivo("a.jpg"), arquivo("b.jpg")] } });
    await screen.findByText("Preparando…");
    act(() => cofre.trancar());
    await act(async () => pronto());
    expect(prepararArquivo).toHaveBeenCalledTimes(1);
  });

  it("cada foto posta mostra como ficou, e a memória volta ao tirar, ao perguntar e ao fechar", async () => {
    const vivas = new Map<string, Blob>();
    let n = 0;
    const criar = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => (vivas.set(`blob:${++n}`, b as Blob), `blob:${n}`));
    const soltar = vi.spyOn(URL, "revokeObjectURL").mockImplementation((url) => void vivas.delete(url));
    const miniaturas = () => [...screen.getByRole("dialog").querySelectorAll("img")].map((i) => i.getAttribute("src"));
    try {
      await novo();
      await escolher("a.jpg", "Contrato.pdf", "bb.jpg");
      expect(miniaturas()).toHaveLength(2);
      expect(miniaturas()).toEqual([...vivas.keys()]);
      // A já regravada, e não a que ele escolheu.
      expect([...vivas.values()].map((b) => [b.type, b.size])).toEqual([["image/jpeg", 4], ["image/jpeg", 4]]);
      digitar("Nome", "Outro nome");
      expect(criar).toHaveBeenCalledTimes(2);
      clicar("Tirar Frente");
      expect(vivas.size).toBe(1);
      clicar("Cancelar");
      expect(vivas.size).toBe(0);
      clicar("Voltar", within(screen.getByRole("alertdialog")));
      expect(miniaturas()).toEqual([...vivas.keys()]);
      act(() => cofre.trancar());
      expect(vivas.size).toBe(0);
    } finally {
      criar.mockRestore();
      soltar.mockRestore();
    }
  });

  it("Tirar foto só existe onde há toque, e a foto da câmera ganha nome", async () => {
    await novo();
    clicar("Outro");
    expect(screen.getByRole("button", { name: "Tirar foto" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Foto da câmera"), { target: { files: [arquivo("image.jpg")] } });
    await waitFor(() => expect(nomesNoFormulario()).toEqual(["Foto 1"]));
    clicar("Cancelar");
    clicar("Descartar", within(screen.getByRole("alertdialog")));
    window.matchMedia = ((query: string) => ({ matches: !query.includes("coarse"), media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
    clicar("Novo documento");
    await screen.findByRole("dialog", { name: "Novo documento" });
    expect(screen.queryByRole("button", { name: "Tirar foto" })).toBeNull();
  });

  it("passou de dez: entram os que cabem, e diz", async () => {
    await novo();
    fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: Array.from({ length: 12 }, (_, i) => arquivo(`p${i}.pdf`)) } });
    await waitFor(() => expect(nomesNoFormulario()).toHaveLength(10));
    expect(await screen.findByText("Cabem 10 arquivos por documento: 2 ficaram de fora.")).toBeInTheDocument();
  });

  it("um arquivo sem nome não passa", async () => {
    await novo();
    digitar("Vencimento", "2030-01-17");
    await escolher("Apólice.pdf");
    digitar("Nome do arquivo", "  ");
    clicar("Salvar documento");
    expect(screen.getByText("Dê um nome a cada arquivo.")).toBeInTheDocument();
    expect(campo("Nome do arquivo")).toHaveFocus();
    expect(banco.enviados).toEqual([]);
  });

  it("um não subiu: diz qual; fechar pergunta, e Descartar apaga o que já tinha subido", async () => {
    banco.arquivos.clear();
    await novo();
    digitar("Vencimento", "2030-01-17");
    await escolher("Um.pdf", "Dois.pdf");
    banco.antesDe["storage.upload"] = () => {
      if (guardados().length === 1) banco.falhar["storage.upload"] = "x";
    };
    clicar("Salvar documento");
    expect(await screen.findByText("Não deu para enviar “Dois”. Nada foi salvo. Tente de novo.")).toBeInTheDocument();
    expect(guardados()).toHaveLength(1);
    clicar("Cancelar");
    const pergunta = within(screen.getByRole("alertdialog", { name: "Descartar o que mudou?" }));
    clicar("Descartar", pergunta);
    await waitFor(() => expect(guardados()).toEqual([]));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(avisosFixos()).toEqual([]);
    expect(banco.documents).toEqual([]);
  });
});

describe("editar", () => {
  it("trancado: pede a senha e depois segue para o formulário", async () => {
    render(
      <MemoryRouter initialEntries={[`/vida/documentos?documento=${DOC}`]}>
        <CofreProvider>
          <Espia />
          <DocumentosPage />
        </CofreProvider>
      </MemoryRouter>,
    );
    await screen.findByText("Cofre trancado");
    clicar("Editar");
    expect(campo("Senha do cofre")).toHaveFocus();
    act(() => cofre.abrir(sessao));
    expect(await screen.findByRole("dialog", { name: "Editar documento" })).toBeInTheDocument();
    expect(campo("Número (opcional)").value).toBe("98765432100");
    expect(campo("Emissão (opcional)").value).toBe("2017-01-17");
  });

  it("trancado, desistiu e foi ver outro: destravar não abre o formulário do primeiro", async () => {
    const OUTRO = "20000000-0000-4000-8000-000000000002";
    banco.documents.push({ ...(await linha(1)), id: OUTRO, name: "Passaporte", files: [], ...(await cifrarDocumento({ ...CNH, arquivos: [] }, OUTRO, 1, sessao)) });
    for (const acao of ["Editar", "Excluir documento"]) {
      const { unmount } = render(
        <MemoryRouter initialEntries={[`/vida/documentos?documento=${DOC}`]}>
          <CofreProvider>
            <Espia />
            <DocumentosPage />
          </CofreProvider>
        </MemoryRouter>,
      );
      await screen.findByText("Cofre trancado");
      clicar(acao);
      clicar("Fechar");
      clicar(/^Passaporte/);
      await screen.findByRole("complementary", { name: "Passaporte" });
      act(() => cofre.abrir(sessao));
      await screen.findByText("Categoria AB");
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("alertdialog")).toBeNull();
      unmount();
    }
  });

  it("mudar o tipo não mexe no resto; renomear, tirar e pôr arquivo", async () => {
    await editar();
    clicar("Outro");
    expect(campo("Nome").value).toBe("CNH");
    expect(pressionados()).toEqual(["30 dias", "60 dias"]);
    fireEvent.change(screen.getAllByLabelText("Nome do arquivo")[0], { target: { value: " Frente nova " } });
    clicar("Tirar Verso");
    await escolher("Exame.pdf");
    clicar("Salvar documento");
    await salvo();
    expect(await nomes()).toEqual(["Frente nova", "Exame"]);
    expect(await noBanco()).toMatchObject({ kind: "outro", version: 2 });
    await waitFor(() => expect(guardados()).not.toContain(VERSO.id));
  });

  it("sem mudança, fechar não pergunta", async () => {
    await editar();
    clicar("Cancelar");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("voltou a vencer: os avisos do tipo entram de novo", async () => {
    banco.documents = [await linha(1, CNH, { expires_on: null, remind_before: [] })];
    await editar();
    fireEvent.click(campo("Este documento não vence"));
    expect(pressionados()).toEqual(["30 dias", "60 dias"]);
  });

  it("mudou em outro aparelho: diz o que saiu de lá, e salvar por cima não traz de volta", async () => {
    await editar();
    digitar("Notas (opcional)", "Categoria ABCD");
    banco.documents = [await linha(2, { ...CNH, arquivos: [FRENTE] })];
    banco.arquivos.delete(onde(VERSO.id));
    clicar("Salvar documento");
    const aviso = within(await screen.findByRole("alert"));
    expect(aviso.getByText(/Este documento mudou em outro aparelho/)).toBeInTheDocument();
    expect(await aviso.findByText("Já não está lá: “Verso”.")).toBeInTheDocument();
    expect((await noBanco()).version).toBe(2);
    clicar("Salvar por cima", aviso);
    await salvo();
    expect(await nomes()).toEqual(["Frente"]);
    expect(await noBanco()).toMatchObject({ version: 3, dentro: { notas: "Categoria ABCD" } });
  });

  it("com o conflito na tela, Salvar por cima também espera o arquivo que está sendo preparado", async () => {
    await editar();
    digitar("Notas (opcional)", "Categoria ABCD");
    banco.documents = [await linha(2)];
    clicar("Salvar documento");
    const porCima = await screen.findByRole("button", { name: "Salvar por cima" });
    await waitFor(() => expect(porCima).toBeEnabled());
    let pronto = () => {};
    vi.mocked(prepararArquivo).mockImplementationOnce(async () => {
      await new Promise<void>((ok) => (pronto = ok));
      return { tipo: "application/pdf", bytes: new Uint8Array([1]) };
    });
    fireEvent.change(screen.getByLabelText("Escolher arquivos"), { target: { files: [arquivo("Exame.pdf")] } });
    await screen.findByText("Preparando…");
    expect(porCima).toBeDisabled();
    await act(async () => pronto());
    await waitFor(() => expect(porCima).toBeEnabled());
  });

  it("excluído em outro aparelho: Salvar de novo cria com o mesmo id, só com os postos", async () => {
    await editar();
    await escolher("Exame.pdf");
    banco.documents = [];
    clicar("Salvar documento");
    const aviso = within(await screen.findByRole("alert"));
    expect(aviso.getByText("Este documento foi excluído em outro aparelho, com os arquivos que tinha.")).toBeInTheDocument();
    clicar("Salvar de novo", aviso);
    await salvo();
    expect(await noBanco()).toMatchObject({ id: DOC, version: 1, name: "CNH" });
    expect(await nomes()).toEqual(["Exame"]);
  });

  it("excluído em outro aparelho: Descartar fecha e apaga o que tinha subido", async () => {
    await editar();
    await escolher("Exame.pdf");
    banco.documents = [];
    clicar("Salvar documento");
    clicar("Descartar", within(await screen.findByRole("alert")));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(guardados()).toHaveLength(2));
  });

  it("um que ele pôs já tinha sido apagado lá: sai do formulário, com o pedido de escolher de novo", async () => {
    await editar();
    await escolher("Exame.pdf");
    banco.antesDe["documents.update"] = () => {
      const [posto] = guardados().filter((id) => ![FRENTE.id, VERSO.id].includes(id));
      if (posto) banco.document_trash = [{ file_id: posto, user_id: "eu", vault_id: REGISTRO_FIXO.id, erased_at: null }];
    };
    clicar("Salvar documento");
    expect(await screen.findByText("“Exame” já tinha sido apagado em outro aparelho. Escolha de novo.")).toBeInTheDocument();
    expect(nomesNoFormulario()).toEqual(["Frente", "Verso"]);
    clicar("Salvar documento");
    await salvo();
    expect(await nomes()).toEqual(["Frente", "Verso"]);
  });

  it("outro aparelho pôs mais: passa de dez, e diz quantos tirar", async () => {
    await editar();
    await escolher("Exame.pdf");
    const muitos = Array.from({ length: 10 }, (_, i) => ({ ...FRENTE, id: `40000000-0000-4000-8000-00000000000${i}`, nome: `Página ${i}` }));
    banco.documents = [await linha(2, { ...CNH, arquivos: muitos })];
    clicar("Salvar documento");
    const salvarPorCima = await screen.findByRole("button", { name: "Salvar por cima" });
    await waitFor(() => expect(salvarPorCima).toBeEnabled());
    fireEvent.click(salvarPorCima);
    expect(await screen.findByText("Cabem 10 arquivos por documento. Tire 1 para salvar.")).toBeInTheDocument();
    // Os de lá aparecem, para ele escolher qual tirar.
    clicar("Tirar Página 3");
    clicar("Salvar documento");
    await salvo();
    expect(await nomes()).toHaveLength(10);
  });
});

describe("a conexão caiu", () => {
  it("não dá para saber: diz, o formulário fica, e tentar de novo não cria outro", async () => {
    banco.documents = [];
    await novo();
    digitar("Vencimento", "2030-01-17");
    banco.perder["documents.insert"] = 1;
    banco.falhar["vaults.select"] = "x";
    clicar("Salvar documento");
    expect(await screen.findByText(DUVIDA)).toBeInTheDocument();
    clicar("Cancelar");
    expect(within(screen.getByRole("alertdialog", { name: "Sair agora?" })).getByText(DUVIDA)).toBeInTheDocument();
    clicar("Voltar");
    banco.falhar = {};
    clicar("Salvar documento");
    await salvo();
    expect(banco.documents).toHaveLength(1);
  });
});

describe("trancar no meio", () => {
  it("o que foi digitado some com um aviso que fica, e nada é apagado do armazenamento", async () => {
    await editar();
    digitar("Notas (opcional)", "texto novo");
    await escolher("Exame.pdf");
    banco.falhar["documents.update"] = "500";
    clicar("Salvar documento");
    expect(await screen.findByText("Não deu para salvar. Tente de novo.")).toBeInTheDocument();
    expect(guardados()).toHaveLength(3);
    act(() => cofre.trancar());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.body.innerHTML).not.toContain("texto novo");
    expect(avisosFixos()).toEqual(["O documento que você estava preenchendo não foi salvo."]);
    expect(guardados()).toHaveLength(3);
  });

  it("com o envio no meio: diz que não foi salvo, e o documento fica como estava", async () => {
    await editar();
    await escolher("Exame.pdf");
    let soltar = () => {};
    banco.espera = new Promise((ok) => (soltar = ok));
    clicar("Salvar documento");
    await screen.findByRole("button", { name: "Enviando…" });
    act(() => cofre.trancar());
    expect(screen.queryByRole("dialog")).toBeNull();
    banco.espera = null;
    soltar();
    await waitFor(() => expect(avisosFixos()).toEqual(["O documento que você estava preenchendo não foi salvo."]));
    expect((await noBanco()).version).toBe(1);
  });

  it("na dúvida se salvou: o aviso diz a dúvida, não que se perdeu", async () => {
    await editar();
    digitar("Notas (opcional)", "texto novo");
    banco.perder["documents.update"] = 1;
    banco.falhar["vaults.select"] = "x";
    clicar("Salvar documento");
    await screen.findByText(DUVIDA);
    act(() => cofre.trancar());
    expect(avisosFixos()).toEqual([DUVIDA]);
  });

  it("sem mudança, não avisa nada", async () => {
    await editar();
    act(() => cofre.trancar());
    expect(avisosFixos()).toEqual([]);
  });
});

describe("já renovei", () => {
  it("só a data nova é obrigatória, e tem que ser depois da atual", async () => {
    await renovar();
    expect(campo("Número, se mudou").value).toBe("98765432100");
    expect(screen.getByText("Os avisos recomeçam: 60 dias, 30 dias antes e no dia.")).toBeInTheDocument();
    clicar("Salvar");
    expect(screen.getByText("Diga a data nova.")).toBeInTheDocument();
    digitar("Novo vencimento", "2027-01-17");
    clicar("Salvar");
    expect(screen.getByText("Precisa ser depois de 17/01/2027.")).toBeInTheDocument();
    digitar("Novo vencimento", "2037-01-17");
    clicar("Salvar");
    await salvo("Documento renovado.");
    expect(await noBanco()).toMatchObject({ expires_on: "2037-01-17", version: 2, place: "Na carteira", dentro: CNH });
    expect(screen.queryByLabelText(/Apagar os antigos/)).toBeNull();
  });

  it("arquivos novos entram no lugar dos antigos", async () => {
    await renovar();
    digitar("Novo vencimento", "2037-01-17");
    await escolher("a.jpg", "b.jpg");
    expect(campo("Apagar os antigos (Frente e Verso)").checked).toBe(true);
    clicar("Salvar");
    await salvo("Documento renovado.");
    expect(await nomes()).toEqual(["Frente", "Verso"]);
    await waitFor(() => expect(guardados()).not.toContain(FRENTE.id));
    expect(guardados()).toHaveLength(2);
  });

  it("ou se juntam a eles, se ele desmarcar", async () => {
    await renovar();
    digitar("Novo vencimento", "2037-01-17");
    await escolher("Visto.pdf");
    fireEvent.click(campo("Apagar os antigos (Frente e Verso)"));
    clicar("Salvar");
    await salvo("Documento renovado.");
    expect(await nomes()).toEqual(["Frente", "Verso", "Visto"]);
    expect(guardados()).toHaveLength(3);
  });

  it("o número mudou em outro aparelho, e aqui ele não mexeu: vale o de lá", async () => {
    await renovar();
    digitar("Novo vencimento", "2037-01-17");
    banco.documents = [await linha(2, { ...CNH, numero: "111" })];
    clicar("Salvar");
    const porCima = await screen.findByRole("button", { name: "Salvar por cima" });
    await waitFor(() => expect(porCima).toBeEnabled());
    expect(campo("Número, se mudou").value).toBe("111");
    fireEvent.click(porCima);
    await salvo("Documento renovado.");
    expect((await noBanco()).dentro.numero).toBe("111");
  });

  it("o número que ele digitou vale, também por cima, e apagá-lo também", async () => {
    for (const digitado of ["222", ""]) {
      vi.mocked(toast.success).mockClear();
      banco.documents = [await linha(1)];
      await renovar();
      digitar("Novo vencimento", "2037-01-17");
      digitar("Número, se mudou", digitado);
      banco.documents = [await linha(2, { ...CNH, numero: "111" })];
      clicar("Salvar");
      const porCima = await screen.findByRole("button", { name: "Salvar por cima" });
      await waitFor(() => expect(porCima).toBeEnabled());
      fireEvent.click(porCima);
      await salvo("Documento renovado.");
      expect((await noBanco()).dentro.numero).toBe(digitado);
      cleanup();
    }
  });

  it("mudou em outro aparelho: por cima, mantém as notas e o arquivo que vieram de lá", async () => {
    await renovar();
    digitar("Novo vencimento", "2037-01-17");
    await escolher("Nova.pdf");
    const EXAME = { ...FRENTE, id: "30000000-0000-4000-8000-000000000003", nome: "Exame" };
    banco.documents = [await linha(2, { ...CNH, notas: "Notas de lá", arquivos: [FRENTE, VERSO, EXAME] })];
    clicar("Salvar");
    const porCima = await screen.findByRole("button", { name: "Salvar por cima" });
    await waitFor(() => expect(porCima).toBeEnabled());
    fireEvent.click(porCima);
    await salvo("Documento renovado.");
    expect(await noBanco()).toMatchObject({ expires_on: "2037-01-17", version: 3, dentro: { notas: "Notas de lá" } });
    expect(await nomes()).toEqual(["Exame", "Nova"]);
  });
});
