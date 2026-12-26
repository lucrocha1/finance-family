/**
 * Numa lista, o supabase-js pede ao banco todas as colunas que aparecem em algum aviso, e o que falta nos outros
 * entra como nulo, não como o padrão da coluna. `metadata` não aceita nulo: um aviso sem ela, junto de um com ela,
 * faria o banco recusar o lote inteiro. Aqui todos saem com ela.
 */
export const loteInteiro = <T extends { kind: string; metadata?: Record<string, unknown> }>(avisos: T[]) =>
  avisos.map((a) => ({ ...a, metadata: a.metadata ?? {} }));
