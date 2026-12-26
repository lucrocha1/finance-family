import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { abrirComSenha, cifrarLogin, decifrarLogin, trocarSenha, type ConteudoDoLogin, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import LoginsPage from "@/modules/vida/pages/Logins";
import { banco } from "./vidaBancoFalso";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// A tela inteira, com a criptografia de verdade e o banco em memória. Dados inventados.
// A derivação da senha é lenta de propósito, e mais ainda com a suíte inteira rodando.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu", email: "voce@exemplo.com" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const id = (n: number) => `20000000-0000-4000-8000-00000000000${n}`;
const REPETIDA = "quintal-Cacto-52-brisa-mesa";
const conteudo = (extra: Partial<ConteudoDoLogin>): ConteudoDoLogin => ({
  nome: "Netflix", site: "https://www.netflix.com/login", conta: "familia@exemplo.com", entra: "senha", senha: "varanda-Pinho-83-sereno-lagoa",
  senhaTrocadaEm: "2026-10-12", senhaAnterior: "", duasEtapas: "", deQuem: "", notas: "", semAviso: false, ...extra,
});
const NETFLIX = conteudo({ senhaAnterior: "velha-Senha-11-do-teste", notas: "Perfil 2.\nO PIN está aqui.", deQuem: "Minha mãe" });
const LINKEDIN = conteudo({ nome: "LinkedIn", site: "https://linkedin.com", conta: "voce@exemplo.com", entra: "google", senha: "", senhaTrocadaEm: null });
const STEAM = conteudo({ nome: "Steam", site: null, conta: "voce_joga", senha: REPETIDA });
const SPOTIFY = conteudo({ nome: "Spotify", site: "https://spotify.com", conta: "voce@exemplo.com", senha: REPETIDA });

let sessao: SessaoDoCofre;
let linhas: Record<string, unknown>[];
const linha = async (n: number, c: ConteudoDoLogin, extra: Record<string, unknown> = {}) => ({
  id: id(n), vault_id: REGISTRO_FIXO.id, name: c.nome, site: c.site, favorite: false, version: 1,
  last_copied_at: null, updated_at: "2026-12-20T12:00:00Z", ...(await cifrarLogin(c, id(n), 1, sessao)), ...extra,
});
const noBanco = async (n: number) => decifrarLogin(banco.logins.find((l) => l.id === id(n)) as never, sessao);

let cofre: ReturnType<typeof useCofre>;
let endereco = "";
const Espia = () => {
  cofre = useCofre();
  endereco = useLocation().search;
  return null;
};
const montar = async (rota = "/vida/logins") => {
  render(
    <MemoryRouter initialEntries={[rota]}>
      <CofreProvider>
        <Espia />
        <LoginsPage />
      </CofreProvider>
    </MemoryRouter>,
  );
  await waitFor(() => expect(document.querySelector(".animate-pulse")).toBeNull());
};
const destravado = async (rota?: string) => {
  await montar(rota);
  act(() => cofre.abrir(sessao));
  await screen.findAllByText("familia@exemplo.com");
};
const clicar = (nome: string | RegExp, onde: { getByRole: typeof screen.getByRole } = screen) => fireEvent.click(onde.getByRole("button", { name: nome }));
const digitar = (rotulo: string, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
const painel = (nome: string) => within(screen.getByRole("complementary", { name: nome }));
const naLista = () => within(screen.getByRole("list", { name: "Logins" })).getAllByRole("listitem").map((l) => l.querySelector("strong")!.textContent);
const verVisibilidade = (estado: "hidden" | "visible") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, value: estado });
  act(() => void document.dispatchEvent(new Event("visibilitychange")));
};
const largo = (sim: boolean) => {
  window.matchMedia = ((query: string) => ({ matches: sim, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never;
};
/** Os avisos que ficam até a pessoa fechar. */
const avisosFixos = () => vi.mocked(toast.info).mock.calls.filter(([, o]) => o?.duration === Infinity).map(([t]) => t);
const copiado = () => vi.mocked(navigator.clipboard.writeText).mock.calls.map(([t]) => t);

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
  linhas = await Promise.all([linha(1, NETFLIX, { favorite: true }), linha(2, LINKEDIN), linha(3, STEAM), linha(4, SPOTIFY)]);
});
beforeEach(() => {
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.logins = linhas.map((l) => ({ ...l }));
  vi.clearAllMocks();
  largo(true);
  verVisibilidade("visible");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn(async () => {}) } });
});

describe("sem cofre, sem logins, sem internet", () => {
  it("sem cofre: convida a criar", async () => {
    banco.zerar();
    await montar();
    expect(screen.getByText("Crie o cofre para guardar os seus logins")).toBeInTheDocument();
    clicar("Criar o cofre");
    expect(screen.getByRole("dialog", { name: "Criar o cofre" })).toBeInTheDocument();
  });

  it("não deu para ler: diz por quê e tenta de novo", async () => {
    banco.falhar["vaults.select"] = "500";
    await montar();
    expect(screen.getByText("Não deu para abrir os logins. Eles precisam de internet.")).toBeInTheDocument();
    banco.falhar = {};
    clicar("Tentar de novo");
    expect(await screen.findByText("Cofre trancado")).toBeInTheDocument();
  });

  it("cofre aberto sem logins", async () => {
    banco.logins = [];
    await montar();
    act(() => cofre.abrir(sessao));
    expect(await screen.findByText("Nenhum login ainda")).toBeInTheDocument();
  });
});

describe("trancado", () => {
  it("mostra só nome e site: nada da conta, da senha ou das notas no HTML", async () => {
    await montar();
    expect(naLista()).toEqual(["LinkedIn", "Netflix", "Spotify", "Steam"]);
    const html = document.documentElement.outerHTML;
    expect(html).toContain("netflix.com");
    for (const segredo of ["familia@exemplo.com", "voce_joga", NETFLIX.senha, REPETIDA, "PIN", "Minha mãe"]) expect(html).not.toContain(segredo);
    expect(screen.queryByRole("button", { name: /Copiar senha/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Para revisar/ })).toBeNull();
    expect(screen.getByPlaceholderText("Buscar por nome ou site")).toBeInTheDocument();
  });

  it("tocar num login leva à senha do cofre; destravou, ele abre", async () => {
    await montar();
    clicar(/^Netflix/);
    const senha = screen.getByLabelText("Senha do cofre");
    expect(senha).toHaveFocus();
    digitar("Senha do cofre", SENHA_FIXA);
    clicar("Destravar");
    expect(await screen.findByRole("complementary", { name: "Netflix" })).toBeInTheDocument();
    expect(endereco).toBe(`?login=${id(1)}`);
    expect(screen.getByText("Cofre destravado")).toBeInTheDocument();
  }, 15_000);

  it("Novo login também espera a senha", async () => {
    await montar();
    clicar("Novo login");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText("Senha do cofre")).toHaveFocus();
    act(() => cofre.abrir(sessao));
    expect(await screen.findByRole("dialog", { name: "Novo login" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveFocus();
  });

  it("senha errada diz que está errada, e na terceira lembra do código", async () => {
    await montar();
    for (let i = 1; i <= 3; i += 1) {
      digitar("Senha do cofre", `errada errada ${i}`);
      clicar("Destravar");
      await waitFor(() => expect(screen.getByRole("button", { name: "Destravar" })).toBeEnabled());
      expect(screen.getByRole("alert")).toHaveTextContent("Senha do cofre errada.");
      expect(/código de recuperação/.test(screen.getByRole("alert").textContent!)).toBe(i === 3);
    }
    clicar("Esqueci a senha");
    expect(screen.getByRole("dialog", { name: "Esqueci a senha" })).toBeInTheDocument();
  }, 20_000);
});

describe("a senha do cofre mudou em outro aparelho", () => {
  it("com esta tela parada, a senha nova abre de primeira", async () => {
    await montar();
    const nova = "varanda pinho sereno lagoa";
    banco.vaults = [{ ...REGISTRO_FIXO, ...(await trocarSenha(SENHA_FIXA, nova, REGISTRO_FIXO)), version: 2 }];
    digitar("Senha do cofre", nova);
    clicar("Destravar");
    expect(await screen.findByText("Cofre destravado")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("lista", () => {
  it("copia a senha no mesmo toque e marca a cópia", async () => {
    await destravado();
    clicar("Copiar senha de Netflix");
    expect(copiado()).toEqual([NETFLIX.senha]);
    await waitFor(() => expect(banco.logins.find((l) => l.id === id(1))!.last_copied_at).toBeTruthy());
    expect(toast.success).toHaveBeenCalledWith("Senha copiada.", expect.anything());
  });

  it("quem entra com o Google diz isso e não tem senha para copiar", async () => {
    await destravado();
    expect(screen.queryByRole("button", { name: "Copiar senha de LinkedIn" })).toBeNull();
    expect(screen.getAllByText("Com o Google").length).toBeGreaterThan(0);
  });

  it("busca por conta, favoritos e para revisar", async () => {
    await destravado();
    fireEvent.change(screen.getByPlaceholderText("Buscar por nome, site ou conta"), { target: { value: "JOGA" } });
    expect(naLista()).toEqual(["Steam"]);
    fireEvent.change(screen.getByPlaceholderText("Buscar por nome, site ou conta"), { target: { value: "nada disso" } });
    clicar("Limpar busca");
    expect(naLista()).toHaveLength(4);
    clicar("Favoritos");
    expect(naLista()).toEqual(["Netflix"]);
    clicar("Para revisar · 2");
    expect(naLista()).toEqual(["Spotify", "Steam"]);
    expect(screen.getAllByText("repetida")).toHaveLength(2);
  });

  it("um login que não abre fica marcado, e só dá para excluir", async () => {
    banco.logins = [...banco.logins, { ...linhas[0], id: id(5), name: "Quebrado" }];
    await destravado();
    expect(await screen.findByText("Não abriu")).toBeInTheDocument();
    clicar(/^Quebrado/);
    const p = painel("Quebrado");
    // O endereço vem do banco sem conferência: pode ter sido trocado por um falso.
    expect(p.queryByRole("link")).toBeNull();
    expect(p.queryByRole("button", { name: "Editar" })).toBeNull();
    expect(p.getByRole("button", { name: "Excluir login" })).toBeInTheDocument();
  });
});

describe("painel", () => {
  it("a senha só aparece ao pedir, e some ao trocar de login", async () => {
    await destravado();
    clicar(/^Netflix/);
    expect(document.body.innerHTML).not.toContain(NETFLIX.senha);
    clicar("Ver a senha");
    expect(painel("Netflix").getByText(NETFLIX.senha)).toBeInTheDocument();
    clicar("Esconder a senha");
    expect(document.body.innerHTML).not.toContain(NETFLIX.senha);
    clicar("Ver a senha");
    clicar(/^Steam/);
    expect(document.body.innerHTML).not.toContain(REPETIDA);
    clicar(/^Netflix/);
    expect(document.body.innerHTML).not.toContain(NETFLIX.senha);
  });

  it("mostra tudo do login, com os vazios ditos", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    const p = painel("Netflix");
    expect(p.getByRole("link", { name: /netflix\.com/ })).toHaveAttribute("href", "https://www.netflix.com/login");
    expect(p.getByRole("link", { name: /netflix\.com/ })).toHaveAttribute("rel", "noopener noreferrer");
    expect(p.getByText("Não tem")).toBeInTheDocument();
    expect(p.getByText("Minha mãe")).toBeInTheDocument();
    expect(p.getByText("12/10/2026")).toBeInTheDocument();
    clicar("Copiar a conta");
    expect(copiado()).toEqual(["familia@exemplo.com"]);
    clicar(/^LinkedIn/);
    expect(painel("LinkedIn").getByText("Com o Google")).toBeInTheDocument();
    expect(painel("LinkedIn").getByText("Minha")).toBeInTheDocument();
    expect(painel("LinkedIn").queryByRole("button", { name: "Ver a senha" })).toBeNull();
  });

  it("senha anterior: ver, copiar e apagar", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Ver a senha anterior");
    expect(screen.getByText(NETFLIX.senhaAnterior)).toBeInTheDocument();
    clicar("Copiar a senha anterior");
    expect(copiado()).toEqual([NETFLIX.senhaAnterior]);
    clicar("Apagar a senha anterior");
    clicar("Apagar", within(screen.getByRole("alertdialog")));
    await waitFor(() => expect(screen.queryByText("Senha anterior")).toBeNull());
    expect(await noBanco(1)).toEqual({ ...NETFLIX, senhaAnterior: "" });
  });

  it("Não avisar mais tira o login de Para revisar", async () => {
    await destravado(`/vida/logins?login=${id(3)}`);
    expect(painel("Steam").getByText("Esta senha é igual à de Spotify. Troque uma das duas.")).toBeInTheDocument();
    clicar("Não avisar mais");
    await screen.findByRole("button", { name: "Para revisar · 1" });
    expect(await noBanco(3)).toEqual({ ...STEAM, semAviso: true });
  });

  it("favoritar e desfavoritar", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    const estrela = screen.getByRole("button", { name: "Favorito" });
    expect(estrela).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(estrela);
    await waitFor(() => expect(banco.logins.find((l) => l.id === id(1))!.favorite).toBe(false));
  });

  it("excluir pergunta pelo nome antes", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Excluir login");
    const pergunta = screen.getByRole("alertdialog", { name: "Excluir Netflix?" });
    expect(banco.logins).toHaveLength(4);
    clicar("Excluir", within(pergunta));
    await waitFor(() => expect(banco.logins).toHaveLength(3));
    await waitFor(() => expect(endereco).toBe(""));
    expect(naLista()).toEqual(["LinkedIn", "Spotify", "Steam"]);
  });

  it("nome ou site trocado no banco: avisa e usa o cifrado", async () => {
    banco.logins = banco.logins.map((l) => (l.id === id(1) ? { ...l, site: "https://falso.exemplo.com" } : l));
    await destravado(`/vida/logins?login=${id(1)}`);
    expect(screen.getByText("O nome ou o site deste login foi mudado fora do Flow. Vale o que está cifrado.")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain("falso.exemplo.com");
  });

  it("no celular: o botão copia a senha e o link abre o site; sem site, só copia", async () => {
    largo(false);
    await destravado(`/vida/logins?login=${id(1)}`);
    expect(screen.getByRole("dialog", { name: "Netflix" })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Copiar a senha e abrir o site" });
    expect(link).toHaveAttribute("href", "https://www.netflix.com/login");
    expect(link).toHaveAttribute("target", "_blank");
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(copiado()).toEqual([NETFLIX.senha]);
    clicar("Fechar");
    expect(endereco).toBe("");
  });

  it("endereço de um login que não existe mais: tira do endereço", async () => {
    await destravado(`/vida/logins?login=${id(9)}`);
    await waitFor(() => expect(endereco).toBe(""));
  });
});

describe("novo e editar", () => {
  const abrirNovo = async () => {
    await destravado();
    clicar("Novo login");
  };
  const editar = async (n: number) => {
    await destravado(`/vida/logins?login=${id(n)}`);
    clicar("Editar");
  };

  it("nome e senha são obrigatórios, e o site precisa ser http ou https", async () => {
    await abrirNovo();
    clicar("Salvar login");
    expect(screen.getByText("Dê um nome ao login.")).toBeInTheDocument();
    expect(screen.getByText("Digite ou gere uma senha.")).toBeInTheDocument();
    digitar("Nome", "Mercado Livre");
    digitar("Site", "javascript:alert(1)");
    digitar("Senha", "qualquer coisa boa 77");
    clicar("Salvar login");
    expect(screen.getByText("Digite um endereço como netflix.com.")).toBeInTheDocument();
    expect(banco.logins).toHaveLength(4);
  });

  it("grava uma vez só com dois toques, sem nada em claro indo ao banco", async () => {
    await abrirNovo();
    digitar("Nome", "  Mercado Livre ");
    digitar("Site", "mercadolivre.com.br");
    digitar("Conta", "conta-nova@exemplo.com");
    digitar("Senha", " minha Senha com espaço ");
    clicar("Favorito");
    digitar("Notas secretas (opcional)", "PIN inventado");
    let soltar = () => {};
    banco.espera = new Promise((ok) => (soltar = ok));
    // Enter repetido, que o botão desligado não segura.
    const formulario = screen.getByRole("button", { name: "Salvar login" }).closest("form")!;
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    await waitFor(() => expect(banco.enviados).toHaveLength(1));
    soltar();
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.logins).toHaveLength(5);
    expect(naLista()).toContain("Mercado Livre");
    const novo = banco.logins[4];
    expect(novo).toMatchObject({ name: "Mercado Livre", site: "https://mercadolivre.com.br", version: 1, favorite: true });
    expect(await decifrarLogin(novo as never, sessao)).toMatchObject({ senha: " minha Senha com espaço ", conta: "conta-nova@exemplo.com", senhaAnterior: "" });
    const enviado = JSON.stringify(banco.enviados);
    for (const segredo of ["conta-nova", "minha Senha", "PIN inventado"]) expect(enviado).not.toContain(segredo);
  });

  it("o campo da senha não parece senha para o navegador", async () => {
    await abrirNovo();
    const campo = screen.getByLabelText("Senha");
    expect(campo).toHaveAttribute("type", "text");
    expect(campo).toHaveAttribute("autocomplete", "off");
    expect(campo).toHaveAttribute("data-1p-ignore");
  });

  it("gera palavras ou letras, e trocar o tipo não apaga o que foi digitado", async () => {
    await abrirNovo();
    clicar("Gerar senha");
    const campo = screen.getByLabelText("Senha") as HTMLInputElement;
    expect(campo.value).toMatch(/^[\p{L}]+-[\p{L}]+-\d\d-[\p{L}]+-[\p{L}]+$/u);
    expect(screen.getByText("Forte, e não é usada em outro login")).toBeInTheDocument();
    clicar("Letras e números");
    expect(campo.value).toHaveLength(20);
    digitar("Senha", REPETIDA);
    expect(screen.getByText("Igual à de Steam.")).toBeInTheDocument();
    clicar("Palavras");
    expect(campo.value).toBe(REPETIDA);
  });

  it("mudar a senha guarda a anterior e a data; mudar as notas não mexe nelas", async () => {
    await editar(1);
    expect(screen.getByLabelText("Senha")).toHaveClass("[-webkit-text-security:disc]");
    digitar("Notas secretas (opcional)", "outra nota");
    clicar("Salvar login");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await noBanco(1)).toEqual({ ...NETFLIX, notas: "outra nota" });
    clicar("Editar");
    digitar("Senha", "cadeira-Vento-47-porta-rio");
    clicar("Salvar login");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const depois = await noBanco(1);
    expect(depois).toMatchObject({ senha: "cadeira-Vento-47-porta-rio", senhaAnterior: NETFLIX.senha });
    expect(depois.senhaTrocadaEm).not.toBe(NETFLIX.senhaTrocadaEm);
  });

  it("mudou em outro aparelho: oferece salvar por cima ou ver o atual", async () => {
    await editar(1);
    digitar("Notas secretas (opcional)", "minha versão");
    const deFora = { ...NETFLIX, senha: "trocada-No-23-outro-lugar" };
    banco.logins = banco.logins.map((l) => (l.id === id(1) ? { ...l, version: 2 } : l));
    const cifrado = await cifrarLogin(deFora, id(1), 2, sessao);
    banco.logins = banco.logins.map((l) => (l.id === id(1) ? { ...l, ...cifrado } : l));
    clicar("Salvar login");
    expect(await screen.findByText(/Este login mudou em outro aparelho/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Descartar e ver o atual" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar por cima" })).toBeEnabled());
    clicar("Salvar por cima");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    // A senha que estava no outro aparelho não se perde: fica como anterior.
    expect(await noBanco(1)).toMatchObject({ notas: "minha versão", senha: NETFLIX.senha, senhaAnterior: deFora.senha });
  });

  it("excluído em outro aparelho no meio de uma troca de senha: o novo guarda a senha antiga", async () => {
    await editar(1);
    digitar("Senha", "cadeira-Vento-47-porta-rio");
    banco.logins = banco.logins.filter((l) => l.id !== id(1));
    clicar("Salvar login");
    await screen.findByText(/Este login foi excluído em outro aparelho/);
    clicar("Salvar como novo");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const novo = banco.logins.find((l) => l.name === "Netflix")!;
    expect(await decifrarLogin(novo as never, sessao)).toMatchObject({ senha: "cadeira-Vento-47-porta-rio", senhaAnterior: NETFLIX.senha });
  });

  it("a conexão caiu ao salvar: tocar de novo não cria outro login", async () => {
    await abrirNovo();
    digitar("Nome", "Mercado Livre");
    clicar("Gerar senha");
    banco.perder["logins.insert"] = 1;
    banco.falhar["logins.select"] = "sem rede";
    clicar("Salvar login");
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Não deu para salvar. Tente de novo."));
    await waitFor(() => expect(screen.getByRole("button", { name: "Salvar login" })).toBeEnabled());
    banco.falhar = {};
    clicar("Salvar login");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.logins.filter((l) => l.name === "Mercado Livre")).toHaveLength(1);
    expect(screen.queryByText("repetida", { selector: "aside *" })).toBeNull();
  });

  it("copiar uma senha que ainda não foi salva manda salvar antes de usar", async () => {
    await editar(1);
    clicar("Copiar a senha digitada");
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Senha copiada.", expect.anything()));
    clicar("Gerar senha");
    clicar("Copiar a senha digitada");
    await waitFor(() => expect(toast.success).toHaveBeenLastCalledWith("Senha copiada. Salve o login antes de usar no site.", expect.anything()));
  });

  it("colar um texto grande demais não corta: diz o limite e leva até o campo", async () => {
    await abrirNovo();
    digitar("Nome", "GitHub");
    digitar("Senha", "qualquer coisa boa 77");
    const codigos = "abcd-1234 ".repeat(450);
    const notas = screen.getByLabelText("Notas secretas (opcional)");
    expect(notas).not.toHaveAttribute("maxlength");
    expect(screen.getByLabelText("Site")).not.toHaveAttribute("maxlength");
    digitar("Notas secretas (opcional)", codigos);
    clicar("Salvar login");
    expect(screen.getByText("Cabem 4.000 caracteres, e aqui há 4.500.")).toBeInTheDocument();
    expect(notas).toHaveValue(codigos);
    expect(notas).toHaveFocus();
    expect(banco.logins).toHaveLength(4);
  });

  it("fechar com mudança pergunta; sem mudança, fecha", async () => {
    await editar(1);
    expect(screen.getByRole("dialog")).toHaveFocus();
    digitar("Conta", "outra@exemplo.com");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    clicar("Voltar");
    expect(screen.getByLabelText("Conta")).toHaveValue("outra@exemplo.com");
    clicar("Cancelar");
    clicar("Descartar");
    expect(screen.queryByRole("dialog")).toBeNull();
    clicar("Editar");
    expect(screen.getByLabelText("Conta")).toHaveValue("familia@exemplo.com");
    clicar("Cancelar");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("trancar", () => {
  it("fecha o painel e o formulário e limpa o endereço, sem salvar", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Editar");
    digitar("Conta", "digitada@exemplo.com");
    act(() => cofre.trancar());
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(document.documentElement.outerHTML).not.toMatch(/digitada@|familia@/);
    await waitFor(() => expect(endereco).toBe(""));
    expect(banco.enviados).toHaveLength(0);
    // Ele pode ter usado no site uma senha que só estava no formulário.
    expect(avisosFixos()).toEqual(["O login que você estava preenchendo não foi salvo."]);
    act(() => cofre.abrir(sessao));
    await screen.findAllByText("familia@exemplo.com");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("formulário sem mudança, descartado ou salvo: nenhum aviso sobra", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Editar");
    act(() => cofre.trancar());
    act(() => cofre.abrir(sessao));
    await screen.findAllByText("familia@exemplo.com");
    clicar(/^Netflix/);
    clicar("Editar");
    digitar("Conta", "outra@exemplo.com");
    clicar("Cancelar");
    clicar("Descartar");
    clicar("Editar");
    digitar("Conta", "nova@exemplo.com");
    clicar("Salvar login");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(avisosFixos()).toEqual([]);
  });

  it("trancou enquanto salvava e não salvou: fica o aviso", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Editar");
    digitar("Conta", "digitada@exemplo.com");
    let soltar = () => {};
    banco.espera = new Promise((ok) => (soltar = ok));
    banco.falhar["logins.update"] = "500";
    clicar("Salvar login");
    await waitFor(() => expect(banco.enviados).toHaveLength(1));
    act(() => cofre.trancar());
    expect(avisosFixos()).toEqual([]);
    soltar();
    await waitFor(() => expect(avisosFixos()).toEqual(["O login que você estava preenchendo não foi salvo."]));
  });

  it("com o código novo na tela: fica o aviso de que vale o antigo", async () => {
    await destravado();
    fireEvent.keyDown(screen.getByRole("button", { name: "Opções do cofre" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Gerar outro código/ }));
    digitar("Senha do cofre", SENHA_FIXA);
    clicar("Gerar o código");
    await screen.findByTestId("codigo-de-recuperacao");
    act(() => cofre.trancar());
    expect(screen.queryByTestId("codigo-de-recuperacao")).toBeNull();
    expect(avisosFixos()).toEqual(["O código novo não foi gravado: continua valendo o antigo."]);
  });

  it("Trancar agora", async () => {
    await destravado();
    clicar("Trancar agora");
    expect(screen.getByText("Cofre trancado")).toBeInTheDocument();
  });

  it("em segundo plano a cortina cobre tudo; na volta, a senha à mostra está escondida", async () => {
    await destravado(`/vida/logins?login=${id(1)}`);
    clicar("Ver a senha");
    verVisibilidade("hidden");
    expect(screen.getByTestId("cortina")).toBeInTheDocument();
    verVisibilidade("visible");
    expect(screen.queryByTestId("cortina")).toBeNull();
    expect(document.body.innerHTML).not.toContain(NETFLIX.senha);
  });
});

it("apagar o cofre diz o que vai junto, também o que está na outra tela", async () => {
  banco.documents = [1, 2].map((n) => ({ id: `d${n}`, vault_id: REGISTRO_FIXO.id, files: [] }));
  await destravado();
  fireEvent.keyDown(screen.getByRole("button", { name: "Opções do cofre" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: /Apagar o cofre/ }));
  expect(await screen.findByText(/Isto apaga o cofre, 4 logins e 2 documentos com os arquivos deles\./)).toBeInTheDocument();
  digitar("Para confirmar, digite APAGAR", "APAGAR");
  clicar("Apagar o cofre", within(screen.getByRole("dialog")));
  expect(await screen.findByText("Crie o cofre para guardar os seus logins")).toBeInTheDocument();
  expect(banco.documents).toEqual([]);
});
