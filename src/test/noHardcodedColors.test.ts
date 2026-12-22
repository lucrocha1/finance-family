// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fsWalk";

// Todo o app: páginas, componentes e módulos. Ficam de fora o logo (que tem o próprio teste)
// e as pastas lib dos módulos, onde mora o hex de cor (como em src/lib).
const FILES = [
  ...walk("src/pages"),
  ...walk("src/components"),
  ...walk("src/modules").filter((f) => !f.split(/[\\/]/).includes("lib")),
].filter((f) => !f.includes(join("src", "components", "brand")));
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/;
// Seletores do chart.tsx que limpam as cores padrão do Recharts ([stroke='#ccc']) não pintam nada.
const RECHARTS_RESET = /\[(?:stroke|fill)='#[0-9a-fA-F]+'\]/g;
const PALETTE = /\b(?:bg|text|border|fill|stroke|ring|from|via|to)-(?:emerald|green|red|cyan|teal|yellow|amber|blue|purple|violet|orange|pink|rose|sky|indigo|lime|fuchsia)-\d/;
// Cartões mantêm a cor própria (decisão do Lucas, 15/12); categoria, grupo, meta e conta não.
const ENTITY_COLOR = /\b(?:category|categories|rawCategory|cat|group|goal|budget|account|acc|c|g)\??\.color\b|asSingle\([^)]*\)\??\.color\b/;
// `accent` é cinza de superfície (fundo de hover); como cor de texto some no fundo escuro.
const SURFACE_AS_TEXT = /\btext-accent(?:-hover)?(?![-\w])/;
// `bg-[hsl(var(--x))/0.15]` vira CSS inválido (fica sem fundo): use `bg-x/15`.
const BROKEN_ARBITRARY_ALPHA = /\[hsl\(var\(--[\w-]+\)\)\/[\d.]+\]/;
// Só nas telas: confirmar exclusão usa o vermelho forte com texto branco, como o botão destructive.
const WEAK_DELETE = /bg-destructive\s+text-destructive-foreground/;
// Só nas telas: aba ativa é branco 10% em pílula (referência .seg), não branco sólido.
const SOLID_TAB = /"bg-primary text-primary-foreground"\s*:\s*"text-muted-foreground"/;
// Cor escrita à mão em hsl()/rgb(): só vale preto, branco e cinza (canais iguais); cor vem dos tokens.
// `primary` é o branco da interface e `accent` é cinza de superfície: nenhum dos dois é cor de dado.
const NON_DATA_VAR = /hsl\(var\(--(?:primary|accent)(?:-[\w-]+)?\)/;
// `section-label` tem o contraste de `faint` (só rótulo decorativo); texto de conteúdo usa muted-foreground.
const LABEL_TONE_AS_TEXT = /var\(--section-label\)/;
// O anel de foco é o cinza `ring` (como no Input e no Button): ciano é de dado e de link.
const DATA_FOCUS_RING = /\bfocus(?:-visible)?:ring-data\b/;
const HSL_LITERAL = /hsl\(\s*\d/;
const RGB_LITERALS = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g;
const tintedRgb = (src: string) =>
  [...src.matchAll(RGB_LITERALS)].map((m) => m[0]).filter((m) => {
    const [, r, g, b] = m.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)!;
    return !(r === g && g === b);
  });

describe.each(FILES)("%s", (f) => {
  const src = readFileSync(f, "utf8");
  it("não tem hex fixo", () => expect(src.replace(RECHARTS_RESET, "")).not.toMatch(HEX));
  it("não usa alfa em valor arbitrário de token (CSS inválido)", () => expect(src).not.toMatch(BROKEN_ARBITRARY_ALPHA));
  if (f.startsWith(join("src", "pages"))) {
    it("confirmação de exclusão usa o vermelho forte", () => expect(src).not.toMatch(WEAK_DELETE));
    it("aba ativa não é branco sólido", () => expect(src).not.toMatch(SOLID_TAB));
  }
  it("não tem classe de cor da paleta", () => expect(src).not.toMatch(PALETTE));
  it("não pinta nada com a cor própria de categoria, grupo, meta, conta ou cartão", () => expect(src).not.toMatch(ENTITY_COLOR));
  it("não usa a cor de superfície como cor de texto", () => expect(src).not.toMatch(SURFACE_AS_TEXT));
  it("não pinta gráfico, barra ou marcador com primary ou accent", () => expect(src).not.toMatch(NON_DATA_VAR));
  it("não usa o tom de rótulo em texto de conteúdo", () => expect(src).not.toMatch(LABEL_TONE_AS_TEXT));
  it("o anel de foco não é ciano", () => expect(src).not.toMatch(DATA_FOCUS_RING));
  it("não escreve cor à mão em hsl() ou rgb()", () => {
    expect(src).not.toMatch(HSL_LITERAL);
    expect(tintedRgb(src)).toEqual([]);
  });
});
