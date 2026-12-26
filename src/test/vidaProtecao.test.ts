// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

import { foraDoCache } from "@/lib/semCache";
import { walk } from "./fsWalk";

// O que cerca o cofre: nada dele no cache do aparelho, só scripts do próprio site, nada em log ou armazenamento.
const url = (caminho: string) => new URL(`https://exemplo.supabase.co${caminho}`);

it("nada do cofre passa pelo cache do service worker", () => {
  expect(foraDoCache(url("/rest/v1/vaults?select=*"))).toBe(true);
  expect(foraDoCache(url("/rest/v1/logins"))).toBe(true);
  expect(foraDoCache(url("/rest/v1/documents?select=id"))).toBe(true);
  expect(foraDoCache(url("/rest/v1/document_trash?erased_at=is.null"))).toBe(true);
  expect(foraDoCache(url("/storage/v1/object/documentos/eu/cofre/arquivo"))).toBe(true);
  expect(foraDoCache(url("/storage/v1/object/list/documentos"))).toBe(true);
  expect(foraDoCache(url("/storage/v1/object/sign/conhecimento/eu/capa.jpg"))).toBe(false);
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

it("o leitor de PDF não usa WebAssembly, e não vai no pacote do app instalado", () => {
  expect(readFileSync("src/modules/vida/components/documentos/LeitorDePdf.tsx", "utf8")).toContain("useWasm: false");
  const vite = readFileSync("vite.config.ts", "utf8");
  for (const f of ["openjpeg_nowasm_fallback.js", "jbig2_nowasm_fallback.js"]) {
    expect(vite).toContain(f);
    expect(existsSync(`node_modules/pdfjs-dist/wasm/${f}`), f).toBe(true);
  }
  expect(vite).toContain('globIgnores: ["pdfjs/**", "assets/LeitorDePdf-*", "assets/pdf.worker*"]');
});

it("nada de Vida vai para log nem para o armazenamento do aparelho", () => {
  const arquivos = walk("src/modules/vida");
  expect(arquivos.length).toBeGreaterThan(20);
  for (const f of arquivos) {
    expect(readFileSync(f, "utf8"), f).not.toMatch(/\bconsole\s*\.|\b(localStorage|sessionStorage|indexedDB)\b|usePreferencia/);
  }
});
