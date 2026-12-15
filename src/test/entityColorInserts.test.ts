// @vitest-environment node
import { readFileSync } from "node:fs";

it.each([["src/pages/Settings.tsx", 2], ["src/pages/Cards.tsx", 1], ["src/pages/Goals.tsx", 1]])(
  "%s grava a cor neutra ao criar (%i lugar/es)", (f, n) => {
    const hits = readFileSync(f, "utf8").match(/color:\s*DEFAULT_ENTITY_COLOR/g) ?? [];
    expect(hits.length).toBeGreaterThanOrEqual(n);
  });
