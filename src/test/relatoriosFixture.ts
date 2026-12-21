// O cenário do mockup dos Relatórios: os 12 meses de 2026, com dezembro até hoje (21/12), usado pelos testes.
import type { DadosRelatorios, LancamentoRel } from "@/modules/financas/lib/relatorios";

export const HOJE = "2026-12-21";

let seq = 0;
export const lancamento = (over: Partial<LancamentoRel>): LancamentoRel => ({
  id: `l${(seq += 1)}`,
  type: "expense",
  amount: 0,
  date: HOJE,
  status: "paid",
  card_id: null,
  description: null,
  is_invoice_payment: false,
  category_id: null,
  category_name: null,
  repasse_id: null,
  is_recurring: false,
  recurrence_parent_id: null,
  installment_group_id: null,
  installment_total: null,
  ...over,
});

const CATEGORIAS: Record<string, string> = {
  moradia: "Moradia",
  mercado: "Mercado",
  restaurantes: "Restaurantes",
  transporte: "Transporte",
  roupas: "Roupas",
  lazer: "Lazer",
  diversos: "Diversos",
};
const gasto = (categoria: string, amount: number, date: string, over: Partial<LancamentoRel> = {}) =>
  lancamento({ category_id: categoria, category_name: CATEGORIAS[categoria], amount, date, description: CATEGORIAS[categoria], ...over });

const mm = (m: number) => String(m).padStart(2, "0");
const DIVERSOS = [1045, 775, 1915, 685, 1455, 1985, 875, 555, 1104, 944, 1494];
const EXTRAS: Record<number, number> = { 3: 1200, 6: 1700, 9: 800, 12: 1200 };

const doAno = (): LancamentoRel[] => {
  const lista: LancamentoRel[] = [];
  for (let m = 1; m <= 12; m++) {
    const d = (dia: number) => `2026-${mm(m)}-${String(dia).padStart(2, "0")}`;
    lista.push(lancamento({ type: "income", amount: 6500, date: d(5), description: "Salário", is_recurring: true }));
    if (EXTRAS[m]) lista.push(lancamento({ type: "income", amount: EXTRAS[m], date: d(15), description: "Freelance" }));
    lista.push(gasto("moradia", 1800, d(10), { description: "Aluguel", is_recurring: true }));
    if (m === 12) {
      lista.push(gasto("mercado", 862.35, d(12)), gasto("restaurantes", 312.5, d(14)), gasto("transporte", 328.2, d(8)), gasto("diversos", 920.3, d(19)));
      continue;
    }
    const recente = m >= 9;
    lista.push(
      gasto("mercado", recente ? 1210 : 1080, d(12)),
      gasto("restaurantes", recente ? 628 : 455, d(14)),
      gasto("transporte", recente ? 362 : 300, d(8)),
      gasto("roupas", recente ? 230 : 420, d(16)),
      gasto("lazer", recente ? 296 : 380, d(18)),
      gasto("diversos", DIVERSOS[m - 1], d(20)),
    );
    if (m === 8) lista.push(gasto("diversos", 1890, d(3), { description: "Conserto do carro" }));
  }
  return lista;
};

export const dados = (over: Partial<DadosRelatorios> = {}): DadosRelatorios => ({
  lancamentos: doAno(),
  pagamentosDeDivida: [],
  ...over,
});
