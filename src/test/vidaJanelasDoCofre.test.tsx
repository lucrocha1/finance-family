import { act, configure, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { isIosDevice, isStandalonePwa } from "@/lib/pwa";
import { JanelaApagarCofre } from "@/modules/vida/components/cofre/JanelaApagarCofre";
import { JanelaCriarCofre } from "@/modules/vida/components/cofre/JanelaCriarCofre";
import { JanelaOutroCodigo } from "@/modules/vida/components/cofre/JanelaOutroCodigo";
import { JanelaRecuperar } from "@/modules/vida/components/cofre/JanelaRecuperar";
import { JanelaTrocarSenha } from "@/modules/vida/components/cofre/JanelaTrocarSenha";
import { useCofre } from "@/modules/vida/hooks/useCofre";
import { abrirComSenha, conferirCodigo, type RegistroDoCofre } from "@/modules/vida/lib/cofre";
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
/** A gravação terminou e a janela responde de novo. */
const respondeu = () => waitFor(() => expect(screen.getByRole("button", { name: "Já guardei" })).toBeEnabled());
const usarCofre = <T,>(usar: (c: RegistroDoCofre) => Promise<T>) => usar(REGISTRO_FIXO);
type Mudou = "ok" | "conflito" | "erro" | "incerto";
/** Os avisos que ficam até a pessoa fechar. */
const avisosFixos = () =>
  vi.mocked(toast.info).mock.calls.filter(([, o]) => o?.duration === Infinity).map(([t]) => t);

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
  const criarCofre = vi.fn(async () => "ok" as "ok" | "existe" | "erro" | "incerto");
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
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para gravar. Tente de novo."));
    await respondeu();
    expect(onFechar).not.toHaveBeenCalled();
    clicar("Já guardei");
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(toast.error).toHaveBeenCalledWith("Já existe um cofre, e este não foi gravado: o código dele não abre nada.");
  }, 20_000);

  it("a conexão caiu e não se sabe: sair não promete que nada foi criado", async () => {
    criarCofre.mockResolvedValueOnce("incerto");
    await ateOCodigo();
    confirmarCodigo();
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("A conexão caiu antes da resposta: não dá para saber se valeu. Tente de novo."));
    await respondeu();
    expect(onFechar).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    const pergunta = screen.getByRole("alertdialog");
    expect(pergunta).toHaveTextContent("não dá para saber se o cofre foi criado. Guarde a senha e este código: eles podem já valer.");
    expect(pergunta).not.toHaveTextContent("não serve para nada");
    clicar("Voltar");
    // De novo, com rede: resolveu.
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
  });

  it("a janela sumiu com o código na tela: fica o aviso de que ele não vale", async () => {
    const { unmount } = render(<JanelaCriarCofre onFechar={onFechar} criarCofre={criarCofre} />);
    digitar("Senha do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Criar e ver o código");
    await screen.findByTestId("codigo-de-recuperacao");
    unmount();
    expect(avisosFixos()).toEqual(["O cofre não foi criado: o código que apareceu não abre nada."]);
  });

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
    const folha = document.querySelector("body > .folha-do-codigo")!.textContent!;
    expect(folha.replace(/\s/g, "")).toContain(codigoNaTela());
    // O cofre guarda os dois: quem lê sabe o que perde, e o que um papel perdido abre.
    expect(folha).toContain("lê os seus logins e os seus documentos.");
    expect(screen.getByText("Sem a senha e sem o código, os logins e os documentos se perdem.")).toBeInTheDocument();
    clicar("Copiar");
    expect(vi.mocked(navigator.clipboard.writeText).mock.calls[0][0].replace(/\s/g, "")).toBe(codigoNaTela());
    imprimir.mockRestore();
  }, 20_000);
});

describe("esqueci a senha", () => {
  const mudarCofre = vi.fn(async () => "ok" as Mudou);
  const onApagar = vi.fn();
  const montar = () => render(<JanelaRecuperar onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} onApagar={onApagar} />);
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

describe("esqueci a senha: a conexão caiu", () => {
  it("não diz que o código antigo ainda vale", async () => {
    const mudarCofre = vi.fn(async () => "incerto" as Mudou);
    render(<JanelaRecuperar onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} onApagar={vi.fn()} />);
    digitar("Código de recuperação", CODIGO_FIXO);
    clicar("Continuar");
    await screen.findByLabelText("Senha nova do cofre");
    digitar("Senha nova do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Trocar e ver o código novo");
    await screen.findByTestId("codigo-de-recuperacao");
    confirmarCodigo();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await respondeu();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Guarde os dois códigos, o novo e o antigo: um deles abre.");
    expect(screen.getByRole("alertdialog")).not.toHaveTextContent("continuam valendo");
    expect(cofreApi.abrir).not.toHaveBeenCalled();
  });
});

describe("trocar a senha do cofre", () => {
  const mudarCofre = vi.fn(async () => "ok" as Mudou);
  beforeEach(() => mudarCofre.mockReset().mockResolvedValue("ok"));

  it("a atual errada para ali; certa, manda só a senha e tranca as outras abas", async () => {
    render(<JanelaTrocarSenha onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} />);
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

describe("trocar a senha do cofre: no meio do caminho", () => {
  const preencher = (mudarCofre: () => Promise<Mudou>) => {
    const r = render(<JanelaTrocarSenha onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} />);
    digitar("Senha atual do cofre", SENHA_FIXA);
    digitar("Senha nova do cofre", NOVA);
    digitar("Repita a senha", NOVA);
    clicar("Trocar a senha");
    return r;
  };

  it("trocando, não dá para cancelar: a troca já está indo", async () => {
    let soltar = (_: Mudou) => {};
    const mudarCofre = vi.fn(() => new Promise<Mudou>((ok) => (soltar = ok)));
    preencher(mudarCofre);
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onFechar).not.toHaveBeenCalled();
    await waitFor(() => expect(mudarCofre).toHaveBeenCalled());
    await act(async () => soltar("ok"));
    await waitFor(() => expect(onFechar).toHaveBeenCalledTimes(1));
  });

  it("a conexão caiu: diz que não se sabe, e tentar de novo confere a mesma troca", async () => {
    const mudarCofre = vi.fn(async () => "incerto" as Mudou);
    preencher(mudarCofre);
    expect(await screen.findByText("A conexão caiu, e não dá para saber qual senha vale, a nova ou a antiga. Tente de novo para conferir.")).toBeInTheDocument();
    mudarCofre.mockResolvedValueOnce("ok");
    clicar("Trocar a senha");
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    const [primeira, segunda] = mudarCofre.mock.calls as unknown as [unknown, unknown][];
    expect(segunda[1]).toBe(primeira[1]);
    expect(avisosFixos()).toEqual([]);
  });

  it("a conexão caiu e a pessoa saiu: fica o aviso", async () => {
    const { unmount } = preencher(async () => "incerto");
    await screen.findByText(/não dá para saber qual senha vale/);
    clicar("Cancelar");
    expect(onFechar).toHaveBeenCalled();
    unmount();
    expect(avisosFixos()).toEqual(["A conexão caiu, e não dá para saber qual senha do cofre vale. Se a nova não abrir, use a antiga."]);
  });
});

describe("gerar outro código", () => {
  const mudarCofre = vi.fn(async () => "ok" as Mudou);
  const ateOCodigo = async () => {
    const r = render(<JanelaOutroCodigo onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} />);
    digitar("Senha do cofre", SENHA_FIXA);
    clicar("Gerar o código");
    await screen.findByTestId("codigo-de-recuperacao");
    return r;
  };
  beforeEach(() => mudarCofre.mockReset().mockResolvedValue("ok"));

  it("a janela sumiu (trancou): fica o aviso de que vale o antigo", async () => {
    const { unmount } = await ateOCodigo();
    unmount();
    expect(avisosFixos()).toEqual(["O código novo não foi gravado: continua valendo o antigo."]);
  });

  it("saiu por querer, ou gravou: nenhum aviso sobra", async () => {
    const { unmount } = await ateOCodigo();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    clicar("Sair sem trocar");
    unmount();
    const outra = await ateOCodigo();
    confirmarCodigo();
    await waitFor(() => expect(onFechar).toHaveBeenCalledTimes(2));
    outra.unmount();
    expect(avisosFixos()).toEqual([]);
  });

  it("a conexão caiu: sair manda guardar os dois; gravou depois de sumir: não assusta", async () => {
    mudarCofre.mockResolvedValueOnce("incerto");
    const { unmount } = await ateOCodigo();
    confirmarCodigo();
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await respondeu();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toHaveTextContent("não dá para saber qual código vale. Guarde os dois, o novo e o antigo.");
    clicar("Voltar");
    let soltar = (_: Mudou) => {};
    mudarCofre.mockReturnValueOnce(new Promise<Mudou>((ok) => (soltar = ok)));
    confirmarCodigo();
    unmount();
    expect(avisosFixos()).toEqual([]);
    await act(async () => soltar("ok"));
    expect(avisosFixos()).toEqual([]);
    expect(toast.success).toHaveBeenCalledWith("Código trocado. O antigo não vale mais.");
  });

  it("sumiu enquanto gravava, e não gravou: fica o aviso", async () => {
    let soltar = (_: Mudou) => {};
    mudarCofre.mockReturnValueOnce(new Promise<Mudou>((ok) => (soltar = ok)));
    const { unmount } = await ateOCodigo();
    confirmarCodigo();
    unmount();
    await act(async () => soltar("erro"));
    expect(avisosFixos()).toEqual(["O código novo não foi gravado: continua valendo o antigo."]);
  });

  it("pede a senha, mostra, e só troca depois de confirmar", async () => {
    render(<JanelaOutroCodigo onFechar={onFechar} usarCofre={usarCofre} mudarCofre={mudarCofre} />);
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
  it("diz o que se perde dos dois lados; o que não deu para contar aparece sem número", () => {
    const texto = (logins: number | null, documentos: number | null) => {
      const { unmount, container } = render(<JanelaApagarCofre onFechar={onFechar} quantos={{ logins, documentos }} apagarCofre={vi.fn()} />);
      const t = screen.getByText(/Isto apaga/).textContent!.replace(" Não tem volta.", "");
      unmount();
      container.remove();
      return t;
    };
    expect(texto(12, 8)).toBe("Isto apaga o cofre, 12 logins e 8 documentos com os arquivos deles.");
    expect(texto(1, 1)).toBe("Isto apaga o cofre, 1 login e 1 documento com os arquivos dele.");
    expect(texto(3, 0)).toBe("Isto apaga o cofre e 3 logins.");
    expect(texto(0, 2)).toBe("Isto apaga o cofre e 2 documentos com os arquivos deles.");
    expect(texto(0, 0)).toBe("Isto apaga o cofre.");
    expect(texto(12, null)).toBe("Isto apaga o cofre, 12 logins e os documentos com os arquivos deles.");
    expect(texto(null, 0)).toBe("Isto apaga o cofre e os logins.");
  });

  it("falhou ou não dá para saber: avisa e continua aberta", async () => {
    const apagarCofre = vi.fn<() => Promise<"ok" | "erro" | "incerto">>().mockResolvedValueOnce("erro").mockResolvedValueOnce("incerto");
    render(<JanelaApagarCofre onFechar={onFechar} quantos={{ logins: 1, documentos: 1 }} apagarCofre={apagarCofre} />);
    digitar("Para confirmar, digite APAGAR", "APAGAR");
    fireEvent.click(screen.getByRole("button", { name: "Apagar o cofre" }));
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Não deu para apagar. Tente de novo."));
    fireEvent.click(screen.getByRole("button", { name: "Apagar o cofre" }));
    await waitFor(() => expect(toast.error).toHaveBeenLastCalledWith("Não deu para saber se o cofre foi apagado. Confira quando a conexão voltar."));
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("só apaga com APAGAR digitado", async () => {
    const apagarCofre = vi.fn(async () => "ok" as const);
    render(<JanelaApagarCofre onFechar={onFechar} quantos={{ logins: 3, documentos: 0 }} apagarCofre={apagarCofre} />);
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
