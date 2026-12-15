// @vitest-environment node
import { readFileSync } from "node:fs";

const FILES = ["src/pages/Dashboard.tsx", "src/pages/Reports.tsx", "src/pages/Goals.tsx"];
const HEX = /#[0-9a-fA-F]{6}\b/;
const PALETTE = /\b(?:bg|text|border|fill|stroke|ring|from|via|to)-(?:emerald|green|red|cyan|teal|yellow|amber|blue|purple|violet|orange|pink|rose|sky|indigo|lime|fuchsia)-\d/;
const ENTITY_COLOR = /\b(?:category|rawCategory|cat|group|goal|account|card|c|g)\??\.color\b/;

describe.each(FILES)("%s", (f) => {
  const src = readFileSync(f, "utf8");
  it("não tem hex fixo", () => expect(src).not.toMatch(HEX));
  it("não tem classe de cor da paleta", () => expect(src).not.toMatch(PALETTE));
  it("não pinta nada com a cor própria de categoria, grupo, meta, conta ou cartão", () => expect(src).not.toMatch(ENTITY_COLOR));
});
