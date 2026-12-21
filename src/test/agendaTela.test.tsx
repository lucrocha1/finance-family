import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AgendaCalendario } from "@/modules/financas/components/agenda/AgendaCalendario";
import { AgendaLinha } from "@/modules/financas/components/agenda/AgendaLinha";
import { AgendaLista } from "@/modules/financas/components/agenda/AgendaLista";
import { AgendaPainel } from "@/modules/financas/components/agenda/AgendaPainel";
import { AgendaResumo } from "@/modules/financas/components/agenda/AgendaResumo";
import { nomeDoMes, rotuloDaAcao, valorCurto } from "@/modules/financas/components/agenda/formato";
import { gruposDaLista, mesDe, montarItens, resumoDoMes, type ItemAgenda } from "@/modules/financas/lib/agenda";

import { HOJE, compromisso, dados } from "./agendaFixture";

// As peças da Agenda, com o cenário do mockup (hoje segunda, 21/12/2026).
const dez = mesDe(HOJE);
const itens = montarItens(dados(), HOJE, dez);
const item = (nome: string) => itens.find((i) => i.nome === nome)!;

describe("formato", () => {
  it("valor curto, rótulo da ação e nome do mês", () => {
    expect(valorCurto(6500)).toBe("6.500");
    expect(valorCurto(512.3)).toBe("512,30");
    expect(rotuloDaAcao(item("Spotify"))).toBe("Pagar");
    expect(rotuloDaAcao(item("Freelance · Studio Ana"))).toBe("Receber");
    expect(rotuloDaAcao(item("Aporte · Tesouro Selic"))).toBe("Confirmar aporte");
    expect(rotuloDaAcao(item("Internet"))).toBe("Desfazer");
    expect(rotuloDaAcao(item("Fatura do Nubank"))).toBe("Ver fatura");
    expect(rotuloDaAcao({ ...item("Fatura do Nubank"), acao: "pagar_fatura" })).toBe("Pagar fatura");
    expect(rotuloDaAcao({ ...item("Fatura do Nubank"), acao: null })).toBeNull();
    expect(nomeDoMes(dez)).toBe("Dezembro de 2026");
  });
});

describe("AgendaResumo", () => {
  it("os quatro números do mockup", () => {
    render(<AgendaResumo resumo={resumoDoMes(itens, HOJE, dez)} mes={dez} />);
    expect(screen.getByText("A pagar em dezembro")).toBeInTheDocument();
    expect(screen.getByText("R$ 4.900,17")).toBeInTheDocument();
    expect(screen.getByText("7 em aberto · R$ 1.919,90 já pago")).toBeInTheDocument();
    expect(screen.getByText("A receber em dezembro")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.200,00")).toBeInTheDocument();
    expect(screen.getByText("1 em aberto · R$ 6.500,00 já recebido")).toBeInTheDocument();
    expect(screen.getByText("R$ 726,67")).toHaveClass("text-destructive");
    expect(screen.getByText("2 contas · a mais antiga há 16 dias")).toBeInTheDocument();
    expect(screen.getByText("Próximos 7 dias")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.831,70")).toBeInTheDocument();
    expect(screen.getByText("4 contas até 28/12")).toBeInTheDocument();
  });

  it("sem atraso: zero sem vermelho e 'nenhuma conta'", () => {
    const semAtraso = montarItens(dados({ transacoes: [], dividas: [] }), HOJE, dez);
    render(<AgendaResumo resumo={resumoDoMes(semAtraso, HOJE, dez)} mes={dez} />);
    const regiao = screen.getByText("Atrasados").parentElement!;
    expect(within(regiao).getByText("R$ 0,00")).not.toHaveClass("text-destructive");
    expect(within(regiao).getByText("nenhuma conta")).toBeInTheDocument();
  });
});

describe("AgendaLinha", () => {
  const props = { hojeIso: HOJE, onAcao: vi.fn(), onEditar: vi.fn() };

  it("no painel: atrasada com 'venceu', Pagar chama a ação", () => {
    const onAcao = vi.fn();
    render(<AgendaLinha {...props} item={item("Empréstimo pessoal")} jeito="painel" comBotao onAcao={onAcao} />);
    expect(screen.getByText("parcela 4/12 · venceu 05/12 (há 16 dias)")).toBeInTheDocument();
    expect(screen.getByText("R$ 512,30")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pagar" }));
    expect(onAcao).toHaveBeenCalledWith(item("Empréstimo pessoal"));
  });

  it("a receber: +R$ em verde e Receber", () => {
    render(<AgendaLinha {...props} item={item("Freelance · Studio Ana")} jeito="painel" comBotao />);
    expect(screen.getByText("transação · a receber · Itaú")).toBeInTheDocument();
    expect(screen.getByText("+R$ 1.200,00")).toHaveClass("text-success");
    expect(screen.getByRole("button", { name: "Receber" })).toBeInTheDocument();
  });

  it("compromisso tem lápis de editar; pago mostra quando e Desfazer", () => {
    const onEditar = vi.fn();
    const { unmount } = render(<AgendaLinha {...props} item={item("Spotify")} jeito="painel" comBotao onEditar={onEditar} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Spotify" }));
    expect(onEditar).toHaveBeenCalledWith(item("Spotify").compromisso);
    unmount();
    render(<AgendaLinha {...props} item={item("Internet")} jeito="painel" comBotao />);
    expect(screen.getByText("compromisso · todo mês · pago em 10/12")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeInTheDocument();
  });

  it("na lista: data, quando e detalhe; sem botão a linha inteira é o botão", () => {
    const onAcao = vi.fn();
    const { unmount } = render(<AgendaLinha {...props} item={item("Empréstimo pessoal")} jeito="lista" comBotao />);
    expect(screen.getByText("05/12 · parcela 4/12 · há 16 dias")).toBeInTheDocument();
    unmount();
    render(<AgendaLinha {...props} item={item("Academia")} jeito="lista" comBotao={false} onAcao={onAcao} />);
    expect(screen.getByText("22/12 · amanhã · compromisso · todo mês · Saúde")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Pagar Academia" }));
    expect(onAcao).toHaveBeenCalledWith(item("Academia"));
  });

  it("na lista, pagar transação e confirmar aporte sempre pedem o botão (a linha não paga sozinha)", () => {
    const onAcao = vi.fn();
    render(<AgendaLinha {...props} item={item("Aporte · Tesouro Selic")} jeito="lista" comBotao={false} onAcao={onAcao} />);
    expect(screen.queryByRole("button", { name: "Confirmar aporte Aporte · Tesouro Selic" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aporte" }));
    expect(onAcao).toHaveBeenCalledTimes(1);
  });

  it("item sem ação não é clicável", () => {
    const pago: ItemAgenda = { ...item("Fatura do Nubank"), acao: null, pago: true };
    render(<AgendaLinha {...props} item={pago} jeito="lista" comBotao={false} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("AgendaPainel", () => {
  it("título, o que vai à direita, as linhas e o vazio", () => {
    const { unmount } = render(
      <AgendaPainel titulo="Atrasados · 2" tom="destructive" direita="R$ 726,67" itens={[item("Empréstimo pessoal"), item("Conta de luz")]} hojeIso={HOJE} vazio="Nada atrasado." onAcao={vi.fn()} onEditar={vi.fn()} />,
    );
    expect(screen.getByText("Atrasados · 2")).toHaveClass("text-destructive");
    expect(screen.getAllByRole("button", { name: "Pagar" })).toHaveLength(2);
    unmount();
    render(<AgendaPainel titulo="Terça, 22/12" itens={[]} hojeIso={HOJE} vazio="Nada vence neste dia." onAcao={vi.fn()} onEditar={vi.fn()} />);
    expect(screen.getByText("Nada vence neste dia.")).toBeInTheDocument();
  });
});

describe("AgendaCalendario", () => {
  const celula = (container: HTMLElement, dia: string) => container.querySelector(`[data-dia="${dia}"]`) as HTMLElement;

  it("semana a partir do domingo, os itens de cada dia e a escolha do dia", () => {
    const onEscolher = vi.fn();
    const { container } = render(<AgendaCalendario mes={dez} itens={itens} hojeIso={HOJE} diaEscolhido={HOJE} onEscolher={onEscolher} />);
    for (const d of ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"]) expect(screen.getByText(d)).toBeInTheDocument();
    expect(container.querySelectorAll("[data-dia]")).toHaveLength(35);
    expect(celula(container, "2026-11-29")).toBeTruthy();
    expect(celula(container, "2027-01-02")).toBeTruthy();
    const d21 = within(celula(container, "2026-12-21"));
    expect(d21.getByText("Spotify")).toBeInTheDocument();
    expect(d21.getByText("+1.200")).toHaveClass("text-success");
    expect(within(celula(container, "2026-12-05")).getByText("Empréstimo pessoal").closest("[data-item]")).toHaveClass("bg-destructive/15");
    expect(within(celula(container, "2026-12-10")).getByText(/Internet/).textContent).toContain("✓");
    expect(within(celula(container, "2026-12-23")).getByText("Fecha a fatura do Nubank").closest("[data-item]")).toHaveClass("italic");
    expect(screen.getByRole("button", { name: "21 de dezembro" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "22 de dezembro" }));
    expect(onEscolher).toHaveBeenCalledWith("2026-12-22");
  });

  it("dia de fora do mês não mostra contas (a lista só tem o mês visto)", () => {
    const iptu = compromisso({ id: "iptu", description: "IPTU", amount: 300, due_date: "2026-11-30" });
    const lista = montarItens(dados({ compromissos: [iptu], transacoes: [], dividas: [], cartoes: [] }), HOJE, dez);
    const { container } = render(<AgendaCalendario mes={dez} itens={lista} hojeIso={HOJE} diaEscolhido={HOJE} onEscolher={vi.fn()} />);
    expect(within(celula(container, "2026-11-30")).queryByText("IPTU")).toBeNull();
  });

  it("mais de 3 itens no dia: +N", () => {
    const muitos = ["a", "b", "c", "d", "e"].map((id) => compromisso({ id, description: `Conta ${id}`, amount: 10, due_date: "2026-12-29" }));
    const lista = montarItens(dados({ compromissos: muitos, transacoes: [], dividas: [], cartoes: [] }), HOJE, dez);
    const { container } = render(<AgendaCalendario mes={dez} itens={lista} hojeIso={HOJE} diaEscolhido={HOJE} onEscolher={vi.fn()} />);
    expect(within(celula(container, "2026-12-29")).getByText("+2")).toBeInTheDocument();
  });
});

describe("AgendaLista", () => {
  it("os grupos do mockup, Pagos recolhido", () => {
    render(<AgendaLista grupos={gruposDaLista(itens, HOJE, dez)} hojeIso={HOJE} onAcao={vi.fn()} onEditar={vi.fn()} />);
    expect(screen.getByText("Atrasados · 2")).toHaveClass("text-destructive");
    expect(screen.getByText("Hoje · 2")).toBeInTheDocument();
    expect(screen.getByText("Próximos 7 dias · 4")).toBeInTheDocument();
    expect(screen.getByText("Depois · 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pagos e recebidos · 3/ })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Salário")).toBeNull();
  });

  it("grupo vazio some", () => {
    const g = gruposDaLista(itens, HOJE, dez);
    render(<AgendaLista grupos={{ ...g, atrasados: [] }} hojeIso={HOJE} onAcao={vi.fn()} onEditar={vi.fn()} />);
    expect(screen.queryByText(/Atrasados ·/)).toBeNull();
  });
});
