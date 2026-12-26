// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  ConteudoGrande,
  abrirComSenha,
  cifrarArquivo,
  cifrarDocumento,
  cifrarLogin,
  criarCofre,
  decifrarArquivo,
  decifrarDocumento,
  decifrarLogin,
  type ConteudoDoDocumento,
  type SessaoDoCofre,
} from "@/modules/vida/lib/cofre";
import { REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";
import { ARQUIVO_FIXO, BYTES_DO_ARQUIVO_FIXO, CONTEUDO_DO_DOCUMENTO_FIXO, DOCUMENTO_FIXO } from "./vidaDocumentoFixo";

vi.setConfig({ testTimeout: 20_000, hookTimeout: 30_000 });

// A cifra dos documentos e dos arquivos deles, com o WebCrypto de verdade. Todo dado aqui é inventado.
const DOC = "20000000-0000-4000-8000-000000000001";
const OUTRO_DOC = "20000000-0000-4000-8000-000000000002";
const ARQ = "30000000-0000-4000-8000-000000000001";
const OUTRO_ARQ = "30000000-0000-4000-8000-000000000002";
const conteudo = (extra: Partial<ConteudoDoDocumento> = {}): ConteudoDoDocumento => ({
  numero: "12.345.678-9", emissao: "2020-01-31", notas: "Órgão emissor: ação 🪪\nlinha 2",
  arquivos: [{ id: ARQ, nome: "Frente", tipo: "image/jpeg", tamanho: 1234 }, { id: OUTRO_ARQ, nome: "CNH digital", tipo: "application/pdf", tamanho: 9 }],
  ...extra,
});

let sessao: SessaoDoCofre;
let outroCofre: SessaoDoCofre;
beforeAll(async () => {
  [sessao, outroCofre] = await Promise.all([criarCofre("varanda pinho sereno lagoa"), criarCofre("outro cofre inteiro aqui")]).then((c) => c.map((x) => x.sessao));
});
const guardar = async (c: ConteudoDoDocumento, versao = 1, id = DOC) => ({ id, version: versao, ...(await cifrarDocumento(c, id, versao, sessao)) });
const bytes = (n: number) => new Uint8Array(Array.from({ length: n }, (_, i) => i % 251));

describe("o documento", () => {
  it("abre como foi guardado, com e sem os opcionais", async () => {
    expect(await decifrarDocumento(await guardar(conteudo()), sessao)).toEqual(conteudo());
    const vazio = conteudo({ numero: "", emissao: null, notas: "", arquivos: [] });
    expect(await decifrarDocumento(await guardar(vazio), sessao)).toEqual(vazio);
  });

  it("não abre em outro cofre, no lugar de outro documento nem em outra versão", async () => {
    const linha = await guardar(conteudo(), 2);
    await expect(decifrarDocumento(linha, outroCofre)).rejects.toThrow();
    await expect(decifrarDocumento(linha, { ...sessao, cofreId: outroCofre.cofreId })).rejects.toThrow();
    await expect(decifrarDocumento({ ...linha, id: OUTRO_DOC }, sessao)).rejects.toThrow();
    await expect(decifrarDocumento({ ...linha, version: 1 }, sessao)).rejects.toThrow();
  });

  it("um login não abre como documento, nem o contrário, com o mesmo id e a mesma versão", async () => {
    const login = await cifrarLogin(
      { nome: "X", site: null, conta: "", entra: "senha", senha: "s", senhaTrocadaEm: null, senhaAnterior: "", duasEtapas: "", deQuem: "", notas: "", semAviso: false },
      DOC, 1, sessao,
    );
    await expect(decifrarDocumento({ id: DOC, version: 1, ...login }, sessao)).rejects.toThrow();
    await expect(decifrarLogin(await guardar(conteudo()), sessao)).rejects.toThrow();
  });

  it("o tamanho não conta o do número, e cada gravação sai diferente", async () => {
    const [a, b, c] = await Promise.all([guardar(conteudo({ numero: "1" })), guardar(conteudo({ numero: "1234" })), guardar(conteudo({ numero: "1" }))]);
    expect(a.content.length).toBe(b.content.length);
    expect(a.content).not.toBe(c.content);
    expect(a.content_iv).not.toBe(c.content_iv);
  });

  it("cabe na coluna do banco, e o que passa do máximo é recusado", async () => {
    const dez = Array.from({ length: 10 }, (_, i) => ({ id: OUTRO_ARQ, nome: `${i}`.repeat(60), tipo: "image/jpeg" as const, tamanho: 11_000_000 }));
    const cheio = await guardar(conteudo({ numero: "9".repeat(80), notas: "ç".repeat(2000), arquivos: dez }));
    expect(cheio.content.length).toBeLessThanOrEqual(10_944);
    expect((await guardar(conteudo({ numero: "", emissao: null, notas: "", arquivos: [] }))).content.length).toBeGreaterThanOrEqual(108);
    await expect(guardar(conteudo({ notas: "🪪".repeat(2100) }))).rejects.toBeInstanceOf(ConteudoGrande);
  });
});

describe("o arquivo", () => {
  it("abre igual, e o que sobe é o byte do formato, o IV e o texto cifrado", async () => {
    const original = bytes(70_000);
    const cifrado = await cifrarArquivo(original, DOC, ARQ, sessao);
    expect(cifrado[0]).toBe(1);
    expect(cifrado.length).toBe(1 + 12 + original.length + 16);
    expect(await decifrarArquivo(cifrado, DOC, ARQ, sessao)).toEqual(original);
    expect(await cifrarArquivo(original, DOC, ARQ, sessao)).not.toEqual(cifrado);
  });

  it("não abre em outro cofre, em outro documento nem no lugar de outro arquivo", async () => {
    const cifrado = await cifrarArquivo(bytes(100), DOC, ARQ, sessao);
    await expect(decifrarArquivo(cifrado, DOC, ARQ, outroCofre)).rejects.toThrow();
    await expect(decifrarArquivo(cifrado, OUTRO_DOC, ARQ, sessao)).rejects.toThrow();
    await expect(decifrarArquivo(cifrado, DOC, OUTRO_ARQ, sessao)).rejects.toThrow();
  });

  it("mexido em um byte, cortado, vazio ou de outro formato não abre", async () => {
    const cifrado = await cifrarArquivo(bytes(100), DOC, ARQ, sessao);
    for (const i of [0, 1, 13, cifrado.length - 1]) {
      const mexido = cifrado.slice();
      mexido[i] ^= 1;
      await expect(decifrarArquivo(mexido, DOC, ARQ, sessao), `byte ${i}`).rejects.toThrow();
    }
    await expect(decifrarArquivo(cifrado.slice(0, 40), DOC, ARQ, sessao)).rejects.toThrow();
    await expect(decifrarArquivo(new Uint8Array(0), DOC, ARQ, sessao)).rejects.toThrow();
  });
});

it("o formato não muda: o documento e o arquivo gravados antes continuam abrindo", async () => {
  const s = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
  expect(await decifrarDocumento(DOCUMENTO_FIXO, s)).toEqual(CONTEUDO_DO_DOCUMENTO_FIXO);
  const cifrado = Uint8Array.from(atob(ARQUIVO_FIXO), (c) => c.charCodeAt(0));
  const [arquivo] = CONTEUDO_DO_DOCUMENTO_FIXO.arquivos;
  expect([...(await decifrarArquivo(cifrado, DOCUMENTO_FIXO.id, arquivo.id, s))]).toEqual(BYTES_DO_ARQUIVO_FIXO);
});
