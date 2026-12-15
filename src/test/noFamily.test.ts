// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { walk } from "./fsWalk";

// O Flow é só do Lucas: o código não conhece mais a família (spec
// docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md). Vale para
// todo o src/, menos os testes.
const FORBIDDEN =
  /family_id|familyId|useFamily|FamilyContext|ensureFamily|hasFamilyAccess|\/setup-family|\/family\b|\/register\b/;

const CLEAN = walk("src").filter((f) => !f.includes(join("src", "test")));

it.each(CLEAN)("%s não conhece família", (f) => expect(readFileSync(f, "utf8")).not.toMatch(FORBIDDEN));

it("Ajustes não tem aba Família", () => {
  expect(readFileSync("src/pages/Settings.tsx", "utf8")).not.toMatch(/"family"|Família/);
});
