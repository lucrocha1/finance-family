// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { walk } from "./fsWalk";

describe("tema fixo", () => {
  it("ninguém importa ThemeContext nem next-themes", () => {
    const files = walk("src").filter((f) => !f.includes(join("src", "test")));
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/contexts\/ThemeContext|next-themes/);
  });
  it("não existe botão de trocar tema", () => {
    expect(readFileSync("src/components/layout/AppLayout.tsx", "utf8")).not.toMatch(/toggleTheme|sidebar-logo/);
  });
});
