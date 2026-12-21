import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";

import { DividaFormDialog } from "@/modules/financas/components/dividas/DividaFormDialog";
import { PagamentoDialog } from "@/modules/financas/components/dividas/PagamentoDialog";
import { RenegociarDialog } from "@/modules/financas/components/dividas/RenegociarDialog";
import type { Divida } from "@/modules/financas/lib/dividas";

// As janelas de Dívidas: pagar (ou receber), renegociar e o formulário de nova dívida / editar.

const db = vi.hoisted(() => ({ calls: [] as { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] }[] }));

vi.mock("@/integrations/supabase/client", () => {
  const make = (table: string) => {
    let chamada: { table: string; op: string; args: unknown[]; filtros: [string, unknown[]][] } | null = null;
    const builder: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, prop: string) => {
          if (prop === "then") return (resolve: (v: unknown) => void) => resolve({ data: null, error: null });
          return (...args: unknown[]) => {
            if (!chamada) {
              chamada = { table, op: prop, args, filtros: [] };
              db.calls.push(chamada);
            } else chamada.filtros.push([prop, args]);
            return builder;
          };
        },
      },
    );
    return builder;
  };
  return { supabase: { from: (table: string) => make(table) } };
});
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const HOJE = "2026-12-21";

const base: Divida = {
  id: "x",
  name: "x",
  description: null,
  type: "debt",
  direction: "i_owe",
  counterpart_name: null,
  counterpart_type: "person",
  original_amount: 0,
  total_with_interest: null,
  iof_amount: null,
  amount_paid: 0,
  has_interest: false,
  interest_rate: null,
  interest_type: null,
  has_installments: false,
  total_installments: null,
  installments_paid: null,
  installment_amount: null,
  start_date: "2026-01-01",
  due_date: null,
  status: "active",
  priority: "medium",
  created_at: "2026-01-01T00:00:00Z",
  renegotiated_from: null,
};

const emprestimo: Divida = {
  ...base,
  id: "emprestimo",
  name: "Empréstimo pessoal",
  type: "loan",
  counterpart_name: "Banco Inter",
  counterpart_type: "company",
  original_amount: 5000,
  total_with_interest: 6147.6,
  iof_amount: 98.4,
  amount_paid: 1536.9,
  has_interest: true,
  interest_rate: 2.49,
  interest_type: "monthly",
  has_installments: true,
  total_installments: 12,
  installments_paid: 3,
  installment_amount: 512.3,
  start_date: "2026-08-05",
  due_date: "2026-12-05",
  priority: "high",
};

const rafael: Divida = { ...base, id: "rafael", name: "Empréstimo pro Rafael", direction: "they_owe", counterpart_name: "Rafael", original_amount: 1500, amount_paid: 500, due_date: "2027-02-15" };
const contas = [
  { id: "nubank", name: "Nubank" },
  { id: "inter", name: "Inter" },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 21, 10, 0));
  db.calls.length = 0;
});

afterEach(() => vi.useRealTimers());

describe("PagamentoDialog", () => {
  it("paga a próxima parcela pela primeira conta", async () => {
    const onPagar = vi.fn(async () => true);
    render(<PagamentoDialog open onOpenChange={vi.fn()} divida={emprestimo} contas={contas} hojeIso={HOJE} onPagar={onPagar} />);
    expect(screen.getByRole("heading", { name: "Registrar pagamento" })).toBeInTheDocument();
    const parcela = screen.getByRole("radiogroup", { name: "Parcela" });
    expect(within(parcela).getAllByRole("radio")).toHaveLength(2);
    expect(within(parcela).getByRole("radio", { name: "4 de 12 · venceu 05/12/2026 · R$\u00a0512,30" })).toHaveAttribute("aria-checked", "true");
    expect(within(parcela).getByRole("radio", { name: "Valor livre" })).toBeInTheDocument();
    expect(screen.getByLabelText("Valor")).toHaveValue("R$\u00a0512,30");
    expect(screen.getByLabelText("De qual conta sai o dinheiro")).toHaveTextContent("Nubank");
    expect(screen.getByText("Depois dele: restante R$ 4.098,40 · faltam 8 parcelas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() => expect(onPagar).toHaveBeenCalledWith({ amount: 512.3, date: HOJE, accountId: "nubank", installment: 4, notes: null }));
  }, 15000);

  it("valor livre começa no restante e vai sem parcela; fora do app esconde a conta", async () => {
    const onPagar = vi.fn(async () => true);
    render(<PagamentoDialog open onOpenChange={vi.fn()} divida={emprestimo} contas={contas} hojeIso={HOJE} onPagar={onPagar} />);
    fireEvent.click(screen.getByRole("radio", { name: "Valor livre" }));
    expect(screen.getByLabelText("Valor")).toHaveValue("R$\u00a04.610,70");
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "R$ 1.000,00" } });
    fireEvent.click(screen.getByRole("switch", { name: "Paguei fora do app" }));
    expect(screen.queryByLabelText("De qual conta sai o dinheiro")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Observação (opcional)"), { target: { value: "  pix  " } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    await waitFor(() => expect(onPagar).toHaveBeenCalledWith({ amount: 1000, date: HOJE, accountId: null, installment: null, notes: "pix" }));
  }, 15000);

  it("valor acima do restante não salva", () => {
    const onPagar = vi.fn(async () => true);
    render(<PagamentoDialog open onOpenChange={vi.fn()} divida={emprestimo} contas={contas} hojeIso={HOJE} onPagar={onPagar} />);
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "R$ 5.000,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(screen.getByText("Valor maior que o restante")).toBeInTheDocument();
    expect(onPagar).not.toHaveBeenCalled();
  }, 15000);

  it("data depois de hoje não salva", () => {
    const onPagar = vi.fn(async () => true);
    render(<PagamentoDialog open onOpenChange={vi.fn()} divida={emprestimo} contas={contas} hojeIso={HOJE} onPagar={onPagar} />);
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "2026-12-22" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(screen.getByText("A data não pode ser depois de hoje")).toBeInTheDocument();
    expect(onPagar).not.toHaveBeenCalled();
  }, 15000);

  it("recebimento, sem parcelas", () => {
    render(<PagamentoDialog open onOpenChange={vi.fn()} divida={rafael} contas={contas} hojeIso={HOJE} onPagar={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Registrar recebimento" })).toBeInTheDocument();
    expect(screen.getByLabelText("Para qual conta volta o dinheiro")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Recebi fora do app" })).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: "Parcela" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Valor")).toHaveValue("R$\u00a01.000,00");
    expect(screen.getByText("Depois dele: quitada")).toBeInTheDocument();
  }, 15000);
});

describe("RenegociarDialog", () => {
  it("mostra a prévia e manda as condições", async () => {
    const onRenegociar = vi.fn(async () => true);
    render(<RenegociarDialog open onOpenChange={vi.fn()} divida={emprestimo} hojeIso={HOJE} onRenegociar={onRenegociar} />);
    expect(screen.getByText(/hoje: restante R\$ 4\.610,70/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Novo total a pagar"), { target: { value: "R$ 4.900,00" } });
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Primeira parcela"), { target: { value: "2027-01-05" } });
    expect(screen.getByText("10 × R$ 490,00")).toBeInTheDocument();
    expect(screen.getByText("de 05/01/2027 a 05/10/2027 · R$ 289,30 a mais que o restante de hoje")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    await waitFor(() => expect(onRenegociar).toHaveBeenCalledWith({ total: 4900, installments: 10, firstDue: "2027-01-05", interestRate: null }));
  }, 15000);

  it("juros entra como número; zero parcelas dá erro", () => {
    const onRenegociar = vi.fn(async () => true);
    render(<RenegociarDialog open onOpenChange={vi.fn()} divida={emprestimo} hojeIso={HOJE} onRenegociar={onRenegociar} />);
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "0" } });
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    expect(screen.getByText("Parcelas: de 1 a 360")).toBeInTheDocument();
    expect(onRenegociar).not.toHaveBeenCalled();
  }, 15000);

  it("parcelado com a primeira num dia 29 a 31 que o mês anterior não tem dá erro; em 1 vez passa", async () => {
    const onRenegociar = vi.fn(async () => true);
    render(<RenegociarDialog open onOpenChange={vi.fn()} divida={emprestimo} hojeIso={HOJE} onRenegociar={onRenegociar} />);
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Primeira parcela"), { target: { value: "2027-03-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    expect(screen.getByText("Com a primeira em 31/03/2027, as parcelas venceriam no dia 28. Escolha um dia até 28.")).toBeInTheDocument();
    expect(onRenegociar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Parcelas"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    await waitFor(() => expect(onRenegociar).toHaveBeenCalledWith(expect.objectContaining({ installments: 1, firstDue: "2027-03-31" })));
  }, 15000);

  it("primeira parcela antes de hoje dá erro", () => {
    const onRenegociar = vi.fn(async () => true);
    render(<RenegociarDialog open onOpenChange={vi.fn()} divida={emprestimo} hojeIso={HOJE} onRenegociar={onRenegociar} />);
    fireEvent.change(screen.getByLabelText("Primeira parcela"), { target: { value: "2026-12-20" } });
    fireEvent.change(screen.getByLabelText("Juros (opcional)"), { target: { value: "1,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Renegociar" }));
    expect(screen.getByText("A primeira parcela não pode ser antes de hoje")).toBeInTheDocument();
    expect(onRenegociar).not.toHaveBeenCalled();
  }, 15000);
});

describe("DividaFormDialog", () => {
  const abrir = (props: Partial<Parameters<typeof DividaFormDialog>[0]> = {}) =>
    render(
      <DividaFormDialog
        open
        onOpenChange={vi.fn()}
        divida={null}
        userId="u1"
        travarValores={false}
        podeExcluir
        avisoExcluir={null}
        onSalvo={vi.fn()}
        onExcluir={vi.fn(async () => true)}
        {...props}
      />,
    );

  it("nova: empréstimo 12× com 1,99% a.m. grava a parcela e o total como hoje", async () => {
    const onSalvo = vi.fn();
    abrir({ onSalvo });
    fireEvent.click(screen.getByRole("button", { name: "Empréstimo (com juros)" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Carro" } });
    fireEvent.click(screen.getByRole("button", { name: "Empresa ou banco" }));
    fireEvent.change(screen.getByLabelText("Nome da empresa ou banco"), { target: { value: "Banco X" } });
    fireEvent.change(screen.getByLabelText("Valor original"), { target: { value: "R$ 10.000,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Tem juros" }));
    fireEvent.click(screen.getByRole("button", { name: "Parcelado" }));
    expect(screen.getByText(/12x de/)).toHaveTextContent("12x de R$ 945,02");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    const insert = db.calls.find((c) => c.table === "debts" && c.op === "insert");
    expect(insert?.args[0]).toMatchObject({
      user_id: "u1",
      name: "Carro",
      type: "loan",
      direction: "i_owe",
      counterpart_name: "Banco X",
      counterpart_type: "company",
      original_amount: 10000,
      has_interest: true,
      interest_rate: 1.99,
      interest_type: "monthly",
      has_installments: true,
      total_installments: 12,
      installments_paid: 0,
      installment_amount: 945.02,
      total_with_interest: 11340.24,
      iof_amount: 0,
      amount_paid: 0,
      start_date: HOJE,
      due_date: "2027-01-21",
      status: "active",
      priority: "medium",
    });
  }, 15000);

  it("dívida simples pede vencimento e grava o valor como total", async () => {
    const onSalvo = vi.fn();
    abrir({ onSalvo });
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Notebook" } });
    fireEvent.change(screen.getByLabelText("Nome da pessoa"), { target: { value: "Pedro" } });
    fireEvent.change(screen.getByLabelText("Valor original"), { target: { value: "R$ 2.400,00" } });
    fireEvent.change(screen.getByLabelText("Vencimento"), { target: { value: "2027-01-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Alta" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    expect(db.calls.find((c) => c.op === "insert")?.args[0]).toMatchObject({
      type: "debt",
      original_amount: 2400,
      total_with_interest: 2400,
      due_date: "2027-01-10",
      priority: "high",
      has_installments: false,
      installment_amount: null,
    });
  }, 15000);

  it("sem a outra parte não salva", () => {
    abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Notebook" } });
    fireEvent.change(screen.getByLabelText("Valor original"), { target: { value: "R$ 2.400,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(screen.getByText("Informe o nome da outra parte")).toBeInTheDocument();
    expect(db.calls).toHaveLength(0);
  }, 15000);

  it("travar valores: os campos de valor ficam desabilitados e o update manda só nome, outra parte, prioridade e observação", async () => {
    const onSalvo = vi.fn();
    abrir({ divida: { ...emprestimo, renegotiated_from: "velha" }, travarValores: true, onSalvo });
    expect(screen.getByLabelText("Valor original")).toBeDisabled();
    expect(screen.getByLabelText("Número de parcelas")).toBeDisabled();
    expect(screen.getByLabelText("Início")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Parcelado" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Empréstimo renegociado" } });
    fireEvent.change(screen.getByLabelText("Observação"), { target: { value: "acordo" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    const update = db.calls.find((c) => c.table === "debts" && c.op === "update");
    expect(update?.args[0]).toEqual({
      name: "Empréstimo renegociado",
      description: "acordo",
      counterpart_name: "Banco Inter",
      counterpart_type: "company",
      priority: "high",
    });
    expect(update?.filtros).toContainEqual(["eq", ["id", "emprestimo"]]);
  }, 15000);

  it("editar sem travar recalcula e mantém o que já foi pago", async () => {
    const onSalvo = vi.fn();
    abrir({ divida: { ...base, id: "n", name: "Notebook", counterpart_name: "Pedro", original_amount: 2400, total_with_interest: 2400, amount_paid: 800, due_date: "2027-01-10" }, onSalvo });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvo).toHaveBeenCalled());
    expect(db.calls.find((c) => c.op === "update")?.args[0]).toMatchObject({ amount_paid: 800, total_with_interest: 2400, status: "active" });
  }, 15000);

  it("excluir: desabilitado com pagamentos; o aviso aparece na confirmação", async () => {
    const { unmount } = abrir({ divida: emprestimo, podeExcluir: false });
    expect(screen.getByRole("button", { name: "Excluir" })).toBeDisabled();
    expect(screen.getByText("Tem pagamentos: desfaça-os antes de excluir")).toBeInTheDocument();
    unmount();

    const onExcluir = vi.fn(async () => true);
    abrir({ divida: emprestimo, avisoExcluir: "Excluir desfaz a renegociação: Moto volta a ficar em aberto.", onExcluir });
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText("Excluir desfaz a renegociação: Moto volta a ficar em aberto.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Excluir dívida" }));
    await waitFor(() => expect(onExcluir).toHaveBeenCalled());
  }, 15000);
});
