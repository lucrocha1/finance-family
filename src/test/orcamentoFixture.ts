// O cenário do mockup do Orçamento (hoje 21/12/2026, mês visto dezembro), usado pelos testes do Orçamento.
import type { DadosOrcamento, Despesa } from "@/modules/financas/lib/orcamento";

export const HOJE = "2026-12-21";

const nomes: Record<string, string> = {
  transporte: "Transporte",
  moradia: "Moradia",
  contas: "Contas da casa",
  assinaturas: "Assinaturas",
  lazer: "Lazer",
  roupas: "Roupas",
  cuidados: "Cuidados pessoais",
  mercado: "Mercado",
  restaurantes: "Restaurantes",
  farmacia: "Farmácia",
  presentes: "Presentes",
};
const semGasto = ["educacao", "pets", "viagens", "casa", "tecnologia", "doacoes", "impostos", "saude", "esportes"];

let seq = 0;
export const despesa = (over: Partial<Despesa>): Despesa => ({
  id: `d${(seq += 1)}`,
  category_id: null,
  amount: 0,
  date: HOJE,
  status: "paid",
  card_id: null,
  description: null,
  is_invoice_payment: false,
  repasse_id: null,
  ...over,
});

const limite = (category_id: string, amount: number, month = 9, year = 2026) => ({ id: `l-${category_id}-${year}-${month}`, category_id, amount, month, year });

export const dados = (over: Partial<DadosOrcamento> = {}): DadosOrcamento => ({
  categorias: [
    ...Object.entries(nomes).map(([id, name]) => ({ id, name })),
    ...semGasto.map((id) => ({ id, name: id.charAt(0).toUpperCase() + id.slice(1) })),
  ],
  limites: [
    limite("transporte", 300),
    limite("moradia", 1800),
    limite("contas", 400),
    limite("assinaturas", 100),
    limite("mercado", 1200),
    limite("restaurantes", 500),
    limite("lazer", 400),
  ],
  grupos: [{ id: "g1", name: "Lazer & Cuidados" }],
  tetos: [{ id: "t1", group_id: "g1", amount: 1000, month: 10, year: 2026 }],
  membros: ["lazer", "roupas", "cuidados"].map((c) => ({ id: `m-${c}`, group_id: "g1", category_id: c, created_at: "2026-10-01T12:00:00Z" })),
  despesas: [
    despesa({ category_id: "transporte", amount: 328.2, date: "2026-12-08" }),
    despesa({ category_id: "moradia", amount: 1800, date: "2026-12-15" }),
    despesa({ category_id: "contas", amount: 119.9, date: "2026-12-10" }),
    despesa({ category_id: "assinaturas", amount: 58.1, date: "2026-12-05", status: "pending", card_id: "nubank" }),
    despesa({ category_id: "lazer", amount: 410, date: "2026-12-13" }),
    despesa({ category_id: "roupas", amount: 239.9, date: "2026-12-12", status: "pending", card_id: "nubank" }),
    despesa({ category_id: "cuidados", amount: 92.4, date: "2026-12-03" }),
    despesa({ category_id: "mercado", amount: 700, date: "2026-12-07" }),
    despesa({ category_id: "mercado", amount: 162.35, date: "2026-12-18", status: "pending", card_id: "nubank" }),
    despesa({ category_id: "restaurantes", amount: 312.5, date: "2026-12-14" }),
    despesa({ category_id: "farmacia", amount: 86.4, date: "2026-12-09" }),
    despesa({ category_id: "presentes", amount: 150, date: "2026-12-19" }),
    despesa({ amount: 30, date: "2026-12-02" }),
    despesa({ amount: 34.9, date: "2026-12-16" }),
    // Ficam fora: pagamento de fatura, repasse e pagamento de dívida.
    despesa({ id: "fatura", amount: 2341.8, date: "2026-12-10", is_invoice_payment: true, description: "Pagamento Fatura — Nubank (Dezembro de 2026)" }),
    despesa({ id: "repasse", category_id: "restaurantes", amount: 120, date: "2026-12-11", repasse_id: "r1" }),
    despesa({ id: "divida", amount: 512.3, date: "2026-12-05", description: "Pagamento de dívida — Empréstimo" }),
    // Meses anteriores (média).
    despesa({ category_id: "mercado", amount: 1032, date: "2026-09-15" }),
    despesa({ category_id: "mercado", amount: 1190, date: "2026-10-15" }),
    despesa({ category_id: "mercado", amount: 1222.6, date: "2026-11-15" }),
    despesa({ category_id: "farmacia", amount: 70, date: "2026-09-20" }),
    despesa({ category_id: "farmacia", amount: 71.6, date: "2026-10-20" }),
    despesa({ category_id: "farmacia", amount: 72, date: "2026-11-20" }),
    despesa({ category_id: "presentes", amount: 144, date: "2026-11-25" }),
  ],
  pagamentosDeDivida: ["divida"],
  compromissosAbertos: [
    { category_id: "contas", amount: 214.37, due_date: "2026-12-28" },
    { category_id: "assinaturas", amount: 21.9, due_date: "2026-12-21" },
  ],
  compromissosForaDoApp: [],
  ...over,
});
