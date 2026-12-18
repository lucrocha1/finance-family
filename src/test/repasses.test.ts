import { readFileSync } from "node:fs";
import { computeMonthResult, groupByCategory, type ResultTx } from "@/modules/financas/lib/monthResult";
import { patchAoMarcarPago } from "@/modules/financas/lib/transacoes";
import {
  agruparRepasses,
  dicaDevolucoes,
  ehAmigo,
  filtrarRepasses,
  isRepasse,
  mesSeguinte,
  montarRepasse,
  nomesDeAmigos,
  recebidoNoMes,
  resumoPorPessoa,
  type NovoRepasse,
  type RepasseTx,
} from "@/modules/financas/lib/repasses";

// Repasses: docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md.

const sp = (text: string) => text.replace(/\u00a0/g, " ");

const novo = (over: Partial<NovoRepasse> = {}): NovoRepasse => ({
  userId: "u1",
  repasseId: "r1",
  todayIso: "2026-12-17",
  pessoa: "Mãe",
  descricao: "Moletom",
  amountCents: 60000,
  dataGasto: "2026-12-17",
  pagarCom: { tipo: "account", accountId: "itau" },
  devolve: { modo: "uma", data: "2027-01-10" },
  contaVolta: "itau",
  ...over,
});

describe("montarRepasse", () => {
  it("de uma vez: o gasto pago na conta e uma devolução pendente, ligados", () => {
    const [gasto, ...devolucoes] = montarRepasse(novo());
    expect(gasto).toMatchObject({
      user_id: "u1",
      type: "expense",
      description: "Moletom",
      amount: 600,
      date: "2026-12-17",
      status: "paid",
      category_id: null,
      account_id: "itau",
      card_id: null,
      repasse_id: "r1",
      repasse_pessoa: "Mãe",
    });
    expect(devolucoes).toHaveLength(1);
    expect(devolucoes[0]).toMatchObject({
      user_id: "u1",
      type: "income",
      description: "Moletom",
      amount: 600,
      date: "2027-01-10",
      status: "pending",
      category_id: null,
      account_id: "itau",
      card_id: null,
      repasse_id: "r1",
      repasse_pessoa: "Mãe",
    });
  });

  it("em parcelas: os centavos que sobram vão para as primeiras, no mesmo dia dos meses seguintes", () => {
    const [, ...devolucoes] = montarRepasse(
      novo({ amountCents: 10000, devolve: { modo: "parcelas", quantidade: 3, primeira: "2027-01-10" } }),
    );
    expect(devolucoes.map((d) => d.amount)).toEqual([33.34, 33.33, 33.33]);
    expect(devolucoes.map((d) => d.date)).toEqual(["2027-01-10", "2027-02-10", "2027-03-10"]);
    expect(devolucoes.map((d) => d.description)).toEqual(["Moletom (1/3)", "Moletom (2/3)", "Moletom (3/3)"]);
    expect(Math.round(devolucoes.reduce((sum, d) => sum + d.amount, 0) * 100)).toBe(10000);
  });

  it("no cartão: o gasto vai para a fatura (pendente, sem conta)", () => {
    const [gasto] = montarRepasse(novo({ pagarCom: { tipo: "card", cardId: "nubank" } }));
    expect(gasto).toMatchObject({ card_id: "nubank", account_id: null, status: "pending" });
  });

  it("gasto com data futura nasce pendente", () => {
    const [gasto] = montarRepasse(novo({ dataGasto: "2026-12-20" }));
    expect(gasto.status).toBe("pending");
  });

  it("limpa os espaços da pessoa e da descrição", () => {
    const [gasto, devolucao] = montarRepasse(novo({ pessoa: "  João ", descricao: " Jantar  " }));
    expect(gasto.repasse_pessoa).toBe("João");
    expect(devolucao.description).toBe("Jantar");
  });
});

describe("dicaDevolucoes", () => {
  it("de uma vez", () => {
    expect(sp(dicaDevolucoes(60000, { modo: "uma", data: "2027-01-10" }))).toBe("Volta R$ 600,00 de uma vez em 10/01/2027");
  });

  it("até 4 parcelas lista as datas", () => {
    expect(sp(dicaDevolucoes(60000, { modo: "parcelas", quantidade: 3, primeira: "2027-01-10" }))).toBe(
      "3× de R$ 200,00 · 10/01, 10/02 e 10/03",
    );
  });

  it("sem divisão exata diz cerca de", () => {
    expect(sp(dicaDevolucoes(10000, { modo: "parcelas", quantidade: 3, primeira: "2027-01-10" }))).toBe(
      "3× de cerca de R$ 33,33 · 10/01, 10/02 e 10/03",
    );
  });

  it("mais de 4 parcelas mostra o intervalo", () => {
    expect(sp(dicaDevolucoes(120000, { modo: "parcelas", quantidade: 12, primeira: "2027-01-10" }))).toBe(
      "12× de R$ 100,00 · de 10/01/2027 a 10/12/2027",
    );
  });
});

const linha = (over: Partial<RepasseTx>): RepasseTx => ({
  id: "x",
  user_id: "u1",
  category_id: null,
  card_id: null,
  description: "Moletom",
  amount: 600,
  type: "expense",
  status: "paid",
  date: "2026-12-17",
  repasse_id: "r1",
  repasse_pessoa: "Mãe",
  ...over,
});

const moletom = [
  linha({ id: "g1" }),
  linha({ id: "d3", type: "income", status: "pending", amount: 200, date: "2027-03-10", description: "Moletom (3/3)" }),
  linha({ id: "d1", type: "income", status: "pending", amount: 200, date: "2027-01-10", description: "Moletom (1/3)" }),
  linha({ id: "d2", type: "income", status: "pending", amount: 200, date: "2027-02-10", description: "Moletom (2/3)" }),
];

const concurso = [
  linha({ id: "g2", repasse_id: "r2", description: "Gasto concurso", amount: 250, date: "2026-11-20" }),
  linha({ id: "e1", repasse_id: "r2", type: "income", status: "paid", amount: 200, date: "2026-11-25", description: "Gasto concurso (1/2)" }),
  linha({ id: "e2", repasse_id: "r2", type: "income", status: "pending", amount: 50, date: "2026-12-10", description: "Gasto concurso (2/2)" }),
];

const jantar = [
  linha({ id: "g3", repasse_id: "r3", repasse_pessoa: "João", description: "Jantar", amount: 100, date: "2026-12-14" }),
  linha({ id: "j1", repasse_id: "r3", repasse_pessoa: "João", type: "income", status: "pending", amount: 100, date: "2026-12-20", description: "Jantar" }),
];

const pai = [
  linha({ id: "g4", repasse_id: "r4", repasse_pessoa: "Pai", description: "Remédio", amount: 420, date: "2026-10-02" }),
  linha({ id: "p1", repasse_id: "r4", repasse_pessoa: "Pai", type: "income", status: "paid", amount: 420, date: "2026-12-05", description: "Remédio" }),
];

describe("agruparRepasses", () => {
  const repasses = agruparRepasses([...moletom, ...concurso, ...jantar, ...pai], "2026-12-17");
  const porId = (id: string) => repasses.find((r) => r.id === id)!;

  it("um repasse por repasse_id, da data do gasto mais nova para a mais antiga", () => {
    expect(repasses.map((r) => r.id)).toEqual(["r1", "r3", "r2", "r4"]);
  });

  it("soma o valor, o devolvido e o que falta, e acha a próxima devolução", () => {
    const r = porId("r1");
    expect(r).toMatchObject({ pessoa: "Mãe", amigo: false, descricao: "Moletom", data: "2026-12-17", valorCents: 60000, devolvidoCents: 0, faltaCents: 60000, quitado: false, atrasada: false });
    expect(r.devolucoes.map((d) => d.id)).toEqual(["d1", "d2", "d3"]);
    expect(r.proxima).toMatchObject({ indice: 1, total: 3 });
    expect(r.proxima?.tx.id).toBe("d1");
  });

  it("devolução pendente com data passada fica atrasada", () => {
    const r = porId("r2");
    expect(r).toMatchObject({ devolvidoCents: 20000, faltaCents: 5000, atrasada: true });
    expect(r.proxima).toMatchObject({ indice: 2, total: 2 });
  });

  it("sem devolução pendente está quitado", () => {
    expect(porId("r4")).toMatchObject({ quitado: true, proxima: null, faltaCents: 0, devolvidoCents: 42000 });
  });

  it("amigo é quem não é Mãe, Pai ou Irmã", () => {
    expect(porId("r3").amigo).toBe(true);
  });

  it("sem o gasto, a descrição vem da devolução, sem o (i/N)", () => {
    const [r] = agruparRepasses([moletom[1], moletom[2]], "2026-12-17");
    expect(r).toMatchObject({ descricao: "Moletom", gasto: null, valorCents: 0, data: "2027-01-10" });
  });
});

describe("resumoPorPessoa", () => {
  const repasses = agruparRepasses([...moletom, ...concurso, ...jantar, ...pai], "2026-12-17");

  it("soma por pessoa, com quem deve mais primeiro", () => {
    expect(resumoPorPessoa(repasses)).toEqual([
      { pessoa: "Mãe", amigo: false, gastouCents: 85000, devolvidoCents: 20000, faltaCents: 65000, atrasados: 1 },
      { pessoa: "João", amigo: true, gastouCents: 10000, devolvidoCents: 0, faltaCents: 10000, atrasados: 0 },
      { pessoa: "Pai", amigo: false, gastouCents: 42000, devolvidoCents: 42000, faltaCents: 0, atrasados: 0 },
    ]);
  });
});

describe("recebidoNoMes e nomesDeAmigos", () => {
  const repasses = agruparRepasses([...moletom, ...concurso, ...jantar, ...pai], "2026-12-17");

  it("recebido no mês soma as devoluções recebidas com data no mês", () => {
    expect(recebidoNoMes(repasses, "2026-12")).toBe(42000);
    expect(recebidoNoMes(repasses, "2026-11")).toBe(20000);
  });

  it("os amigos já usados, do mais recente, sem repetir", () => {
    const outro = agruparRepasses(
      [...jantar, linha({ id: "g9", repasse_id: "r9", repasse_pessoa: "Pedro", date: "2026-09-01" }), linha({ id: "g8", repasse_id: "r8", repasse_pessoa: "João", date: "2026-08-01" })],
      "2026-12-17",
    );
    expect(nomesDeAmigos(outro)).toEqual(["João", "Pedro"]);
  });
});

describe("quem é amigo e o que é repasse", () => {
  it("ehAmigo", () => {
    expect(ehAmigo("Mãe")).toBe(false);
    expect(ehAmigo("Pai")).toBe(false);
    expect(ehAmigo("Irmã")).toBe(false);
    expect(ehAmigo("João")).toBe(true);
  });

  it("isRepasse", () => {
    expect(isRepasse({ repasse_id: "r1" })).toBe(true);
    expect(isRepasse({ repasse_id: null })).toBe(false);
    expect(isRepasse({})).toBe(false);
  });
});

describe("repasse fica fora do resultado do mês", () => {
  const base = { status: "paid", card_id: null, date: "2026-12-10" };
  const txs: ResultTx[] = [
    { id: "s", type: "income", amount: 5000, ...base },
    { id: "m", type: "expense", amount: 300, ...base, category_id: "mercado" },
    { id: "g", type: "expense", amount: 600, ...base, repasse_id: "r1" },
    { id: "d", type: "income", amount: 600, ...base, repasse_id: "r1" },
  ];
  const opts = { todayIso: "2026-12-17", debtPaymentTxIds: new Set<string>() };

  it("computeMonthResult ignora o gasto e a devolução do repasse", () => {
    const { realized, planned } = computeMonthResult(txs, opts);
    expect(realized).toEqual({ income: 5000, expense: 300, result: 4700 });
    expect(planned).toEqual({ income: 5000, expense: 300, result: 4700 });
  });

  it("groupByCategory também", () => {
    expect(groupByCategory(txs, { type: "expense", situation: "done", ...opts }).map((s) => s.key)).toEqual(["mercado"]);
    expect(groupByCategory(txs, { type: "income", situation: "done", ...opts }).map((s) => s.value)).toEqual([5000]);
  });

  it("a tela de Transações passa o repasse_id para o resumo", () => {
    const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");
    expect(fonte).toMatch(/computeMonthResult\(/);
    expect(fonte).toMatch(/is_invoice_payment, repasse_id \}\) => \(\{/);
  });

  it("a Visão geral lê o repasse_id", () => {
    const fonte = readFileSync("src/modules/financas/hooks/useVisaoGeralData.ts", "utf8");
    expect(fonte).toMatch(/const TX_COLUMNS =\s*"[^"]*\brepasse_id\b/);
  });

  it("os Relatórios leem o repasse_id e tiram os repasses", () => {
    const fonte = readFileSync("src/modules/financas/pages/Reports.tsx", "utf8");
    expect(fonte).toMatch(/\.select\("[^"]*\brepasse_id\b/);
    expect(fonte).toMatch(/filter\(\(tx\) => !isRepasse\(tx\)\)/);
  });

  it("o fechamento do mês nos avisos lê o repasse_id e pula o repasse", () => {
    const fonte = readFileSync("supabase/functions/generate-notifications/index.ts", "utf8");
    expect(fonte).toMatch(/\.select\("amount, type, card_id, description, category_id, repasse_id"\)/);
    expect(fonte).toMatch(/if \(t\.repasse_id\) return;/);
  });
});

describe("mesSeguinte", () => {
  it("mesmo dia do mês seguinte; no último dia quando o mês é menor", () => {
    expect(mesSeguinte("2026-12-17")).toBe("2027-01-17");
    expect(mesSeguinte("2027-01-31")).toBe("2027-02-28");
  });
});

describe("filtrarRepasses", () => {
  const repasses = agruparRepasses([...moletom, ...concurso, ...jantar, ...pai], "2026-12-17");
  const ids = (situacao: "aberto" | "quitados" | "todos", pessoa = "all") => filtrarRepasses(repasses, situacao, pessoa).map((r) => r.id);

  it("em aberto, quitados ou todos", () => {
    expect(ids("aberto")).toEqual(["r1", "r3", "r2"]);
    expect(ids("quitados")).toEqual(["r4"]);
    expect(ids("todos")).toEqual(["r1", "r3", "r2", "r4"]);
  });

  it("e por pessoa", () => {
    expect(ids("todos", "Mãe")).toEqual(["r1", "r2"]);
    expect(ids("aberto", "Pai")).toEqual([]);
  });
});

describe("correções da revisão final", () => {
  it("a regra do banco exige a pessoa quando há repasse_id (NULL não passa no CHECK)", () => {
    const sql = readFileSync("supabase/migrations/20261217090000_transactions_repasse.sql", "utf8");
    expect(sql).toMatch(/repasse_id is not null and repasse_pessoa is not null and char_length\(btrim\(repasse_pessoa\)\) between 1 and 60/);
  });

  it("o Orçamento e o aviso de orçamento ignoram o repasse, mesmo se ganhar categoria", () => {
    const budget = readFileSync("src/modules/financas/pages/Budget.tsx", "utf8");
    expect(budget).toMatch(/\.select\("[^"]*\brepasse_id\b[^"]*"\)\.eq\("type", "expense"\)/);
    expect(budget).toMatch(/if \(tx\.repasse_id\) return;/);
    const fn = readFileSync("supabase/functions/generate-notifications/index.ts", "utf8");
    expect(fn).toMatch(/\.select\("category_id, amount, card_id, description, repasse_id"\)/);
    expect((fn.match(/if \(t\.repasse_id\) return;/g) ?? []).length).toBe(2);
  });

  it("a fatura do cartão edita o repasse sem exigir categoria e mostra Repasse · pessoa", () => {
    // Desde a tela de Cartões reorganizada (18/12): a leitura fica na tela, a edição em CompraEditDialog e o
    // nome da categoria em cartao.ts.
    const fatura = readFileSync("src/modules/financas/pages/CardInvoiceDetail.tsx", "utf8");
    const edicao = readFileSync("src/modules/financas/components/cartoes/CompraEditDialog.tsx", "utf8");
    const cartao = readFileSync("src/modules/financas/components/cartoes/cartao.ts", "utf8");
    expect(fatura).toMatch(/COLUNAS =\s*"[^"]*\brepasse_id, repasse_pessoa\b/);
    expect(edicao).toMatch(/formSchema\(Boolean\(editing\.repasse_id\)\)/);
    expect(edicao).toMatch(/category_id: editing\.repasse_id \? null : parsed\.data\.categoryId/);
    expect(edicao).toContain("Fica fora do resultado do mês.");
    expect(cartao).toMatch(/compra\.repasse_id\) return `Repasse · \$\{compra\.repasse_pessoa/);
  });

  it("a consulta dos repasses lê em páginas (o PostgREST corta em 1000 linhas)", () => {
    const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");
    expect(fonte).toMatch(/fetchAllRows<RepasseTx>\(\(from, to\) =>\s*supabase\s*\.from\("transactions"\)\s*\.select\("\*"\)\s*\.not\("repasse_id", "is", null\)/);
    expect(fonte).toMatch(/\.range\(from, to\)/);
  });

  it("a edição do gasto avisa que o valor não muda as devoluções", () => {
    const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");
    expect(fonte).toContain("Mudar o valor aqui não muda as devoluções.");
  });
});

describe("patchAoMarcarPago", () => {
  const base = { type: "expense", repasse_id: null as string | null };

  it("data futura passa para hoje; vencida comum fica na data", () => {
    expect(patchAoMarcarPago({ ...base, date: "2026-12-20" }, "2026-12-17")).toEqual({ status: "paid", date: "2026-12-17" });
    expect(patchAoMarcarPago({ ...base, date: "2026-12-10" }, "2026-12-17")).toEqual({ status: "paid" });
  });

  it("devolução de repasse recebida entra no dia em que voltou, mesmo atrasada", () => {
    expect(patchAoMarcarPago({ type: "income", repasse_id: "r1", date: "2026-11-25" }, "2026-12-17")).toEqual({ status: "paid", date: "2026-12-17" });
    expect(patchAoMarcarPago({ type: "income", repasse_id: "r1", date: "2026-12-17" }, "2026-12-17")).toEqual({ status: "paid" });
  });
});
