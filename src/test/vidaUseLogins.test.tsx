import { act, configure, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { useLogins } from "@/modules/vida/hooks/useLogins";
import { SegredoErrado, abrirComSenha, cifrarLogin, decifrarLogin, trocarSenha, type ConteudoDoLogin, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import { banco } from "./vidaBancoFalso";
import { CONTEUDO_FIXO, LOGIN_FIXO, REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// Ler, decifrar e gravar os logins, com a criptografia de verdade e o banco em memória.
// A derivação da senha é lenta de propósito, e mais ainda com a suíte inteira rodando.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

let sessao: SessaoDoCofre;
const ID2 = "20000000-0000-4000-8000-000000000002";
const NOVO: ConteudoDoLogin = {
  nome: "Netflix", site: "https://netflix.com", conta: "conta-secreta@exemplo.com", entra: "senha", senha: "senha-secreta-9",
  senhaTrocadaEm: "2026-12-25", senhaAnterior: "anterior-secreta", duasEtapas: "etapa-secreta", deQuem: "dono-secreto", notas: "nota-secreta", semAviso: false,
};
const linhaFixa = (extra: Record<string, unknown> = {}) => ({
  ...LOGIN_FIXO, vault_id: REGISTRO_FIXO.id, name: CONTEUDO_FIXO.nome, site: CONTEUDO_FIXO.site, favorite: false,
  last_copied_at: null, updated_at: "2026-12-25T12:00:00Z", ...extra,
});

const montar = async () => {
  const wrapper = ({ children }: { children: ReactNode }) => <CofreProvider>{children}</CofreProvider>;
  const r = renderHook(() => ({ cofre: useCofre(), api: useLogins() }), { wrapper });
  await waitFor(() => expect(r.result.current.api.carregando).toBe(false));
  return r;
};
const destravar = async (r: Awaited<ReturnType<typeof montar>>) => {
  act(() => r.result.current.cofre.abrir(sessao));
  await waitFor(() => expect(r.result.current.api.aberto).toBe(true));
};
const doFixo = (r: Awaited<ReturnType<typeof montar>>) => r.result.current.api.logins.find((l) => l.id === LOGIN_FIXO.id)!;

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
});
beforeEach(() => {
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.logins = [linhaFixa()];
  vi.clearAllMocks();
});

describe("ler", () => {
  it("trancado: nome e site do banco, sem conteúdo; destravado: conteúdo; trancado de novo: some", async () => {
    const r = await montar();
    expect(doFixo(r)).toMatchObject({ nome: "Exemplo", site: "https://exemplo.com", conteudo: null, falhou: false, mexido: false });
    expect(r.result.current.api.aberto).toBe(false);
    await destravar(r);
    expect(doFixo(r).conteudo).toEqual(CONTEUDO_FIXO);
    act(() => r.result.current.cofre.trancar());
    expect(doFixo(r).conteudo).toBeNull();
    expect(r.result.current.api.aberto).toBe(false);
  });

  it("um login estragado não derruba os outros", async () => {
    banco.logins = [linhaFixa({ id: ID2, name: "Quebrado" }), linhaFixa()];
    const r = await montar();
    await destravar(r);
    expect(r.result.current.api.logins.find((l) => l.id === ID2)).toMatchObject({ nome: "Quebrado", falhou: true, conteudo: null });
    expect(doFixo(r).conteudo).toEqual(CONTEUDO_FIXO);
  });

  it("nome ou site trocado no banco: vale o cifrado, e avisa", async () => {
    banco.logins = [linhaFixa({ site: "https://falso.com" })];
    const r = await montar();
    expect(doFixo(r).site).toBe("https://falso.com");
    await destravar(r);
    expect(doFixo(r)).toMatchObject({ site: "https://exemplo.com", mexido: true });
  });

  it("trancou com a decifra a caminho: o que chega depois não aparece", async () => {
    const r = await montar();
    act(() => r.result.current.cofre.abrir(sessao));
    act(() => r.result.current.cofre.trancar());
    await act(() => new Promise((ok) => setTimeout(ok, 50)));
    expect(r.result.current.api.aberto).toBe(false);
    expect(doFixo(r).conteudo).toBeNull();
  });

  it("cofre recriado em outro aparelho tranca este", async () => {
    const r = await montar();
    await destravar(r);
    banco.vaults = [{ ...REGISTRO_FIXO, id: ID2 }];
    await act(() => r.result.current.api.recarregar());
    expect(r.result.current.cofre.sessao).toBeNull();
    expect(toast.info).toHaveBeenCalledWith("O cofre foi recriado em outro aparelho. Destrave de novo.");
  });

  it("abriu com a chave de um cofre que já foi trocado: tranca", async () => {
    banco.vaults = [{ ...REGISTRO_FIXO, id: ID2 }];
    const r = await montar();
    act(() => r.result.current.cofre.abrir(sessao));
    await waitFor(() => expect(r.result.current.cofre.sessao).toBeNull());
    expect(toast.info).toHaveBeenCalledTimes(1);
  });

  it("tentar de novo mostra que está carregando", async () => {
    banco.falhar["logins.select"] = "500";
    const r = await montar();
    banco.falhar = {};
    let lendo: Promise<unknown>;
    act(() => void (lendo = r.result.current.api.recarregar()));
    expect(r.result.current.api).toMatchObject({ carregando: true, erro: false });
    await act(() => lendo);
    expect(r.result.current.api.carregando).toBe(false);
  });

  it("erro ao ler aparece como erro, e tentar de novo resolve", async () => {
    banco.falhar["logins.select"] = "500";
    const r = await montar();
    expect(r.result.current.api.erro).toBe(true);
    banco.falhar = {};
    await act(() => r.result.current.api.recarregar());
    expect(r.result.current.api).toMatchObject({ erro: false });
    expect(r.result.current.api.logins).toHaveLength(1);
  });

  it("com a lista na tela, uma releitura que falha não a derruba", async () => {
    const r = await montar();
    banco.falhar["vaults.select"] = "500";
    await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
    expect(r.result.current.api).toMatchObject({ erro: false });
    expect(r.result.current.api.logins).toHaveLength(1);
  });
});

describe("gravar", () => {
  it("criar: vai cifrado, volta aberto, e nada secreto sai em claro", async () => {
    const r = await montar();
    await destravar(r);
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.criar(ID2, NOVO, true)));
    expect(saida).toBe("ok");
    const linha = banco.logins.find((l) => l.id === ID2)!;
    expect(linha).toMatchObject({ name: "Netflix", site: "https://netflix.com", favorite: true, vault_id: REGISTRO_FIXO.id, version: 1 });
    expect(await decifrarLogin(linha as Parameters<typeof decifrarLogin>[0], sessao)).toEqual(NOVO);
    expect(r.result.current.api.logins.find((l) => l.id === ID2)).toMatchObject({ conteudo: NOVO, favorito: true });
    const mandado = JSON.stringify(banco.enviados);
    for (const t of ["conta-secreta", "senha-secreta", "anterior-secreta", "etapa-secreta", "dono-secreto", "nota-secreta"]) expect(mandado).not.toContain(t);
  });

  it("salvar: versão seguinte, e o conteúdo novo abre", async () => {
    const r = await montar();
    await destravar(r);
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.salvar(LOGIN_FIXO.id, 3, { ...CONTEUDO_FIXO, notas: "outra" }, false)));
    expect(saida).toBe("ok");
    expect(banco.logins[0].version).toBe(4);
    expect(doFixo(r)).toMatchObject({ version: 4, conteudo: { notas: "outra" } });
    expect(await decifrarLogin(banco.logins[0] as Parameters<typeof decifrarLogin>[0], sessao)).toMatchObject({ notas: "outra" });
  });

  it("mudou em outro aparelho: conflito, sem gravar por cima, e relê", async () => {
    const r = await montar();
    await destravar(r);
    const deLa = { ...CONTEUDO_FIXO, notas: "do outro aparelho" };
    banco.logins = [linhaFixa({ version: 4, ...(await cifrarLogin(deLa, LOGIN_FIXO.id, 4, sessao)) })];
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.salvar(LOGIN_FIXO.id, 3, { ...CONTEUDO_FIXO, notas: "daqui" }, false)));
    expect(saida).toBe("conflito");
    expect(banco.logins[0].version).toBe(4);
    await waitFor(() => expect(doFixo(r).conteudo?.notas).toBe("do outro aparelho"));
  });

  it("trancou no meio da gravação: não grava com a chave que já não vale na tela", async () => {
    const r = await montar();
    act(() => r.result.current.cofre.trancar());
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.criar(ID2, NOVO, false)));
    expect(saida).toBe("erro");
    expect(banco.enviados).toHaveLength(0);
  });

  it("notas grandes demais: explica e não grava", async () => {
    const r = await montar();
    await destravar(r);
    await act(async () => void (await r.result.current.api.criar(ID2, { ...NOVO, notas: "é".repeat(5_000) }, false)));
    expect(toast.error).toHaveBeenCalledWith("As notas estão grandes demais.");
    expect(banco.enviados).toHaveLength(0);
  });

  it("login num cofre que já não existe tranca e relê", async () => {
    const r = await montar();
    await destravar(r);
    banco.falhar["logins.insert"] = "23503";
    await act(async () => void (await r.result.current.api.criar(ID2, NOVO, false)));
    expect(r.result.current.cofre.sessao).toBeNull();
  });

  it("favoritar desfaz se falhar; marcar a cópia falha calado", async () => {
    const r = await montar();
    await act(() => r.result.current.api.favoritar(LOGIN_FIXO.id, true));
    expect(doFixo(r).favorito).toBe(true);
    expect(banco.logins[0]).toMatchObject({ favorite: true, version: 3 });
    banco.falhar["logins.update"] = "500";
    await act(() => r.result.current.api.favoritar(LOGIN_FIXO.id, false));
    expect(doFixo(r).favorito).toBe(true);
    expect(toast.error).toHaveBeenCalledTimes(1);
    await act(async () => r.result.current.api.marcarCopia(LOGIN_FIXO.id));
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("excluir tira da lista só depois de apagar", async () => {
    const r = await montar();
    banco.falhar["logins.delete"] = "500";
    await act(async () => void (await r.result.current.api.excluir(LOGIN_FIXO.id)));
    expect(r.result.current.api.logins).toHaveLength(1);
    banco.falhar = {};
    await act(async () => void (await r.result.current.api.excluir(LOGIN_FIXO.id)));
    expect(r.result.current.api.logins).toHaveLength(0);
    expect(banco.logins).toHaveLength(0);
  });
});

describe("o cofre", () => {
  const { version: _v, ...semVersao } = REGISTRO_FIXO;

  it("criar grava uma vez; se já existir, diz e mostra o que existe", async () => {
    banco.zerar();
    const r = await montar();
    expect(r.result.current.api.cofre).toBeNull();
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.criarCofre(semVersao, sessao)));
    expect(saida).toBe("ok");
    expect(r.result.current.api.cofre).toMatchObject({ id: REGISTRO_FIXO.id, version: 1 });
    expect(r.result.current.cofre.sessao).toBe(sessao);

    act(() => r.result.current.cofre.trancar());
    banco.falhar["vaults.insert"] = "23505";
    await act(async () => void (saida = await r.result.current.api.criarCofre({ ...semVersao, id: ID2 }, sessao)));
    expect(saida).toBe("existe");
    expect(r.result.current.api.cofre?.id).toBe(REGISTRO_FIXO.id);
    expect(r.result.current.cofre.sessao).toBeNull();
  });

  it("mudar sobe a versão; mudou em outro aparelho, não grava", async () => {
    const r = await montar();
    let saida: string | undefined;
    await act(async () => void (saida = await r.result.current.api.mudarCofre(REGISTRO_FIXO, { password_iv: "a".repeat(16) })));
    expect(saida).toBe("ok");
    expect(banco.vaults[0]).toMatchObject({ password_iv: "a".repeat(16), version: 2 });
    expect(r.result.current.api.cofre).toMatchObject({ password_iv: "a".repeat(16), version: 2 });
    banco.vaults = [{ ...banco.vaults[0], version: 9 }];
    await act(async () => void (saida = await r.result.current.api.mudarCofre(r.result.current.api.cofre!, { password_iv: "b".repeat(16) })));
    expect(saida).toBe("conflito");
    expect(banco.vaults[0].password_iv).toBe("a".repeat(16));
    expect(r.result.current.api.cofre?.version).toBe(9);
  });

  it("apagar leva tudo e tranca", async () => {
    const r = await montar();
    await destravar(r);
    let feito: string | undefined;
    await act(async () => void (feito = await r.result.current.api.apagarCofre()));
    expect(feito).toBe("ok");
    expect(r.result.current.api).toMatchObject({ cofre: null, logins: [] });
    expect(r.result.current.cofre.sessao).toBeNull();
    expect(toast.info).not.toHaveBeenCalled();
  });
});

// No iPhone, trocar de app corta o pedido: o banco pode ter gravado e a tela não ficar sabendo.
describe("o banco gravou e a resposta se perdeu", () => {
  const { version: _v, ...semVersao } = REGISTRO_FIXO;
  const CAMPOS = { recovery_wrapped_key: "b".repeat(64), recovery_iv: "b".repeat(16) };
  const semRede = () => (banco.falhar = { "vaults.select": "sem rede" });
  type Api = Awaited<ReturnType<typeof montar>>["result"]["current"]["api"];
  const chamar = async <T,>(r: Awaited<ReturnType<typeof montar>>, fazer: (api: Api) => Promise<T>) => {
    let saida!: T;
    await act(async () => void (saida = await fazer(r.result.current.api)));
    return saida;
  };

  it("criar o cofre: relê, vê que é o mesmo e abre", async () => {
    banco.zerar();
    const r = await montar();
    banco.perder["vaults.insert"] = 1;
    expect(await chamar(r, (api) => api.criarCofre(semVersao, sessao))).toBe("ok");
    expect(r.result.current.api.cofre?.id).toBe(REGISTRO_FIXO.id);
    expect(r.result.current.cofre.sessao).toBe(sessao);
  });

  it("criar o cofre sem conseguir reler: não se sabe; de novo, com rede, é o mesmo cofre", async () => {
    banco.zerar();
    const r = await montar();
    banco.perder["vaults.insert"] = 1;
    semRede();
    expect(await chamar(r, (api) => api.criarCofre(semVersao, sessao))).toBe("incerto");
    expect(r.result.current.cofre.sessao).toBeNull();
    banco.falhar = {};
    expect(await chamar(r, (api) => api.criarCofre(semVersao, sessao))).toBe("ok");
    expect(banco.vaults).toHaveLength(1);
    expect(r.result.current.cofre.sessao).toBe(sessao);
  });

  it("a rede caiu antes de chegar no banco: diz que não gravou", async () => {
    banco.zerar();
    const r = await montar();
    banco.naoChegar["vaults.insert"] = 1;
    expect(await chamar(r, (api) => api.criarCofre(semVersao, sessao))).toBe("erro");
    banco.vaults = [{ ...REGISTRO_FIXO }];
    banco.naoChegar["vaults.update"] = 1;
    expect(await chamar(r, (api) => api.mudarCofre(REGISTRO_FIXO, CAMPOS))).toBe("erro");
  });

  it("mudar o cofre: relê, vê o que mandou e dá como feito", async () => {
    const r = await montar();
    banco.perder["vaults.update"] = 1;
    expect(await chamar(r, (api) => api.mudarCofre(REGISTRO_FIXO, CAMPOS))).toBe("ok");
    expect(r.result.current.api.cofre).toMatchObject({ ...CAMPOS, version: 2 });
  });

  it("mudar o cofre sem conseguir reler: não se sabe; de novo, com rede, vale a primeira", async () => {
    const r = await montar();
    banco.perder["vaults.update"] = 1;
    semRede();
    expect(await chamar(r, (api) => api.mudarCofre(REGISTRO_FIXO, CAMPOS))).toBe("incerto");
    banco.falhar = {};
    expect(await chamar(r, (api) => api.mudarCofre(REGISTRO_FIXO, CAMPOS))).toBe("ok");
    expect(banco.vaults[0].version).toBe(2);
  });

  it("o banco recusou a mudança: erro, e o antigo continua", async () => {
    const r = await montar();
    banco.falhar["vaults.update"] = "500";
    expect(await chamar(r, (api) => api.mudarCofre(REGISTRO_FIXO, CAMPOS))).toBe("erro");
    expect(r.result.current.api.cofre?.version).toBe(1);
  });

  it("criar um login: um só, já na lista", async () => {
    const r = await montar();
    await destravar(r);
    banco.perder["logins.insert"] = 1;
    expect(await chamar(r, (api) => api.criar(ID2, NOVO, false))).toBe("ok");
    expect(banco.logins).toHaveLength(2);
    expect(r.result.current.api.logins.find((l) => l.id === ID2)?.conteudo).toEqual(NOVO);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("criar um login sem conseguir reler: salvar de novo não faz outro, e vale o que está no formulário", async () => {
    const r = await montar();
    await destravar(r);
    banco.perder["logins.insert"] = 1;
    semRede();
    expect(await chamar(r, (api) => api.criar(ID2, NOVO, false))).toBe("erro");
    expect(toast.error).toHaveBeenCalledTimes(1);
    banco.falhar = {};
    expect(await chamar(r, (api) => api.criar(ID2, { ...NOVO, notas: "mudei antes de tentar de novo" }, false))).toBe("ok");
    expect(banco.logins).toHaveLength(2);
    const linha = banco.logins.find((l) => l.id === ID2)!;
    expect((await decifrarLogin(linha as Parameters<typeof decifrarLogin>[0], sessao)).notas).toBe("mudei antes de tentar de novo");
  });

  it("salvar um login: dá como feito; e a segunda tentativa não culpa outro aparelho", async () => {
    const r = await montar();
    await destravar(r);
    banco.perder["logins.update"] = 1;
    expect(await chamar(r, (api) => api.salvar(LOGIN_FIXO.id, 3, { ...CONTEUDO_FIXO, notas: "um" }, false))).toBe("ok");
    expect(doFixo(r)).toMatchObject({ version: 4, conteudo: { notas: "um" } });
    banco.perder["logins.update"] = 1;
    semRede();
    expect(await chamar(r, (api) => api.salvar(LOGIN_FIXO.id, 4, { ...CONTEUDO_FIXO, notas: "dois" }, false))).toBe("erro");
    banco.falhar = {};
    expect(await chamar(r, (api) => api.salvar(LOGIN_FIXO.id, 4, { ...CONTEUDO_FIXO, notas: "três" }, false))).toBe("ok");
    expect(await decifrarLogin(banco.logins[0] as Parameters<typeof decifrarLogin>[0], sessao)).toMatchObject({ notas: "três" });
  });
});

describe("a senha do cofre mudou em outro aparelho, com esta tela parada", () => {
  const NOVA = "varanda pinho sereno lagoa";

  it("a senha nova abre, e a errada continua errada", async () => {
    const r = await montar();
    banco.vaults = [{ ...REGISTRO_FIXO, ...(await trocarSenha(SENHA_FIXA, NOVA, REGISTRO_FIXO)), version: 2 }];
    let aberta: SessaoDoCofre | undefined;
    await act(async () => void (aberta = await r.result.current.api.usarCofre((c) => abrirComSenha(NOVA, c))));
    expect(aberta?.cofreId).toBe(REGISTRO_FIXO.id);
    expect(r.result.current.api.cofre?.version).toBe(2);
    let falha: unknown;
    await act(async () => void (await r.result.current.api.usarCofre((c) => abrirComSenha("errada errada errada", c)).catch((e) => (falha = e))));
    expect(falha).toBeInstanceOf(SegredoErrado);
  });

  it("nada mudou: tenta uma vez só", async () => {
    const r = await montar();
    const usar = vi.fn(async () => {
      throw new SegredoErrado("Senha do cofre errada.");
    });
    await act(async () => void (await r.result.current.api.usarCofre(usar).catch(() => {})));
    expect(usar).toHaveBeenCalledTimes(1);
  });
});
