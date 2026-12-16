// @vitest-environment node
import { readFileSync } from "node:fs";

const FILES = [
  "index.html", "vite.config.ts", "src/sw.ts", "src/pages/Login.tsx", "src/modules/financas/pages/ImportCsv.tsx", "src/index.css",
  "src/components/layout/AppLayout.tsx",
];

describe("nome Flow", () => {
  it.each(FILES)("%s não fala mais em Finance Family", (f) => {
    expect(readFileSync(f, "utf8")).not.toMatch(/Finance Family/i);
  });
  it("o app instalado se chama Flow e abre em preto", () => {
    const vite = readFileSync("vite.config.ts", "utf8");
    expect(vite).toMatch(/name:\s*"Flow"/);
    expect(vite).toMatch(/short_name:\s*"Flow"/);
    expect(vite).toMatch(/theme_color:\s*"#050507"/);
    expect(vite).toMatch(/background_color:\s*"#050507"/);
  });
});
