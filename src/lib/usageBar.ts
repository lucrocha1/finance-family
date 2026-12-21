type UsageBarOptions = {
  warnAt?: number;
  overAt?: number;
  normal?: string;
  /** Vermelho só acima de `overAt` (no orçamento, gastar exatamente o limite é atenção, não estouro). */
  soAcima?: boolean;
};

/**
 * Cor da barra de uso (limite do cartão, orçamento): ciano (dado) no normal, amarelo em atenção e
 * vermelho estourando. Sobre o cartão colorido o normal é branco, porque o ciano some no degradê.
 */
export function usageBarClass(pct: number, { warnAt = 50, overAt = 80, normal = "bg-data", soAcima = false }: UsageBarOptions = {}) {
  if (soAcima ? pct > overAt : pct >= overAt) return "bg-destructive";
  if (pct >= warnAt) return "bg-warning";
  return normal;
}
