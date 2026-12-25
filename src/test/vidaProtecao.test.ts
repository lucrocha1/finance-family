// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { foraDoCache } from "@/lib/semCache";
import { walk } from "./fsWalk";

// O que cerca o cofre: nada dele no cache do aparelho, só scripts do próprio site, nada em log ou armazenamento.
const url = (caminho: string) => new URL(`https://exemplo.supabase.co${caminho}`);

it("o cofre e os logins não passam pelo cache do service worker", () => {
  expect(foraDoCache(url("/rest/v1/vaults?select=*"))).toBe(true);
  expect(foraDoCache(url("/rest/v1/logins"))).toBe(true);
  expect(foraDoCache(url("/rest/v1/tasks?select=*"))).toBe(false);
  expect(foraDoCache(url("/rest/v1/logins_x"))).toBe(false);
  expect(readFileSync("src/sw.ts", "utf8")).toContain("!foraDoCache(url)");
});

it("todas as páginas só rodam scripts do próprio site", () => {
  const { headers } = JSON.parse(readFileSync("vercel.json", "utf8")) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  const csp = headers.find((h) => h.source === "/(.*)")?.headers.find((h) => h.key === "Content-Security-Policy")?.value;
  expect(csp?.split("; ")).toEqual(["script-src 'self'", "object-src 'none'", "base-uri 'self'", "frame-ancestors 'none'", "form-action 'self'"]);
  // Script embutido na página pararia de funcionar com esse cabeçalho.
  expect(readFileSync("index.html", "utf8")).not.toMatch(/<script(?![^>]*\bsrc=)/);
});

it("nada de Vida vai para log nem para o armazenamento do aparelho", () => {
  const arquivos = walk("src/modules/vida");
  expect(arquivos.length).toBeGreaterThan(20);
  for (const f of arquivos) {
    expect(readFileSync(f, "utf8"), f).not.toMatch(/\bconsole\s*\.|\b(localStorage|sessionStorage|indexedDB)\b|usePreferencia/);
  }
});
