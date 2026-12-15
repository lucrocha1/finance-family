// @vitest-environment node
import { readFileSync } from "node:fs";

const css = readFileSync("src/index.css", "utf8");
const html = readFileSync("index.html", "utf8");
const token = (n: string) => css.match(new RegExp(`--${n}:\\s*([^;]+);`))?.[1].trim();

describe("tema do Flow", () => {
  it("é um tema só, sem verde além do positivo", () => {
    expect(css).not.toMatch(/\.dark\s*\{/);
    expect(css.match(/\b142 \d+%/g)).toHaveLength(1); // só --success
  });
  it("tem os valores do spec", () => {
    expect(token("background")).toBe("240 17% 2%");
    expect(token("primary")).toBe("240 5% 96%");
    expect(token("data")).toBe("188 86% 53%");
    expect(token("success")).toBe("142 69% 58%");
    expect(token("destructive")).toBe("0 91% 71%");
    expect(token("destructive-strong")).toBe("0 84% 60%");
    expect(token("warning")).toBe("240 5% 96%");
    expect(token("glass-bg")).toBe("240 8% 9% / 0.55");
  });
  it("tokens usados pelo Tailwind não têm alfa", () => {
    for (const n of ["background", "foreground", "card", "popover", "primary", "secondary", "muted", "accent",
      "destructive", "destructive-strong", "success", "warning", "info", "border", "input", "ring", "data", "faint"]) {
      expect(token(n), n).toBeDefined();
      expect(token(n), n).not.toContain("/");
    }
  });
  it("a regra dos filhos do painel de vidro não vence utilitários como .absolute", () => {
    // `.glass-card > *` tem o mesmo peso de `.absolute` e vem depois: a camada de botões do cartão
    // virava `relative` e saía da área visível. Com :where() o peso é zero.
    expect(css).not.toMatch(/(^|[\s}])\.glass-card\s*>\s*\*\s*\{/);
    expect(css).toMatch(/:where\(\.glass-card\s*>\s*\*\)\s*\{/);
  });
  it("o html é sempre escuro", () => {
    expect(html).toMatch(/<html[^>]*class="dark"/);
    expect(html).not.toContain("finance-family-theme");
    expect(html).toMatch(/name="theme-color" content="#050507"/);
  });
});
