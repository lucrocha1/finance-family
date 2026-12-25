// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ConteudoDoLogin } from "@/modules/vida/lib/cofre";
import { gerarCaracteres, gerarPalavras, sortear } from "@/modules/vida/lib/gerador";
import { avisos, filtrar, lerSite, montarConteudo, motivoFraca, situacaoDaSenha, siteCurto, type LoginNaTela } from "@/modules/vida/lib/logins";
import { PALAVRAS } from "@/modules/vida/lib/palavras";

// As regras da tela Logins e o gerador de senha.
let n = 0;
const login = (nome: string, extra: Partial<ConteudoDoLogin> | null = {}, resto: Partial<LoginNaTela> = {}): LoginNaTela => {
  n += 1;
  return {
    id: `l${n}`, version: 1, favorito: false, ultimaCopia: null, mudadoEm: "2026-12-25T12:00:00Z", nome, site: null, falhou: false, mexido: false,
    conteudo: extra && {
      nome, site: null, conta: "", entra: "senha", senha: `forte-unica-${n}-quintal`, senhaTrocadaEm: null, senhaAnterior: "",
      duasEtapas: "", deQuem: "", notas: "", semAviso: false, ...extra,
    },
    ...resto,
  };
};

describe("o site", () => {
  it("completa o https e aceita só endereço de internet", () => {
    expect(lerSite("netflix.com")).toEqual({ site: "https://netflix.com" });
    expect(lerSite("  https://www.gov.br/conta?x=1 ")).toEqual({ site: "https://www.gov.br/conta?x=1" });
    expect(lerSite("http://192.168.0.1")).toEqual({ site: "http://192.168.0.1" });
    expect(lerSite("   ")).toEqual({ site: null });
  });

  it("recusa o resto", () => {
    for (const ruim of [
      "javascript:alert(1)", "JavaScript://a.com/%0aalert(1)", "data:text/html,x", "ftp://a.com", "file:///c:/a", "net flix", "netflix",
      "https://", "https://voce:senha@a.com", "voce@exemplo.com", "https://a.com/\nb", `a.com/${"x".repeat(300)}`,
    ]) {
      expect(lerSite(ruim), ruim.slice(0, 40)).toHaveProperty("problema");
    }
  });

  it("mostra curto", () => {
    expect(siteCurto("https://www.netflix.com/browse?x=1")).toBe("netflix.com");
    expect(siteCurto("http://192.168.0.1")).toBe("192.168.0.1");
    expect(siteCurto("qualquer coisa")).toBe("qualquer coisa");
  });
});

describe("senha fraca", () => {
  it("curta, só números, comum, ou apoiada no nome ou na conta", () => {
    expect(motivoFraca("a1b2c3d4e5f", "Steam", "")).toBe("Tem menos de 12 caracteres.");
    expect(motivoFraca("8302749163058", "Steam", "")).toBe("Só tem números.");
    expect(motivoFraca("Senha123456789", "Steam", "")).toBe("É uma das senhas mais usadas.");
    expect(motivoFraca("aaaabbbbaaaabbbb", "Steam", "")).toBe("Repete poucos caracteres.");
    expect(motivoFraca("Netflix-2026!!", "Netflix", "")).toBe("Quase toda ela é o nome do serviço.");
    expect(motivoFraca("Amázônia@2026", "Amazônia", "")).toBe("Quase toda ela é o nome do serviço.");
    expect(motivoFraca("fulano-exemplo1", "Steam", "fulano@exemplo.com")).toBe("Quase toda ela é o nome da conta.");
  });

  it("uma senha longa não vira fraca por acaso", () => {
    expect(motivoFraca("varanda-Pinho-83-sereno-lagoa", "Pinho", "lagoa@exemplo.com")).toBeNull();
    expect(motivoFraca("k7#mPq2$vR9!", "Uol", "eu@exemplo.com")).toBeNull();
  });
});

describe("para revisar", () => {
  it("repetida diz com quem; com mais de duas, conta o resto", () => {
    const a = login("Steam", { senha: "a-mesma-senha-boa-9" });
    const b = login("Instagram", { senha: "a-mesma-senha-boa-9" });
    const duas = avisos([a, b]);
    expect(duas.get(a.id)).toEqual({ tipo: "repetida", texto: "Esta senha é igual à de Instagram. Troque uma das duas." });
    expect(duas.get(b.id)?.texto).toContain("Steam");
    const c = login("Uol", { senha: "a-mesma-senha-boa-9" });
    expect(avisos([a, b, c]).get(a.id)?.texto).toBe("Esta senha é igual à de Instagram e em mais 1. Use uma para cada.");
  });

  it("fraca vence repetida", () => {
    const a = login("Steam", { senha: "curta" });
    const b = login("Uol", { senha: "curta" });
    expect(avisos([a, b]).get(a.id)).toEqual({ tipo: "fraca", texto: "Senha fraca. Tem menos de 12 caracteres. Troque no site e grave a nova aqui." });
  });

  it("fica fora quem não entra com senha, a senha anterior, o que não abriu e o dispensado", () => {
    const forte = "a-mesma-senha-boa-9";
    const dispensado = login("Banco", { senha: "123456", semAviso: true });
    const igual = login("A", { senha: forte, semAviso: true });
    const outra = login("B", { senha: forte });
    const lista = [
      dispensado, igual, outra,
      login("Google", { entra: "google", senha: "", senhaAnterior: "curta" }),
      login("Trocada", { senhaAnterior: forte }),
      login("Trancado", null), login("Quebrado", null, { falhou: true }),
    ];
    expect([...avisos(lista).keys()]).toEqual([outra.id]);
  });

  it("no formulário: forte, fraca ou igual a outra", () => {
    const outros = [login("Steam", { senha: "a-mesma-senha-boa-9" })];
    expect(situacaoDaSenha("", "Uol", "", outros)).toBeNull();
    expect(situacaoDaSenha("curta", "Uol", "", outros)).toEqual({ ok: false, texto: "Fraca: tem menos de 12 caracteres." });
    expect(situacaoDaSenha("a-mesma-senha-boa-9", "Uol", "", outros)).toEqual({ ok: false, texto: "Igual à de Steam." });
    expect(situacaoDaSenha("k7#mPq2$vR9!xx", "Uol", "", outros)).toEqual({ ok: true, texto: "Forte, e não é usada em outro login" });
  });
});

describe("busca e filtros", () => {
  const amazonia = login("Amazônia", { conta: "voce@exemplo.com" }, { site: "https://www.amazonia.com.br" });
  const banco = login("banco", { conta: "000.000.000-00" }, { favorito: true });
  const uol = login("Uol", { senha: "curta" });
  const trancado = login("Zoom", null, { site: "https://zoom.us" });
  const todos = [uol, trancado, banco, amazonia];
  const nomes = (l: LoginNaTela[]) => l.map((x) => x.nome);

  it("ordem alfabética sem ligar para maiúscula nem acento", () => {
    expect(nomes(filtrar([login("Água", {}), login("azul", {}), login("Abc", {})], "", "todos", new Map()))).toEqual(["Abc", "Água", "azul"]);
    expect(nomes(filtrar(todos, "", "todos", new Map()))).toEqual(["Amazônia", "banco", "Uol", "Zoom"]);
  });

  it("acha por nome, site e, com o cofre aberto, pela conta", () => {
    expect(nomes(filtrar(todos, "AMAZONIA", "todos", new Map()))).toEqual(["Amazônia"]);
    expect(nomes(filtrar(todos, "zoom.us", "todos", new Map()))).toEqual(["Zoom"]);
    expect(nomes(filtrar(todos, "000.000", "todos", new Map()))).toEqual(["banco"]);
    expect(nomes(filtrar(todos, "curta", "todos", new Map()))).toEqual([]);
  });

  it("favoritos e para revisar", () => {
    expect(nomes(filtrar(todos, "", "favoritos", new Map()))).toEqual(["banco"]);
    expect(nomes(filtrar(todos, "", "revisar", avisos(todos)))).toEqual(["Uol"]);
  });
});

describe("gerador", () => {
  afterEach(() => vi.restoreAllMocks());

  it("a lista tem 2.048 palavras simples e diferentes", () => {
    expect(PALAVRAS).toHaveLength(2048);
    expect(new Set(PALAVRAS).size).toBe(2048);
    expect(PALAVRAS.filter((p) => !/^[a-z]{4,8}$/.test(p))).toEqual([]);
  });

  it("palavras: quatro, uma com maiúscula, e um número de dois dígitos no meio", () => {
    for (let i = 0; i < 200; i += 1) {
      const senha = gerarPalavras();
      expect(senha).toMatch(/^[A-Za-z][a-z]{3,7}-[A-Za-z][a-z]{3,7}-\d{2}-[A-Za-z][a-z]{3,7}-[A-Za-z][a-z]{3,7}$/);
      expect(senha.match(/[A-Z]/g)).toHaveLength(1);
      expect(motivoFraca(senha, "Netflix", "voce@exemplo.com")).toBeNull();
    }
  });

  it("letras e números: 20, com as quatro classes e sem os que se confundem", () => {
    for (let i = 0; i < 200; i += 1) {
      const senha = gerarCaracteres();
      expect(senha).toMatch(/^[A-HJ-NP-Za-km-z2-9\-_!@#$%*]{20}$/);
      for (const classe of [/[A-Z]/, /[a-z]/, /\d/, /[-_!@#$%*]/]) expect(senha).toMatch(classe);
    }
  });

  it("o sorteio descarta a sobra em vez de favorecer os primeiros", () => {
    const valores = [0xffffffff, 5];
    vi.spyOn(crypto, "getRandomValues").mockImplementation((a) => {
      (a as unknown as Uint32Array)[0] = valores.shift() ?? 0;
      return a;
    });
    expect(sortear(3)).toBe(2);
    expect(valores).toHaveLength(0);
  });
});

describe("do formulário para o login", () => {
  const campos = { nome: " Netflix ", site: "netflix.com", conta: " voce@exemplo.com ", entra: "senha" as const, senha: " com espaço ", duasEtapas: " SMS ", deQuem: "", notas: "  a\n" };
  const feito = (c: Partial<typeof campos> | { entra: "google" }, antes: ConteudoDoLogin | null) => {
    const r = montarConteudo({ ...campos, ...c }, antes, "2026-12-25");
    if ("problemas" in r) throw new Error("não era para ter problema");
    return r.conteudo;
  };

  it("arruma as pontas, menos na senha e nas notas", () => {
    expect(feito({}, null)).toEqual({
      nome: "Netflix", site: "https://netflix.com", conta: "voce@exemplo.com", entra: "senha", senha: " com espaço ", senhaTrocadaEm: "2026-12-25",
      senhaAnterior: "", duasEtapas: "SMS", deQuem: "", notas: "  a\n", semAviso: false,
    });
  });

  it("senha igual: data, anterior e aviso ficam; senha nova: a velha vira anterior", () => {
    const antes = { ...feito({}, null), senhaTrocadaEm: "2026-01-02", senhaAnterior: "x", semAviso: true };
    expect(feito({ notas: "outra" }, antes)).toMatchObject({ senhaTrocadaEm: "2026-01-02", senhaAnterior: "x", semAviso: true });
    expect(feito({ senha: "nova" }, antes)).toMatchObject({ senha: "nova", senhaTrocadaEm: "2026-12-25", senhaAnterior: " com espaço ", semAviso: false });
  });

  it("passar para o Google guarda a senha; voltar para senha não perde a guardada", () => {
    const antes = feito({}, null);
    const google = feito({ entra: "google" }, antes);
    expect(google).toMatchObject({ entra: "google", senha: "", senhaTrocadaEm: null, senhaAnterior: " com espaço " });
    expect(feito({ senha: "nova" }, google)).toMatchObject({ senha: "nova", senhaAnterior: " com espaço " });
  });

  it("diz o que falta em cada campo", () => {
    expect(montarConteudo({ ...campos, nome: " ", site: "ftp://a.com", senha: "" }, null, "2026-12-25")).toEqual({
      problemas: { nome: "Dê um nome ao login.", site: "Digite um endereço como netflix.com.", senha: "Digite ou gere uma senha." },
    });
    expect(montarConteudo({ ...campos, senha: "x".repeat(501) }, null, "2026-12-25")).toEqual({ problemas: { senha: "Cabem 500 caracteres, e aqui há 501." } });
    expect(montarConteudo({ ...campos, entra: "apple", senha: "" }, null, "2026-12-25")).toHaveProperty("conteudo");
  });

  it("texto longo demais é recusado inteiro, nunca cortado", () => {
    const x = (n: number) => "x".repeat(n);
    expect(montarConteudo({ ...campos, nome: x(81), conta: x(201), duasEtapas: x(201), deQuem: x(81), notas: x(4_210) }, null, "2026-12-25")).toEqual({
      problemas: {
        nome: "Cabem 80 caracteres, e aqui há 81.",
        conta: "Cabem 200 caracteres, e aqui há 201.",
        duasEtapas: "Cabem 200 caracteres, e aqui há 201.",
        deQuem: "Cabem 80 caracteres, e aqui há 81.",
        notas: "Cabem 4.000 caracteres, e aqui há 4.210.",
      },
    });
    expect(montarConteudo({ ...campos, nome: x(80), conta: x(200), duasEtapas: x(200), deQuem: x(80), notas: x(4_000) }, null, "2026-12-25")).toHaveProperty("conteudo");
  });
});
