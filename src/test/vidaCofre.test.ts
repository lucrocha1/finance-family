// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import {
  ConteudoGrande,
  ParametrosFora,
  SegredoErrado,
  abrirComSenha,
  cifrarLogin,
  conferirCodigo,
  criarCofre,
  decifrarLogin,
  gerarOutroCodigo,
  gruposDoCodigo,
  lerCodigo,
  problemaDaSenha,
  recuperar,
  trocarSenha,
  type ConteudoDoLogin,
  type RegistroDoCofre,
} from "@/modules/vida/lib/cofre";
import { CODIGO_FIXO, CONTEUDO_FIXO, LOGIN_FIXO, REGISTRO_FIXO, SENHA_FIXA } from "./vidaCofreFixo";

// A derivação da senha é lenta de propósito, e mais ainda com a suíte inteira rodando.
vi.setConfig({ testTimeout: 20_000 });

// A criptografia do cofre de logins, com o WebCrypto de verdade. Todo dado aqui é inventado.
const SENHA = "varanda pinho sereno lagoa";
const ID = "20000000-0000-4000-8000-000000000001";
const conteudo = (extra: Partial<ConteudoDoLogin> = {}): ConteudoDoLogin => ({
  nome: "Netflix", site: "https://netflix.com", conta: "voce@exemplo.com", entra: "senha", senha: "azulejo-Trem-49-limao",
  senhaTrocadaEm: "2026-12-01", senhaAnterior: "", duasEtapas: "", deQuem: "", notas: "", semAviso: false, ...extra,
});

const novo = async (senha = SENHA) => {
  const { registro, codigo, sessao } = await criarCofre(senha);
  return { reg: { ...registro, version: 1 } as RegistroDoCofre, codigo, sessao };
};
const guardar = async (c: ConteudoDoLogin, sessao: Parameters<typeof cifrarLogin>[3], versao = 1, id = ID) => ({
  id, version: versao, ...(await cifrarLogin(c, id, versao, sessao)),
});

describe("abrir o cofre", () => {
  it("a senha abre e lê o que foi cifrado ao criar; o código confere", async () => {
    const { reg, codigo, sessao } = await novo();
    const linha = await guardar(conteudo(), sessao);
    const aberta = await abrirComSenha(SENHA, reg);
    expect(await decifrarLogin(linha, aberta)).toEqual(conteudo());
    await expect(conferirCodigo(codigo, reg)).resolves.toBeUndefined();
    expect(aberta.cofreId).toBe(reg.id);
    expect(aberta.chave.extractable).toBe(false);
    expect([reg.password_salt, reg.password_iv, reg.password_wrapped_key].map((t) => t.length)).toEqual([24, 16, 64]);
    expect([reg.recovery_salt, reg.recovery_iv, reg.recovery_wrapped_key].map((t) => t.length)).toEqual([24, 16, 64]);
  });

  it("senha errada, código errado e registro de outro cofre não abrem", async () => {
    const { reg, codigo } = await novo();
    const outro = codigo[0] === "A" ? `B${codigo.slice(1)}` : `A${codigo.slice(1)}`;
    await expect(abrirComSenha(`${SENHA} `, reg)).rejects.toBeInstanceOf(SegredoErrado);
    await expect(conferirCodigo(outro, reg)).rejects.toBeInstanceOf(SegredoErrado);
    await expect(abrirComSenha(SENHA, { ...reg, id: ID })).rejects.toBeInstanceOf(SegredoErrado);
    // O embrulho da senha não serve no lugar do do código.
    await expect(
      abrirComSenha(codigo, { ...reg, password_salt: reg.recovery_salt, password_iv: reg.recovery_iv, password_wrapped_key: reg.recovery_wrapped_key }),
    ).rejects.toBeInstanceOf(SegredoErrado);
  });

  it("a senha com acento abre venha o acento junto (Windows) ou separado (Mac)", async () => {
    const { reg } = await novo("café com pão às três".normalize("NFD"));
    await expect(abrirComSenha("café com pão às três".normalize("NFC"), reg)).resolves.toBeTruthy();
  });

  it("recusa proteção mais fraca (ou absurda) sem nem derivar", async () => {
    const { reg } = await novo();
    const derivar = vi.spyOn(crypto.subtle, "deriveBits");
    for (const kdf_iterations of [599_999, 5_000_001, Number.NaN]) {
      await expect(abrirComSenha(SENHA, { ...reg, kdf_iterations })).rejects.toBeInstanceOf(ParametrosFora);
    }
    expect(derivar).not.toHaveBeenCalled();
    derivar.mockRestore();
  });
});

describe("trocar a senha e o código", () => {
  it("a senha nova abre, a antiga não, e o código continua", async () => {
    const { reg, codigo, sessao } = await novo();
    const linha = await guardar(conteudo(), sessao);
    const campos = await trocarSenha(SENHA, "outra senha bem longa 9", reg);
    expect(Object.keys(campos).sort()).toEqual(["password_iv", "password_salt", "password_wrapped_key"]);
    const depois = { ...reg, ...campos };
    expect(await decifrarLogin(linha, await abrirComSenha("outra senha bem longa 9", depois))).toEqual(conteudo());
    await expect(abrirComSenha(SENHA, depois)).rejects.toBeInstanceOf(SegredoErrado);
    await expect(conferirCodigo(codigo, depois)).resolves.toBeUndefined();
    await expect(trocarSenha("errada errada errada", "outra senha bem longa 9", reg)).rejects.toBeInstanceOf(SegredoErrado);
    await expect(trocarSenha(SENHA, "curta", reg)).rejects.toThrow();
  });

  it("gerar outro código: o antigo para de valer", async () => {
    const { reg, codigo } = await novo();
    const { codigo: outro, campos } = await gerarOutroCodigo(SENHA, reg);
    expect(Object.keys(campos).sort()).toEqual(["recovery_iv", "recovery_salt", "recovery_wrapped_key"]);
    expect(outro).not.toBe(codigo);
    await expect(conferirCodigo(outro, { ...reg, ...campos })).resolves.toBeUndefined();
    await expect(conferirCodigo(codigo, { ...reg, ...campos })).rejects.toBeInstanceOf(SegredoErrado);
  });

  it("recuperar com o código: senha nova, código novo, e os logins de antes abrem", async () => {
    const { reg, codigo, sessao } = await novo();
    const linha = await guardar(conteudo(), sessao);
    const r = await recuperar(codigo, "senha nova depois de esquecer", reg);
    const depois = { ...reg, ...r.campos };
    expect(await decifrarLogin(linha, r.sessao)).toEqual(conteudo());
    expect(await decifrarLogin(linha, await abrirComSenha("senha nova depois de esquecer", depois))).toEqual(conteudo());
    await expect(conferirCodigo(codigo, depois)).rejects.toBeInstanceOf(SegredoErrado);
    await expect(conferirCodigo(r.codigo, depois)).resolves.toBeUndefined();
    await expect(abrirComSenha(SENHA, depois)).rejects.toBeInstanceOf(SegredoErrado);
  });
});

describe("cada login", () => {
  it("não abre no lugar de outro, em outra versão nem em outro cofre", async () => {
    const { sessao } = await novo();
    const { sessao: outra } = await novo();
    const linha = await guardar(conteudo(), sessao, 3);
    await expect(decifrarLogin(linha, sessao)).resolves.toEqual(conteudo());
    await expect(decifrarLogin({ ...linha, id: ID.replace(/1$/, "2") }, sessao)).rejects.toThrow();
    await expect(decifrarLogin({ ...linha, version: 2 }, sessao)).rejects.toThrow();
    await expect(decifrarLogin(linha, outra)).rejects.toThrow();
    await expect(decifrarLogin(linha, { ...sessao, cofreId: ID })).rejects.toThrow();
  });

  it("guarda exatamente o que foi digitado: acento, emoji, aspas e espaço na ponta", async () => {
    const { sessao } = await novo();
    const c = conteudo({ senha: "  ação 🔑 \"x\"\\ ", conta: " voce ", notas: "linha 1\n\tlinha 2  ", site: null, senhaAnterior: " a " });
    expect(await decifrarLogin(await guardar(c, sessao), sessao)).toEqual(c);
  });

  it("a mesma coisa cifrada duas vezes sai diferente, e o tamanho não conta o da senha", async () => {
    const { sessao } = await novo();
    const [a, b] = [await cifrarLogin(conteudo(), ID, 1, sessao), await cifrarLogin(conteudo(), ID, 1, sessao)];
    expect(a.content).not.toBe(b.content);
    expect(a.content_iv).not.toBe(b.content_iv);
    // Dentro de um bloco de 64 bytes, o tamanho cifrado é o mesmo.
    const tamanhos = new Set<number>();
    for (let n = 8; n < 72; n += 1) tamanhos.add((await cifrarLogin(conteudo({ senha: "x".repeat(n) }), ID, 1, sessao)).content.length);
    expect(tamanhos.size).toBe(2);
  });

  it("cabe na coluna do banco, e o que passa do máximo é recusado", async () => {
    const { sessao } = await novo();
    const vazio = conteudo({ nome: "", site: null, conta: "", senha: "", senhaTrocadaEm: null });
    expect((await cifrarLogin(vazio, ID, 1, sessao)).content.length).toBeGreaterThanOrEqual(108);
    const base = new TextEncoder().encode(JSON.stringify({ v: 1, ...conteudo() })).length;
    const cheio = conteudo({ notas: "n".repeat(8_192 - base) });
    expect((await cifrarLogin(cheio, ID, 1, sessao)).content.length).toBe(10_944);
    await expect(cifrarLogin(conteudo({ notas: "n".repeat(8_193 - base) }), ID, 1, sessao)).rejects.toBeInstanceOf(ConteudoGrande);
  });
});

describe("o código de recuperação", () => {
  it("tem 8 grupos de 4, sem I, O, 0 e 1", async () => {
    const { codigo } = await novo();
    expect(gruposDoCodigo(codigo)).toHaveLength(8);
    expect(gruposDoCodigo(codigo).join("")).toBe(codigo);
    expect(codigo).toMatch(/^[A-HJ-NP-Z2-9]{32}$/);
  });

  it("aceita colado com quebra de linha, espaço, hífen e minúscula", () => {
    const codigo = "7QKM2XRBW9TDH4VNC6PJ8LZFM3GYR5AE";
    expect(lerCodigo(" 7qkm-2xrb w9td\r\nh4vn C6PJ 8LZF\tM3GY–R5AE\n")).toEqual({ codigo });
  });

  it("diz o que está faltando sem tentar abrir", () => {
    const c = "7QKM2XRBW9TDH4VNC6PJ8LZFM3GYR5AE";
    expect(lerCodigo("")).toEqual({ problema: "Digite o código." });
    expect(lerCodigo(c.slice(0, 30))).toEqual({ problema: "Faltam 2 caracteres." });
    expect(lerCodigo(c.slice(0, 31))).toEqual({ problema: "Falta 1 caractere." });
    expect(lerCodigo(`${c}A`)).toEqual({ problema: "Sobra 1 caractere." });
    expect(lerCodigo(`${c}AB`)).toEqual({ problema: "Sobram 2 caracteres." });
    expect(lerCodigo(c.replace("7", "0"))).toEqual({ problema: "O código não tem 0." });
  });
});

it("a senha do cofre: 16 caracteres, 8 diferentes", () => {
  expect(problemaDaSenha("a".repeat(5))).toBe("Faltam 11 caracteres.");
  expect(problemaDaSenha("abcdefghijklmno")).toBe("Falta 1 caractere.");
  expect(problemaDaSenha("a".repeat(16))).toBe("Use pelo menos 8 caracteres diferentes.");
  expect(problemaDaSenha("abcdefgh".repeat(2))).toBeNull();
  // O que conta é o que a pessoa vê: "é" vale um, venha como vier.
  expect(problemaDaSenha("é".normalize("NFD").repeat(15))).toBe("Falta 1 caractere.");
});

it("o formato flow-cofre/v1 não muda: o que foi gravado antes continua abrindo", async () => {
  const sessao = await abrirComSenha(SENHA_FIXA, REGISTRO_FIXO);
  expect(await decifrarLogin(LOGIN_FIXO, sessao)).toEqual(CONTEUDO_FIXO);
  await expect(conferirCodigo(CODIGO_FIXO, REGISTRO_FIXO)).resolves.toBeUndefined();
});
