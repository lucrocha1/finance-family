// @vitest-environment node
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { walk } from "./fsWalk";

// O app nasceu no Lovable, que deixou pacote, arquivos e componentes que ninguém usa.
// Desenho: docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md.

const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const read = (path: string) => readFileSync(path, "utf8");
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

// Código do app, sem os testes.
const APP = walk("src").filter((f) => !f.includes(join("src", "test")));

it("sem lovable-tagger, com o nome do Flow", () => {
  expect(pkg.devDependencies?.["lovable-tagger"]).toBeUndefined();
  expect(pkg.dependencies?.["lovable-tagger"]).toBeUndefined();
  expect(pkg.name).toBe("flow");
  const lock = JSON.parse(read("package-lock.json"));
  expect([lock.name, lock.packages[""].name]).toEqual(["flow", "flow"]);
  expect(pkg.scripts["build:dev"]).toBeUndefined();
  const vite = read("vite.config.ts");
  expect(vite).not.toMatch(/componentTagger|lovable/);
  // O erro de build volta a aparecer na tela em desenvolvimento.
  expect(vite).not.toMatch(/overlay:\s*false/);
  expect(vite).not.toMatch(/react-query/);
});

it("arquivos do gerador e código morto saíram", () => {
  for (const path of [
    "bun.lockb",
    "src/App.css",
    "src/components/NavLink.tsx",
    "src/test/example.test.ts",
    "src/lib/dateUtils.ts",
    "src/lib/errors.ts",
    "src/lib/limits.ts",
    "src/hooks/use-toast.ts",
  ]) {
    expect(existsSync(path), path).toBe(false);
  }
});

it("todo componente de ui é usado fora de ui", () => {
  const outside = APP.filter((f) => !f.includes(join("src", "components", "ui"))).map((f) => read(f));
  for (const file of readdirSync("src/components/ui")) {
    const name = basename(file).replace(/\.tsx?$/, "");
    const used = new RegExp(`components/ui/${escape(name)}["']`);
    expect(outside.some((src) => used.test(src)), `ui/${name} sem uso`).toBe(true);
  }
});

it("toda dependência é importada", () => {
  // date-fns: o calendário (react-day-picker) depende dele. marked: o leitor por trás do @tiptap/markdown.
  // @tiptap/extension-text-style: exigido pelo @tiptap/extension-file-handler.
  const EXCECOES = new Set(["date-fns", "marked", "@tiptap/extension-text-style"]);
  // Instaladas junto com o contrato do Markdown para o editor do Conhecimento, que as importa depois.
  // Quando o editor importar, o teste avisa para tirar daqui.
  const PARA_O_EDITOR = new Set([
    "@tiptap/react",
    "@tiptap/suggestion",
    "@tiptap/extension-placeholder",
    "@tiptap/extension-file-handler",
  ]);
  const sources = [...APP, "vite.config.ts"].map((f) => read(f));
  for (const dep of Object.keys(pkg.dependencies)) {
    if (EXCECOES.has(dep)) continue;
    const imported = new RegExp(`["']${escape(dep)}(?:/[^"']*)?["']`);
    const usado = sources.some((src) => imported.test(src));
    if (PARA_O_EDITOR.has(dep)) expect(usado, `${dep} já é usado: tire de PARA_O_EDITOR`).toBe(false);
    else expect(usado, `${dep} sem uso`).toBe(true);
  }
});

it("Tailwind só olha src", () => {
  const css = read("src/index.css");
  expect(css).toMatch(/@import "tailwindcss" source\("\.\.\/src"\);/);
  expect(css).not.toMatch(/accordion/);
});

it("README fala do Flow", () => {
  const readme = read("README.md");
  expect(readme.startsWith("# Flow")).toBe(true);
  expect(readme).not.toMatch(/Finance Family/);
});
