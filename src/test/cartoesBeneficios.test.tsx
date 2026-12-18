import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { vi } from "vitest";

// Aba Benefícios da tela do cartão: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md.

type Chamada = { table: string; op: string; payload: unknown; filtros: [string, unknown[]][] };
const db = vi.hoisted(() => ({
  calls: [] as { table: string; op: string; payload: unknown; filtros: [string, unknown[]][] }[],
  rows: {} as Record<string, unknown[]>,
  erro: {} as Record<string, unknown>,
}));
vi.mock("@/integrations/supabase/client", () => {
  const make = (table: string) => {
    let chamada: Chamada | null = null;
    const builder: Record<string, unknown> = new Proxy(
      {},
      {
        get: (_t, prop: string) => {
          if (prop === "then") {
            return (resolve: (v: unknown) => void) => {
              const c = chamada ?? { table, op: "select", payload: null, filtros: [] };
              const erro = db.erro[`${table}:${c.op}`] ?? null;
              resolve({ data: erro ? null : c.op === "select" ? (db.rows[table] ?? []) : null, error: erro });
            };
          }
          return (...args: unknown[]) => {
            if (!chamada && ["select", "insert", "update", "delete"].includes(prop)) {
              chamada = { table, op: prop, payload: args[0], filtros: [] };
              db.calls.push(chamada);
            } else if (chamada) chamada.filtros.push([prop, args]);
            return builder;
          };
        },
      },
    );
    return builder;
  };
  return { supabase: { from: (table: string) => make(table) } };
});
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { BeneficioBloco } from "@/modules/financas/components/cartoes/BeneficioBloco";
import { BeneficioDialog } from "@/modules/financas/components/cartoes/BeneficioDialog";
import { BeneficiosView } from "@/modules/financas/components/cartoes/BeneficiosView";
import { UsoSalaVipDialog } from "@/modules/financas/components/cartoes/UsoSalaVipDialog";
import { useBeneficios } from "@/modules/financas/hooks/useBeneficios";
import type { Beneficio, UsoSalaVip } from "@/modules/financas/lib/beneficios";

const salaVip: Beneficio = {
  id: "b1",
  card_id: "c1",
  tipo: "sala_vip",
  dados: { programa: "LoungeKey", acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false },
  linhas: [],
  observacao: "Restaurante do aeroporto também gasta um acesso.",
};
const uso = (usado_em: string, lugar: string | null = null, convidados = 0): UsoSalaVip => ({ id: `u${usado_em}`, benefit_id: "b1", usado_em, lugar, convidados });

const bloco = (beneficio: Beneficio, usos: UsoSalaVip[] = [], totalFaturaAberta = 0) => {
  const props = { beneficio, usos, totalFaturaAberta, ano: 2026, onEditar: vi.fn(), onUsei: vi.fn(), onExcluirUso: vi.fn() };
  render(<BeneficioBloco {...props} />);
  return props;
};

describe("BeneficioBloco", () => {
  it("sala VIP: acessos restantes no ano, convidados, renovação e último uso", () => {
    const props = bloco(salaVip, [uso("2026-09-12", "Guarulhos")]);
    expect(screen.getByRole("heading", { name: "Sala VIP" })).toBeInTheDocument();
    expect(screen.getByText("LoungeKey")).toBeInTheDocument();
    expect(screen.getByText("3 de 4 restantes")).toBeInTheDocument();
    expect(screen.getByText("2 de 2 restantes")).toBeInTheDocument();
    expect(screen.getByText("Renova em")).toBeInTheDocument();
    expect(screen.getByText("01/01/2027")).toBeInTheDocument();
    expect(screen.getByText("Último uso")).toBeInTheDocument();
    expect(screen.getByText("12/09 · Guarulhos")).toBeInTheDocument();
    expect(screen.getByText("Restaurante do aeroporto também gasta um acesso.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Usei um acesso" }));
    expect(props.onUsei).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ver usos do ano" }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir uso de 12/09" }));
    expect(props.onExcluirUso).toHaveBeenCalledWith("u2026-09-12");
    fireEvent.click(screen.getByRole("button", { name: "Editar Sala VIP" }));
    expect(props.onEditar).toHaveBeenCalled();
  });

  it("passar do grátis aparece como acima do grátis", () => {
    bloco({ ...salaVip, dados: { acessosPorAno: 1, convidadoGastaAcesso: false } }, [uso("2026-01-10"), uso("2026-02-10")]);
    expect(screen.getByText("0 restantes · 1 acima do grátis")).toBeInTheDocument();
  });

  it("anuidade: quanto falta para a isenção, ou isenta", () => {
    const anuidade: Beneficio = { id: "b2", card_id: "c1", tipo: "anuidade", dados: { valor: "12× R$ 85,00", isencaoMinimo: 5000 }, linhas: [], observacao: null };
    bloco(anuidade, [], 418.9);
    expect(screen.getByText("12× R$ 85,00")).toBeInTheDocument();
    expect(screen.getByText(/Faltam R\$\s4\.581,10 para não pagar a anuidade deste mês/)).toBeInTheDocument();
  });

  it("anuidade isenta nesta fatura", () => {
    bloco({ id: "b2", card_id: "c1", tipo: "anuidade", dados: { isencaoMinimo: 5000 }, linhas: [], observacao: null }, [], 5200);
    expect(screen.getByText("Isenta nesta fatura")).toHaveClass("text-success");
  });

  it("anuidade sem mínimo não tem barra", () => {
    bloco({ id: "b2", card_id: "c1", tipo: "anuidade", dados: { valor: "Grátis" }, linhas: [], observacao: null }, [], 100);
    expect(screen.queryByText(/Faltam/)).not.toBeInTheDocument();
    expect(screen.queryByText("Isenta nesta fatura")).not.toBeInTheDocument();
  });

  it("pontos e linhas livres", () => {
    const pontos: Beneficio = {
      id: "b3",
      card_id: "c1",
      tipo: "pontos",
      dados: { programa: "Livelo", acumulo: "2,2 pontos por US$", validade: "24 meses", saldo: 48300, saldoEm: "2026-12-01" },
      linhas: [{ nome: "Transferência", detalhe: "Smiles, LATAM Pass e TudoAzul" }],
      observacao: null,
    };
    bloco(pontos);
    for (const t of ["Livelo", "2,2 pontos por US$", "24 meses", "48.300", "em 01/12", "Transferência", "Smiles, LATAM Pass e TudoAzul"]) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
  });
});

describe("BeneficiosView", () => {
  const view = (over: Partial<Parameters<typeof BeneficiosView>[0]> = {}) =>
    render(
      <BeneficiosView
        beneficios={[]}
        usos={[]}
        erro={false}
        carregando={false}
        totalFaturaAberta={0}
        ano={2026}
        hojeIso="2026-12-18"
        onSalvar={vi.fn(async () => true)}
        onExcluir={vi.fn(async () => true)}
        onRegistrarUso={vi.fn(async () => true)}
        onExcluirUso={vi.fn(async () => true)}
        {...over}
      />,
    );
  it("vazio: convida a anotar o primeiro", () => {
    view();
    expect(screen.getByText("Nenhum benefício anotado")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Novo benefício" }).length).toBeGreaterThan(0);
  });
  it("com erro avisa", () => {
    view({ erro: true });
    expect(screen.getByText("Não foi possível carregar os benefícios")).toBeInTheDocument();
  });
  it("blocos na ordem fixa", () => {
    view({
      beneficios: [
        { id: "o", card_id: "c1", tipo: "outros", dados: {}, linhas: [], observacao: null },
        salaVip,
      ],
    });
    const titulos = screen.getAllByRole("heading").map((h) => h.textContent);
    expect(titulos.indexOf("Sala VIP")).toBeLessThan(titulos.indexOf("Outros"));
  });
});

describe("BeneficioDialog", () => {
  it("novo: só os tipos livres; sala VIP exige os acessos; salva os dados do tipo", async () => {
    const onSalvar = vi.fn(async () => true);
    render(
      <BeneficioDialog open onOpenChange={vi.fn()} beneficio={null} tiposLivres={["sala_vip", "pontos"]} hojeIso="2026-12-18" onSalvar={onSalvar} onExcluir={vi.fn()} />,
    );
    const tipos = screen.getByRole("group", { name: "Tipo" });
    expect(within(tipos).getAllByRole("button").map((b) => b.textContent)).toEqual(["Sala VIP", "Pontos"]);
    fireEvent.change(screen.getByLabelText("Programa"), { target: { value: "LoungeKey" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Informe os acessos grátis por ano")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Acessos grátis por ano"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Convidados grátis por ano"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalled());
    expect(onSalvar).toHaveBeenCalledWith({
      tipo: "sala_vip",
      dados: { programa: "LoungeKey", acessosPorAno: 4, convidadosPorAno: 2, convidadoGastaAcesso: false },
      linhas: [],
      observacao: null,
    });
  });

  it("linhas livres entram no que é salvo", async () => {
    const onSalvar = vi.fn(async () => true);
    render(<BeneficioDialog open onOpenChange={vi.fn()} beneficio={null} tiposLivres={["seguros"]} hojeIso="2026-12-18" onSalvar={onSalvar} onExcluir={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Adicionar linha" }));
    fireEvent.change(screen.getByLabelText("Nome da linha 1"), { target: { value: "Seguro viagem" } });
    fireEvent.change(screen.getByLabelText("Detalhe da linha 1"), { target: { value: "pagar a passagem com o cartão" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalled());
    expect(onSalvar).toHaveBeenCalledWith({ tipo: "seguros", dados: {}, linhas: [{ nome: "Seguro viagem", detalhe: "pagar a passagem com o cartão" }], observacao: null });
  });

  it("editar: excluir pede confirmação e leva os usos junto", async () => {
    const onExcluir = vi.fn(async () => true);
    render(<BeneficioDialog open onOpenChange={vi.fn()} beneficio={salaVip} tiposLivres={[]} hojeIso="2026-12-18" onSalvar={vi.fn()} onExcluir={onExcluir} />);
    expect(screen.getByLabelText("Acessos grátis por ano")).toHaveValue("4");
    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByText(/leva os usos junto/)).toBeInTheDocument();
    expect(onExcluir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Excluir bloco" }));
    await waitFor(() => expect(onExcluir).toHaveBeenCalledWith("b1"));
  });
});

describe("UsoSalaVipDialog", () => {
  it("começa em hoje e salva lugar e convidados", async () => {
    const onSalvar = vi.fn(async () => true);
    render(<UsoSalaVipDialog open onOpenChange={vi.fn()} hojeIso="2026-12-18" onSalvar={onSalvar} />);
    expect(screen.getByLabelText("Data")).toHaveValue("2026-12-18");
    fireEvent.change(screen.getByLabelText("Lugar"), { target: { value: "Guarulhos" } });
    fireEvent.change(screen.getByLabelText("Convidados"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar uso" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalledWith({ usado_em: "2026-12-18", lugar: "Guarulhos", convidados: 1 }));
  });
});

describe("useBeneficios", () => {
  beforeEach(() => {
    db.calls.length = 0;
    db.rows = {};
    db.erro = {};
  });

  it("lê os blocos do cartão e os usos do ano da sala VIP", async () => {
    db.rows.card_benefits = [salaVip];
    db.rows.card_benefit_uses = [uso("2026-09-12", "Guarulhos")];
    const { result } = renderHook(() => useBeneficios("c1", 2026));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.beneficios.map((b) => b.id)).toEqual(["b1"]);
    expect(result.current.usos).toHaveLength(1);
    const blocos = db.calls.find((c) => c.table === "card_benefits" && c.op === "select")!;
    expect(blocos.filtros).toContainEqual(["eq", ["card_id", "c1"]]);
    const usos = db.calls.find((c) => c.table === "card_benefit_uses" && c.op === "select")!;
    expect(usos.filtros).toContainEqual(["in", ["benefit_id", ["b1"]]]);
    expect(usos.filtros).toContainEqual(["gte", ["usado_em", "2026-01-01"]]);
    expect(usos.filtros).toContainEqual(["lte", ["usado_em", "2026-12-31"]]);
  });

  it("erro na leitura (tabela ainda não criada) vira erro: true", async () => {
    db.erro["card_benefits:select"] = { message: "relation does not exist" };
    const { result } = renderHook(() => useBeneficios("c1", 2026));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    expect(result.current.erro).toBe(true);
  });

  it("registrar um uso grava na tabela de usos", async () => {
    db.rows.card_benefits = [salaVip];
    const { result } = renderHook(() => useBeneficios("c1", 2026));
    await waitFor(() => expect(result.current.carregando).toBe(false));
    await result.current.registrarUso("b1", { usado_em: "2026-12-18", lugar: "Guarulhos", convidados: 1 });
    const insert = db.calls.find((c) => c.table === "card_benefit_uses" && c.op === "insert")!;
    expect(insert.payload).toEqual({ benefit_id: "b1", usado_em: "2026-12-18", lugar: "Guarulhos", convidados: 1 });
  });
});

describe("BeneficioDialog: acertos de 18/12", () => {
  it("não pisca ao salvar: a lista de tipos livres muda com o formulário aberto e ele fica como está", () => {
    const props = { open: true, onOpenChange: vi.fn(), beneficio: null, hojeIso: "2026-12-18", onSalvar: vi.fn(async () => true), onExcluir: vi.fn() };
    const { rerender } = render(<BeneficioDialog {...props} tiposLivres={["sala_vip", "anuidade"]} />);
    fireEvent.change(screen.getByLabelText("Acessos grátis por ano"), { target: { value: "4" } });
    // Depois de salvar, o hook recarrega e a sala VIP deixa de ser um tipo livre, ainda com o formulário aberto.
    rerender(<BeneficioDialog {...props} tiposLivres={["anuidade"]} />);
    expect(screen.getByLabelText("Acessos grátis por ano")).toHaveValue("4");
  });

  it("ao abrir de novo, começa no primeiro tipo livre", () => {
    const props = { onOpenChange: vi.fn(), beneficio: null, hojeIso: "2026-12-18", onSalvar: vi.fn(async () => true), onExcluir: vi.fn() };
    const { rerender } = render(<BeneficioDialog {...props} open tiposLivres={["sala_vip", "anuidade"]} />);
    rerender(<BeneficioDialog {...props} open={false} tiposLivres={["anuidade"]} />);
    rerender(<BeneficioDialog {...props} open tiposLivres={["anuidade"]} />);
    expect(screen.getByLabelText("Isenta quando a fatura passa de")).toBeInTheDocument();
  });

  it("isenção da anuidade: o campo para em 9 dígitos e passar de R$ 1.000.000,00 avisa em português", async () => {
    const onSalvar = vi.fn(async () => true);
    render(<BeneficioDialog open onOpenChange={vi.fn()} beneficio={null} tiposLivres={["anuidade"]} hojeIso="2026-12-18" onSalvar={onSalvar} onExcluir={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Isenta quando a fatura passa de"), { target: { value: "12345678901234" } });
    expect(screen.getByLabelText("Isenta quando a fatura passa de")).toHaveValue("R$\u00a01.234.567,89");
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Isenção até R$ 1.000.000,00")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
  });
});
