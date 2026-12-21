import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { CompromissoDialog } from "@/modules/financas/components/agenda/CompromissoDialog";
import { PagarCompromissoDialog } from "@/modules/financas/components/agenda/PagarCompromissoDialog";

import { HOJE, compromisso, dados, internet, spotify } from "./agendaFixture";

// As janelas da Agenda: pagar (ou receber) um compromisso e o formulário de novo / editar.
const { contas, categorias } = dados();

// O jsdom não tem estes dois, que a lista do Radix usa.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

describe("PagarCompromissoDialog", () => {
  const abrir = (c = spotify, onPagar = vi.fn(async () => true)) => {
    render(<PagarCompromissoDialog open onOpenChange={vi.fn()} compromisso={c} contas={contas} categorias={categorias} hojeIso={HOJE} onPagar={onPagar} />);
    return onPagar;
  };

  it("pagar pela conta: os padrões do compromisso e o próximo", () => {
    const onPagar = abrir();
    expect(screen.getByRole("heading", { name: "Pagar compromisso" })).toBeInTheDocument();
    expect(screen.getByText("Spotify · todo mês · vence hoje, 21/12/2026")).toBeInTheDocument();
    expect(screen.getByLabelText("Valor")).toHaveValue("R$\u00a021,90");
    expect(screen.getByLabelText("Data do pagamento")).toHaveValue(HOJE);
    expect(screen.getByLabelText("De qual conta sai o dinheiro")).toHaveTextContent("Nubank");
    expect(screen.getByLabelText("Categoria")).toHaveTextContent("Assinaturas");
    expect(screen.getByText("Não mexe em conta: só marca o compromisso como pago.")).toBeInTheDocument();
    expect(screen.getByText("Vira uma transação paga em Transações, na categoria Assinaturas: sai do saldo da conta e entra nas despesas do mês.")).toBeInTheDocument();
    expect(screen.getByText("Próximo: 21/01/2027")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(onPagar).toHaveBeenCalledWith({ amount: 21.9, date: HOJE, accountId: "nubank", categoryId: "assinaturas", notes: null });
  });

  it("fora do app: some conta, categoria e observação", () => {
    const onPagar = abrir();
    fireEvent.change(screen.getByLabelText("Observação (opcional)"), { target: { value: "pix" } });
    fireEvent.click(screen.getByRole("switch", { name: "Paguei fora do app" }));
    expect(screen.queryByLabelText("De qual conta sai o dinheiro")).toBeNull();
    expect(screen.queryByLabelText("Categoria")).toBeNull();
    expect(screen.queryByLabelText("Observação (opcional)")).toBeNull();
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "R$ 23,50" } });
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(onPagar).toHaveBeenCalledWith({ amount: 23.5, date: HOJE, accountId: null, categoryId: null, notes: null });
  });

  it("sem categoria ou com data depois de hoje: erro e não chama", () => {
    const onPagar = abrir(compromisso({ id: "luz", description: "Conta de luz", amount: 200, due_date: "2026-12-10" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(screen.getByText("Escolha a categoria")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Data do pagamento"), { target: { value: "2026-12-22" } });
    fireEvent.click(screen.getByRole("switch", { name: "Paguei fora do app" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar pagamento" }));
    expect(screen.getByText("A data não pode ser depois de hoje")).toBeInTheDocument();
    expect(onPagar).not.toHaveBeenCalled();
    expect(screen.getByText("Conta de luz · venceu 10/12/2026")).toBeInTheDocument();
    expect(screen.queryByText(/^Próximo:/)).toBeNull();
  });

  it("a receber: entra na conta e nas receitas", () => {
    abrir(compromisso({ id: "sal", description: "Salário", amount: 6500, due_date: "2027-01-05", type: "receivable", recurrence: "monthly", recurrence_day: 5, category_id: "renda" }));
    expect(screen.getByRole("heading", { name: "Receber compromisso" })).toBeInTheDocument();
    expect(screen.getByLabelText("Para qual conta entra o dinheiro")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Recebi fora do app" })).toBeInTheDocument();
    expect(screen.getByLabelText("Categoria")).toHaveTextContent("Renda");
    expect(screen.getByText("Vira uma transação recebida em Transações, na categoria Renda: entra no saldo da conta e nas receitas do mês.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Registrar recebimento" })).toBeInTheDocument();
  });
});

describe("CompromissoDialog", () => {
  const abrir = (c: Parameters<typeof CompromissoDialog>[0]["compromisso"], extra: { onSalvar?: ReturnType<typeof vi.fn>; onExcluir?: ReturnType<typeof vi.fn> } = {}) => {
    const onSalvar = extra.onSalvar ?? vi.fn(async () => true);
    const onExcluir = extra.onExcluir ?? vi.fn(async () => true);
    render(
      <MemoryRouter>
        <CompromissoDialog open onOpenChange={vi.fn()} compromisso={c} categorias={categorias} hojeIso={HOJE} onSalvar={onSalvar} onExcluir={onExcluir} />
      </MemoryRouter>,
    );
    return { onSalvar, onExcluir };
  };

  it("novo: os textos, o próximo e o que grava", async () => {
    const { onSalvar } = abrir(null);
    expect(screen.getByRole("heading", { name: "Novo compromisso" })).toBeInTheDocument();
    expect(screen.getByText(/Uma conta que vence numa data, uma vez ou repetindo\. Com juros ou parcelas, use/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Dívidas & Empréstimos" })).toHaveAttribute("href", "/debts");
    for (const t of ["A pagar", "A receber", "Uma vez", "Toda semana", "Todo mês", "Todo ano"]) expect(screen.getByRole("button", { name: t })).toBeInTheDocument();
    expect(screen.getByText("É a categoria da transação que nasce quando você paga.")).toBeInTheDocument();
    expect(screen.getByText("Também avisa no celular.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "  Academia " } });
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "R$ 119,90" } });
    fireEvent.change(screen.getByLabelText("Vence em"), { target: { value: "2027-01-31" } });
    fireEvent.click(screen.getByRole("button", { name: "Todo mês" }));
    expect(screen.getByText("Ao pagar, o próximo é criado sozinho para 28/02/2027.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Vence em"), { target: { value: "2026-12-22" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Categoria" }));
    fireEvent.click(await screen.findByRole("option", { name: "Saúde" }));
    fireEvent.click(screen.getByRole("button", { name: "Criar compromisso" }));
    expect(onSalvar).toHaveBeenCalledWith({ description: "Academia", amount: 119.9, dueDate: "2026-12-22", type: "payable", recurrence: "monthly", categoryId: "saude" });
  }, 15000);

  it("sem descrição ou valor: erro e não grava", () => {
    const { onSalvar } = abrir(null);
    fireEvent.click(screen.getByRole("button", { name: "Criar compromisso" }));
    expect(screen.getByText("Informe a descrição")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "IPVA" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar compromisso" }));
    expect(screen.getByText("Informe o valor")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("editar um pago: aviso e excluir mantém o pagamento", async () => {
    const { onSalvar, onExcluir } = abrir(internet);
    expect(screen.getByRole("heading", { name: "Editar compromisso" })).toBeInTheDocument();
    expect(screen.getByLabelText("Descrição")).toHaveValue("Internet");
    expect(screen.getByText("Já foi pago: mudar aqui não mexe no pagamento feito.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(onSalvar).toHaveBeenCalledWith({ description: "Internet", amount: 119.9, dueDate: "2026-12-10", type: "payable", recurrence: "monthly", categoryId: null });
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText(/O pagamento já feito continua em Transações\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Excluir compromisso" }));
    await waitFor(() => expect(onExcluir).toHaveBeenCalled());
  });

  it("excluir um em aberto: sem a frase do pagamento", async () => {
    abrir(spotify);
    expect(screen.queryByText(/Já foi pago/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(screen.queryByText(/O pagamento já feito continua/)).toBeNull();
  });
});
