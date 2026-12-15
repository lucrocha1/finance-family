// @vitest-environment node
import { readFileSync } from "node:fs";

const css = readFileSync("src/index.css", "utf8");
const html = readFileSync("index.html", "utf8");
const tw = readFileSync("tailwind.config.ts", "utf8");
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
    expect(token("warning")).toBe("38 92% 52%"); // amarelo = pendente/atenção (decisão do Lucas, 15/12)
    expect(token("glass-bg")).toBe("240 8% 9% / 0.55");
  });
  it("tokens usados pelo Tailwind não têm alfa", () => {
    const used = [...new Set([...tw.matchAll(/hsl\(var\(--([\w-]+)\)\)/g)].map((m) => m[1]))];
    expect(used.length).toBeGreaterThan(20);
    for (const n of used) {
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
  it("o painel de vidro anima também o movimento (hover:scale, -translate)", () => {
    const rule = css.match(/\.glass-card\s*\{[^}]*\}/)?.[0] ?? "";
    expect(rule).toMatch(/transition:[^;]*border-color/);
    expect(rule).toMatch(/transition:[^;]*transform/);
  });
  it("controles nativos (seletor de data) seguem o escuro", () => {
    expect(css).toMatch(/:root\s*\{[^}]*color-scheme:\s*dark/);
  });
  it("raio: painel 18px (xl/2xl), item 12px (lg/md), pequeno 9px (sm)", () => {
    expect(tw).toMatch(/"2xl":\s*"var\(--radius\)"/);
    expect(tw).toMatch(/\bxl:\s*"var\(--radius\)"/);
    expect(tw).toMatch(/\blg:\s*"0\.75rem"/);
    expect(tw).toMatch(/\bmd:\s*"0\.75rem"/);
    expect(tw).toMatch(/\bsm:\s*"0\.5625rem"/);
  });
  it("o html é sempre escuro", () => {
    expect(html).toMatch(/<html[^>]*class="dark"/);
    expect(html).not.toContain("finance-family-theme");
    expect(html).toMatch(/name="theme-color" content="#050507"/);
  });
});
