import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

// A tela de Cartões reorganizada: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md.

const sb = vi.hoisted(() => {
  const inFn = vi.fn(async () => ({ error: null }));
  const lte = vi.fn(async () => ({ error: null }));
  const upd: Record<string, unknown> = {};
  const eq = vi.fn(() => upd);
  const gte = vi.fn(() => upd);
  Object.assign(upd, { in: inFn, eq, gte, lte });
  const update = vi.fn(() => upd);
  return { rpc: vi.fn(async () => ({ error: null })), inFn, eq, gte, lte, update, from: vi.fn(() => ({ update })) };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: sb.rpc, from: sb.from } }));

import type { CartaoBase } from "@/modules/financas/components/cartoes/cartao";
import { CartaoLinha } from "@/modules/financas/components/cartoes/CartaoLinha";
import { CartoesResumo } from "@/modules/financas/components/cartoes/CartoesResumo";
import type { CompraLinha } from "@/modules/financas/components/cartoes/cartao";
import { desfazerPagamento } from "@/modules/financas/components/cartoes/desfazerPagamento";
import { FaturaCategorias } from "@/modules/financas/components/cartoes/FaturaCategorias";
import { FaturaCompras } from "@/modules/financas/components/cartoes/FaturaCompras";
import { FaturaResumo } from "@/modules/financas/components/cartoes/FaturaResumo";
import { FaturasFaixa } from "@/modules/financas/components/cartoes/FaturasFaixa";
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

describe("CartoesResumo", () => {
  it("limite total, usado, disponível e faturas a pagar", () => {
    render(<CartoesResumo limiteTotal={26000} usado={8580.83} disponivel={17419.17} cartoes={3} aPagar={3445.48} vencidas={1} proximoVencimentoEmDias={2} />);
    for (const t of ["R$ 26.000,00", "3 cartões", "R$ 8.580,83", "R$ 17.419,17", "67% do limite", "R$ 3.445,48", "1 vencida · próxima vence em 2 dias"]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });
  it("sem fatura fechada para pagar", () => {
    render(<CartoesResumo limiteTotal={1000} usado={0} disponivel={1000} cartoes={1} aPagar={0} vencidas={0} proximoVencimentoEmDias={null} />);
    expect(screen.getByText("1 cartão")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma fatura fechada para pagar")).toBeInTheDocument();
  });
});

describe("CartaoLinha", () => {
  const aberta: Fatura = {
    fechamento: "2027-01-12",
    inicio: "2026-12-12",
    fim: "2027-01-11",
    vencimento: "2027-01-20",
    total: 418.9,
    pendente: 418.9,
    compras: 6,
    idsPendentes: [],
    situacao: "aberta",
  };
  const paga: Fatura = { ...fatura, fechamento: "2026-11-12", inicio: "2026-10-12", fim: "2026-11-11", vencimento: "2026-11-20", pendente: 0, idsPendentes: [], situacao: "paga" };
  const linha = (over: Partial<Parameters<typeof CartaoLinha>[0]> = {}) => {
    const props = {
      cartao: nubank,
      limite: limite(),
      aberta,
      fechada: fatura,
      maisVencidas: { quantidade: 0, valor: 0 },
      pagoEm: null,
      hojeIso: "2026-12-18",
      onPagar: vi.fn(),
      onEditar: vi.fn(),
      ...over,
    };
    render(
      <MemoryRouter>
        <CartaoLinha {...props} />
      </MemoryRouter>,
    );
    return props;
  };

  it("fatura fechada a pagar, com o botão de pagar", () => {
    const props = linha();
    expect(screen.getByText("Fatura fechada")).toBeInTheDocument();
    expect(screen.getByText("A pagar")).toBeInTheDocument();
    expect(screen.getByText(/Fechou 12\/12 · vence 20\/12/)).toBeInTheDocument();
    expect(screen.getByText("(em 2 dias)")).toHaveClass("text-warning");
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));
    expect(props.onPagar).toHaveBeenCalledWith(fatura);
  });

  it("última fatura paga: data do pagamento e sem botão", () => {
    linha({ fechada: paga, pagoEm: "2026-11-19" });
    expect(screen.getByText("Última fatura")).toBeInTheDocument();
    expect(screen.getByText("Paga")).toBeInTheDocument();
    expect(screen.getByText("Fechou 12/11 · paga em 19/11")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).not.toBeInTheDocument();
  });

  it("paga fora do app: marcada como paga", () => {
    linha({ fechada: paga, pagoEm: null });
    expect(screen.getByText("Fechou 12/11 · marcada como paga")).toBeInTheDocument();
  });

  it("vencida em vermelho", () => {
    linha({ fechada: { ...fatura, situacao: "vencida" }, hojeIso: "2026-12-26" });
    expect(screen.getByText("Vencida")).toBeInTheDocument();
    expect(screen.getByText("venceu 20/12 (há 6 dias)")).toHaveClass("text-destructive");
  });

  it("outras fechadas não pagas levam à tela do cartão", () => {
    linha({ maisVencidas: { quantidade: 1, valor: 1105.3 } });
    expect(screen.getByRole("link", { name: /^e mais 1 fatura vencida \(R\$\s1\.105,30\) →$/ })).toHaveAttribute("href", "/cards/c1");
  });

  it("fatura aberta, limite, ver faturas e editar", () => {
    const props = linha();
    expect(screen.getByText("Fatura aberta")).toBeInTheDocument();
    expect(screen.getByText("R$ 418,90")).toBeInTheDocument();
    expect(screen.getByText("Fecha 12/01 (em 25 dias) · vence 20/01")).toBeInTheDocument();
    expect(screen.getByText("6 compras")).toBeInTheDocument();
    expect(screen.getByText("R$ 3.959,08")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver faturas →" })).toHaveAttribute("href", "/cards/c1");
    fireEvent.click(screen.getByRole("button", { name: "Editar Nubank" }));
    expect(props.onEditar).toHaveBeenCalled();
  });

  it("com erro na leitura das compras, a lista não oferece pagar", () => {
    linha({ dadosIncompletos: true });
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).not.toBeInTheDocument();
  });

  it("sem fatura fechada com compra, o bloco não aparece", () => {
    linha({ fechada: null });
    expect(screen.queryByText("Fatura fechada")).not.toBeInTheDocument();
    expect(screen.queryByText("Última fatura")).not.toBeInTheDocument();
  });
});

const fatAberta: Fatura = {
  fechamento: "2027-01-12",
  inicio: "2026-12-12",
  fim: "2027-01-11",
  vencimento: "2027-01-20",
  total: 418.9,
  pendente: 418.9,
  compras: 6,
  idsPendentes: [],
  situacao: "aberta",
};
const fatPaga: Fatura = { ...fatura, fechamento: "2026-11-12", inicio: "2026-10-12", fim: "2026-11-11", vencimento: "2026-11-20", pendente: 0, idsPendentes: [], situacao: "paga" };

describe("FaturasFaixa", () => {
  it("um botão por fatura, com nome, total e situação; a escolhida marcada", () => {
    const onEscolher = vi.fn();
    render(<FaturasFaixa faturas={[fatPaga, fatura, fatAberta]} escolhida="2026-12-12" onEscolher={onEscolher} />);
    expect(screen.getByRole("button", { name: /Fechou 12\/11/ })).toHaveAttribute("aria-pressed", "false");
    const escolhida = screen.getByRole("button", { name: /Fechou 12\/12/ });
    expect(escolhida).toHaveAttribute("aria-pressed", "true");
    expect(escolhida).toHaveTextContent("A pagar");
    expect(escolhida).toHaveTextContent(/R\$\s2\.340,18/);
    fireEvent.click(screen.getByRole("button", { name: /Fecha 12\/01/ }));
    expect(onEscolher).toHaveBeenCalledWith("2027-01-12");
  });
});

describe("FaturaResumo", () => {
  const resumo = (f: Fatura, pagoEm: string | null = null) => {
    const props = { fatura: f, hojeIso: "2026-12-18", pagoEm, ocupado: false, onPagar: vi.fn(), onDesfazer: vi.fn() };
    render(<FaturaResumo {...props} />);
    return props;
  };
  it("fatura a pagar: total, vencimento, compras e o botão de pagar", () => {
    const props = resumo({ ...fatura, compras: 9 });
    expect(screen.getByRole("heading", { name: "Fatura · fechou 12/12" })).toBeInTheDocument();
    expect(screen.getByText("A pagar")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.340,18")).toBeInTheDocument();
    expect(screen.getByText("20/12")).toBeInTheDocument();
    expect(screen.getByText("em 2 dias")).toHaveClass("text-warning");
    expect(screen.getByText("9 compras")).toBeInTheDocument();
    expect(screen.getByText("de 12/11 a 11/12")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pagar fatura" }));
    expect(props.onPagar).toHaveBeenCalled();
  });
  it("aberta e próxima não têm botão de pagar", () => {
    resumo(fatAberta);
    expect(screen.getByRole("heading", { name: "Fatura · fecha 12/01" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).not.toBeInTheDocument();
  });
  it("próxima não tem botão de pagar", () => {
    resumo({ ...fatAberta, fechamento: "2027-02-12", situacao: "proxima", compras: 1 });
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).not.toBeInTheDocument();
  });
  it("paga: data do pagamento e desfazer", () => {
    const props = resumo(fatPaga, "2026-11-19");
    expect(screen.getByText("Paga em 19/11")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer pagamento" }));
    expect(props.onDesfazer).toHaveBeenCalled();
  });
  it("com erro na leitura das compras, não deixa pagar nem desfazer", () => {
    render(<FaturaResumo fatura={fatura} hojeIso="2026-12-18" pagoEm={null} ocupado={false} dadosIncompletos onPagar={vi.fn()} onDesfazer={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "Pagar fatura" })).not.toBeInTheDocument();
    expect(screen.getByText("Não deu para ler todas as compras. Recarregue a página para pagar.")).toBeInTheDocument();
  });
  it("paga fora do app: marcada como paga", () => {
    resumo(fatPaga, null);
    expect(screen.getByText("Marcada como paga")).toBeInTheDocument();
  });
});

const compra = (over: Partial<CompraLinha>): CompraLinha => ({
  id: "x",
  description: "X",
  amount: 10,
  date: "2026-12-05",
  status: "pending",
  category_id: null,
  notes: null,
  repasse_id: null,
  repasse_pessoa: null,
  categories: null,
  ...over,
});

describe("FaturaCompras", () => {
  it("parcela com selo, repasse com a pessoa, total no pé e clique para editar", () => {
    const onEditar = vi.fn();
    const notebook = compra({ id: "1", description: "Notebook (3/10)", amount: 200, category_id: "k", categories: { id: "k", name: "Compras" } });
    const farmacia = compra({ id: "2", description: "Farmácia", amount: 320, date: "2026-12-07", repasse_id: "r", repasse_pessoa: "Mãe" });
    render(<FaturaCompras compras={[farmacia, notebook]} total={2340.18} onEditar={onEditar} />);
    expect(screen.getByText("Notebook")).toBeInTheDocument();
    expect(screen.getByText("3/10")).toBeInTheDocument();
    expect(screen.getByText("Repasse · Mãe")).toBeInTheDocument();
    expect(screen.getByText("Total da fatura")).toBeInTheDocument();
    expect(screen.getByText("R$ 2.340,18")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Notebook/ }));
    expect(onEditar).toHaveBeenCalledWith(notebook);
  });
});

describe("FaturaCategorias", () => {
  it("5 maiores em barras, o resto em Outros, repasses juntos", () => {
    const cat = (id: string, name: string, amount: number) => compra({ id: `${id}${amount}`, amount, category_id: id, categories: { id, name } });
    render(
      <FaturaCategorias
        compras={[
          cat("e", "Esportes", 590.9),
          cat("m", "Mercado", 534.28),
          cat("a", "Alimentação", 86.4),
          cat("a", "Alimentação", 289.1),
          compra({ id: "r", amount: 320, repasse_id: "r1", repasse_pessoa: "Mãe" }),
          cat("t", "Transporte", 297.6),
          cat("c", "Compras", 200),
          cat("s", "Assinaturas", 21.9),
        ]}
      />,
    );
    for (const nome of ["Esportes", "Mercado", "Alimentação", "Repasses", "Transporte", "Outros (2)"]) expect(screen.getByText(nome)).toBeInTheDocument();
    expect(screen.queryByText("Assinaturas")).not.toBeInTheDocument();
    expect(screen.getByText("Repasse aparece na fatura, mas fica fora do resultado do mês.")).toBeInTheDocument();
  });
});

describe("desfazerPagamento", () => {
  beforeEach(() => {
    for (const f of [sb.rpc, sb.from, sb.update, sb.eq, sb.gte, sb.lte]) f.mockClear();
  });
  const pago = { ...fatura, situacao: "paga" as const, pendente: 0, idsPendentes: [] };
  it("com o lançamento de pagamento: o RPC de sempre", async () => {
    await desfazerPagamento({
      cartao: { id: "c1", name: "Nubank" },
      fatura: pago,
      pagamentos: [{ id: "p1", description: "Pagamento Fatura — Nubank (Dezembro de 2026)", date: "2026-12-19" }],
      nomesDosCartoes: ["Nubank"],
    });
    expect(sb.rpc).toHaveBeenCalledWith("undo_card_invoice_payment", {
      p_card_id: "c1",
      p_cycle_start: "2026-11-12",
      p_cycle_end: "2026-12-11",
      p_payment_description: "Pagamento Fatura — Nubank (Dezembro de 2026)",
    });
    expect(sb.update).not.toHaveBeenCalled();
  });
  it("sem o lançamento deste cartão, mas com um pagamento do mesmo mês de um nome que não é de nenhum cartão (renomeado): não mexe em nada", async () => {
    const r = await desfazerPagamento({
      cartao: { id: "c1", name: "Nubank" },
      fatura: pago,
      pagamentos: [{ id: "p1", description: "Pagamento Fatura — Nubank Gold (Dezembro de 2026)", date: "2026-12-19" }],
      nomesDosCartoes: ["Nubank", "Itaú"],
    });
    expect(r.ambiguo).toBe(true);
    expect(sb.rpc).not.toHaveBeenCalled();
    expect(sb.update).not.toHaveBeenCalled();
  });
  it("o pagamento do mesmo mês de outro cartão que existe não atrapalha", async () => {
    const r = await desfazerPagamento({
      cartao: { id: "c1", name: "Nubank" },
      fatura: pago,
      pagamentos: [{ id: "p2", description: "Pagamento Fatura — Itaú (Dezembro de 2026)", date: "2026-12-05" }],
      nomesDosCartoes: ["Nubank", "Itaú"],
    });
    expect(r.ambiguo).toBeFalsy();
    expect(sb.update).toHaveBeenCalledWith({ status: "pending" });
  });
  it("marcada como paga fora do app: volta as compras do ciclo a pendente", async () => {
    await desfazerPagamento({ cartao: { id: "c1", name: "Nubank" }, fatura: pago, pagamentos: [], nomesDosCartoes: ["Nubank"] });
    expect(sb.rpc).not.toHaveBeenCalled();
    expect(sb.update).toHaveBeenCalledWith({ status: "pending" });
    expect(sb.eq).toHaveBeenCalledWith("card_id", "c1");
    expect(sb.eq).toHaveBeenCalledWith("type", "expense");
    expect(sb.gte).toHaveBeenCalledWith("date", "2026-11-12");
    expect(sb.lte).toHaveBeenCalledWith("date", "2026-12-11");
  });
});
