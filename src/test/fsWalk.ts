import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Todos os arquivos .ts/.tsx dentro de `dir`, recursivo. */
export const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
