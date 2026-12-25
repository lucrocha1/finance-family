import { configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { isIosDevice, isStandalonePwa } from "@/lib/pwa";
import { JanelaApagarCofre } from "@/modules/vida/components/logins/JanelaApagarCofre";
import { JanelaCriarCofre } from "@/modules/vida/components/logins/JanelaCriarCofre";
import { JanelaOutroCodigo } from "@/modules/vida/components/logins/JanelaOutroCodigo";
import { JanelaRecuperar } from "@/modules/vida/components/logins/JanelaRecuperar";
import { JanelaTrocarSenha } from "@/modules/vida/components/logins/JanelaTrocarSenha";
import { useCofre } from "@/modules/vida/hooks/useCofre";
import { abrirComSenha, conferirCodigo } from "@/modules/vida/lib/cofre";
import { CODIGO_FIXO, REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// Criar, recuperar, trocar a senha, gerar outro código e apagar o cofre, com a criptografia de verdade.
// A derivação da senha é lenta de propósito, e mais ainda com a suíte inteira rodando.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu", email: "voce@exemplo.com" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
vi.mock("@/modules/vida/hooks/useCofre", () => ({ useCofre: vi.fn() }));
vi.mock("@/lib/pwa", () => ({ isIosDevice: vi.fn(() => false), isStandalonePwa: vi.fn(() => false) }));

const cofreApi = { sessao: null, abrir: vi.fn(), trancar: vi.fn(), trancarAqui: vi.fn(), trancarOutras: vi.fn() };
const onFechar = vi.fn();
const NOVA = "varanda pinho sereno lagoa";

const digitar = (rotulo: string | RegExp, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const clicar = (nome: string | RegExp) => fireEvent.click(screen.getByRole("button", { name: nome }));
const codigoNaTela = () => screen.getByTestId("codigo-de-recuperacao").textContent!.replace(/\s/g, "");
const confirmarCodigo = () => {
  digitar("Para confirmar, digite o último grupo do código", codigoNaTela().slice(-4).toLowerCase());
  clicar("Já guardei");
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(useCofre).mockReturnValue(cofreApi);
  vi.mocked(isIosDevice).mockReturnValue(false);
  vi.mocked(isStandalonePwa).mockReturnValue(false);
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
});

describe("criar o cofre", () => {
  const criarCofre = vi.fn(async () => "ok" as "ok" | "existe" | "erro");
  const montar = () => render(<JanelaCriarCofre onFechar={onFechar} criarCofre={criarCofre} />);
  const ateOCodigo = async () => {
    montar();
    digitar("Senha do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Criar e ver o código");
    await screen.findByTestId("codigo-de-recuperacao");
  };
  beforeEach(() => criarCofre.mockReset().mockResolvedValue("ok"));

  it("senha curta ou repetição diferente não avança", () => {
    montar();
    digitar("Senha do cofre", "curta");
    clicar("Criar e ver o código");
    expect(screen.getByText("Faltam 11 caracteres.")).toBeInTheDocument();
    digitar("Senha do cofre", NOVA);
    digitar("Repita a senha", `${NOVA}x`);
    clicar("Criar e ver o código");
    expect(screen.getByText("As duas senhas não são iguais.")).toBeInTheDocument();
    expect(screen.queryByTestId("codigo-de-recuperacao")).toBeNull();
  });

  it("os campos deixam o aparelho guardar a senha do cofre sem trocar a do Flow", () => {
    montar();
    const senha = screen.getByLabelText("Senha do cofre");
    expect(senha).toHaveAttribute("type", "password");
    expect(senha).toHaveAttribute("autocomplete", "new-password");
    const usuario = senha.closest("form")!.querySelector('input[autocomplete="username"]');
    expect(usuario).toHaveValue("cofre:voce@exemplo.com");
  });

  it("só grava depois de confirmar o último grupo do código", async () => {
    await ateOCodigo();
    expect(codigoNaTela()).toMatch(/^[A-HJ-NP-Z2-9]{32}$/);
    expect(criarCofre).not.toHaveBeenCalled();
    digitar("Para confirmar, digite o último grupo do código", "0000");
    clicar("Já guardei");
    expect(screen.getByText("Não é o último grupo. Confira no que você guardou.")).toBeInTheDocument();
    expect(criarCofre).not.toHaveBeenCalled();
    const codigo = codigoNaTela();
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(criarCofre).toHaveBeenCalledTimes(1);
    const [registro] = criarCofre.mock.calls[0] as unknown as [typeof REGISTRO_FIXO];
    await expect(conferirCodigo(codigo, { ...registro, version: 1 })).resolves.toBeUndefined();
    expect(JSON.stringify(registro)).not.toContain(NOVA);
  }, 20_000);

  it("fechar com o código na tela pergunta antes, e não grava", async () => {
    await ateOCodigo();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onFechar).not.toHaveBeenCalled();
    clicar("Sair sem criar");
    expect(onFechar).toHaveBeenCalled();
    expect(criarCofre).not.toHaveBeenCalled();
  }, 20_000);

  it("não gravou: fica no código para tentar de novo; já existia: avisa e fecha", async () => {
    criarCofre.mockResolvedValueOnce("erro").mockResolvedValueOnce("existe");
    await ateOCodigo();
    confirmarCodigo();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para gravar o cofre. Tente de novo."));
    expect(onFechar).not.toHaveBeenCalled();
    clicar("Já guardei");
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("Já existe um cofre, criado em outro aparelho. Este não foi gravado.");
  }, 20_000);

  it("imprimir some no app instalado do iPhone", async () => {
    vi.mocked(isIosDevice).mockReturnValue(true);
    vi.mocked(isStandalonePwa).mockReturnValue(true);
    await ateOCodigo();
    expect(screen.queryByRole("button", { name: "Imprimir" })).toBeNull();
    expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
  }, 20_000);

  it("imprime a folha com o código, e copia o código inteiro", async () => {
    const imprimir = vi.spyOn(window, "print").mockImplementation(() => {});
    await ateOCodigo();
    clicar("Imprimir");
    expect(imprimir).toHaveBeenCalled();
    expect(document.querySelector("body > .folha-do-codigo")?.textContent?.replace(/\s/g, "")).toContain(codigoNaTela());
    clicar("Copiar");
    expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0][0].replace(/\s/g, "")).toBe(codigoNaTela());
    imprimir.mockRestore();
  }, 20_000);
});

describe("esqueci a senha", () => {
  const mudarCofre = vi.fn(async () => "ok" as "ok" | "conflito" | "erro");
  const onApagar = vi.fn();
  const montar = () => render(<JanelaRecuperar onFechar={onFechar} cofre={REGISTRO_FIXO} mudarCofre={mudarCofre} onApagar={onApagar} />);
  beforeEach(() => mudarCofre.mockReset().mockResolvedValue("ok"));

  it("código incompleto ou errado não passa", async () => {
    montar();
    digitar("Código de recuperação", CODIGO_FIXO.slice(0, 30));
    clicar("Continuar");
    expect(screen.getByText("Faltam 2 caracteres.")).toBeInTheDocument();
    digitar("Código de recuperação", `A${CODIGO_FIXO.slice(1)}`);
    clicar("Continuar");
    expect(await screen.findByText("Este código não abre o cofre.")).toBeInTheDocument();
    clicar("Perdi o código também");
    expect(onApagar).toHaveBeenCalled();
  }, 20_000);

  it("código certo, senha nova, código novo confirmado: grava as duas coisas de uma vez e abre", async () => {
    montar();
    digitar("Código de recuperação", CODIGO_FIXO.toLowerCase().replace(/(.{4})/g, "$1 "));
    clicar("Continuar");
    await screen.findByLabelText("Senha nova do cofre");
    digitar("Senha nova do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Trocar e ver o código novo");
    await screen.findByTestId("codigo-de-recuperacao");
    expect(mudarCofre).not.toHaveBeenCalled();
    const codigo = codigoNaTela();
    expect(codigo).not.toBe(CODIGO_FIXO);
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(mudarCofre).toHaveBeenCalledTimes(1);
    const [base, campos] = mudarCofre.mock.calls[0] as unknown as [typeof REGISTRO_FIXO, Partial<typeof REGISTRO_FIXO>];
    expect(base).toBe(REGISTRO_FIXO);
    expect(Object.keys(campos)).toHaveLength(6);
    const depois = { ...REGISTRO_FIXO, ...campos };
    await expect(abrirComSenha(NOVA, depois)).resolves.toBeTruthy();
    await expect(conferirCodigo(codigo, depois)).resolves.toBeUndefined();
    expect(cofreApi.abrir).toHaveBeenCalledWith(expect.objectContaining({ cofreId: REGISTRO_FIXO.id }));
  }, 20_000);

  it("mudou em outro aparelho: avisa, fecha e não abre", async () => {
    mudarCofre.mockResolvedValue("conflito");
    montar();
    digitar("Código de recuperação", CODIGO_FIXO);
    clicar("Continuar");
    await screen.findByLabelText("Senha nova do cofre");
    digitar("Senha nova do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Trocar e ver o código novo");
    await screen.findByTestId("codigo-de-recuperacao");
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("O cofre mudou em outro aparelho. Tente de novo.");
    expect(cofreApi.abrir).not.toHaveBeenCalled();
  }, 20_000);
});

describe("trocar a senha do cofre", () => {
  const mudarCofre = vi.fn(async () => "ok" as "ok" | "conflito" | "erro");
  beforeEach(() => mudarCofre.mockReset().mockResolvedValue("ok"));

  it("a atual errada para ali; certa, manda só a senha e tranca as outras abas", async () => {
    render(<JanelaTrocarSenha onFechar={onFechar} cofre={REGISTRO_FIXO} mudarCofre={mudarCofre} />);
    digitar("Senha atual do cofre", "errada errada errada");
    digitar("Senha nova do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Trocar a senha");
    expect(await screen.findByText("Senha do cofre errada.")).toBeInTheDocument();
    expect(mudarCofre).not.toHaveBeenCalled();
    digitar("Senha atual do cofre", SENHA_FIXA);
    clicar("Trocar a senha");
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    const [, campos] = mudarCofre.mock.calls[0] as unknown as [unknown, object];
    expect(Object.keys(campos).sort()).toEqual(["password_iv", "password_salt", "password_wrapped_key"]);
    expect(cofreApi.trancarOutras).toHaveBeenCalled();
  }, 20_000);
});

describe("gerar outro código", () => {
  const mudarCofre = vi.fn(async () => "ok" as "ok" | "conflito" | "erro");

  it("pede a senha, mostra, e só troca depois de confirmar", async () => {
    render(<JanelaOutroCodigo onFechar={onFechar} cofre={REGISTRO_FIXO} mudarCofre={mudarCofre} />);
    digitar("Senha do cofre", SENHA_FIXA);
    clicar("Gerar o código");
    await screen.findByTestId("codigo-de-recuperacao");
    expect(mudarCofre).not.toHaveBeenCalled();
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    const [, campos] = mudarCofre.mock.calls[0] as unknown as [unknown, object];
    expect(Object.keys(campos).sort()).toEqual(["recovery_iv", "recovery_salt", "recovery_wrapped_key"]);
  }, 20_000);
});

describe("apagar o cofre", () => {
  it("diz quantos se perdem e só apaga com APAGAR digitado", async () => {
    const apagarCofre = vi.fn(async () => true);
    render(<JanelaApagarCofre onFechar={onFechar} quantos={3} apagarCofre={apagarCofre} />);
    expect(screen.getByText(/Isto apaga o cofre e 3 logins\./)).toBeInTheDocument();
    const botao = screen.getByRole("button", { name: "Apagar o cofre" });
    expect(botao).toBeDisabled();
    digitar("Para confirmar, digite APAGAR", "apagar");
    expect(botao).toBeDisabled();
    digitar("Para confirmar, digite APAGAR", "APAGAR");
    fireEvent.click(botao);
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(apagarCofre).toHaveBeenCalledTimes(1);
  });
});
