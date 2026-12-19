import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { CaixaPanel } from "@/modules/financas/components/visao-geral/CaixaPanel";
import { CartoesPanel, type CardOverview } from "@/modules/financas/components/visao-geral/CartoesPanel";
import { CategoriasPanel } from "@/modules/financas/components/visao-geral/CategoriasPanel";
import { ResultadoPanel } from "@/modules/financas/components/visao-geral/ResultadoPanel";
import { buildCashSeries, monthNetChange } from "@/modules/financas/lib/cashSeries";
import type { MonthExtras } from "@/modules/financas/lib/monthResult";
import type { ProjectedCashResult } from "@/modules/financas/lib/projectedCash";

// A Visão geral reorganizada: desenho em docs/superpowers/specs/2026-12-16-flow-financas-visao-geral-design.md.

// O jsdom não tem ResizeObserver, que o ResponsiveContainer do Recharts usa (o gráfico fica com largura 0).
class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

const hoje = new Date(2026, 11, 16);
const projecao: ProjectedCashResult = {
  projected: 9215.1,
  delta: -3265.25,
  cardInvoiceTotal: 1840,
  pendingIncome: 1200,
  pendingExpense: 2625.25,
  debtOutflow: 0,
  debtInflow: 0,
  investmentOutflow: 0,
  investmentInflow: 0,
};

const entradaSerie = (monthStart: Date, monthEnd: Date, comMovimento = true) => ({
  monthStart,
  monthEnd,
  today: hoje,
  totalBankBalance: 12480.35,
  paidMovements: comMovimento ? [{ date: "2026-11-28", amount: -100, label: "Farmácia" }, { date: "2026-12-10", amount: -50, label: "Mercado" }] : [],
  projectedEvents: comMovimento ? [{ date: "2026-12-21", amount: -1840, label: "Fatura Nubank", kind: "invoice" as const }] : [],
});
const serie = (monthStart: Date, monthEnd: Date, comMovimento = true) => buildCashSeries(entradaSerie(monthStart, monthEnd, comMovimento));

const caixa = (monthStart: Date, monthEnd: Date, comMovimento = true) =>
  render(
    <MemoryRouter>
      <CaixaPanel
        monthStart={monthStart}
        monthEnd={monthEnd}
        today={hoje}
        totalBankBalance={12480.35}
        accountCount={4}
        projection={projecao}
        series={serie(monthStart, monthEnd, comMovimento)}
        monthNet={monthNetChange(entradaSerie(monthStart, monthEnd, comMovimento))}
        loading={false}
      />
    </MemoryRouter>,
  );

describe("CaixaPanel (DFC)", () => {
  it("mês atual: quanto o caixa andou no mês até hoje", () => {
    caixa(new Date(2026, 11, 1), new Date(2026, 11, 31));
    expect(screen.getByText(/no mês, até hoje/).textContent).toMatch(/-R\$\s50,00 no mês, até hoje/);
  });

  it("mês passado: quanto o caixa andou naquele mês", () => {
    caixa(new Date(2026, 10, 1), new Date(2026, 10, 30));
    expect(screen.getByText(/No fim daquele mês/).textContent).toMatch(/-R\$\s100,00 no mês/);
  });

  it("mês atual: saldo atual e previsto para o último dia, com o que entra e sai", () => {
    caixa(new Date(2026, 11, 1), new Date(2026, 11, 31));
    expect(screen.getByText("Saldo atual")).toBeInTheDocument();
    expect(screen.getByText(/Soma de 4 contas/)).toBeInTheDocument();
    expect(screen.getByText("Previsto para 31/12")).toBeInTheDocument();
    expect(screen.getByText(/9\.215,10/)).toBeInTheDocument();
    expect(screen.getByText(/entra R\$\s1\.200,00, sai R\$\s4\.465,25/)).toBeInTheDocument();
    expect(screen.getByText("DFC")).toBeInTheDocument();
  });

  it("mês passado: o saldo do fim daquele mês, sem previsto", () => {
    caixa(new Date(2026, 10, 1), new Date(2026, 10, 30));
    expect(screen.getByText("Saldo em 30/11")).toBeInTheDocument();
    // 12.480,35 de hoje, mais os 50 pagos em dezembro.
    expect(screen.getByText(/12\.530,35/)).toBeInTheDocument();
    expect(screen.queryByText(/Previsto para/)).toBeNull();
  });

  it("mês sem nenhum movimento avisa", () => {
    caixa(new Date(2026, 11, 1), new Date(2026, 11, 31), false);
    expect(screen.getByText("Sem movimentações no período")).toBeInTheDocument();
  });
});

const extras: MonthExtras = { installmentCount: 6, installmentToPay: 2310, recurringCount: 9, agendaIncome: 0, agendaExpense: 0 };
const resultado = (monthKind: "past" | "current" | "future", over: Partial<MonthExtras> = {}) =>
  render(
    <ResultadoPanel
      realized={{ income: 8200, expense: 6059.4, result: 2140.6 }}
      planned={{ income: 9400, expense: 10524.65, result: -1124.65 }}
      previous={{ income: 7900, expense: 5995.7, result: 1904.3 }}
      monthKind={monthKind}
      previousMonthLabel="Novembro"
      extras={{ ...extras, ...over }}
    />,
  );

describe("ResultadoPanel (DRE)", () => {
  it("tabela com até hoje, previsto no mês e o mês anterior", () => {
    resultado("current");
    expect(screen.getByRole("table")).toBeInTheDocument();
    for (const col of ["Até hoje", "Previsto no mês", "Novembro"]) expect(screen.getByRole("columnheader", { name: col })).toBeInTheDocument();
    for (const row of ["Receitas", "(−) Despesas", "(=) Resultado"]) expect(screen.getByRole("rowheader", { name: row })).toBeInTheDocument();
    expect(screen.getByText(/melhor que novembro/)).toBeInTheDocument();
    expect(screen.getByText(/6 compras parceladas/)).toBeInTheDocument();
    expect(screen.getByText(/9 recorrentes no mês/)).toBeInTheDocument();
    expect(screen.getByText(/Dívidas e empréstimos ficam só no caixa/)).toBeInTheDocument();
    expect(screen.queryByText(/Agenda do mês/)).toBeNull();
  });

  it("fora do mês atual, a primeira coluna é Realizado", () => {
    resultado("past");
    expect(screen.getByRole("columnheader", { name: "Realizado" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Até hoje" })).toBeNull();
  });

  it("mês futuro não compara com o anterior", () => {
    resultado("future");
    expect(screen.queryByText(/melhor que|pior que/)).toBeNull();
  });

  it("a Agenda aparece só quando tem compromisso", () => {
    resultado("current", { agendaIncome: 400, agendaExpense: 90 });
    expect(screen.getByText(/Agenda do mês: R\$\s400,00 a receber · R\$\s90,00 a pagar/)).toBeInTheDocument();
  });
});

describe("CategoriasPanel", () => {
  it("despesas com Pago/A pagar; receitas com Recebido/A receber", () => {
    render(
      <CategoriasPanel
        transactions={[{ id: "1", type: "expense", amount: 100, status: "paid", card_id: null, date: "2026-12-10" }]}
        debtPaymentTxIds={new Set()}
        loading={false}
      />,
    );
    expect(screen.getByRole("button", { name: "Pago" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "A pagar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Receitas" }));
    expect(screen.getByRole("button", { name: "Recebido" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "A receber" })).toBeInTheDocument();
    expect(screen.getByText("Sem receitas no período")).toBeInTheDocument();
  });
});

describe("Dashboard.tsx", () => {
  const src = readFileSync("src/modules/financas/pages/Dashboard.tsx", "utf8");

  it("sem os blocos antigos", () => {
    for (const antigo of ["bg-brandDark", "Resumo rápido", "Fluxo do período", "flowTab"]) expect(src).not.toContain(antigo);
  });

  it("blocos na ordem do desenho", () => {
    const ordem = ["<CaixaPanel", "<ResultadoPanel", "<ProximosDiasPanel", "<CategoriasPanel", "<CartoesPanel", "<InvestimentosPanel"].map((b) => src.indexOf(b));
    expect(ordem.every((i) => i > 0)).toBe(true);
    expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
  });
});

describe("CartoesPanel", () => {
  const cartao = (count: number, extra: Partial<CardOverview> = {}): CardOverview => ({
    id: "c1", name: "Nubank", brand: "mastercard", color: null, spent: 300, futureCycles: 0, futureCount: 0,
    limit: 1000, available: 700, ratio: 30, faturaFechada: null,
    openInvoice: { total: 300, count, closesOn: new Date(2026, 11, 21), dueDate: new Date(2026, 11, 28), daysToClose: 5, daysToDue: 12 },
    ...extra,
  });
  const renderPanel = (card: CardOverview) => render(<MemoryRouter><CartoesPanel cards={[card]} /></MemoryRouter>);

  it("a fatura aberta mostra quantas compras tem (como o antigo \"Aberta: R$ X (N)\")", () => {
    renderPanel(cartao(3));
    expect(screen.getByText("3 compras")).toBeInTheDocument();
  });
  it("uma compra no singular", () => {
    renderPanel(cartao(1));
    expect(screen.getByText("1 compra")).toBeInTheDocument();
  });
  it("\"Fecha\" mostra o dia do fechamento", () => {
    renderPanel(cartao(1));
    expect(screen.getByText(/21\/12/)).toBeInTheDocument();
  });
  it("fatura fechada a pagar aparece com o vencimento, em amarelo", () => {
    renderPanel(cartao(1, { faturaFechada: { pendente: 2340.18, vencimento: new Date(2026, 11, 20), situacao: "a_pagar", diasAteVencer: 2 } }));
    expect(screen.getByText("Fatura fechada")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.340,18")).toBeInTheDocument();
    expect(screen.getByText("A pagar")).toHaveClass("text-warning");
  });
  it("fatura fechada vencida aparece em vermelho", () => {
    renderPanel(cartao(1, { faturaFechada: { pendente: 1105.3, vencimento: new Date(2026, 11, 12), situacao: "vencida", diasAteVencer: -6 } }));
    expect(screen.getByText("Vencida")).toHaveClass("text-destructive");
  });
  it("sem o aviso de reconciliação de antes", () => {
    renderPanel(cartao(1));
    expect(screen.queryByText(/Reconciliação pendente/)).not.toBeInTheDocument();
    expect(screen.queryByText(/ciclos passados/)).not.toBeInTheDocument();
  });
});
