type UsageBarOptions = { warnAt?: number; overAt?: number; normal?: string };

/**
 * Cor da barra de uso (limite do cartão, orçamento): ciano (dado) no normal, amarelo em atenção e
 * vermelho estourando. Sobre o cartão colorido o normal é branco, porque o ciano some no degradê.
 */
export function usageBarClass(pct: number, { warnAt = 50, overAt = 80, normal = "bg-data" }: UsageBarOptions = {}) {
  if (pct >= overAt) return "bg-destructive";
  if (pct >= warnAt) return "bg-warning";
  return normal;
}
