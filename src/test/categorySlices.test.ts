import { DATA_OTHER } from "@/lib/chartColors";
import { toCategorySlices } from "@/lib/categorySlices";

const items = (vals: number[]) => vals.map((v, i) => ({ key: `c${i}`, name: `Cat ${i}`, value: v }));

describe("toCategorySlices", () => {
  it("mantém as 5 maiores, em ordem, e junta o resto em Outros", () => {
    const { rows, total } = toCategorySlices(items([10, 70, 5, 40, 20, 30, 1]));
    expect(total).toBe(176);
    expect(rows.map((r) => r.value)).toEqual([70, 40, 30, 20, 10, 6]);
    expect(rows[0].color).toBe("#22d3ee");
    expect(rows[5]).toMatchObject({ key: "__others__", name: "Outros (2)", color: DATA_OTHER, isOther: true });
    expect(rows.reduce((s, r) => s + r.percentage, 0)).toBeCloseTo(100);
  });

  it("sem Outros quando cabe tudo", () => {
    const { rows } = toCategorySlices(items([3, 2, 1]));
    expect(rows).toHaveLength(3);
    expect(rows.some((r) => r.isOther)).toBe(false);
  });

  it("respeita max", () => {
    expect(toCategorySlices(items([3, 2, 1]), 2).rows.map((r) => r.name)).toEqual(["Cat 0", "Cat 1", "Outros (1)"]);
  });

  it("ignora zero e negativo; lista vazia não quebra", () => {
    expect(toCategorySlices(items([0, -5]))).toEqual({ rows: [], total: 0 });
    expect(toCategorySlices([])).toEqual({ rows: [], total: 0 });
  });
});
