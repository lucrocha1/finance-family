// @vitest-environment node
import { GOAL_NOTIFICATION_KINDS, notificationLink } from "@/lib/notificationLink";

describe("notificationLink: para onde leva um aviso", () => {
  it("aviso de meta guardado com /goals vai para Metas", () =>
    expect(notificationLink({ kind: "goal_done", link_to: "/goals" })).toBe("/metas"));
  it("aviso de meta sem link vai para Metas", () =>
    expect(notificationLink({ kind: "goal_90", link_to: null })).toBe("/metas"));
  it("aviso de orçamento continua em /goals (o Orçamento)", () =>
    expect(notificationLink({ kind: "budget_over", link_to: "/goals" })).toBe("/goals"));
  it("outro aviso mantém o link dele", () =>
    expect(notificationLink({ kind: "card_due", link_to: "/cards/x" })).toBe("/cards/x"));
  it("outro aviso sem link não leva a lugar nenhum", () =>
    expect(notificationLink({ kind: "card_due", link_to: null })).toBeNull());
  it("os três avisos de meta são os da rotina", () =>
    expect([...GOAL_NOTIFICATION_KINDS]).toEqual(["goal_done", "goal_90", "goal_50"]));
});
