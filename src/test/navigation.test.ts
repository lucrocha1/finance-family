// @vitest-environment node
import { readFileSync } from "node:fs";

import {
  NAV_SPACES,
  SETTINGS_ITEM,
  emBreveItems,
  findNavItem,
  searchNavItems,
  spaceEntryPath,
} from "@/components/layout/navigation";

// O mapa do Flow: docs/superpowers/specs/2026-12-16-flow-mapa-design.md.
// excecoes: telas em breve num espaço pronto, com a fase de cada uma.
const MAPA: Record<string, { fase: number | "pronto"; telas: [string, string][]; excecoes?: Record<string, number | "pronto"> }> = {
  Hoje: { fase: 1, telas: [["Hoje", "/hoje"]] },
  Inbox: { fase: 1, telas: [["Inbox", "/inbox"]] },
  Agenda: { fase: 6, telas: [["Agenda", "/agenda"]] },
  "Tarefas & Projetos": {
    fase: 1,
    excecoes: { Tarefas: "pronto", Hábitos: "pronto", Projetos: "pronto" },
    telas: [
      ["Tarefas", "/tarefas"],
      ["Hábitos", "/habitos"],
      ["Projetos", "/tarefas/projetos"],
    ],
  },
  Conhecimento: {
    fase: 5,
    excecoes: { "Second Brain": "pronto", Conceitos: "pronto", Livros: "pronto", Aprendizado: "pronto", Frases: "pronto" },
    telas: [
      ["Second Brain", "/conhecimento/grafo"],
      ["Conceitos", "/conhecimento/notas"],
      ["Livros", "/conhecimento/livros"],
      ["Aprendizado", "/conhecimento/aprendizado"],
      ["Frases", "/conhecimento/frases"],
    ],
  },
  "FEA USP": {
    fase: 5,
    excecoes: { Semestre: "pronto" },
    telas: [
      ["Semestre", "/fea"],
      ["Curso", "/fea/curso"],
      ["Créditos", "/fea/creditos"],
    ],
  },
  Métricas: { fase: "pronto", telas: [["Métricas", "/metricas"]] },
  Esportes: {
    fase: 3,
    telas: [
      ["Academia", "/esportes/academia"],
      ["Jiu-jitsu", "/esportes/jiu-jitsu"],
      ["Corpo", "/esportes/corpo"],
      ["Performance", "/esportes/performance"],
    ],
  },
  Finanças: {
    fase: "pronto",
    telas: [
      ["Visão geral", "/dashboard"],
      ["Transações", "/transactions"],
      ["Cartões", "/cards"],
      ["Investimentos", "/investments"],
      ["Dívidas & Empréstimos", "/debts"],
      ["Agenda de pagamentos", "/schedule"],
      ["Orçamento", "/goals"],
      ["Relatórios", "/reports"],
      ["Ferramentas", "/tools"],
    ],
  },
  Coleções: {
    fase: 7,
    telas: [
      ["Filmes & Séries", "/colecoes/filmes-series"],
      ["Wishlist", "/colecoes/wishlist"],
      ["Guarda-roupa", "/colecoes/guarda-roupa"],
      ["Receitas", "/colecoes/receitas"],
      ["Lazer", "/colecoes/lazer"],
    ],
  },
  Vida: {
    fase: 8,
    excecoes: { Logins: "pronto" },
    telas: [
      ["Saúde", "/vida/saude"],
      ["Casa", "/vida/casa"],
      ["Viagens", "/vida/viagens"],
      ["Pessoas", "/vida/pessoas"],
      ["Documentos", "/vida/documentos"],
      ["Logins", "/vida/logins"],
      ["Carros", "/vida/carros"],
      ["Imóveis", "/vida/imoveis"],
    ],
  },
  Metas: {
    fase: 9,
    excecoes: { "Metas do ano": "pronto" },
    telas: [
      ["Metas do ano", "/metas"],
      ["Revisões", "/metas/revisoes"],
    ],
  },
};

const space = (label: string) => {
  const found = NAV_SPACES.find((s) => s.label === label);
  if (!found) throw new Error(`espaço ${label} não existe`);
  return found;
};

it("espaços na ordem do desenho", () => {
  expect(NAV_SPACES.map((s) => s.label)).toEqual(Object.keys(MAPA));
});

it("telas de cada espaço", () => {
  for (const [label, { telas }] of Object.entries(MAPA)) {
    expect(space(label).items.map((i) => [i.label, i.path])).toEqual(telas);
  }
  expect([SETTINGS_ITEM.label, SETTINGS_ITEM.path, SETTINGS_ITEM.status]).toEqual(["Configurações", "/settings", "pronto"]);
});

it("Livros em Conhecimento, Filmes & Séries e Wishlist em Coleções, Carros e Imóveis em Vida, peso fora de Vida", () => {
  const onde = (tela: string) => NAV_SPACES.filter((s) => s.items.some((i) => i.label === tela)).map((s) => s.label);
  expect(onde("Livros")).toEqual(["Conhecimento"]);
  expect(onde("Filmes & Séries")).toEqual(["Coleções"]);
  expect(onde("Corpo")).toEqual(["Esportes"]);
  expect(onde("Carros")).toEqual(["Vida"]);
  expect(onde("Imóveis")).toEqual(["Vida"]);
  expect(onde("Wishlist")).toEqual(["Coleções"]);
  expect(onde("Watchlist")).toEqual([]);
  const vida = space("Vida").items.flatMap((i) => [i.label, ...(i.planned ?? [])]).join(" ");
  expect(vida).not.toMatch(/peso|academia|jiu/i);
});

it("Finanças pronta, o resto em breve com fase e o que vem", () => {
  for (const [label, { fase: faseDoEspaco, excecoes }] of Object.entries(MAPA)) {
    for (const item of space(label).items) {
      const fase = excecoes?.[item.label] ?? faseDoEspaco;
      if (fase === "pronto") {
        expect(item.status).toBe("pronto");
        continue;
      }
      expect(item.status).toBe("em-breve");
      expect(item.phase).toBe(fase);
      expect(item.planned?.length).toBeGreaterThanOrEqual(1);
      expect(item.planned?.length).toBeLessThanOrEqual(3);
      for (const line of item.planned ?? []) expect(line.trim()).not.toBe("");
    }
  }
});

it("Wishlist é de tudo, menos carros, imóveis e investimentos (que têm tela própria)", () => {
  const wishlist = space("Coleções").items.find((i) => i.label === "Wishlist");
  expect(wishlist?.planned?.join(" ")).toMatch(/menos carros, imóveis e investimentos/);
});

it("endereços únicos", () => {
  const paths = [...NAV_SPACES.flatMap((s) => s.items.map((i) => i.path)), SETTINGS_ITEM.path];
  expect(new Set(paths).size).toBe(paths.length);
});

it("findNavItem acha a tela pelo endereço, inclusive o detalhe", () => {
  const at = (path: string) => {
    const match = findNavItem(path);
    return match ? [match.item.label, match.space?.label ?? null] : null;
  };
  expect(at("/transactions")).toEqual(["Transações", "Finanças"]);
  expect(at("/cards/abc")).toEqual(["Cartões", "Finanças"]);
  expect(at("/debts/x")).toEqual(["Dívidas & Empréstimos", "Finanças"]);
  expect(at("/metas/revisoes")).toEqual(["Revisões", "Metas"]);
  expect(at("/metas")).toEqual(["Metas do ano", "Metas"]);
  expect(at("/settings")).toEqual(["Configurações", null]);
  expect(at("/investments")).toEqual(["Investimentos", "Finanças"]);
  expect(at("/vida/carros")).toEqual(["Carros", "Vida"]);
  expect(at("/vida/imoveis")).toEqual(["Imóveis", "Vida"]);
  // O React Router não diferencia maiúscula no endereço; o título também não pode.
  expect(at("/Transactions")).toEqual(["Transações", "Finanças"]);
  expect(at("/CARDS/abc")).toEqual(["Cartões", "Finanças"]);
  expect(at("/hojex")).toBeNull();
  expect(at("/nada")).toBeNull();
});

it("searchNavItems ignora acento e maiúscula", () => {
  const labels = (q: string) => searchNavItems(q).map((m) => m.item.label);
  expect(labels("transacoes")).toContain("Transações");
  expect(labels("SAÚDE")).toContain("Saúde");
  expect(labels("filmes")[0]).toBe("Filmes & Séries");
  expect(labels("esportes")).toEqual(expect.arrayContaining(["Academia", "Jiu-jitsu", "Corpo", "Performance"]));
  expect(labels("  ")).toEqual([]);
});

it("Livros e Frases prontos, com o título também na página de cada um", () => {
  const emBreve = emBreveItems().map((i) => i.path);
  for (const [label, path] of [["Livros", "/conhecimento/livros"], ["Frases", "/conhecimento/frases"]]) {
    expect(emBreve).not.toContain(path);
    expect(findNavItem(path)?.item.label).toBe(label);
    expect(findNavItem(`${path}/abc`)?.item.label).toBe(label);
    expect(searchNavItems(label)[0]?.item.path).toBe(path);
  }
  expect(searchNavItems("citacoes")[0]?.item.label).toBe("Frases");
  expect(searchNavItems("caderno de frases")[0]?.item.label).toBe("Frases");
});

// O Lucas continua o diário no caderno de papel (26/12/2026).
it("não há tela de diário", () => {
  expect(space("Conhecimento").items.map((i) => i.label)).not.toContain("Diário");
  expect(searchNavItems("diário")).toEqual([]);
});

it("faculdade separada do Aprendizado: espaço próprio, logo depois do Conhecimento", () => {
  expect(space("Conhecimento").items.map((i) => i.label)).not.toContain("FEA USP");
  const espacos = NAV_SPACES.map((s) => s.label);
  expect(espacos.indexOf("FEA USP")).toBe(espacos.indexOf("Conhecimento") + 1);
  for (const busca of ["faculdade", "usp", "fea"]) expect(searchNavItems(busca)[0]?.item.path, busca).toBe("/fea");
  for (const path of ["/fea/materias/x", "/fea/montar"]) expect(findNavItem(path)?.item.label, path).toBe("Semestre");
  expect(findNavItem("/conhecimento/faculdade")).toBeNull();
});

it("Áreas saiu do mapa e Hábitos foi para Tarefas & Projetos", () => {
  expect(findNavItem("/tarefas/areas")?.item.path).toBe("/tarefas");
  expect(searchNavItems("habitos")[0].space?.label).toBe("Tarefas & Projetos");
  expect(searchNavItems("hábitos & métricas")[0].item.label).toBe("Métricas");
});

it("a página de um projeto tem o título da tela-mãe, Projetos", () => {
  expect(findNavItem("/tarefas/projetos/abc")?.item.label).toBe("Projetos");
  expect(findNavItem("/tarefas")?.item.status).toBe("pronto");
});

it("o nome antigo de uma tela ainda acha ela", () => {
  expect(searchNavItems("dashboard")[0]?.item.label).toBe("Visão geral");
  expect(searchNavItems("Metas & Orçamento")[0]?.item.path).toBe("/goals");
});

it("quem ainda procura por Notas acha Conceitos", () => {
  for (const busca of ["notas", "Conceitos"]) expect(searchNavItems(busca)[0]?.item.path).toBe("/conhecimento/notas");
});

it("quem ainda procura por Grafo acha o Second Brain", () => {
  for (const busca of ["grafo", "second", "Rede"]) expect(searchNavItems(busca)[0]?.item.path).toBe("/conhecimento/grafo");
});

it("a busca não depende de caractere invisível no código", () => {
  // Acento solto (U+0300 a U+036F) no código-fonte é difícil de ler e de editar.
  expect(readFileSync("src/components/layout/navigation.ts", "utf8")).not.toMatch(/\p{M}/u);
});

it("emBreveItems e spaceEntryPath", () => {
  const emBreve = emBreveItems().map((i) => i.path);
  expect(emBreve).toContain("/esportes/academia");
  for (const [label, path] of MAPA["Finanças"].telas) {
    if (MAPA["Finanças"].excecoes?.[label]) expect(emBreve).toContain(path);
    else expect(emBreve).not.toContain(path);
  }
  expect(spaceEntryPath(space("Finanças"))).toBe("/dashboard");
  expect(spaceEntryPath(space("Esportes"))).toBe("/esportes/academia");
});

it("links das notificações acham uma tela", () => {
  const src = readFileSync("supabase/functions/generate-notifications/index.ts", "utf8");
  const links = [...src.matchAll(/link_to: [`"]([^`"]*)[`"]/g)].map((m) => m[1].replace(/\$\{[^}]*\}/g, "x"));
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(findNavItem(link), link).not.toBeNull();
});
