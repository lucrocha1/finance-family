// Para onde leva um aviso. As metas mudaram de /goals (hoje o Orçamento) para /metas:
// avisos de meta já gravados, ou vindos da rotina antes de ela ser publicada de novo,
// ainda trazem /goals. Os avisos de meta vão sempre para /metas; os outros, para o link deles.
export const GOAL_NOTIFICATION_KINDS = ["goal_done", "goal_90", "goal_50"] as const;

const isGoalKind = (kind: string) => (GOAL_NOTIFICATION_KINDS as readonly string[]).includes(kind);

export const notificationLink = (n: { kind: string; link_to: string | null }): string | null =>
  isGoalKind(n.kind) ? "/metas" : n.link_to;
