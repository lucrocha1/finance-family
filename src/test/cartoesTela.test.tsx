import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

// A tela de Cartões reorganizada: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md.

const sb = vi.hoisted(() => {
  const inFn = vi.fn(async () => ({ error: null }));
  const update = vi.fn(() => ({ in: inFn }));
  return { rpc: vi.fn(async () => ({ error: null })), inFn, update, from: vi.fn(() => ({ update })) };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: sb.rpc, from: sb.from } }));

import type { CartaoBase } from "@/modules/financas/components/cartoes/cartao";
import { LimiteBarra } from "@/modules/financas/components/cartoes/LimiteBarra";
import { MiniCartao } from "@/modules/financas/components/cartoes/MiniCartao";
import { PagarFaturaDialog } from "@/modules/financas/components/cartoes/PagarFaturaDialog";
import { SituacaoChip } from "@/modules/financas/components/cartoes/SituacaoChip";
import type { CardSpentResult } from "@/modules/financas/lib/cardSpent";
import type { Fatura } from "@/modules/financas/lib/faturas";

const nubank: CartaoBase = {
  id: "c1",
  name: "Nubank",
  brand: "mastercard",
  color: "#7c3aed",
  last4: "4821",
  credit_limit: 8000,
  closing_day: 12,
  due_day: 20,
};

const limite = (over: Partial<CardSpentResult> = {}): CardSpentResult => ({
  cardId: "c1",
  spent: 3959.08,
  closedPending: 2340.18,
  openPending: 418.9,
  futureCycles: 1200,
  futureCount: 6,
  unpaidInvoices: [],
  limit: 8000,
  available: 4040.92,
  ratio: 49.49,
  ...over,
});

const fatura: Fatura = {
  fechamento: "2026-12-12",
  inicio: "2026-11-12",
  fim: "2026-12-11",
  vencimento: "2026-12-20",
  total: 2340.18,
  pendente: 2340.18,
  compras: 2,
  idsPendentes: ["t1", "t2"],
  situacao: "a_pagar",
};

describe("MiniCartao", () => {
  it("mostra nome, final e os dias", () => {
    render(<MiniCartao cartao={nubank} />);
    expect(screen.getByText("Nubank")).toBeInTheDocument();
    expect(screen.getByText("•••• 4821")).toBeInTheDocument();
    expect(screen.getByText("fecha dia 12 · vence dia 20")).toBeInTheDocument();
  });
});

describe("SituacaoChip", () => {
  it("a pagar amarelo, vencida vermelho, paga verde", () => {
    render(
      <>
        <SituacaoChip situacao="a_pagar" />
        <SituacaoChip situacao="vencida" />
        <SituacaoChip situacao="paga" />
        <SituacaoChip situacao="aberta" />
        <SituacaoChip situacao="proxima" />
      </>,
    );
    expect(screen.getByText("A pagar")).toHaveClass("text-warning");
    expect(screen.getByText("Vencida")).toHaveClass("text-destructive");
    expect(screen.getByText("Paga")).toHaveClass("text-success");
    expect(screen.getByText("Aberta")).toHaveClass("text-muted-foreground");
    expect(screen.getByText("Próxima")).toHaveClass("text-muted-foreground");
  });
});

describe("LimiteBarra", () => {
  it("usado, disponível e de onde vem o usado", () => {
    render(<LimiteBarra resultado={limite()} />);
    expect(screen.getByText("R$ 3.959,08")).toBeInTheDocument();
    expect(screen.getByText("R$ 4.040,92")).toBeInTheDocument();
    expect(screen.getByText("fechada R$ 2.340,18 · aberta R$ 418,90 · parcelas futuras R$ 1.200,00")).toBeInTheDocument();
  });
  it("só as partes que têm valor", () => {
    render(<LimiteBarra resultado={limite({ openPending: 0 })} />);
    expect(screen.getByText("fechada R$ 2.340,18 · parcelas futuras R$ 1.200,00")).toBeInTheDocument();
  });
  it("acima do limite avisa em vermelho", () => {
    render(<LimiteBarra resultado={limite({ spent: 9000, available: 0, ratio: 100 })} />);
    expect(screen.getByText("Limite estourado em R$ 1.000,00")).toHaveClass("text-destructive");
  });
});

describe("PagarFaturaDialog", () => {
  const abrir = (onPago = vi.fn()) => {
    render(
      <MemoryRouter>
        <PagarFaturaDialog
          open
          onOpenChange={vi.fn()}
          cartao={{ id: "c1", name: "Nubank" }}
          fatura={fatura}
          contas={[{ id: "a1", name: "Itaú" }]}
          hojeIso="2026-12-18"
          onPago={onPago}
        />
      </MemoryRouter>,
    );
    return onPago;
  };
  beforeEach(() => {
    sb.rpc.mockClear();
    sb.from.mockClear();
    sb.update.mockClear();
    sb.inFn.mockClear();
  });

  it("paga pela conta com a descrição de sempre", async () => {
    const onPago = abrir();
    expect(screen.getByText("R$ 2.340,18")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    await waitFor(() => expect(onPago).toHaveBeenCalled());
    expect(sb.rpc).toHaveBeenCalledWith("pay_card_invoice", {
      p_description: "Pagamento Fatura — Nubank (Dezembro de 2026)",
      p_amount: 2340.18,
      p_date: "2026-12-18",
      p_account_id: "a1",
      p_pending_ids: ["t1", "t2"],
    });
  });

  it("\"Já paguei fora do app\" marca as compras como pagas sem mexer em conta", async () => {
    const onPago = abrir();
    fireEvent.click(screen.getByRole("switch", { name: "Já paguei fora do app" }));
    fireEvent.click(screen.getByRole("button", { name: "Marcar como paga" }));
    await waitFor(() => expect(onPago).toHaveBeenCalled());
    expect(sb.from).toHaveBeenCalledWith("transactions");
    expect(sb.update).toHaveBeenCalledWith({ status: "paid" });
    expect(sb.inFn).toHaveBeenCalledWith("id", ["t1", "t2"]);
    expect(sb.rpc).not.toHaveBeenCalled();
  });
});
