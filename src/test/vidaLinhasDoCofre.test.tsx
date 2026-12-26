import { act, configure, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { useLinhasDoCofre, type Montar, type TabelaDoCofre } from "@/modules/vida/hooks/useLinhasDoCofre";
import { abrirComSenha, cifrarLogin, decifrarLogin, type ConteudoDoLogin, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import { contar } from "@/modules/vida/lib/cofreBanco";
import { atualizarLogin, inserirLogin, lerLogins, type LinhaDoLogin } from "@/modules/vida/lib/loginsBanco";
import { banco, supabaseFalso } from "./vidaBancoFalso";
import { CONTEUDO_FIXO, LOGIN_FIXO, REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// A base das telas do cofre: o que cada gravação responde. O que os Logins já testam (ler, trancar, criar e mudar o
// cofre) fica em vidaUseLogins.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

type AVista = Pick<LinhaDoLogin, "name" | "site" | "favorite">;
const TABELA: TabelaDoCofre<LinhaDoLogin, ConteudoDoLogin, AVista> = {
  ler: lerLogins,
  inserir: inserirLogin,
  atualizar: atualizarLogin,
  decifrar: decifrarLogin,
  cifrar: cifrarLogin,
};
const ID = LOGIN_FIXO.id;
const A_VISTA: AVista = { name: "Exemplo", site: "https://exemplo.com", favorite: false };
const linhaFixa = (extra: Record<string, unknown> = {}) => ({
  ...LOGIN_FIXO, ...A_VISTA, vault_id: REGISTRO_FIXO.id, last_copied_at: null, updated_at: "2026-12-25T12:00:00Z", ...extra,
});
/** Soma "+daqui" às notas que estavam lá: mostra sobre o que gravou. */
const montar: Montar<ConteudoDoLogin, AVista> = (atual) => ({
  conteudo: { ...CONTEUDO_FIXO, notas: `${atual?.notas ?? "nada"}+daqui` },
  campos: A_VISTA,
});

let sessao: SessaoDoCofre;
const abrir = async () => {
  const wrapper = ({ children }: { children: ReactNode }) => <CofreProvider>{children}</CofreProvider>;
  const r = renderHook(() => ({ cofre: useCofre(), api: useLinhasDoCofre(TABELA) }), { wrapper });
  await waitFor(() => expect(r.result.current.api.carregando).toBe(false));
  act(() => r.result.current.cofre.abrir(sessao));
  await waitFor(() => expect(r.result.current.api.aberto).toBe(true));
  return r;
};
type Api = Awaited<ReturnType<typeof abrir>>["result"]["current"]["api"];
const gravar = async (r: Awaited<ReturnType<typeof abrir>>, ...a: Parameters<Api["gravar"]>) => {
  let saida!: Awaited<ReturnType<Api["gravar"]>>;
  await act(async () => void (saida = await r.result.current.api.gravar(...a)));
  return saida;
};
const notas = async () => (await decifrarLogin(banco.logins.find((l) => l.id === ID) as never, sessao)).notas;
const SOBRE = { versao: 3, conteudo: { ...CONTEUDO_FIXO, notas: "antes" } };

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
});
beforeEach(() => {
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.logins = [linhaFixa()];
  vi.clearAllMocks();
});

describe("gravar", () => {
  it("monta sobre o que a tela tinha, sobe a versão e já fica aberto", async () => {
    const r = await abrir();
    expect(await gravar(r, ID, SOBRE, montar)).toMatchObject({ estado: "ok", linha: { version: 4 } });
    expect(await notas()).toBe("antes+daqui");
    expect(r.result.current.api.conteudos?.get(`${ID}:4`)?.notas).toBe("antes+daqui");
  });

  it("a resposta se perdeu e nem reler deu: não se sabe, e a base não fala nada", async () => {
    const r = await abrir();
    banco.perder["logins.update"] = 1;
    banco.falhar["vaults.select"] = "sem rede";
    expect(await gravar(r, ID, SOBRE, montar)).toEqual({ estado: "incerto" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("uma tentativa daqui já valia: monta de novo sobre o que está no banco", async () => {
    const r = await abrir();
    banco.perder["logins.update"] = 1;
    banco.falhar["vaults.select"] = "sem rede";
    await gravar(r, ID, SOBRE, montar);
    banco.falhar = {};
    expect(await gravar(r, ID, SOBRE, montar)).toMatchObject({ estado: "ok", linha: { version: 5 } });
    expect(await notas()).toBe("antes+daqui+daqui");
  });

  it("quem monta pode parar: nada é mandado", async () => {
    const r = await abrir();
    expect(await gravar(r, ID, SOBRE, () => ({ parar: "arquivos demais" }))).toEqual({ estado: "parou", motivo: "arquivos demais" });
    expect(banco.enviados).toHaveLength(0);
  });

  it("mudou ou foi excluída em outro aparelho: conflito", async () => {
    const r = await abrir();
    banco.logins = [linhaFixa({ version: 4, ...(await cifrarLogin(CONTEUDO_FIXO, ID, 4, sessao)) })];
    expect(await gravar(r, ID, SOBRE, montar)).toEqual({ estado: "conflito" });
    banco.logins = [];
    expect(await gravar(r, ID, SOBRE, montar)).toEqual({ estado: "conflito" });
    expect(banco.logins).toHaveLength(0);
  });

  it("o banco recusou: devolve o texto e o código, sem falar", async () => {
    const r = await abrir();
    banco.falhar["logins.update"] = "DOC01";
    expect(await gravar(r, ID, SOBRE, montar)).toEqual({ estado: "erro", texto: "Não deu para salvar. Tente de novo.", codigo: "DOC01" });
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("apagar o cofre", () => {
  const OUTRO = "0ebff127-a128-4b5a-8487-000000000000";
  const pasta = (cofre: string, n: number) => {
    for (let i = 0; i < n; i++) banco.arquivos.set(`eu/${cofre}/arquivo-${i}`, new Uint8Array(1));
  };
  const quantos = (cofre: string) => [...banco.arquivos.keys()].filter((c) => c.startsWith(`eu/${cofre}/`)).length;
  const apagar = async (r: Awaited<ReturnType<typeof abrir>>) => {
    let saida!: string;
    await act(async () => void (saida = await r.result.current.api.apagarCofre()));
    return saida;
  };
  beforeEach(() => {
    pasta(REGISTRO_FIXO.id, 250);
    pasta(OUTRO, 3);
  });

  it("esvazia a pasta daquele cofre, inteira, e só ela", async () => {
    banco.documents = [{ id: "d", vault_id: REGISTRO_FIXO.id, files: ["arquivo-0"] }];
    const r = await abrir();
    expect(await apagar(r)).toBe("ok");
    await waitFor(() => expect(quantos(REGISTRO_FIXO.id)).toBe(0));
    await waitFor(() => expect(banco.document_trash).toMatchObject([{ file_id: "arquivo-0", erased_at: expect.any(String) }]));
    expect(quantos(OUTRO)).toBe(3);
    expect(banco.violacoes).toEqual([]);
    expect(r.result.current.api).toMatchObject({ cofre: null, linhas: [] });
  });

  it("a resposta se perdeu: relê; se foi, segue; se não dá para reler, não se sabe e nada sai", async () => {
    const r = await abrir();
    banco.perder["vaults.delete"] = 1;
    banco.falhar["vaults.select"] = "x";
    expect(await apagar(r)).toBe("incerto");
    expect(quantos(REGISTRO_FIXO.id)).toBe(250);
    expect(r.result.current.api.aberto).toBe(true);
    banco.falhar = {};
    expect(await apagar(r)).toBe("ok");
    await waitFor(() => expect(quantos(REGISTRO_FIXO.id)).toBe(0));
  });

  it("não apagou: o cofre continua, com os arquivos", async () => {
    const r = await abrir();
    banco.naoChegar["vaults.delete"] = 1;
    expect(await apagar(r)).toBe("erro");
    expect(quantos(REGISTRO_FIXO.id)).toBe(250);
    expect(r.result.current.api.aberto).toBe(true);
  });

  it("recriado em outro aparelho: limpa a pasta do que se foi, e mostra o novo", async () => {
    const r = await abrir();
    banco.vaults = [{ ...REGISTRO_FIXO, id: OUTRO }];
    expect(await apagar(r)).toBe("ok");
    await waitFor(() => expect(quantos(REGISTRO_FIXO.id)).toBe(0));
    expect(quantos(OUTRO)).toBe(3);
    expect(r.result.current.api.cofre?.id).toBe(OUTRO);
    expect(banco.vaults).toHaveLength(1);
  });

  it("o armazenamento falhando não prende a tela nem se repete sem fim", async () => {
    const r = await abrir();
    banco.falhar["storage.remove"] = "x";
    expect(await apagar(r)).toBe("ok");
    banco.falhar = { "storage.list": "x" };
    await waitFor(() => expect(r.result.current.api.cofre).toBeNull());
    expect(quantos(REGISTRO_FIXO.id)).toBe(250);
  });

  it("o armazenamento diz que apagou, e não apagou: para, em vez de insistir", async () => {
    const r = await abrir();
    const { list, remove } = supabaseFalso.storage.from("documentos");
    remove.mockResolvedValueOnce({ data: [], error: null });
    expect(await apagar(r)).toBe("ok");
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(quantos(REGISTRO_FIXO.id)).toBe(250);
  });
});

it("contar: quantos há, ou nulo se não deu", async () => {
  expect(await contar("logins")).toBe(1);
  expect(await contar("documents")).toBe(0);
  banco.falhar["documents.select"] = "x";
  expect(await contar("documents")).toBeNull();
});
