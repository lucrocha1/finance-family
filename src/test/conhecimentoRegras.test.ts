import { describe, expect, it } from "vitest";
import {
  erroNoTitulo,
  extrairLinks,
  filtrarPorTitulo,
  normalizarTitulo,
  semAcento,
} from "@/modules/conhecimento/lib/links";
import {
  filtrarRede,
  ligacoesDe,
  linksSemDestino,
  montarRede,
  vizinhanca,
} from "@/modules/conhecimento/lib/rede";
import {
  ligarPrimeiraMencao,
  proximoSemTitulo,
  textoSimples,
  titulosDoTexto,
  trechoEmVolta,
} from "@/modules/conhecimento/lib/textos";
import { capaDoYoutube, idDoYoutube } from "@/modules/conhecimento/lib/youtube";
import {
  caminhoDoArquivo,
  ehArquivo,
  erroNaImagem,
  srcDoArquivo,
} from "@/modules/conhecimento/lib/arquivos";
import { FONTES, caminhoDaPagina, statusLabel } from "@/modules/conhecimento/lib/nomes";
import type { Link, PaginaResumo } from "@/modules/conhecimento/lib/tipos";

describe("links", () => {
  it("extrairLinks segue a regra do gatilho", () => {
    expect(extrairLinks("[[Discurso]] [[discurso|x]] [[Rapport#a]] [[ ]]")).toEqual(["discurso", "rapport"]);
    expect(extrairLinks("[[A^b]] [[ B  ]]")).toEqual(["a", "b"]);
  });
  it("normalizarTitulo e semAcento", () => {
    expect(normalizarTitulo("  Olá  ")).toBe("olá");
    expect(semAcento("Comunicação")).toBe("comunicacao");
  });
  it("erroNoTitulo", () => {
    expect(erroNoTitulo("a#b")).toBe("O título não pode ter [ ] | # ^.");
    expect(erroNoTitulo("  ")).toBe("Dê um título.");
    expect(erroNoTitulo("a".repeat(201))).toBe("O título pode ter até 200 caracteres.");
    expect(erroNoTitulo("Bom título")).toBeNull();
  });
  it("filtrarPorTitulo", () => {
    expect(filtrarPorTitulo([{ title: "Comunicação" }, { title: "Rapport" }], "comunicacao")).toEqual([
      { title: "Comunicação" },
    ]);
    const r = filtrarPorTitulo([{ title: "Sem rap" }, { title: "Rapport" }], "rap");
    expect(r.map((x) => x.title)).toEqual(["Rapport", "Sem rap"]);
  });
});

const pg = (id: string, title: string, kind: PaginaResumo["kind"] = "nota", source_note_id: string | null = null): PaginaResumo => ({
  id, title, kind, source_note_id,
});

describe("rede", () => {
  const paginas = [pg("n1", "Discurso"), pg("c1", "Curso", "conteudo")];
  const links: Link[] = [
    { from_note_id: "c1", to_title: "discurso" },
    { from_note_id: "c1", to_title: "nao existe" },
    { from_note_id: "n1", to_title: "discurso" },
    { from_note_id: "c1", to_title: "discurso" },
  ];
  it("montarRede", () => {
    const r = montarRede(paginas, links);
    expect(r.arestas).toEqual([{ de: "c1", para: "n1" }]);
    expect(r.nos.map((n) => [n.id, n.ligacoes])).toEqual([["n1", 1], ["c1", 1]]);
  });
  it("montarRede liga a frase à origem, uma aresta só", () => {
    const ps = [pg("l", "Livro", "livro"), pg("f", "Frase", "frase", "l")];
    expect(montarRede(ps, []).arestas).toEqual([{ de: "f", para: "l" }]);
    expect(montarRede(ps, [{ from_note_id: "f", to_title: "livro" }]).arestas).toEqual([{ de: "f", para: "l" }]);
    expect(montarRede([ps[1]], []).arestas).toEqual([]);
  });
  it("filtrarRede", () => {
    const r = filtrarRede(montarRede(paginas, links), new Set(["nota"] as const));
    expect(r.nos.map((n) => n.id)).toEqual(["n1"]);
    expect(r.arestas).toEqual([]);
    expect(r.nos[0].ligacoes).toBe(0);
  });
  it("vizinhanca e ligacoesDe", () => {
    const ps = ["a", "b", "c", "d"].map((x) => pg(x, x.toUpperCase()));
    const ls: Link[] = [
      { from_note_id: "a", to_title: "b" },
      { from_note_id: "b", to_title: "c" },
      { from_note_id: "c", to_title: "d" },
    ];
    const rede = montarRede(ps, ls);
    const ids = (n: 1 | 2) => vizinhanca(rede, "b", n).nos.map((x) => x.id).sort();
    expect(ids(1)).toEqual(["a", "b", "c"]);
    expect(ids(2)).toEqual(["a", "b", "c", "d"]);
    expect(ligacoesDe(rede, "b")).toEqual({ ligaPara: ["c"], citadoEm: ["a"] });
  });
  it("linksSemDestino não conta a linha que é só uma citação", () => {
    expect(linksSemDestino("![[Sumiu]]\n\n[[Outra]]", [])).toEqual(["Outra"]);
    expect(linksSemDestino("veja ![[Sumiu]] aqui", [])).toEqual(["Sumiu"]);
    expect(linksSemDestino("> ![[Sumiu]]\r\n\n- texto\n  ![[Outra]]", [])).toEqual([]);
    expect(linksSemDestino("- ![[Sumiu]]", [])).toEqual(["Sumiu"]);
    expect(linksSemDestino("![[Sumiu]]\n\nver [[Sumiu]]", [])).toEqual(["Sumiu"]);
  });
  it("linksSemDestino", () => {
    expect(linksSemDestino("[[Discurso]] [[Nova Ideia]] [[nova ideia|x]]", paginas)).toEqual(["Nova Ideia"]);
  });
});

describe("textos", () => {
  it("proximoSemTitulo", () => {
    expect(proximoSemTitulo([])).toBe("Sem título");
    expect(proximoSemTitulo(["Sem título", "Sem título 2"])).toBe("Sem título 3");
  });
  it("ligarPrimeiraMencao", () => {
    expect(ligarPrimeiraMencao("O discurso e [[Discurso]]", "Discurso")).toBe("O [[Discurso|discurso]] e [[Discurso]]");
    expect(ligarPrimeiraMencao("Séries A, B, C (2025) são", "Séries A, B, C (2025)")).toBe("[[Séries A, B, C (2025)]] são");
    expect(ligarPrimeiraMencao("discursos", "Discurso")).toBeNull();
    expect(ligarPrimeiraMencao("veja `discurso`", "Discurso")).toBeNull();
    expect(ligarPrimeiraMencao("só [[Discurso]]", "Discurso")).toBeNull();
    expect(ligarPrimeiraMencao("comunicacao boa", "Comunicação")).toBe("[[Comunicação|comunicacao]] boa");
  });
  it("ligarPrimeiraMencao não mexe em endereços nem em links do Markdown", () => {
    // O título dentro do endereço de um link, de um endereço solto ou de um <endereço>: nada muda.
    expect(ligarPrimeiraMencao("Veja [o vídeo](https://www.youtube.com/watch?v=abc)", "YouTube")).toBeNull();
    expect(ligarPrimeiraMencao("Anotei em https://notion.so/Minha-pagina-123", "Notion")).toBeNull();
    expect(ligarPrimeiraMencao("Leia <https://medium.com/post>", "Medium")).toBeNull();
    expect(ligarPrimeiraMencao("Leia www.medium.com/post hoje", "Medium")).toBeNull();
    expect(ligarPrimeiraMencao("Escreva para <mailto:oi@medium.com>", "Medium")).toBeNull();
    expect(ligarPrimeiraMencao("![capa do YouTube](https://i.ytimg.com/vi/x/hq.jpg)", "YouTube")).toBeNull();
    // No texto de um link também não: seria um link dentro do outro.
    expect(ligarPrimeiraMencao("Veja [o YouTube](https://exemplo.com)", "YouTube")).toBeNull();
    // A menção de verdade ao lado de um endereço continua sendo ligada (e o endereço fica igual).
    expect(ligarPrimeiraMencao("O YouTube: https://www.youtube.com/watch?v=abc", "YouTube")).toBe(
      "O [[YouTube]]: https://www.youtube.com/watch?v=abc",
    );
    expect(ligarPrimeiraMencao("[o vídeo](https://youtube.com/x) e o youtube", "YouTube")).toBe(
      "[o vídeo](https://youtube.com/x) e o [[YouTube|youtube]]",
    );
  });
  it("trechoEmVolta", () => {
    expect(trechoEmVolta("…muito texto… ver [[Discurso]] agora", "discurso")).toContain("ver Discurso agora");
    expect(trechoEmVolta("nada", "discurso")).toBeNull();
  });
  it("a citação não mostra o ! e sai do trecho", () => {
    expect(textoSimples("a\n\n![[Frase]]")).toBe("a Frase");
    expect(textoSimples("![[Frase|outra]]")).toBe("outra");
    expect(trechoEmVolta("antes ![[F]] depois", "F")).toBe("antes depois");
    expect(trechoEmVolta("antes [[F]] depois", "F")).toBe("antes F depois");
    expect(trechoEmVolta("![[F]]", "F")).toBe("");
    expect(trechoEmVolta("> ![[F#a|b]]\n\ndepois", "F")).toBe("depois");
  });
  it("o trecho mostra o que há em volta da citação, sem marcas do Markdown pela metade", () => {
    const N = "Não é que tenhamos pouco tempo";
    const OUTRA = "Você tem poder sobre a sua mente, não sobre os acontecimentos";
    expect(trechoEmVolta(`Lembrei disto:\n\n![[${N}]]`, N)).toBe("Lembrei disto:");
    // A citação vizinha cortada pela janela: nem ![[ cru, nem ]] sobrando.
    expect(trechoEmVolta(`Lembrei:\n\n![[${N}]]\n\n${"x".repeat(60)} e ![[${OUTRA}]]`, N)).toBe(`Lembrei: ${"x".repeat(60)} e Você tem poder s…`);
    expect(trechoEmVolta(`![[${OUTRA}|a mente]]\n\n${"y".repeat(60)}\n\n![[${N}]]`, N)).toBe(`a mente ${"y".repeat(60)}`);
    expect(trechoEmVolta(`[um site](https://exemplo.com/${"z".repeat(90)}) texto\n\n![[${N}]]`, N)).toBe("um site texto");
    // Citada duas vezes: o nome dela não aparece em nenhuma das duas.
    expect(trechoEmVolta(`Uma vez:\n\n![[${N}]]\n\n${"w".repeat(60)}\n\n![[${N}]]`, N)).toBe(`Uma vez: ${"w".repeat(60)}`);
    // Só o nome não diz nada: quem lê já está na página dela.
    expect(trechoEmVolta(`- [[${N}]]`, N)).toBe("");
    expect(trechoEmVolta(`[[${N}|esta aqui]]`, N)).toBe("esta aqui");
    // O "!" escrito na frente de um link sozinho é gravado com a barra.
    expect(trechoEmVolta(`Veja\n\n\\![[${N}]]`, N)).toBe("Veja");
    expect(trechoEmVolta(`${"a ".repeat(60)}[[${N}]]${" b".repeat(60)}`, N)).toBe(`…${"a ".repeat(40)}${N}${" b".repeat(40)}…`);
  });
  it("o trecho não parte um emoji: conta por caractere, dos dois lados e no nome", () => {
    const muitos = "🙂".repeat(100);
    expect(trechoEmVolta(`${muitos} [[N]] ${muitos}`, "N")).toBe(`…${"🙂".repeat(79)} N ${"🙂".repeat(79)}…`);
    expect(trechoEmVolta(`[[N|🙂🙂]] ${muitos}`, "N")).toBe(`🙂🙂 ${"🙂".repeat(79)}…`);
    // 80 caracteres cabem inteiros: sem reticências.
    expect(trechoEmVolta(`${"🙂".repeat(79)} [[N]] ${"🙂".repeat(79)}`, "N")).toBe(`${"🙂".repeat(79)} N ${"🙂".repeat(79)}`);
  });
  it("o item de tarefa mostra só o texto dele, sem [ ] nem [x]", () => {
    expect(textoSimples("Lista:\n\n- [ ] comprar\n- [x] ler\n  1. [X] anotar\n* [ ]\n- [ ]")).toBe("Lista: comprar ler anotar");
    expect(trechoEmVolta("- [ ] reler [[F]] hoje\n- [x] pronto", "F")).toBe("reler F hoje pronto");
    expect(trechoEmVolta("- [ ] [[F]]", "F")).toBe("");
    // Fora do começo do item, os colchetes são texto.
    expect(textoSimples("marque [x] na lista\n- [x]y")).toBe("marque [x] na lista [x]y");
  });
  it("a barra que segura o texto não aparece na prévia, e o que ela segura não é marca", () => {
    expect(textoSimples("C\\. S. Lewis disse")).toBe("C. S. Lewis disse");
    expect(textoSimples("1\\. um\n\n\\- dois\n\n\\# três")).toBe("1. um - dois # três");
    expect(textoSimples("5 \\* 3 \\_ a \\[1\\] \\[\\[A\\]\\]")).toBe("5 * 3 _ a [1] [[A]]");
    expect(textoSimples("\\[a](b) \\![[N]] c\\\\d")).toBe("[a](b) !N c\\d");
    // no código a barra é do texto, e fora dele só a que vem antes de pontuação sai
    expect(textoSimples("em `C:\\.config` ou C:\\pasta")).toBe("em C:\\.config ou C:\\pasta");
    expect(textoSimples("``a`\\.b`` e \\`\\.c\\`")).toBe("a\\.b e `.c`");
    expect(textoSimples("`a``b\\.c`")).toBe("ab\\.c");
    expect(trechoEmVolta("C\\. S. Lewis em [[F]] \\[1\\]", "F")).toBe("C. S. Lewis em F [1]");
  });

  it("textoSimples", () => {
    expect(textoSimples("## Título\n- **um** [[A|b]]")).toBe("Título um b");
    expect(textoSimples("[[A]] x")).toBe("A x");
    expect(textoSimples("abcdef", 3)).toBe("abc");
  });
  it("titulosDoTexto", () => {
    expect(titulosDoTexto("# A\n```\n# não\n```\n## B")).toEqual([
      { nivel: 1, texto: "A", indice: 0 },
      { nivel: 2, texto: "B", indice: 1 },
    ]);
  });
});

describe("youtube e arquivos", () => {
  it("idDoYoutube", () => {
    for (const u of [
      "https://www.youtube.com/watch?v=abc123XYZ_-&t=1",
      "https://youtu.be/abc123XYZ_-",
      "https://youtube.com/shorts/abc123XYZ_-",
      "https://www.youtube.com/embed/abc123XYZ_-",
    ])
      expect(idDoYoutube(u)).toBe("abc123XYZ_-");
    expect(idDoYoutube("https://vimeo.com/1")).toBeNull();
    expect(idDoYoutube("lixo")).toBeNull();
    expect(capaDoYoutube("https://youtu.be/abc123XYZ_-")).toBe("https://i.ytimg.com/vi/abc123XYZ_-/hqdefault.jpg");
    expect(capaDoYoutube("https://vimeo.com/1")).toBeNull();
  });
  it("arquivos", () => {
    expect(srcDoArquivo("a/b.png")).toBe("flow-arquivo:a/b.png");
    expect(ehArquivo("flow-arquivo:a/b.png")).toBe(true);
    expect(ehArquivo("https://x")).toBe(false);
    expect(caminhoDoArquivo("flow-arquivo:a/b.png")).toBe("a/b.png");
    expect(erroNaImagem({ type: "application/pdf", size: 1 })).toBe("Só imagens PNG, JPG, WebP ou GIF.");
    // Uma foto copiada chega em PNG, bem maior do que fica depois de encolher: o limite de 5 MB vale depois.
    expect(erroNaImagem({ type: "image/png", size: 12_000_000 })).toBeNull();
    expect(erroNaImagem({ type: "image/png", size: 32_000_000 })).toBe("A imagem passa de 30 MB.");
    expect(erroNaImagem({ type: "image/png", size: 1000 })).toBeNull();
  });
});

describe("nomes", () => {
  it("rótulos e caminhos", () => {
    expect(FONTES[0]).toBe("curso");
    expect(statusLabel("conteudo", "quero")).toBe("Quero estudar");
    expect(caminhoDaPagina({ id: "x", kind: "nota" })).toBe("/conhecimento/notas/x");
    expect(caminhoDaPagina({ id: "x", kind: "conteudo" })).toBe("/conhecimento/aprendizado/x");
  });
});
