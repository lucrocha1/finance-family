// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fsWalk";

// Todo o app: páginas e componentes. Ficam de fora a tela de família (sai na parte 2)
// e o logo (que tem o próprio teste).
const FILES = [...walk("src/pages"), ...walk("src/components")].filter(
  (f) => !f.endsWith("SetupFamily.tsx") && !f.includes(join("src", "components", "brand")),
);
const HEX = /#[0-9a-fA-F]{6}\b/;
const PALETTE = /\b(?:bg|text|border|fill|stroke|ring|from|via|to)-(?:emerald|green|red|cyan|teal|yellow|amber|blue|purple|violet|orange|pink|rose|sky|indigo|lime|fuchsia)-\d/;
const ENTITY_COLOR = /\b(?:category|rawCategory|cat|group|goal|account|card|c|g)\??\.color\b/;
// `accent` é cinza de superfície (fundo de hover); como cor de texto some no fundo escuro.
const SURFACE_AS_TEXT = /\btext-accent(?![-\w])/;
// Cor escrita à mão em hsl()/rgb(): só vale preto, branco e cinza (canais iguais); cor vem dos tokens.
// `primary` é o branco da interface e `accent` é cinza de superfície: nenhum dos dois é cor de dado.
const NON_DATA_VAR = /hsl\(var\(--(?:primary|accent)(?:-[\w-]+)?\)/;
// `section-label` tem o contraste de `faint` (só rótulo decorativo); texto de conteúdo usa muted-foreground.
const LABEL_TONE_AS_TEXT = /var\(--section-label\)/;
const HSL_LITERAL = /hsl\(\s*\d/;
const RGB_LITERALS = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g;
const tintedRgb = (src: string) =>
  [...src.matchAll(RGB_LITERALS)].map((m) => m[0]).filter((m) => {
    const [, r, g, b] = m.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/)!;
    return !(r === g && g === b);
  });

describe.each(FILES)("%s", (f) => {
  const src = readFileSync(f, "utf8");
  it("não tem hex fixo", () => expect(src).not.toMatch(HEX));
  it("não tem classe de cor da paleta", () => expect(src).not.toMatch(PALETTE));
  it("não pinta nada com a cor própria de categoria, grupo, meta, conta ou cartão", () => expect(src).not.toMatch(ENTITY_COLOR));
  it("não usa a cor de superfície como cor de texto", () => expect(src).not.toMatch(SURFACE_AS_TEXT));
  it("não pinta gráfico, barra ou marcador com primary ou accent", () => expect(src).not.toMatch(NON_DATA_VAR));
  it("não usa o tom de rótulo em texto de conteúdo", () => expect(src).not.toMatch(LABEL_TONE_AS_TEXT));
  it("não escreve cor à mão em hsl() ou rgb()", () => {
    expect(src).not.toMatch(HSL_LITERAL);
    expect(tintedRgb(src)).toEqual([]);
  });
});
