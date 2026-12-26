import { describe, expect, it } from "vitest";
import { diaDeSaoPaulo } from "@/modules/conhecimento/lib/dia";
import {
  filtrarFrases,
  fraseDoDia,
  frasesDaOrigem,
  lerCitacao,
  limparFrase,
  linhaDaOrigem,
  lugarDaFrase,
  nomeDaFrase,
  novaFrase,
} from "@/modules/conhecimento/lib/frases";
import {
  contadorDosLivros,
  erroNasDatas,
  filtrarLivros,
  livroRepetido,
  nomeDoLivro,
  ordenarEstante,
  tituloValido,
} from "@/modules/conhecimento/lib/livros";
import { ESTANTE, TELA_DO_TIPO, TIPO_LABEL, caminhoDaPagina, statusLabel, tipoDoEndereco } from "@/modules/conhecimento/lib/nomes";
import { contarCitacoes } from "@/modules/conhecimento/lib/rede";
import type { Pagina } from "@/modules/conhecimento/lib/tipos";

const pagina = (id: string, extra: Partial<Pagina> = {}): Pagina => ({
  id, kind: "nota", title: id, subject_id: null, tags: [], cover: null, source: null, status: null, url: null,
  author: null, quote: null, place: null, source_note_id: null, started_on: null, finished_on: null, pages: null, rating: null,
  college_course_id: null, class_day: null, completed_at: null, created_at: "2026-12-01T12:00:00Z", updated_at: "2026-12-01T12:00:00Z", ...extra,
});
const frase = (id: string, extra: Partial<Pagina> = {}) => pagina(id, { kind: "frase", quote: id, ...extra });
const livro = (id: string, extra: Partial<Pagina> = {}) => pagina(id, { kind: "livro", status: "quero", ...extra });
const ids = (l: Pagina[]) => l.map((p) => p.id);

describe("dia de São Paulo", () => {
  it("vira o dia às 03:00 UTC", () => {
    expect(diaDeSaoPaulo("2026-12-23T01:30:00Z")).toBe("2026-12-22");
    expect(diaDeSaoPaulo("2026-12-22T03:00:00Z")).toBe("2026-12-22");
    expect(diaDeSaoPaulo(new Date("2026-12-22T02:59:59Z"))).toBe("2026-12-21");
  });
});

describe("nomes de livros e frases", () => {
  it("rótulos, estante e caminhos", () => {
    expect([TIPO_LABEL.livro, TIPO_LABEL.frase]).toEqual(["Livro", "Frase"]);
    expect((["quero", "em_andamento", "concluido"] as const).map((s) => statusLabel("livro", s))).toEqual(["Quero ler", "Lendo", "Lido"]);
    expect(ESTANTE).toEqual([
      { status: "em_andamento", label: "Lendo" },
      { status: "quero", label: "Quero ler" },
      { status: "concluido", label: "Lidos" },
    ]);
    expect(TELA_DO_TIPO.livro).toEqual({ label: "Livros", path: "/conhecimento/livros" });
    expect(TELA_DO_TIPO.frase).toEqual({ label: "Frases", path: "/conhecimento/frases" });
    expect(caminhoDaPagina({ id: "x", kind: "frase" })).toBe("/conhecimento/frases/x");
  });
  it("tipoDoEndereco", () => {
    expect(tipoDoEndereco("/conhecimento/livros/x")).toBe("livro");
    expect(tipoDoEndereco("/conhecimento/frases")).toBe("frase");
    expect(tipoDoEndereco("/conhecimento/aprendizado/x")).toBe("conteudo");
    expect(tipoDoEndereco("/conhecimento/notas/x")).toBe("nota");
    expect(tipoDoEndereco("/outra")).toBe("nota");
  });
});

describe("frases", () => {
  it("limparFrase tira só o par de aspas que envolve tudo", () => {
    expect(limparFrase("  “Conhece-te a ti mesmo.”\n")).toBe("Conhece-te a ti mesmo.");
    expect(limparFrase('"Eu" sou "nós"')).toBe('"Eu" sou "nós"');
    expect(limparFrase("um\r\ndois")).toBe("um\ndois");
    expect(limparFrase('""a""')).toBe('""a""');
    expect(limparFrase('"')).toBe('"');
  });
  it("nomeDaFrase", () => {
    expect(nomeDaFrase("Não é que temos pouco tempo, mas que perdemos muito.", [])).toBe(
      "Não é que temos pouco tempo, mas que perdemos muito",
    );
    expect(nomeDaFrase("Você não sobe ao nível das suas metas. Você cai ao nível dos seus sistemas.", [])).toBe(
      "Você não sobe ao nível das suas metas. Você cai ao nível dos",
    );
    expect(nomeDaFrase("linha um\nlinha dois!", [])).toBe("linha um linha dois");
    expect(nomeDaFrase("a".repeat(80), [])).toBe("a".repeat(60));
    expect(nomeDaFrase("[ ]", [])).toBe("Frase");
    expect(nomeDaFrase("“Sim”, disse.", [])).toBe("Sim”, disse");
    expect(nomeDaFrase("Conhece-te a ti mesmo.", ["conhece-te a ti mesmo", "Conhece-te a ti mesmo (2)"])).toBe(
      "Conhece-te a ti mesmo (3)",
    );
  });
  it("lugarDaFrase", () => {
    expect(lugarDaFrase("42", "livro")).toBe("p. 42");
    expect(lugarDaFrase("42-45", "livro")).toBe("p. 42-45");
    expect(lugarDaFrase("cap. 3", "livro")).toBe("cap. 3");
    expect(lugarDaFrase("12:40", "conteudo")).toBe("aos 12:40");
    expect(lugarDaFrase("1:12:40", "conteudo")).toBe("aos 1:12:40");
    expect(lugarDaFrase("12:40", "nota")).toBe("aos 12:40");
    expect(lugarDaFrase("42", "conteudo")).toBe("42");
    expect(lugarDaFrase("42", null)).toBe("42");
  });
  it("linhaDaOrigem", () => {
    const seneca = livro("l", { title: "Sobre a brevidade da vida", author: "Sêneca" });
    const video = pagina("v", { kind: "conteudo", title: "25 mandamentos do dinheiro", source: "video" });
    expect(linhaDaOrigem(frase("f", { place: "14" }), seneca)).toBe("Sêneca · Sobre a brevidade da vida, p. 14");
    expect(linhaDaOrigem(frase("f", { place: "12:40" }), video)).toBe("25 mandamentos do dinheiro (vídeo), aos 12:40");
    expect(linhaDaOrigem(frase("f", { author: "Epicteto" }), null)).toBe("Epicteto");
    expect(linhaDaOrigem(frase("f", { author: "Lucílio" }), seneca)).toBe("Lucílio · Sobre a brevidade da vida");
    expect(linhaDaOrigem(frase("f", { place: "10" }), livro("m", { title: "Mindset" }))).toBe("Mindset, p. 10");
    expect(linhaDaOrigem(frase("f"), pagina("c", { kind: "conteudo", title: "Algo", source: "outro" }))).toBe("Algo");
    expect(linhaDaOrigem(frase("f", { author: "Epicteto", place: "cap. 3" }), null)).toBe("Epicteto, cap. 3");
    expect(linhaDaOrigem(frase("f"), null)).toBeNull();
    // O autor da origem vale em qualquer tipo; "quem disse" continua vencendo.
    const comAutor = pagina("r", { kind: "conteudo", title: "Como ficar rico", source: "video", author: "Naval" });
    expect(linhaDaOrigem(frase("f", { place: "12:40" }), comAutor)).toBe("Naval · Como ficar rico (vídeo), aos 12:40");
    expect(linhaDaOrigem(frase("f", { author: "Kapil" }), comAutor)).toBe("Kapil · Como ficar rico (vídeo)");
    expect(linhaDaOrigem(frase("f"), pagina("n", { title: "Antifrágil", author: "Taleb" }))).toBe("Taleb · Antifrágil");
  });
  it("lerCitacao", () => {
    const paginas = [
      frase("f", { title: "Conhece-te", quote: "Conhece-te a ti mesmo.", source_note_id: "l" }),
      livro("l", { title: "Apologia", author: "Platão" }),
    ];
    expect(lerCitacao("  CONHECE-TE ", paginas)).toEqual({
      tipo: "frase", id: "f", quote: "Conhece-te a ti mesmo.", origem: "Platão · Apologia",
    });
    expect(lerCitacao("apologia", paginas)).toEqual({ tipo: "pagina", id: "l", title: "Apologia" });
    expect(lerCitacao("Sumiu", paginas)).toEqual({ tipo: "nada" });
  });
  it("fraseDoDia", () => {
    const tres = ["c", "a", "b"].map((id) => frase(id));
    const doDia = (hoje: string, passo?: number, lista = tres) => fraseDoDia(lista, hoje, passo)?.id;
    expect(doDia("2026-12-22")).toBe("b");
    expect(doDia("2026-12-23")).toBe("c");
    expect(doDia("2026-12-22", 1)).toBe("c");
    expect(doDia("2026-12-22", 2)).toBe("a");
    // Criada hoje (no dia de São Paulo) não mexe na de hoje.
    expect(doDia("2026-12-22", 0, [...tres, frase("0", { created_at: "2026-12-23T01:00:00Z" })])).toBe("b");
    const deHoje = ["a", "b", "c"].map((id) => frase(id, { created_at: "2026-12-22T12:00:00Z" }));
    expect(doDia("2026-12-22", 0, deHoje)).toBe("b");
    expect(fraseDoDia([], "2026-12-22")).toBeNull();
  });
  it("frasesDaOrigem: pela página, as sem número no fim pela criação", () => {
    const de = (id: string, place: string | null, dia: string) =>
      frase(id, { source_note_id: "l", place, created_at: `2026-12-${dia}T12:00:00Z` });
    const paginas = [de("a", "42", "01"), de("b", "9", "02"), de("c", "cap. 3", "04"), de("d", null, "03"), frase("outra")];
    expect(ids(frasesDaOrigem(paginas, "l"))).toEqual(["b", "a", "d", "c"]);
    expect(ids(frasesDaOrigem([de("x", "12:40", "01"), de("y", "2:05", "02")], "l"))).toEqual(["y", "x"]);
  });
  it("filtrarFrases", () => {
    const paginas = [
      livro("l", { title: "Meditações", author: "Marco Aurélio" }),
      pagina("v", { kind: "conteudo", title: "Vídeo do dinheiro", source: "video" }),
      pagina("n", { title: "Era conteúdo" }),
      frase("fl", { source_note_id: "l", created_at: "2026-12-01T12:00:00Z" }),
      frase("fv", { source_note_id: "v", created_at: "2026-12-02T12:00:00Z" }),
      frase("fn", { source_note_id: "n", created_at: "2026-12-03T12:00:00Z" }),
      frase("fs", { author: "Epicteto", quote: "Só a razão", title: "Nome dado", created_at: "2026-12-04T12:00:00Z" }),
      frase("fa", { source_note_id: "apagada", created_at: "2026-12-05T12:00:00Z" }),
    ];
    expect(ids(filtrarFrases(paginas, "todas", ""))).toEqual(["fa", "fs", "fn", "fv", "fl"]);
    expect(ids(filtrarFrases(paginas, "livros", ""))).toEqual(["fl"]);
    expect(ids(filtrarFrases(paginas, "conteudos", ""))).toEqual(["fn", "fv"]);
    expect(ids(filtrarFrases(paginas, "soltas", ""))).toEqual(["fa", "fs"]);
    for (const q of ["so a razao", "nome dado", "epicteto"]) expect(ids(filtrarFrases(paginas, "todas", q))).toEqual(["fs"]);
    expect(ids(filtrarFrases(paginas, "todas", "meditacoes"))).toEqual(["fl"]);
    expect(ids(filtrarFrases(paginas, "todas", "aurelio"))).toEqual(["fl"]);
    expect(filtrarFrases(paginas, "livros", "epicteto")).toEqual([]);
  });
  it("filtrarFrases acha o que a quebra de linha separa, e não se perde com espaço a mais", () => {
    const paginas = [frase("a", { quote: "Você tem poder sobre a mente\nnão sabe\n\nsobre o resto." }), frase("b")];
    for (const q of ["mente não", "mente  nao ", "sabe sobre"]) expect(ids(filtrarFrases(paginas, "todas", q))).toEqual(["a"]);
  });
  it("novaFrase", () => {
    const origem = livro("l", { subject_id: "s1" });
    const n = novaFrase({ quote: " “Sim.” ", source_note_id: "l", place: " ", author: "" }, origem);
    expect(n).toMatchObject({ kind: "frase", quote: "Sim.", source_note_id: "l", place: null, author: null, subject_id: "s1" });
    expect(typeof n.title === "function" && n.title(["sim"])).toBe("Sim (2)");
    const solta = novaFrase({ quote: "Oi", source_note_id: null, place: " 3 ", author: " Eu " }, null);
    expect(solta).toMatchObject({ place: "3", author: "Eu", subject_id: null });
  });
});

describe("livros", () => {
  it("contadorDosLivros", () => {
    const lido = (id: string, finished_on: string | null, pages: number | null = 100) =>
      livro(id, { status: "concluido", finished_on, pages });
    const paginas = [
      lido("a", "2026-03-01"),
      lido("b", "2026-12-22", null),
      lido("c", null),
      lido("d", "2025-12-31"),
      livro("e", { status: "em_andamento", finished_on: "2026-05-01", pages: 500 }),
      livro("f"),
      frase("g"),
      pagina("h"),
    ];
    expect(contadorDosLivros(paginas, 2026)).toEqual({ lidosNoAno: 2, lendo: 1, queroLer: 1, paginasNoAno: 100, frases: 1 });
  });
  it("filtrarLivros", () => {
    const l = [livro("a", { title: "Hábitos", author: "James", subject_id: "s1" }), livro("b", { title: "Mindset", author: "Carol Dwéck" })];
    expect(ids(filtrarLivros(l, "habitos", null))).toEqual(["a"]);
    expect(ids(filtrarLivros(l, "dweck", null))).toEqual(["b"]);
    expect(ids(filtrarLivros(l, "", "s1"))).toEqual(["a"]);
    expect(ids(filtrarLivros(l, "", null))).toEqual(["a", "b"]);
  });
  it("ordenarEstante", () => {
    const l = [
      livro("l1", { status: "em_andamento", started_on: "2026-01-01" }),
      livro("l2", { status: "em_andamento" }),
      livro("l3", { status: "em_andamento", started_on: "2026-12-01" }),
      livro("q1", { created_at: "2026-01-01T12:00:00Z" }),
      livro("q2", { created_at: "2026-06-01T12:00:00Z" }),
      livro("c1", { status: "concluido" }),
      livro("c2", { status: "concluido", finished_on: "2026-02-01", started_on: "2026-11-01" }),
      livro("c3", { status: "concluido", finished_on: "2026-08-01" }),
    ];
    expect(ids(ordenarEstante(l, "em_andamento"))).toEqual(["l3", "l1", "l2"]);
    expect(ids(ordenarEstante(l, "quero"))).toEqual(["q2", "q1"]);
    expect(ids(ordenarEstante(l, "concluido"))).toEqual(["c3", "c2", "c1"]);
  });
  it("livroRepetido", () => {
    const l = [livro("a", { title: "HABITOS ATÔMICOS", author: "james clear" }), livro("b", { title: "Solto" })];
    expect(livroRepetido(l, { title: "Hábitos atômicos", author: "James Clear" })?.id).toBe("a");
    expect(livroRepetido(l, { title: "Hábitos atômicos", author: "Outro" })).toBeNull();
    expect(livroRepetido(l, { title: "Hábitos atômicos", author: null })).toBeNull();
    expect(livroRepetido(l, { title: "Solto", author: null })?.id).toBe("b");
    expect(livroRepetido(l, { title: "Solto", author: "Alguém" })).toBeNull();
  });
  it("livroRepetido acha o livro que entrou com o sufixo", () => {
    const l = [
      livro("a", { title: "Mindset (Carol S. Dweck) (2)", author: "Carol S. Dweck" }),
      livro("b", { title: "Duna (2)" }),
      livro("c", { title: "Emma (notas)", author: "Jane" }),
    ];
    expect(livroRepetido(l, { title: "Mindset", author: "Carol S. Dweck" })?.id).toBe("a");
    expect(livroRepetido(l, { title: "Duna", author: null })?.id).toBe("b");
    expect(livroRepetido(l, { title: "Emma", author: "Jane" })).toBeNull();
  });
  it("livroRepetido não confunde o ano da edição com o número do sufixo", () => {
    const l = (sufixo: string) => [
      livro("a", { title: `Fundação${sufixo}` }),
      livro("b", { title: `Fundação (Isaac Asimov)${sufixo}`, author: "Isaac Asimov" }),
    ];
    for (const author of [null, "Isaac Asimov"]) {
      expect(livroRepetido(l(" (1951)"), { title: "Fundação", author })).toBeNull();
      for (const n of [" (2)", " (12)"]) expect(livroRepetido(l(n), { title: "Fundação", author })?.id).toBe(author ? "b" : "a");
    }
  });
  it("tituloValido e nomeDoLivro", () => {
    expect(tituloValido("C# [2ª ed.]\n")).toBe("C 2ª ed.");
    expect(tituloValido(" | ")).toBe("Sem título");
    const autor = "Carol S. Dweck";
    expect(nomeDoLivro("Mindset", autor, [])).toBe("Mindset");
    expect(nomeDoLivro("Mindset", autor, ["mindset"])).toBe("Mindset (Carol S. Dweck)");
    expect(nomeDoLivro("Mindset", autor, ["Mindset", "Mindset (Carol S. Dweck)"])).toBe("Mindset (Carol S. Dweck) (2)");
    expect(nomeDoLivro("Mindset", null, ["Mindset"])).toBe("Mindset (2)");
    const longo = "a".repeat(200);
    const nome = nomeDoLivro(longo, autor, [longo]);
    expect(nome).toHaveLength(200);
    expect(nome.endsWith(" (Carol S. Dweck)")).toBe(true);
    expect(nomeDoLivro(longo, "b".repeat(200), [longo]).length).toBeLessThanOrEqual(200);
  });
  it("erroNasDatas", () => {
    const hoje = "2026-12-22";
    const futura = "A data não pode ser depois de hoje.";
    expect(erroNasDatas({ status: "em_andamento", started_on: "2026-12-23", finished_on: null }, hoje)).toEqual({ campo: "started_on", erro: futura });
    expect(erroNasDatas({ status: "concluido", started_on: null, finished_on: "2026-12-23" }, hoje)).toEqual({ campo: "finished_on", erro: futura });
    expect(erroNasDatas({ status: "concluido", started_on: "2026-12-10", finished_on: "2026-12-09" }, hoje)).toEqual({
      campo: "finished_on", erro: "Terminou não pode ser antes de Começou.",
    });
    expect(erroNasDatas({ status: "em_andamento", started_on: "2026-12-10", finished_on: "2026-12-09" }, hoje)).toBeNull();
    expect(erroNasDatas({ status: "concluido", started_on: hoje, finished_on: hoje }, hoje)).toBeNull();
  });
});

describe("contarCitacoes", () => {
  it("conta páginas, não links, pelo título sem diferença de maiúscula", () => {
    const m = contarCitacoes([
      { from_note_id: "a", to_title: "Frase" },
      { from_note_id: "a", to_title: "frase" },
      { from_note_id: "b", to_title: "FRASE" },
    ]);
    expect([...m]).toEqual([["frase", 2]]);
  });
});
