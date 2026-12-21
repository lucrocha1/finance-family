import { readFileSync } from "node:fs";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { ParcelasInput } from "@/modules/financas/components/transacoes/ParcelasInput";
import { RepasseDialog } from "@/modules/financas/components/transacoes/RepasseDialog";
import { RepassesView } from "@/modules/financas/components/transacoes/RepassesView";
import { agruparRepasses, type RepasseTx } from "@/modules/financas/lib/repasses";
import { PlanejadasView } from "@/modules/financas/components/transacoes/PlanejadasView";
import { FiltroMenu } from "@/modules/financas/components/transacoes/TransacoesFiltros";
import { TransacoesResumo } from "@/modules/financas/components/transacoes/TransacoesResumo";
import { TransacoesTabela } from "@/modules/financas/components/transacoes/TransacoesTabela";
import type { PlannedItemRow } from "@/modules/financas/lib/plannedItems";
import type { TransactionRow } from "@/modules/financas/lib/transacoes";

// A tela de Transações reorganizada: docs/superpowers/specs/2026-12-16-flow-financas-transacoes-design.md.

const tx = (over: Partial<TransactionRow>): TransactionRow => ({
  id: "x",
  user_id: "u",
  category_id: null,
  card_id: null,
  description: "X",
  amount: 10,
  type: "expense",
  status: "paid",
  date: "2026-12-16",
  ...over,
});

const row = (name: RegExp) => screen.getByRole("row", { name });

// O primeiro getByRole("row") de um arquivo leva uns 4,7 s no jsdom: os testes que pagam esse custo ganham folga.
const LENTO = { timeout: 15_000 };

describe("TransacoesResumo", () => {
  it("mostra os quatro números do mês", () => {
    render(
      <TransacoesResumo
        income={9400}
        expense={10524.65}
        result={-1124.65}
        saldo={{ label: "Saldo previsto em 31/12", value: 9215.1, showToday: true }}
        bankBalance={12480.35}
        filtered={false}
      />,
    );
    expect(screen.getByText("Receitas")).toBeInTheDocument();
    expect(screen.getByText("R$ 9.400,00")).toHaveClass("text-success");
    expect(screen.getByText("R$ 10.524,65")).toHaveClass("text-destructive");
    expect(screen.getByText("Resultado do mês")).toBeInTheDocument();
    expect(screen.getByText("-R$ 1.124,65")).toHaveClass("text-destructive");
    expect(screen.getByText("Saldo previsto em 31/12")).toBeInTheDocument();
    expect(screen.getByText("R$ 9.215,10")).toBeInTheDocument();
    expect(screen.getByText(/hoje/)).toHaveTextContent("hoje R$ 12.480,35");
    expect(screen.queryByText("Com filtros")).not.toBeInTheDocument();
  });

  it("num mês passado não fala de hoje; com filtro, avisa", () => {
    render(
      <TransacoesResumo
        income={100}
        expense={50}
        result={50}
        saldo={{ label: "Saldo atual", value: 12480.35, showToday: false }}
        bankBalance={12480.35}
        filtered
      />,
    );
    expect(screen.getByText("+R$ 50,00")).toHaveClass("text-success");
    expect(screen.getByText("Saldo atual")).toBeInTheDocument();
    expect(screen.queryByText(/hoje/)).not.toBeInTheDocument();
    expect(screen.getByText("Com filtros")).toBeInTheDocument();
  });
});

describe("PlanejadasView", () => {
  const item = (over: Partial<PlannedItemRow>): PlannedItemRow => ({
    id: "p",
    user_id: "u",
    kind: "expense",
    description: "Item",
    amount: 100,
    category_id: null,
    account_id: null,
    notes: null,
    target_date: null,
    priority: "medium",
    created_at: "2026-12-01T10:00:00Z",
    ...over,
  });
  const itens = [
    item({ id: "1", description: "Notebook novo", amount: 7500, target_date: "2027-03-15", priority: "high", created_at: "2026-12-04T10:00:00Z" }),
    item({ id: "2", description: "Viagem de fim de ano", amount: 4200, target_date: "2027-12-20", created_at: "2026-12-03T10:00:00Z" }),
    item({ id: "3", description: "Curso de francês", amount: 2400, created_at: "2026-12-02T10:00:00Z" }),
    item({ id: "4", description: "Venda da bicicleta", amount: 1800, kind: "income", priority: "low", created_at: "2026-12-01T10:00:00Z" }),
  ];

  it("resume, lista e filtra as planejadas", LENTO, () => {
    const onSchedule = vi.fn();
    render(<PlanejadasView items={itens} onSchedule={onSchedule} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Despesas planejadas")).toBeInTheDocument();
    expect(screen.getByText("R$ 14.100,00")).toBeInTheDocument();
    expect(screen.getByText("-R$ 12.300,00")).toHaveClass("text-destructive");
    // No celular o "-" não pode ficar numa linha e o valor na outra.
    expect(screen.getByText("-R$ 12.300,00")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("R$ 14.100,00")).toHaveClass("whitespace-nowrap");
    expect(screen.getByText("Próximo alvo")).toBeInTheDocument();
    expect(within(row(/Curso de francês/)).getByText("Sem data")).toBeInTheDocument();
    // Descrição longa aparece inteira (quebra a linha), como na tela antiga.
    expect(screen.getByRole("rowheader", { name: "Viagem de fim de ano" })).not.toHaveClass("truncate");
    fireEvent.click(within(row(/Notebook novo/)).getByRole("button", { name: "Agendar Notebook novo" }));
    expect(onSchedule).toHaveBeenCalledWith(itens[0]);
    fireEvent.click(screen.getByRole("button", { name: "Receitas" }));
    expect(screen.queryByRole("row", { name: /Notebook novo/ })).not.toBeInTheDocument();
    expect(row(/Venda da bicicleta/)).toBeInTheDocument();
  });

  it("sem planejadas, o aviso de vazio", () => {
    render(<PlanejadasView items={[]} onSchedule={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
    expect(screen.getByText("Nenhuma transação planejada")).toBeInTheDocument();
  });
});

describe("FiltroMenu", () => {
  const opcoes = [
    { value: "paid", label: "Pago" },
    { value: "overdue", label: "Atrasado" },
  ];

  it("mostra o nome do filtro em 'todas' e o valor quando há escolha", () => {
    const { rerender } = render(<FiltroMenu label="Situação" allLabel="Todas" value="all" onChange={() => {}} options={opcoes} />);
    expect(screen.getByRole("combobox", { name: "Situação" })).toHaveTextContent(/^Situação$/);
    rerender(<FiltroMenu label="Situação" allLabel="Todas" value="overdue" onChange={() => {}} options={opcoes} />);
    expect(screen.getByRole("combobox", { name: "Situação" })).toHaveTextContent("Situação: Atrasado");
  });
});

describe("TransacoesTabela", () => {
  const rows: TransactionRow[] = [
    tx({ id: "1", description: "Mercado", amount: 312.45, status: "pending", card_id: "c1", cards: { id: "c1", name: "XP" }, categories: { id: "k1", name: "Alimentação" } }),
    tx({ id: "2", description: "Conta de luz", amount: 214.37, status: "pending", date: "2026-12-10", account_id: "a1", accounts: { id: "a1", name: "Itaú" }, categories: { id: "k2", name: "Moradia" } }),
    tx({ id: "3", description: "Notebook (3/10)", amount: 420, status: "pending", card_id: "c2", cards: { id: "c2", name: "Nubank" }, is_installment: true, installment_current: 3, installment_total: 10, date: "2026-12-15" }),
    tx({ id: "4", description: "Fatura do Nubank", amount: 2105.3, is_invoice_payment: true, account_id: "a1", accounts: { id: "a1", name: "Itaú" }, date: "2026-12-15" }),
    tx({ id: "5", description: "Aporte · Tesouro Selic", amount: 1000, type: "transfer", investment_id: "i1", transfer_direction: "out", date: "2026-12-14" }),
    tx({ id: "6", description: "Freelance", amount: 700, type: "income", account_id: "a1", accounts: { id: "a1", name: "Itaú" }, categories: { id: "k3", name: "Freelance" } }),
    tx({ id: "7", description: "Internet", amount: 119.9, is_recurring: true, account_id: "a1", date: "2026-12-10" }),
  ];

  const renderTabela = () => {
    const handlers = { onOpen: vi.fn(), onEdit: vi.fn(), onPay: vi.fn(), onDelete: vi.fn(), onPage: vi.fn() };
    render(
      <MemoryRouter>
        <TransacoesTabela rows={rows} todayIso="2026-12-16" total={86} startIndex={0} endIndex={20} page={1} pageCount={5} {...handlers} />
      </MemoryRouter>,
    );
    return handlers;
  };

  it("compra no cartão fica pendente e sem o botão de pagar", () => {
    renderTabela();
    const mercado = row(/Mercado/);
    expect(within(mercado).getByText("Pendente")).toBeInTheDocument();
    expect(within(mercado).getByText("XP")).toBeInTheDocument();
    expect(within(mercado).queryByRole("button", { name: /como paga/ })).not.toBeInTheDocument();
  });

  it("conta vencida aparece atrasada e pode ser paga", () => {
    const { onPay, onOpen } = renderTabela();
    const luz = row(/Conta de luz/);
    expect(within(luz).getByText("Atrasado")).toBeInTheDocument();
    fireEvent.click(within(luz).getByRole("button", { name: "Marcar Conta de luz como paga" }));
    expect(onPay).toHaveBeenCalledWith(rows[1]);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("a parcela mostra o (3/10) uma vez só", () => {
    renderTabela();
    const notebook = row(/Notebook/);
    expect(within(notebook).getByText("Notebook")).toBeInTheDocument();
    expect(within(notebook).getAllByText("(3/10)")).toHaveLength(1);
  });

  it("pagamento de fatura e aporte saem sem sinal; o aporte leva à tela do investimento", LENTO, () => {
    renderTabela();
    const fatura = row(/Fatura do Nubank/);
    expect(within(fatura).getByText("Pagamento de fatura")).toBeInTheDocument();
    expect(within(fatura).getByText("R$ 2.105,30")).toBeInTheDocument();
    const aporte = row(/Aporte/);
    expect(within(aporte).getByText("R$ 1.000,00")).toBeInTheDocument();
    expect(within(aporte).getByRole("link", { name: /Investimento/ })).toHaveAttribute("href", "/investments/i1");
  });

  it("receita em verde com +, recorrente com selo, clique na linha abre", LENTO, () => {
    const { onOpen, onEdit } = renderTabela();
    expect(screen.getByText("+R$ 700,00")).toHaveClass("text-success");
    expect(within(row(/Internet/)).getByText("Recorrente")).toBeInTheDocument();
    fireEvent.click(row(/Freelance/));
    expect(onOpen).toHaveBeenCalledWith(rows[5]);
    fireEvent.click(within(row(/Freelance/)).getByRole("button", { name: "Editar Freelance" }));
    expect(onEdit).toHaveBeenCalledWith(rows[5]);
  });

  it("rodapé com a página", () => {
    const { onPage } = renderTabela();
    expect(screen.getByText("Mostrando 1–20 de 86")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Próxima" }));
    expect(onPage).toHaveBeenCalledWith(2);
  });
});

describe("TransacoesTabela com repasse", () => {
  const rows: TransactionRow[] = [
    tx({ id: "g", description: "Moletom", amount: 600, account_id: "a1", accounts: { id: "a1", name: "Itaú" }, repasse_id: "r1", repasse_pessoa: "Mãe" }),
    tx({ id: "d", description: "Jantar (1/2)", amount: 50, type: "income", status: "pending", date: "2027-01-10", account_id: "a1", accounts: { id: "a1", name: "Itaú" }, repasse_id: "r2", repasse_pessoa: "João" }),
  ];

  const renderTabela = () => {
    const handlers = { onOpen: vi.fn(), onEdit: vi.fn(), onPay: vi.fn(), onDelete: vi.fn(), onPage: vi.fn() };
    render(
      <MemoryRouter>
        <TransacoesTabela rows={rows} todayIso="2026-12-17" total={2} startIndex={0} endIndex={2} page={1} pageCount={1} {...handlers} />
      </MemoryRouter>,
    );
    return handlers;
  };

  it("o gasto mostra Repasse · pessoa na categoria e o valor em cinza claro com o sinal", () => {
    renderTabela();
    const gasto = row(/Moletom/);
    expect(within(gasto).getByText("Repasse · Mãe")).toBeInTheDocument();
    expect(within(gasto).queryByText("Sem categoria")).not.toBeInTheDocument();
    expect(within(gasto).queryByText("Devolução")).not.toBeInTheDocument();
    expect(within(gasto).getByText("-R$ 600,00")).toHaveClass("text-foreground/80");
  });

  it("a devolução leva o selo, o + em cinza claro e pode ser marcada como recebida", () => {
    const { onPay } = renderTabela();
    const devolucao = row(/Jantar/);
    expect(within(devolucao).getByText("Devolução")).toBeInTheDocument();
    expect(within(devolucao).getByText("Repasse · João")).toBeInTheDocument();
    expect(within(devolucao).getByText("+R$ 50,00")).toHaveClass("text-foreground/80");
    fireEvent.click(within(devolucao).getByRole("button", { name: "Marcar Jantar como recebida" }));
    expect(onPay).toHaveBeenCalledWith(rows[1]);
  });
});

describe("TransacoesTabela com pagamento de dívida", () => {
  const rows: TransactionRow[] = [
    tx({ id: "pd", description: "Pagamento de dívida — Empréstimo pessoal", amount: 512.3, account_id: "a1", accounts: { id: "a1", name: "Itaú" } }),
    tx({ id: "comum", description: "Padaria", amount: 20, account_id: "a1", accounts: { id: "a1", name: "Itaú" } }),
  ];

  it("a linha do pagamento leva à dívida e não tem editar nem excluir", () => {
    const handlers = { onOpen: vi.fn(), onEdit: vi.fn(), onPay: vi.fn(), onDelete: vi.fn(), onPage: vi.fn() };
    render(
      <MemoryRouter>
        <TransacoesTabela
          rows={rows}
          todayIso="2026-12-21"
          total={2}
          startIndex={0}
          endIndex={2}
          page={1}
          pageCount={1}
          dividaDaTransacao={new Map([["pd", "d1"]])}
          {...handlers}
        />
      </MemoryRouter>,
    );
    const pagamento = row(/Pagamento de dívida/);
    expect(within(pagamento).getByRole("link", { name: /Dívida/ })).toHaveAttribute("href", "/debts/d1");
    expect(within(pagamento).queryByRole("button", { name: /Editar/ })).not.toBeInTheDocument();
    expect(within(pagamento).queryByRole("button", { name: /Excluir/ })).not.toBeInTheDocument();
    fireEvent.click(pagamento);
    expect(handlers.onOpen).toHaveBeenCalledWith(rows[0]);
    expect(within(row(/Padaria/)).getByRole("button", { name: "Editar Padaria" })).toBeInTheDocument();
  });

  it("a tela lê a dívida de cada pagamento e abre a dívida no clique", () => {
    const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");
    expect(fonte).toMatch(/from\("debt_payments"\)\.select\("transaction_id, debt_id"\)/);
    expect(fonte).toMatch(/navigate\(`\/debts\/\$\{/);
    expect(fonte).toMatch(/dividaDaTransacao=\{dividaDaTransacao\}/);
  });
});

describe("pagamento de compromisso da Agenda", () => {
  const rows = [
    tx({ id: "pc", description: "Spotify", amount: 21.9, status: "paid", account_id: "a1", accounts: { id: "a1", name: "Nubank" } }),
    tx({ id: "comum", description: "Padaria", amount: 20, account_id: "a1", accounts: { id: "a1", name: "Itaú" } }),
  ];

  it("a linha do pagamento leva à Agenda no dia do compromisso e não tem editar nem excluir", () => {
    const handlers = { onOpen: vi.fn(), onEdit: vi.fn(), onPay: vi.fn(), onDelete: vi.fn(), onPage: vi.fn() };
    render(
      <MemoryRouter>
        <TransacoesTabela
          rows={rows}
          todayIso="2026-12-21"
          total={2}
          startIndex={0}
          endIndex={2}
          page={1}
          pageCount={1}
          compromissoDaTransacao={new Map([["pc", "2026-12-21"]])}
          {...handlers}
        />
      </MemoryRouter>,
    );
    const pagamento = row(/Spotify/);
    expect(within(pagamento).getByRole("link", { name: /Agenda/ })).toHaveAttribute("href", "/schedule?dia=2026-12-21");
    expect(within(pagamento).queryByRole("button", { name: /Editar/ })).not.toBeInTheDocument();
    expect(within(pagamento).queryByRole("button", { name: /Excluir/ })).not.toBeInTheDocument();
    fireEvent.click(pagamento);
    expect(handlers.onOpen).toHaveBeenCalledWith(rows[0]);
  });

  it("a tela lê o compromisso de cada pagamento e abre a Agenda no clique", () => {
    const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");
    expect(fonte).toMatch(/from\("scheduled_payments"\)\.select\("transaction_id, due_date"\)/);
    expect(fonte).toMatch(/navigate\(`\/schedule\?dia=\$\{/);
    expect(fonte).toMatch(/compromissoDaTransacao=\{compromissoDaTransacao\}/);
  });
});

describe("repasse na edição e na exclusão", () => {
  const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");

  it("a linha de repasse salva sem categoria; a comum continua exigindo", () => {
    expect(fonte).toMatch(/makeFormSchema\(Boolean\(editing\), editandoRepasse\)/);
    expect(fonte).toMatch(/!semCategoria && !values\.categoryId/);
    expect(fonte).toMatch(/const temCategoria = editandoRepasse \|\| Boolean\(categoryId\)/);
  });

  it("a edição troca a Categoria pela nota do repasse", () => {
    expect(fonte).toMatch(/formType !== "transfer" && !editandoRepasse && \(/);
    expect(fonte).toContain("Fica fora do resultado do mês.");
  });

  it("excluir o gasto apaga o repasse inteiro; a devolução sai sozinha", () => {
    expect(fonte).toMatch(/deleteTarget\.repasse_id && deleteTarget\.type === "expense"/);
    expect(fonte).toMatch(/\.eq\("repasse_id", deleteTarget\.repasse_id\)/);
    expect(fonte).toContain("Exclui o repasse inteiro");
    expect(fonte).toContain("Exclui só esta devolução");
  });

  it("o CSV leva Repasse · pessoa na categoria", () => {
    expect(fonte).toMatch(/tx\.repasse_id \? `Repasse · \$\{tx\.repasse_pessoa/);
  });

  it("as classes do formulário vêm de formulario.ts", () => {
    expect(fonte).toMatch(/from "@\/modules\/financas\/components\/transacoes\/formulario"/);
    expect(fonte).not.toMatch(/^const campo = /m);
  });
});

describe("RepasseDialog", () => {
  const accounts = [
    { id: "itau", name: "Itaú" },
    { id: "inter", name: "Inter" },
  ];
  const cards = [{ id: "c1", name: "Nubank" }];

  const renderDialog = (over: Partial<Parameters<typeof RepasseDialog>[0]> = {}) => {
    const onSave = vi.fn().mockResolvedValue(true);
    const onOpenChange = vi.fn();
    render(
      <RepasseDialog open onOpenChange={onOpenChange} accounts={accounts} cards={cards} amigos={["João", "Pedro"]} todayIso="2026-12-17" onSave={onSave} {...over} />,
    );
    return { onSave, onOpenChange };
  };
  const salvar = () => screen.getByRole("button", { name: "Salvar" });
  const preencher = () => {
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "60000" } });
    fireEvent.change(screen.getByLabelText("O que foi"), { target: { value: "Moletom" } });
  };

  it("começa em Mãe e de uma vez, com a volta daqui a um mês", () => {
    renderDialog();
    expect(screen.getByRole("button", { name: "Mãe" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "De uma vez" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByLabelText("Nome do amigo")).not.toBeInTheDocument();
    preencher();
    expect(screen.getByText(/Volta R\$\s600,00 de uma vez em 17\/01\/2027/)).toBeInTheDocument();
  });

  it("Salvar só com valor e o que foi", () => {
    renderDialog();
    expect(salvar()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Valor"), { target: { value: "60000" } });
    expect(salvar()).toBeDisabled();
    fireEvent.change(screen.getByLabelText("O que foi"), { target: { value: "Moletom" } });
    expect(salvar()).toBeEnabled();
  });

  it("Amigo pede o nome e mostra os já usados; tocar num preenche", () => {
    renderDialog();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Amigo" }));
    expect(screen.getByLabelText("Nome do amigo")).toHaveValue("");
    expect(salvar()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Pedro" }));
    expect(screen.getByLabelText("Nome do amigo")).toHaveValue("Pedro");
    expect(salvar()).toBeEnabled();
  });

  it("Em parcelas mostra o número de parcelas e a dica com as datas", () => {
    renderDialog();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Em parcelas" }));
    expect(screen.getByLabelText("Número de parcelas")).toHaveValue(2);
    expect(screen.getByText(/2× de R\$\s300,00 · 17\/01 e 17\/02/)).toBeInTheDocument();
  });

  it("sem cartão cadastrado não pergunta Conta ou Cartão", () => {
    renderDialog({ cards: [] });
    expect(screen.queryByRole("group", { name: "Pagar com" })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Conta" })).toBeInTheDocument();
  });

  it("Salvar manda a pessoa, os centavos, a origem, a devolução e a conta de volta, e fecha", async () => {
    const { onSave, onOpenChange } = renderDialog();
    preencher();
    fireEvent.click(salvar());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSave).toHaveBeenCalledWith({
      pessoa: "Mãe",
      descricao: "Moletom",
      amountCents: 60000,
      dataGasto: "2026-12-17",
      pagarCom: { tipo: "account", accountId: "itau" },
      devolve: { modo: "uma", data: "2027-01-17" },
      contaVolta: "itau",
    });
  });

  it("no cartão, a nota da fatura aparece e a volta cai na primeira conta", async () => {
    const { onSave } = renderDialog();
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Cartão" }));
    expect(screen.getByText(/Entra na fatura do Nubank/)).toBeInTheDocument();
    fireEvent.click(salvar());
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ pagarCom: { tipo: "card", cardId: "c1" }, contaVolta: "itau" });
  });

  it("se salvar falhar, o formulário fica aberto", async () => {
    const { onOpenChange } = renderDialog({ onSave: vi.fn().mockResolvedValue(false) });
    preencher();
    fireEvent.click(salvar());
    await waitFor(() => expect(salvar()).toBeEnabled());
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("RepassesView", () => {
  const linha = (over: Partial<RepasseTx>): RepasseTx => ({
    ...tx({ amount: 600, date: "2026-12-17" }),
    repasse_id: "r1",
    repasse_pessoa: "Mãe",
    ...over,
  });
  const rows: RepasseTx[] = [
    linha({ id: "g1", description: "Moletom" }),
    linha({ id: "d1", type: "income", status: "pending", amount: 200, date: "2027-01-10", description: "Moletom (1/3)" }),
    linha({ id: "d2", type: "income", status: "pending", amount: 200, date: "2027-02-10", description: "Moletom (2/3)" }),
    linha({ id: "d3", type: "income", status: "pending", amount: 200, date: "2027-03-10", description: "Moletom (3/3)" }),
    linha({ id: "g2", repasse_id: "r2", description: "Gasto concurso", amount: 250, date: "2026-11-20" }),
    linha({ id: "e1", repasse_id: "r2", type: "income", status: "paid", amount: 200, date: "2026-11-25", description: "Gasto concurso (1/2)" }),
    linha({ id: "e2", repasse_id: "r2", type: "income", status: "pending", amount: 50, date: "2026-12-10", description: "Gasto concurso (2/2)" }),
    linha({ id: "g3", repasse_id: "r3", repasse_pessoa: "João", description: "Jantar", amount: 100, date: "2026-12-14" }),
    linha({ id: "j1", repasse_id: "r3", repasse_pessoa: "João", type: "income", status: "pending", amount: 100, date: "2026-12-20", description: "Jantar" }),
    linha({ id: "g4", repasse_id: "r4", repasse_pessoa: "Pai", description: "Remédio", amount: 420, date: "2026-10-02" }),
    linha({ id: "p1", repasse_id: "r4", repasse_pessoa: "Pai", type: "income", status: "paid", amount: 420, date: "2026-12-05", description: "Remédio" }),
  ];
  const repasses = agruparRepasses(rows, "2026-12-17");

  const renderView = (over: Partial<Parameters<typeof RepassesView>[0]> = {}) => {
    const handlers = { onNovo: vi.fn(), onReceber: vi.fn(), onEditar: vi.fn(), onExcluir: vi.fn() };
    render(<RepassesView repasses={repasses} todayIso="2026-12-17" erro={false} {...handlers} {...over} />);
    return handlers;
  };

  it("o resumo mostra o que falta receber (dado, em ciano) e o recebido no mês", () => {
    renderView();
    const resumo = screen.getByRole("region", { name: "Resumo dos repasses" });
    expect(within(resumo).getByText("R$ 750,00")).toHaveClass("text-data");
    expect(within(resumo).getByText(/de Mãe e João · próxima devolução em/)).toBeInTheDocument();
    expect(within(resumo).getByText("Recebido em dezembro")).toBeInTheDocument();
    expect(within(resumo).getByText("R$ 420,00", { selector: "[data-recebido]" })).toBeInTheDocument();
  });

  it("um cartão por pessoa: atrasada em vermelho, em dia em verde, amigo com selo", () => {
    renderView();
    const mae = screen.getByRole("article", { name: "Mãe" });
    expect(within(mae).getByText("R$ 650,00")).toBeInTheDocument();
    expect(within(mae).getByText("1 atrasada")).toHaveClass("text-destructive");
    expect(within(screen.getByRole("article", { name: "Pai" })).getByText("em dia")).toHaveClass("text-success");
    expect(within(screen.getByRole("article", { name: "João" })).getByText("amigo")).toBeInTheDocument();
  });

  it("em aberto: a próxima devolução, i de N ou de uma vez, atrasada, e o Recebi", () => {
    const { onReceber, onEditar, onExcluir } = renderView();
    const lista = screen.getByRole("region", { name: "Repasses" });
    expect(within(lista).queryByText("Remédio")).not.toBeInTheDocument();
    const moletom = within(lista).getByRole("row", { name: /Moletom/ });
    expect(within(moletom).getByText(/1 de 3/)).toBeInTheDocument();
    expect(within(within(lista).getByRole("row", { name: /Jantar/ })).getByText(/de uma vez/)).toBeInTheDocument();
    const concurso = within(lista).getByRole("row", { name: /Gasto concurso/ });
    expect(within(concurso).getByText("Atrasada")).toBeInTheDocument();
    expect(within(concurso).getByText(/2 de 2/)).toBeInTheDocument();
    fireEvent.click(within(moletom).getByRole("button", { name: "Marcar devolução de Moletom como recebida" }));
    expect(onReceber).toHaveBeenCalledWith(rows[1]);
    fireEvent.click(within(moletom).getByRole("button", { name: "Editar Moletom" }));
    expect(onEditar).toHaveBeenCalledWith(repasses[0]);
    fireEvent.click(within(moletom).getByRole("button", { name: "Excluir Moletom" }));
    expect(onExcluir).toHaveBeenCalledWith(repasses[0]);
  });

  it("Quitados mostra só os que voltaram inteiros, sem o Recebi", () => {
    renderView();
    fireEvent.click(screen.getByRole("button", { name: /Quitados/ }));
    const lista = screen.getByRole("region", { name: "Repasses" });
    const remedio = within(lista).getByRole("row", { name: /Remédio/ });
    expect(within(remedio).getByText("Quitado")).toBeInTheDocument();
    expect(within(remedio).queryByRole("button", { name: /como recebida/ })).not.toBeInTheDocument();
    expect(within(lista).queryByText("Moletom")).not.toBeInTheDocument();
  });

  it("sem repasses: estado vazio com Novo repasse", () => {
    const { onNovo } = renderView({ repasses: [] });
    expect(screen.getByText("Nenhum repasse ainda")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Novo repasse/ }));
    expect(onNovo).toHaveBeenCalled();
  });

  it("se a consulta falhar, mostra um aviso no lugar", () => {
    renderView({ repasses: [], erro: true });
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível carregar os repasses");
    expect(screen.queryByText("Nenhum repasse ainda")).not.toBeInTheDocument();
  });
});

describe("botão Repasse na tela", () => {
  const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");

  it("fica entre Exportar CSV e Nova transação e grava as linhas do montarRepasse", () => {
    expect(fonte).toMatch(/Exportar CSV[\s\S]*<HandCoins \/>\s*Repasse\s*<\/Button>[\s\S]*Nova transação/);
    expect(fonte).toMatch(/\.insert\(montarRepasse\(/);
  });
  it("a aba Repasses tem a contagem dos em aberto e o Novo repasse no topo", () => {
    expect(fonte).toMatch(/value: "repasses"/);
    expect(fonte).toMatch(/repassesEmAberto > 0/);
    expect(fonte).toMatch(/<RepassesView/);
    expect(fonte).toMatch(/Novo repasse/);
  });
});

describe("formulário de transação", () => {
  const fonte = readFileSync("src/modules/financas/pages/Transactions.tsx", "utf8");

  it("segue o desenho: Pagar com, Quando em pílulas e a nota do cartão", () => {
    for (const texto of ["Pagar com", "Uma vez", "Repete", "Parcelado", "Na fatura."]) expect(fonte).toContain(texto);
    expect(fonte).not.toMatch(/Switch\s+checked=\{isRecurring\}/);
    expect(fonte).not.toMatch(/Switch\s+checked=\{isInstallment\}/);
  });

  it("a conta das parcelas embaixo do valor só aparece ao criar (na edição o valor é de uma parcela)", () => {
    expect(fonte).toMatch(/!editing && quando === "installments" && amountCents > 0 &&/);
  });

  it("menu sem escolha mostra o placeholder (valor vazio, não \"none\")", () => {
    expect(fonte).not.toMatch(/value=\{\w+ \|\| "none"\}/);
  });
});

describe("ParcelasInput", () => {
  const Campo = ({ onChange }: { onChange: (n: number) => void }) => {
    const [n, setN] = useState(2);
    return <ParcelasInput value={n} onChange={(v) => { onChange(v); setN(v); }} />;
  };

  it("deixa digitar 10: o 1 sozinho não vira 2 no meio", () => {
    const onChange = vi.fn();
    render(<Campo onChange={onChange} />);
    const campo = screen.getByRole("spinbutton", { name: "Número de parcelas" });
    fireEvent.change(campo, { target: { value: "1" } });
    expect(campo).toHaveValue(1);
    fireEvent.change(campo, { target: { value: "10" } });
    expect(onChange).toHaveBeenLastCalledWith(10);
    expect(campo).toHaveValue(10);
  });

  it("fora de 2 a 48, ajusta ao sair do campo", () => {
    const onChange = vi.fn();
    render(<Campo onChange={onChange} />);
    const campo = screen.getByRole("spinbutton", { name: "Número de parcelas" });
    fireEvent.change(campo, { target: { value: "100" } });
    fireEvent.blur(campo);
    expect(onChange).toHaveBeenLastCalledWith(48);
    expect(campo).toHaveValue(48);
    fireEvent.change(campo, { target: { value: "1" } });
    fireEvent.blur(campo);
    expect(onChange).toHaveBeenLastCalledWith(2);
    expect(campo).toHaveValue(2);
  });
});
