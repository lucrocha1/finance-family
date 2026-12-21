import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";

// Janelas dos investimentos: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Telas").

const invest = vi.hoisted(() => ({
  contribute: vi.fn(async () => ({})),
  redeem: vi.fn(async () => ({})),
  createRecurrence: vi.fn(async () => ({})),
}));
vi.mock("@/modules/financas/lib/invest", () => invest);
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { InvestmentMovementDialog } from "@/modules/financas/components/InvestmentMovementDialog";
import { AtualizarValoresDialog } from "@/modules/financas/components/investimentos/AtualizarValoresDialog";
import { EditarInvestimentoDialog } from "@/modules/financas/components/investimentos/EditarInvestimentoDialog";
import { NovoInvestimentoDialog } from "@/modules/financas/components/investimentos/NovoInvestimentoDialog";
import type { Investimento, Movimento, PontoValor } from "@/modules/financas/lib/carteira";

const HOJE = "2026-12-18";
const inv = (id: string, extra: Partial<Investimento> = {}): Investimento => ({
  id,
  name: id,
  type: "fixed_income",
  institution: null,
  notes: null,
  target_value: null,
  target_date: null,
  created_at: "2026-01-15T10:00:00Z",
  amount_invested: 0,
  current_value: 0,
  unrealized_pnl: 0,
  realized_gain_total: 0,
  ...extra,
});
const mov = (id: string, investment_id: string, kind: Movimento["kind"], amount: number, date: string): Movimento => ({
  id,
  investment_id,
  kind,
  amount,
  invested_delta: amount,
  realized_gain: 0,
  date,
  consolidated: true,
  consolidado_em: `${date}T10:00:00Z`,
  transaction_id: null,
  account_id: null,
  descricao: null,
});

describe("AtualizarValoresDialog", () => {
  const tesouro = inv("t", { name: "Tesouro Selic 2029", current_value: 32418.55, amount_invested: 30000 });
  const bitcoin = inv("b", { name: "Bitcoin", type: "crypto", current_value: 5312.8, amount_invested: 6000, unrealized_pnl: -687.2 });
  const fechado = inv("z", { name: "Encerrado" });
  const movimentos = [
    mov("t0", "t", "abertura", 29000, "2026-01-15"),
    mov("t1", "t", "aporte", 1000, "2026-12-05"),
    mov("b0", "b", "abertura", 6000, "2026-03-01"),
    // O encerrado já teve movimento: entrou e saiu tudo.
    mov("z0", "z", "abertura", 500, "2026-02-01"),
    mov("z1", "z", "resgate", 500, "2026-04-01"),
  ];
  const pontos: PontoValor[] = [{ id: "p", investment_id: "t", valor_em: "2026-11-30", valor: 31418.55, origem: "manual", updated_at: "2026-11-30T20:00:00Z", transaction_id: null }];
  const abrir = (extra: { somente?: string; onSalvar?: (d: string, i: { investmentId: string; valor: number }[]) => Promise<boolean> } = {}) => {
    const onSalvar = extra.onSalvar ?? vi.fn(async () => true);
    render(
      <AtualizarValoresDialog
        open
        onOpenChange={vi.fn()}
        investimentos={[tesouro, bitcoin, fechado]}
        movimentos={movimentos}
        pontos={pontos}
        fotos={[]}
        hojeIso={HOJE}
        somente={extra.somente}
        onSalvar={onSalvar}
      />,
    );
    return onSalvar;
  };

  it("uma linha por investimento aberto, com o último valor e o estimado na data", () => {
    abrir();
    expect(screen.getByLabelText("Valores de")).toHaveValue(HOJE);
    expect(screen.getByText(/último R\$\s31\.418,55 em 30\/11/)).toBeInTheDocument();
    expect(screen.getByText(/estimado R\$\s32\.418,55/)).toBeInTheDocument();
    expect(screen.getByText("sem valor conferido")).toBeInTheDocument();
    expect(screen.queryByText("Encerrado")).not.toBeInTheDocument();
  });
  it("a diferença compara com o estimado e só os preenchidos vão para salvar", async () => {
    const onSalvar = abrir();
    const salvar = screen.getByRole("button", { name: /Salvar/ });
    expect(salvar).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Valor de Tesouro Selic 2029"), { target: { value: "3254010" } });
    expect(screen.getByText("+R$ 121,55 · +0,4%")).toHaveClass("text-success");
    expect(screen.getByText("1 de 2 preenchidos")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar 1 valor" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalledWith(HOJE, [{ investmentId: "t", valor: 32540.1 }]));
  });
  it("data com ponto digitado vem preenchida; data antes do começo desabilita a linha", () => {
    abrir();
    fireEvent.change(screen.getByLabelText("Valores de"), { target: { value: "2026-11-30" } });
    expect(screen.getByLabelText("Valor de Tesouro Selic 2029")).toHaveValue("R$\u00a031.418,55");
    fireEvent.change(screen.getByLabelText("Valores de"), { target: { value: "2026-02-01" } });
    expect(screen.getByLabelText("Valor de Tesouro Selic 2029")).not.toBeDisabled();
    expect(screen.getByLabelText("Valor de Bitcoin")).toBeDisabled();
    expect(screen.getByText("começou em 01/03/2026")).toBeInTheDocument();
  });
  it("valor que veio preenchido e não mudou não é salvo de novo", () => {
    abrir();
    fireEvent.change(screen.getByLabelText("Valores de"), { target: { value: "2026-11-30" } });
    expect(screen.getByLabelText("Valor de Tesouro Selic 2029")).toHaveValue("R$\u00a031.418,55");
    expect(screen.getByRole("button", { name: /Salvar/ })).toBeDisabled();
    expect(screen.getByText("0 de 2 preenchidos")).toBeInTheDocument();
  });
  it("o valor que o app tinha (legado) não aparece como último valor conferido", () => {
    render(
      <AtualizarValoresDialog
        open
        onOpenChange={vi.fn()}
        investimentos={[bitcoin]}
        movimentos={movimentos}
        pontos={[{ id: "lg", investment_id: "b", valor_em: "2026-12-18", valor: 5312.8, origem: "legado", updated_at: "2026-12-18T10:00:00Z", transaction_id: null }]}
        fotos={[]}
        hojeIso={HOJE}
        onSalvar={vi.fn(async () => true)}
      />,
    );
    expect(screen.getByText("sem valor conferido")).toBeInTheDocument();
  });
  it("só um investimento, pela tela dele", () => {
    abrir({ somente: "t" });
    expect(screen.getByLabelText("Valor de Tesouro Selic 2029")).toBeInTheDocument();
    expect(screen.queryByLabelText("Valor de Bitcoin")).not.toBeInTheDocument();
  });
});

describe("NovoInvestimentoDialog", () => {
  const contas = [
    { id: "nubank", name: "Nubank" },
    { id: "inter", name: "Inter" },
  ];
  const abrir = () => {
    const onCriar = vi.fn(async () => true);
    render(<NovoInvestimentoDialog open onOpenChange={vi.fn()} contas={contas} hojeIso={HOJE} onCriar={onCriar} />);
    return onCriar;
  };
  it("já está aplicado: o valor de hoje começa igual ao aplicado e sai sem mexer em conta", async () => {
    const onCriar = abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "CDB Inter" } });
    fireEvent.change(screen.getByLabelText("Quanto aplicou"), { target: { value: "100000" } });
    expect(screen.getByLabelText("Quanto vale hoje")).toHaveValue("R$\u00a01.000,00");
    fireEvent.change(screen.getByLabelText("Quanto vale hoje"), { target: { value: "105000" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
    await waitFor(() =>
      expect(onCriar).toHaveBeenCalledWith(
        expect.objectContaining({ nome: "CDB Inter", tipo: "fixed_income", origem: "aplicado", aplicado: 1000, valeHoje: 1050, desde: HOJE, metaValor: null, metaData: null }),
      ),
    );
  });
  it("sai de uma conta agora: conta, valor e data do aporte", async () => {
    const onCriar = abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "PETR4" } });
    fireEvent.click(screen.getByRole("button", { name: "Ações" }));
    fireEvent.click(screen.getByRole("button", { name: "Sai de uma conta agora" }));
    fireEvent.change(screen.getByLabelText("Valor do aporte"), { target: { value: "50000" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
    await waitFor(() =>
      expect(onCriar).toHaveBeenCalledWith(expect.objectContaining({ nome: "PETR4", tipo: "stocks", origem: "conta", contaId: "nubank", valor: 500, data: HOJE })),
    );
  });
  it("não cria com o valor de hoje apagado", async () => {
    const onCriar = abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "CDB Inter" } });
    fireEvent.change(screen.getByLabelText("Quanto aplicou"), { target: { value: "100000" } });
    fireEvent.change(screen.getByLabelText("Quanto vale hoje"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
    expect(await screen.findByText("Informe quanto vale hoje")).toBeInTheDocument();
    expect(onCriar).not.toHaveBeenCalled();
  });
  it("valida o nome e a data da meta", async () => {
    const onCriar = abrir();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "X" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
    expect(await screen.findByText("Dê um nome com pelo menos 2 letras")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Reserva" } });
    fireEvent.change(screen.getByLabelText("Quanto aplicou"), { target: { value: "100000" } });
    fireEvent.change(screen.getByLabelText("Meta (opcional)"), { target: { value: "5000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar investimento" }));
    expect(await screen.findByText("Informe a data da meta")).toBeInTheDocument();
    expect(onCriar).not.toHaveBeenCalled();
  });
});

describe("EditarInvestimentoDialog", () => {
  const investimento = inv("t", { name: "Tesouro Selic 2029", institution: "Nubank" });
  it("não tem campos de valor; com aporte ou resgate, não deixa excluir", () => {
    render(<EditarInvestimentoDialog open onOpenChange={vi.fn()} investimento={investimento} podeExcluir={false} onSalvar={vi.fn(async () => true)} onExcluir={vi.fn(async () => true)} />);
    expect(screen.queryByLabelText(/Valor/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Excluir" })).toBeDisabled();
    expect(screen.getByText("Tem aportes ou resgates: desfaça-os antes de excluir.")).toBeInTheDocument();
  });
  it("salva os campos e exclui com confirmação", async () => {
    const onSalvar = vi.fn(async () => true);
    const onExcluir = vi.fn(async () => true);
    render(<EditarInvestimentoDialog open onOpenChange={vi.fn()} investimento={investimento} podeExcluir onSalvar={onSalvar} onExcluir={onExcluir} />);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Tesouro Selic 2031" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(onSalvar).toHaveBeenCalledWith({ name: "Tesouro Selic 2031", type: "fixed_income", institution: "Nubank", target_value: null, target_date: null, notes: null }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const alerta = await screen.findByRole("alertdialog");
    fireEvent.click(within(alerta).getByRole("button", { name: "Excluir investimento" }));
    await waitFor(() => expect(onExcluir).toHaveBeenCalled());
  });
});

describe("InvestmentMovementDialog", () => {
  it("resgate: valor de mercado vem preenchido e 'Resgatar tudo' põe o valor inteiro", async () => {
    render(
      <InvestmentMovementDialog
        open
        mode="resgate"
        investment={{ id: "t", name: "Tesouro", current_value: 32418.55 }}
        accounts={[{ id: "nubank", name: "Nubank" }]}
        onClose={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Quanto vale hoje")).toHaveValue("R$\u00a032.418,55");
    fireEvent.click(screen.getByRole("button", { name: "Resgatar tudo" }));
    expect(screen.getByLabelText("Valor a resgatar")).toHaveValue("R$\u00a032.418,55");
    fireEvent.click(screen.getByRole("button", { name: "Resgatar" }));
    await waitFor(() => expect(invest.redeem).toHaveBeenCalledWith({ investmentId: "t", accountId: "nubank", amount: 32418.55, marketValue: 32418.55 }));
  });
});
