import { act, configure, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { CofreProvider, useCofre } from "@/modules/vida/hooks/useCofre";
import { useDocumentos, type Gravacao, type Resultado } from "@/modules/vida/hooks/useDocumentos";
import type { ArquivoPronto } from "@/modules/vida/lib/arquivos";
import { abrirComSenha, cifrarDocumento, decifrarArquivo, decifrarDocumento, type ConteudoDoDocumento, type SessaoDoCofre } from "@/modules/vida/lib/cofre";
import { banco, supabaseFalso } from "./vidaBancoFalso";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";
import { ARQUIVO_FIXO, BYTES_DO_ARQUIVO_FIXO, CONTEUDO_DO_DOCUMENTO_FIXO, DOCUMENTO_FIXO } from "./vidaDocumentoFixo";

// Gravar, trocar e apagar documentos e arquivos, com a criptografia de verdade e o banco em memória, com cada passo
// falhando. Em nenhum caminho um arquivo que está num documento sai do armazenamento (banco.violacoes).
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./vidaBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const DOC = DOCUMENTO_FIXO.id;
const ANTIGO = CONTEUDO_DO_DOCUMENTO_FIXO.arquivos[0].id;
const NOVO = "20000000-0000-4000-8000-000000000050";
const arq = (n: number) => `30000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const COFRE = REGISTRO_FIXO.id;
const onde = (id: string) => `eu/${COFRE}/${id}`;
const guardados = () => [...banco.arquivos.keys()].map((c) => c.split("/")[2]).sort();
const lixo = () => banco.document_trash.map((t) => [t.file_id, t.erased_at !== null]);
const linhaFixa = (extra: Record<string, unknown> = {}) => ({
  ...DOCUMENTO_FIXO, user_id: "eu", vault_id: COFRE, kind: "identidade", name: "Identidade", expires_on: "2027-01-18", remind_before: ["30d"],
  place: "Carteira", files: [ANTIGO], ...extra,
});
const DADOS: Gravacao["dados"] = {
  tipo: "cnh", nome: "CNH nova", vencimento: "2030-01-18", avisos: ["30d", "60d"], onde: "Gaveta",
  numero: "numero-secreto-77", emissao: "2020-01-18", notas: "nota-secreta",
};
const posto = (n: number, nome = `arquivo-secreto-${n}`): ArquivoPronto => ({
  id: arq(n), nome, tipo: n % 2 ? "image/jpeg" : "application/pdf", bytes: new Uint8Array(Array.from({ length: 40 }, (_, i) => (i * n) % 256)),
});

let sessao: SessaoDoCofre;
const montar = async () => {
  const wrapper = ({ children }: { children: ReactNode }) => <CofreProvider>{children}</CofreProvider>;
  const r = renderHook(() => ({ cofre: useCofre(), api: useDocumentos() }), { wrapper });
  await waitFor(() => expect(r.result.current.api.carregando).toBe(false));
  return r;
};
const abrir = async () => {
  const r = await montar();
  act(() => r.result.current.cofre.abrir(sessao));
  await waitFor(() => expect(r.result.current.api.aberto).toBe(true));
  return r;
};
type R = Awaited<ReturnType<typeof montar>>;
// O act seguraria o desenho até o fim; no aparelho, ele vem logo.
const trancarJa = (r: R) => flushSync(() => r.result.current.cofre.trancar());
const doc = (r: R, id = DOC) => r.result.current.api.documentos.find((d) => d.id === id)!;
const salvar = async (r: R, g: Partial<Gravacao> = {}, aoEnviar = vi.fn()) => {
  let saida!: Resultado;
  const inteira = { id: DOC, sobre: "sobre" in g ? null : doc(r), dados: DADOS, nomes: {}, tirados: [], postos: [], ...g };
  await act(async () => void (saida = await r.result.current.api.salvar(inteira, aoEnviar)));
  return saida;
};
const desistir = (r: R, ids: string[]) => act(() => r.result.current.api.desistir(ids));
const noBanco = async (id = DOC) => {
  const l = banco.documents.find((d) => d.id === id) as never as Parameters<typeof decifrarDocumento>[0] & { files: string[] };
  return { ...l, dentro: await decifrarDocumento(l, sessao) };
};
const nomesDe = (c: ConteudoDoDocumento) => c.arquivos.map((a) => a.nome);
/** O que outro aparelho gravou por cima. */
const outroAparelho = async (versao: number, arquivos: ConteudoDoDocumento["arquivos"]) => {
  const c = { ...CONTEUDO_DO_DOCUMENTO_FIXO, arquivos };
  banco.documents = [linhaFixa({ version: versao, files: arquivos.map((a) => a.id), ...(await cifrarDocumento(c, DOC, versao, sessao)) })];
};

beforeAll(async () => {
  sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
});
beforeEach(() => {
  banco.zerar();
  banco.vaults = [{ ...REGISTRO_FIXO }];
  banco.documents = [linhaFixa()];
  banco.arquivos.set(onde(ANTIGO), Uint8Array.from(atob(ARQUIVO_FIXO), (c) => c.charCodeAt(0)));
  vi.clearAllMocks();
});
afterEach(() => {
  vi.restoreAllMocks();
  expect(banco.violacoes).toEqual([]);
});

describe("ler", () => {
  it("trancado: o que fica à vista; destravado: o resto", async () => {
    const r = await montar();
    expect(doc(r)).toEqual({
      id: DOC, version: 2, tipo: "identidade", nome: "Identidade", vencimento: "2027-01-18", avisos: ["30d"], onde: "Carteira",
      quantosArquivos: 1, conteudo: null, falhou: false,
    });
    act(() => r.result.current.cofre.abrir(sessao));
    await waitFor(() => expect(doc(r).conteudo).toEqual(CONTEUDO_DO_DOCUMENTO_FIXO));
    act(() => r.result.current.cofre.trancar());
    expect(doc(r).conteudo).toBeNull();
  });

  it("um arquivo que só está num dos lados não aparece, e um documento que não abre não derruba os outros", async () => {
    banco.documents = [linhaFixa({ files: [arq(9)] }), linhaFixa({ id: NOVO, name: "Quebrado" })];
    const r = await abrir();
    expect(doc(r)).toMatchObject({ quantosArquivos: 0, conteudo: { numero: "00.000.000-0", arquivos: [] } });
    expect(doc(r, NOVO)).toMatchObject({ falhou: true, conteudo: null, nome: "Quebrado" });
  });
});

describe("gravar", () => {
  it("novo: envia cada arquivo, grava, e nada vai em claro", async () => {
    const r = await abrir();
    const aoEnviar = vi.fn();
    expect(await salvar(r, { id: NOVO, sobre: null, postos: [posto(1), posto(2)] }, aoEnviar)).toEqual({ estado: "ok" });
    expect(aoEnviar.mock.calls).toEqual([[1, 2], [2, 2]]);
    const l = await noBanco(NOVO);
    expect(l).toMatchObject({ kind: "cnh", name: "CNH nova", expires_on: "2030-01-18", remind_before: ["30d", "60d"], place: "Gaveta", files: [arq(1), arq(2)], vault_id: COFRE });
    expect(l.dentro).toEqual({
      numero: "numero-secreto-77", emissao: "2020-01-18", notas: "nota-secreta",
      arquivos: [{ id: arq(1), nome: "arquivo-secreto-1", tipo: "image/jpeg", tamanho: 40 }, { id: arq(2), nome: "arquivo-secreto-2", tipo: "application/pdf", tamanho: 40 }],
    });
    expect(await decifrarArquivo(banco.arquivos.get(onde(arq(1)))! as never, NOVO, arq(1), sessao)).toEqual(posto(1).bytes);
    expect(JSON.stringify(banco.enviados)).not.toMatch(/secret|2020-01-18/);
    expect(supabaseFalso.storage.from).toHaveBeenCalledWith("documentos");
    expect(vi.mocked(supabaseFalso.storage.from("documentos").upload).mock.calls[0][2]).toMatchObject({ contentType: "application/octet-stream", upsert: false });
    expect(doc(r, NOVO).conteudo?.numero).toBe("numero-secreto-77");
  });

  it("trocar um arquivo: o antigo só sai depois de o documento valer com o novo", async () => {
    const r = await abrir();
    const ordem: string[] = [];
    for (const op of ["storage.upload", "documents.update", "storage.remove"]) banco.antesDe[op] = () => void ordem.push(op);
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1)] })).toEqual({ estado: "ok" });
    await waitFor(() => expect(lixo()).toEqual([[ANTIGO, true]]));
    expect(ordem).toEqual(["storage.upload", "documents.update", "storage.remove"]);
    expect(guardados()).toEqual([arq(1)]);
  });

  it("renomear e manter: os nomes mudam, nenhum arquivo sobe nem sai", async () => {
    const r = await abrir();
    expect(await salvar(r, { nomes: { [ANTIGO]: "Verso" } })).toEqual({ estado: "ok" });
    expect(nomesDe((await noBanco()).dentro)).toEqual(["Verso"]);
    expect(guardados()).toEqual([ANTIGO]);
    expect(lixo()).toEqual([]);
  });

  it("um arquivo não subiu: nada é gravado, a tela diz qual, e de novo só vai o que falta", async () => {
    const r = await abrir();
    let n = 0;
    banco.antesDe["storage.upload"] = () => void (banco.falhar["storage.upload"] = ++n === 2 ? "x" : undefined);
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1, "Frente"), posto(2, "Verso")] })).toEqual({
      estado: "erro", texto: "Não deu para enviar “Verso”. Nada foi salvo. Tente de novo.",
    });
    expect((await noBanco()).version).toBe(2);
    expect(guardados()).toEqual([arq(1), ANTIGO].sort());
    const aoEnviar = vi.fn();
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1, "Frente"), posto(2, "Verso")] }, aoEnviar)).toEqual({ estado: "ok" });
    expect(aoEnviar.mock.calls).toEqual([[1, 1]]);
    expect((await noBanco()).files).toEqual([arq(1), arq(2)]);
  });

  it("subiu e a resposta se perdeu: na segunda vez o que já existe conta como enviado", async () => {
    const r = await abrir();
    banco.perder["storage.upload"] = 1;
    expect(await salvar(r, { postos: [posto(1)] })).toMatchObject({ estado: "erro" });
    expect(await salvar(r, { postos: [posto(1)] })).toEqual({ estado: "ok" });
    expect((await noBanco()).files).toEqual([ANTIGO, arq(1)]);
  });

  it("um arquivo que não abre depois de cifrado não sobe", async () => {
    const r = await abrir();
    vi.spyOn(crypto.subtle, "decrypt").mockResolvedValueOnce(new ArrayBuffer(3));
    expect(await salvar(r, { postos: [posto(1, "Frente")] })).toEqual({ estado: "erro", texto: "“Frente” não passou na conferência. Nada foi salvo. Tente de novo." });
    expect(guardados()).toEqual([ANTIGO]);
    expect(banco.enviados).toEqual([]);
  });

  it("faltou memória para cifrar um arquivo: diz qual, e dá para tentar de novo", async () => {
    const r = await abrir();
    vi.spyOn(crypto.subtle, "encrypt").mockRejectedValueOnce(new RangeError("x"));
    expect(await salvar(r, { postos: [posto(1, "Frente")] })).toEqual({ estado: "erro", texto: "Não deu para enviar “Frente”. Nada foi salvo. Tente de novo." });
    expect((await noBanco()).version).toBe(2);
    expect(await salvar(r, { postos: [posto(1, "Frente")] })).toEqual({ estado: "ok" });
  });

  it("passa de dez: diz quantos tirar, sem enviar nada", async () => {
    const r = await abrir();
    expect(await salvar(r, { postos: Array.from({ length: 11 }, (_, i) => posto(i + 1)) })).toEqual({ estado: "demais", tirar: 2 });
    expect(await salvar(r, { tirados: [ANTIGO], postos: Array.from({ length: 11 }, (_, i) => posto(i + 1)) })).toEqual({ estado: "demais", tirar: 1 });
    expect(banco.enviados).toEqual([]);
  });

  it("o cofre trancou no meio do envio: para antes de gravar", async () => {
    const r = await abrir();
    banco.antesDe["storage.upload"] = () => trancarJa(r);
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1), posto(2)] })).toEqual({ estado: "trancou" });
    expect((await noBanco()).version).toBe(2);
    expect(guardados()).toEqual([arq(1), ANTIGO].sort());
  });

  it("trancou, e o arquivo nem chegou: diz que trancou, não que falhou", async () => {
    const r = await abrir();
    banco.antesDe["storage.upload"] = () => trancarJa(r);
    banco.naoChegar["storage.upload"] = 1;
    expect(await salvar(r, { postos: [posto(1)] })).toEqual({ estado: "trancou" });
  });

  it("um documento que não abriu não é regravado: os arquivos dele se perderiam", async () => {
    banco.documents = [linhaFixa({ version: 5 })];
    const r = await abrir();
    expect(doc(r).falhou).toBe(true);
    expect(await salvar(r)).toMatchObject({ estado: "erro" });
    expect(banco.enviados).toEqual([]);
  });
});

describe("a conexão caiu ao gravar", () => {
  it("a resposta se perdeu: relê, vê que valeu, e só então limpa", async () => {
    const r = await abrir();
    banco.perder["documents.update"] = 1;
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1)] })).toEqual({ estado: "ok" });
    await waitFor(() => expect(guardados()).toEqual([arq(1)]));
  });

  it("nem reler deu, mas tinha gravado: Descartar não apaga o que está no documento", async () => {
    const r = await abrir();
    banco.perder["documents.update"] = 1;
    banco.falhar["vaults.select"] = "x";
    expect(await salvar(r, { tirados: [ANTIGO], postos: [posto(1)] })).toEqual({ estado: "incerto" });
    expect(guardados()).toEqual([arq(1), ANTIGO].sort());
    banco.falhar["documents.select"] = "x";
    await desistir(r, [arq(1)]);
    expect(guardados()).toEqual([arq(1), ANTIGO].sort());
    banco.falhar = {};
    await desistir(r, [arq(1)]);
    expect(guardados()).toContain(arq(1));
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("nem reler deu, e não tinha gravado: Descartar relê, prova que sobrou e apaga", async () => {
    const r = await abrir();
    banco.naoChegar["documents.update"] = 1;
    banco.falhar["vaults.select"] = "x";
    expect(await salvar(r, { postos: [posto(1)] })).toEqual({ estado: "incerto" });
    banco.falhar = {};
    await desistir(r, [arq(1)]);
    expect(guardados()).toEqual([ANTIGO]);
  });

  it("tentar de novo sobre uma tentativa que valeu: soma ao que está lá, sem repetir", async () => {
    const r = await abrir();
    const sobre = doc(r);
    banco.perder["documents.update"] = 1;
    banco.falhar["vaults.select"] = "x";
    await salvar(r, { sobre, tirados: [ANTIGO], postos: [posto(1), posto(2)] } as Partial<Gravacao>);
    banco.falhar = {};
    // Antes de tentar de novo ele tirou o 1 e pôs o 3.
    let saida!: Resultado;
    await act(async () => void (saida = await r.result.current.api.salvar(
      { id: DOC, sobre, dados: DADOS, nomes: {}, tirados: [ANTIGO, arq(1)], postos: [posto(2), posto(3)] }, vi.fn())));
    expect(saida).toEqual({ estado: "ok" });
    expect(await noBanco()).toMatchObject({ version: 4, files: [arq(2), arq(3)] });
    await waitFor(() => expect(guardados()).toEqual([arq(2), arq(3)]));
  });
});

describe("mexeram em outro aparelho", () => {
  it("conflito; e salvar por cima não traz de volta o que saiu lá", async () => {
    const r = await abrir();
    const sobre = doc(r);
    await outroAparelho(3, [{ id: arq(7), nome: "De lá", tipo: "image/jpeg", tamanho: 1 }]);
    let saida!: Resultado;
    const g: Gravacao = { id: DOC, sobre, dados: DADOS, nomes: { [ANTIGO]: "Frente" }, tirados: [], postos: [posto(1)] };
    await act(async () => void (saida = await r.result.current.api.salvar(g, vi.fn())));
    expect(saida).toEqual({ estado: "conflito" });
    await waitFor(() => expect(doc(r).conteudo?.arquivos[0].nome).toBe("De lá"));
    expect(await salvar(r, { nomes: g.nomes, postos: g.postos })).toEqual({ estado: "ok" });
    expect(nomesDe((await noBanco()).dentro)).toEqual(["De lá", "arquivo-secreto-1"]);
  });

  it("excluído lá: conflito, e Salvar de novo cria com o mesmo id, só com os postos", async () => {
    const r = await abrir();
    banco.documents = [];
    expect(await salvar(r, { postos: [posto(1)] })).toEqual({ estado: "conflito" });
    expect(await salvar(r, { sobre: null, postos: [posto(1)] })).toEqual({ estado: "ok" });
    expect(await noBanco()).toMatchObject({ version: 1, files: [arq(1)] });
  });

  it("um arquivo posto que já foi apagado lá: diz qual", async () => {
    const r = await abrir();
    banco.document_trash = [{ file_id: arq(1), user_id: "eu", vault_id: COFRE, erased_at: "2026-12-26T00:00:00Z" }];
    expect(await salvar(r, { postos: [posto(1), posto(2)] })).toEqual({ estado: "apagados", ids: [arq(1)] });
    expect((await noBanco()).version).toBe(2);
    // O 1 subiu de novo à toa: não está em documento nenhum, e o banco já o deu por apagado.
    expect(await salvar(r, { tirados: [arq(1)], postos: [posto(2)] })).toEqual({ estado: "ok" });
    await waitFor(() => expect(guardados()).toEqual([arq(2), ANTIGO].sort()));
  });
});

describe("desistir", () => {
  it("antes de gravar: apaga o que subiu, sem precisar reler", async () => {
    const r = await abrir();
    let n = 0;
    banco.antesDe["storage.upload"] = () => void (banco.falhar["storage.upload"] = ++n === 2 ? "x" : undefined);
    await salvar(r, { postos: [posto(1), posto(2)] });
    banco.falhar["documents.select"] = "x";
    await desistir(r, [arq(1), arq(2)]);
    expect(guardados()).toEqual([ANTIGO]);
  });

  it("com uma gravação em andamento não apaga nada", async () => {
    const r = await abrir();
    let soltar!: () => void;
    banco.antesDe["documents.update"] = () => void (banco.espera = null);
    let fim!: Promise<Resultado>;
    await act(async () => {
      const g = { id: DOC, sobre: doc(r), dados: DADOS, nomes: {}, tirados: [], postos: [posto(1)] };
      banco.antesDe["storage.upload"] = () => void (banco.espera = new Promise<void>((ok) => (soltar = ok)));
      fim = r.result.current.api.salvar(g, vi.fn());
      await vi.waitFor(() => expect(banco.enviados.some((e) => e.tabela === "documents")).toBe(true));
    });
    await desistir(r, [arq(1)]);
    expect(guardados()).toContain(arq(1));
    await act(async () => {
      soltar();
      await fim;
    });
    expect((await noBanco()).files).toContain(arq(1));
  });
});

describe("apagar", () => {
  it("excluir leva os arquivos", async () => {
    const r = await abrir();
    await act(async () => expect(await r.result.current.api.excluir(DOC)).toBe(true));
    expect(r.result.current.api.documentos).toEqual([]);
    await waitFor(() => expect(lixo()).toEqual([[ANTIGO, true]]));
    expect(guardados()).toEqual([]);
  });

  it("não excluiu: avisa e nada sai", async () => {
    const r = await abrir();
    banco.falhar["documents.delete"] = "x";
    await act(async () => expect(await r.result.current.api.excluir(DOC)).toBe(false));
    expect(toast.error).toHaveBeenCalledWith("Não deu para excluir. Tente de novo.");
    expect(guardados()).toEqual([ANTIGO]);
  });

  it("o armazenamento falhou: o lixo não é marcado, e a próxima abertura limpa, mesmo trancada", async () => {
    const r = await abrir();
    banco.falhar["storage.remove"] = "x";
    await act(async () => void (await r.result.current.api.excluir(DOC)));
    await waitFor(() => expect(lixo()).toEqual([[ANTIGO, false]]));
    expect(guardados()).toEqual([ANTIGO]);
    r.unmount();
    banco.falhar = {};
    await montar();
    await waitFor(() => expect(lixo()).toEqual([[ANTIGO, true]]));
    expect(guardados()).toEqual([]);
  });
});

describe("abrir um arquivo", () => {
  it("baixa sem guardar em cache e decifra", async () => {
    const r = await abrir();
    const [a] = CONTEUDO_DO_DOCUMENTO_FIXO.arquivos;
    expect([...(await r.result.current.api.baixarArquivo(DOC, a))]).toEqual(BYTES_DO_ARQUIVO_FIXO);
    expect(vi.mocked(supabaseFalso.storage.from("documentos").download).mock.calls[0]).toEqual([onde(ANTIGO), undefined, { cache: "no-store" }]);
  });

  it("não veio, foi mexido, ou o cofre trancou no caminho: não entrega nada", async () => {
    const r = await abrir();
    const [a] = CONTEUDO_DO_DOCUMENTO_FIXO.arquivos;
    const pedir = () => r.result.current.api.baixarArquivo(DOC, a);
    banco.falhar["storage.download"] = "x";
    await expect(pedir()).rejects.toThrow();
    banco.falhar = {};
    banco.antesDe["storage.download"] = () => trancarJa(r);
    await expect(pedir()).rejects.toThrow("O cofre trancou.");
    await expect(pedir()).rejects.toThrow("O cofre está trancado.");
    banco.antesDe = {};
    act(() => r.result.current.cofre.abrir(sessao));
    banco.arquivos.set(onde(ANTIGO), new Uint8Array([1, 2, 3]));
    await expect(pedir()).rejects.toThrow();
  });
});
