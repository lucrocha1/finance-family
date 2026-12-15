import { DATA_OTHER, rampColor } from "@/lib/chartColors";

export type SliceInput = { key: string; name: string; value: number };
export type Slice = SliceInput & { color: string; percentage: number; isOther: boolean };

/**
 * Fatias de um gráfico por categoria: as `max` maiores, cada uma com um tom da
 * rampa de ciano (a maior com o mais forte), e o resto somado em "Outros (n)".
 * Valores zerados ou negativos ficam de fora.
 */
export function toCategorySlices(items: SliceInput[], max = 5): { rows: Slice[]; total: number } {
  const sorted = items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const total = sorted.reduce((sum, item) => sum + item.value, 0);
  const pct = (value: number) => (total > 0 ? (value / total) * 100 : 0);

  const rows: Slice[] = sorted.slice(0, max).map((item, index) => ({
    ...item,
    color: rampColor(index),
    percentage: pct(item.value),
    isOther: false,
  }));

  const rest = sorted.slice(max);
  if (rest.length > 0) {
    const value = rest.reduce((sum, item) => sum + item.value, 0);
    rows.push({ key: "__others__", name: `Outros (${rest.length})`, value, color: DATA_OTHER, percentage: pct(value), isOther: true });
  }

  return { rows, total };
}
