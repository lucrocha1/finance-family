// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { compile } from "@tailwindcss/node";
import { cn } from "@/lib/utils";
import { walk } from "./fsWalk";

// Desenho: docs/superpowers/specs/2026-12-16-flow-tailwind4-design.md
const read = (path: string) => readFileSync(path, "utf8");
const pkg = JSON.parse(read("package.json"));
const deps: Record<string, string> = { ...pkg.dependencies, ...pkg.devDependencies };
const css = read("src/index.css");
const theme = (css.match(/@theme[^{]*\{[\s\S]*?\n\}/g) ?? []).join("\n");

it("Tailwind 4 pelo plugin do Vite, sem PostCSS nem config em JS", () => {
  expect(deps.tailwindcss).toMatch(/^\^4\./);
  expect(deps["@tailwindcss/vite"]).toMatch(/^\^4\./);
  const vite = read("vite.config.ts");
  expect(vite).toMatch(/import tailwindcss from "@tailwindcss\/vite";/);
  expect(vite).toMatch(/tailwindcss\(\)/);
  for (const file of ["tailwind.config.ts", "postcss.config.js"]) expect(existsSync(file), file).toBe(false);
  for (const dep of ["autoprefixer", "postcss", "tailwindcss-animate", "@tailwindcss/typography"]) {
    expect(deps[dep], dep).toBeUndefined();
  }
});

it("o CSS importa o Tailwind olhando só src, e as animações do tw-animate-css", () => {
  expect(css).toMatch(/@import "tailwindcss" source\("\.\.\/src"\);/);
  expect(css).toMatch(/@import "tw-animate-css";/);
  expect(css).not.toMatch(/@tailwind\s/);
});

it("escala de cantos do Flow com os mesmos tamanhos de antes", () => {
  expect(theme).toMatch(/--radius-sm:\s*0\.5625rem;/);
  expect(theme).toMatch(/--radius-md:\s*0\.75rem;/);
  expect(theme).toMatch(/--radius-lg:\s*0\.75rem;/);
  expect(theme).toMatch(/--radius-xl:\s*var\(--radius\);/);
  expect(theme).toMatch(/--radius-2xl:\s*var\(--radius\);/);
});

it("nenhuma classe de canto fora da escala (a migração automática troca rounded-sm por rounded-xs)", () => {
  for (const file of walk("src").filter((f) => /\.(tsx?|css)$/.test(f) && !f.includes(join("src", "test")))) {
    expect(read(file), file).not.toMatch(/\brounded-xs\b/);
  }
});

it("botão continua com a mãozinha do mouse (o Tailwind 4 tirou da base)", () => {
  expect(css).toMatch(/button:not\(:disabled\),\s*\[role="button"\]:not\(:disabled\)\s*\{\s*cursor:\s*pointer;/);
});

it("shadcn sabe que é Tailwind 4 (sem arquivo de config)", () => {
  expect(JSON.parse(read("components.json")).tailwind.config).toBe("");
});

it("o lockfile traz o Tailwind nativo para o Linux da Vercel", () => {
  const lock = JSON.parse(read("package-lock.json"));
  for (const native of ["@tailwindcss/oxide-linux-x64-gnu", "lightningcss-linux-x64-gnu"]) {
    expect(lock.packages[`node_modules/${native}`], native).toBeDefined();
  }
});

it("CLAUDE.md fala do tema no CSS", () => {
  const doc = read("CLAUDE.md");
  expect(doc).not.toMatch(/tailwind\.config\.ts/);
  expect(doc).toMatch(/@theme/);
});

// No Tailwind 4 um @utility entra na ordem do Tailwind e perde para `absolute`,
// `border-*` e `shadow-*` no mesmo elemento. Em CSS comum, depois das classes do
// Tailwind, a ordem fica a do Tailwind 3; o preço é não aceitar variante.
const proprias = ["glass-card", "bg-card", "bg-popover", "tabular-nums", "metric-value"];

it("classes próprias ficam em CSS comum, depois das do Tailwind", () => {
  const camada = css.match(/@layer utilities \{[\s\S]*?\n\}/)?.[0] ?? "";
  for (const nome of proprias) {
    expect(css, nome).not.toMatch(new RegExp(`@utility ${nome}\\b`));
    expect(camada, nome).toMatch(new RegExp(`\\n  \\.${nome} \\{`));
  }
});

it("nenhuma classe própria em CSS comum usada com variante (ela não teria efeito)", () => {
  const nomes = [...proprias, "glass", "glass-strong", "glass-inner"].join("|");
  const comVariante = new RegExp(`[^\\s"'\`]+:(${nomes})(?![\\w-])`, "g");
  const achados = walk("src")
    .filter((f) => /\.tsx?$/.test(f) && !f.includes(join("src", "test")))
    .flatMap((f) => (read(f).match(comVariante) ?? []).map((m) => `${f}: ${m}`));
  expect(achados).toEqual([]);
});

it("bg-secondary, bg-input e bg-muted viram vidro também com variante (hover:, data-[...]:)", () => {
  for (const nome of ["bg-secondary", "bg-input", "bg-muted"]) {
    expect(css, nome).toMatch(new RegExp(`@utility ${nome} \\{[^}]*hsl\\(var\\(--glass-bg\\)\\) !important`));
  }
});

it("tamanho de texto com altura de linha fixa, como no Tailwind 3 (filho com text-[10px] herda 20px, não a proporção)", () => {
  const alturas = { xs: "1rem", sm: "1.25rem", base: "1.5rem", lg: "1.75rem", xl: "1.75rem", "2xl": "2rem", "3xl": "2.25rem", "4xl": "2.5rem" };
  for (const [tamanho, altura] of Object.entries(alturas)) {
    expect(theme, tamanho).toContain(`--text-${tamanho}--line-height: ${altura};`);
  }
});

it("célula de tabela com o 1px do navegador, que o reset do Tailwind 4 zera", () => {
  expect(css).toMatch(/th,\s*td\s*\{\s*padding:\s*1px;/);
});

it("space-x/space-y com a regra do Tailwind 3 (margem no item seguinte, que funciona com <label> inline)", () => {
  expect(css).toMatch(/@utility space-y-\* \{\s*& > :not\(\[hidden\]\) ~ :not\(\[hidden\]\) \{\s*margin-top: calc\(var\(--spacing\) \* --value\(number\)\);\s*margin-bottom: 0;/);
  expect(css).toMatch(/@utility space-x-\* \{\s*& > :not\(\[hidden\]\) ~ :not\(\[hidden\]\) \{\s*margin-left: calc\(var\(--spacing\) \* --value\(number\)\);\s*margin-right: 0;/);
  const camada = css.match(/@layer utilities \{[\s\S]*?\n\}/)?.[0] ?? "";
  expect(camada).toMatch(/:where\(\[class\*="space-y-"\] > :not\(:last-child\)\) \{\s*margin-block-end: 0;/);
  expect(camada).toMatch(/:where\(\[class\*="space-x-"\] > :not\(:last-child\)\) \{\s*margin-inline-end: 0;/);
});

// Compila o src/index.css de verdade com as classes pedidas.
const compilar = async (classes: string[]) => {
  const compilador = await compile(css, { base: join(process.cwd(), "src"), onDependency: () => {} });
  return compilador.build(classes);
};
const fontes = () => walk("src").filter((f) => /\.tsx?$/.test(f) && !f.includes(join("src", "test")));
const classesDe = (texto: string) => texto.match(/(["'`])(?:(?!\1)[^\n])*\1/g) ?? [];

it("hover como no Tailwind 3: vale também no toque (as ações da linha de Transações só aparecem no hover)", async () => {
  const saida = await compilar(["hover:opacity-100", "group-hover:opacity-100"]);
  expect(saida).toMatch(/\.hover\\:opacity-100:hover/);
  expect(saida).toMatch(/\.group-hover\\:opacity-100/);
  expect(saida).not.toMatch(/@media \(hover: hover\)/);
});

it("nenhum elemento com translate-* e animação de entrada/saída juntos (no Tailwind 4 a animação soma ao translate)", () => {
  const achados = fontes().flatMap((f) =>
    classesDe(read(f))
      .filter((c) => /(^|[\s"'`:])-?translate-[xy]-/.test(c) && /\b(animate-(in|out)|slide-(in|out)-|zoom-(in|out)-)/.test(c))
      .map((c) => `${f}: ${c.slice(0, 80)}`),
  );
  expect(achados).toEqual([]);
});

it("toast do sonner com as classes em !important (o CSS do sonner fica fora de camada e ganharia delas)", () => {
  const sonner = read("src/components/ui/sonner.tsx");
  const bloco = sonner.match(/classNames: \{([\s\S]*?)\n\s*\}/)?.[1] ?? "";
  const classes = (bloco.match(/"([^"]*)"/g) ?? []).flatMap((c) => c.slice(1, -1).split(/\s+/));
  const tailwind = classes.filter((c) => !["group", "toast"].includes(c));
  expect(tailwind.length).toBeGreaterThan(5);
  // bg-secondary/input/muted (vidro) já são !important; com ! a cor do tema, gerada depois, ganharia do vidro.
  const vidro = /:bg-(secondary|input|muted)!?$/;
  for (const c of tailwind) expect(c, c).toMatch(vidro.test(c) ? /[^!]$/ : /!$/);
});

it("glass-card anima translate, scale e rotate (no Tailwind 4 o hover:-translate-y mexe em translate, não em transform)", () => {
  const regra = css.match(/\n {2}\.glass-card \{[\s\S]*?\n {2}\}/)?.[0] ?? "";
  expect(regra).toMatch(/transition:[^;]*\btranslate 0\.2s ease/);
  expect(regra).toMatch(/transition:[^;]*\bscale 0\.2s ease/);
  expect(regra).toMatch(/transition:[^;]*\brotate 0\.2s ease/);
});

it("cn (tailwind-merge) entende a sintaxe do Tailwind 4", () => {
  expect(cn("h-(--radix-select-trigger-height)", "h-8")).toBe("h-8");
  expect(cn("outline-hidden", "outline-white")).toBe("outline-hidden outline-white");
  expect(deps["tailwind-merge"]).toMatch(/^\^3\./);
});

it("space-x/space-y só em número (a regra do Tailwind 3 refeita não cobre px, [valor], negativo nem reverse)", () => {
  const formas = /(^|[\s"'`:])(-space-[xy]-|space-[xy]-(px|\[|reverse))/;
  const achados = fontes().flatMap((f) => classesDe(read(f)).filter((c) => formas.test(c)).map((c) => `${f}: ${c.slice(0, 80)}`));
  expect(achados).toEqual([]);
});
