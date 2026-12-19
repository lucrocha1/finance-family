import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";

import { EvolucaoGrafico } from "@/modules/financas/components/investimentos/EvolucaoGrafico";
import { InvestimentoLinha } from "@/modules/financas/components/investimentos/InvestimentoLinha";
import { PorTipo } from "@/modules/financas/components/investimentos/PorTipo";
import { ResumoCarteira } from "@/modules/financas/components/investimentos/ResumoCarteira";
import type { Investimento, PontoSerie, Recorrencia } from "@/modules/financas/lib/carteira";

// Peças da lista de Investimentos: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md ("Telas").

// O jsdom não tem ResizeObserver, que o ResponsiveContainer do Recharts usa (o gráfico fica com largura 0).
class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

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
const resumo = (extra = {}) => ({ valor: 79378.05, investido: 73000, rendimento: 6378.05, pct: 8.7, ganhoResgatado: 1204.3, aportado: 73000, quantidade: 5, ...extra });

describe("ResumoCarteira", () => {
  it("valor, investido, rendimento, desatualizados e o aporte recorrente", () => {
    render(<ResumoCarteira resumo={resumo()} desatualizados={2} recorrenteMes={2000} recorrentes={2} proximoAporte="2027-01-05" />);
    expect(screen.getByText("R$ 79.378,05")).toBeInTheDocument();
    expect(screen.getByText("R$ 73.000,00")).toBeInTheDocument();
    expect(screen.getByText("+R$ 6.378,05")).toHaveClass("text-success");
    expect(screen.getByText("+8,7%")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s1\.204,30 de ganho já resgatado/)).toBeInTheDocument();
    expect(screen.getByText("2 sem atualizar há mais de 35 dias")).toHaveClass("text-warning");
    expect(screen.getByText("R$ 2.000,00")).toBeInTheDocument();
    expect(screen.getByText(/próximo 05\/01/)).toBeInTheDocument();
  });
  it("sem recorrente, sem o quarto número; perda em vermelho com o sinal de menos", () => {
    render(<ResumoCarteira resumo={resumo({ rendimento: -500, pct: -1.2, ganhoResgatado: 0 })} desatualizados={0} recorrenteMes={0} recorrentes={0} proximoAporte={null} />);
    expect(screen.queryByText("Aporte recorrente")).not.toBeInTheDocument();
    expect(screen.getByText("−R$ 500,00")).toHaveClass("text-destructive");
    expect(screen.queryByText(/já resgatado/)).not.toBeInTheDocument();
  });
});

describe("InvestimentoLinha", () => {
  const rec: Recorrencia = { id: "r", investment_id: "t", account_id: "n", amount: 1000, day: 5, end_date: null, active: true, last_run: null };
  const linha = (dias: number | null, recorrencia: Recorrencia | null = null) =>
    render(
      <MemoryRouter>
        <InvestimentoLinha
          investimento={inv("t", { name: "Tesouro Selic 2029", institution: "Nubank" })}
          resumo={{ valor: 32418.55, investido: 30000, rendimento: 3622.85, pct: 12.1, ganhoResgatado: 1204.3, aportado: 30000 }}
          dias={dias}
          ultimoPontoEm={dias === null ? null : "2026-11-30"}
          recorrencia={recorrencia}
          href="/investments/t"
        />
      </MemoryRouter>,
    );
  it("nome, tipo e instituição, recorrente, valor, rendimento e a data do ponto; leva à tela dele", () => {
    linha(18, rec);
    expect(screen.getByText("Tesouro Selic 2029")).toBeInTheDocument();
    expect(screen.getByText("Renda fixa · Nubank")).toBeInTheDocument();
    expect(screen.getByText("R$ 1.000 todo dia 5")).toBeInTheDocument();
    expect(screen.getByText("R$ 32.418,55")).toBeInTheDocument();
    expect(screen.getByText("+R$ 3.622,85 · +12,1%")).toHaveClass("text-success");
    expect(screen.getByText("atualizado 30/11")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/investments/t");
  });
  it("mais de 35 dias, ou sem ponto, em amarelo", () => {
    linha(47);
    expect(screen.getByText("há 47 dias")).toHaveClass("text-warning");
  });
  it("sem ponto: sem valor conferido", () => {
    linha(null);
    expect(screen.getByText("sem valor conferido")).toHaveClass("text-warning");
  });
  it("sem ponto mas começou há poucos dias: sem valor conferido, sem amarelo", () => {
    render(
      <MemoryRouter>
        <InvestimentoLinha
          investimento={inv("n", { name: "PETR4" })}
          resumo={{ valor: 500, investido: 500, rendimento: 0, pct: 0, ganhoResgatado: 0, aportado: 500 }}
          dias={3}
          ultimoPontoEm={null}
          recorrencia={null}
          href="/investments/n"
        />
      </MemoryRouter>,
    );
    expect(screen.getByText("sem valor conferido")).not.toHaveClass("text-warning");
  });
});

describe("PorTipo", () => {
  it("barras pelo valor atual, com % e valor", () => {
    render(<PorTipo investimentos={[inv("a", { current_value: 61 }), inv("b", { type: "stocks", current_value: 39 })]} />);
    expect(screen.getByText("Renda fixa")).toBeInTheDocument();
    expect(screen.getByText("61%")).toBeInTheDocument();
    expect(screen.getByText("Ações")).toBeInTheDocument();
  });
  it("mais de 5 tipos: o resto em Outros", () => {
    const tipos = ["stocks", "crypto", "fixed_income", "fund", "savings", "real_estate"] as const;
    render(<PorTipo investimentos={tipos.map((t, i) => inv(t, { type: t, current_value: 10 + i }))} />);
    expect(screen.getByText(/Outros/)).toBeInTheDocument();
  });
});

describe("EvolucaoGrafico", () => {
  const serie: PontoSerie[] = [
    { mes: "2026-11", data: "2026-11-30", rotulo: "nov", investido: 71000, valor: 77378.05, conferido: true },
    { mes: "2026-12", data: "2026-12-18", rotulo: "hoje", investido: 73000, valor: 79378.05, conferido: false },
  ];
  it("períodos, legenda e troca de período", () => {
    const onPeriodo = vi.fn();
    render(<EvolucaoGrafico serie={serie} periodo="12m" onPeriodo={onPeriodo} />);
    for (const t of ["Valor", "Investido", "Estimado"]) expect(screen.getByText(t)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tudo" }));
    expect(onPeriodo).toHaveBeenCalledWith("tudo");
  });
  it("com aviso, o aviso fica no lugar do gráfico", () => {
    render(<EvolucaoGrafico serie={serie} periodo="12m" onPeriodo={vi.fn()} aviso={<p>O histórico dos valores ainda não está no banco</p>} />);
    expect(screen.getByText("O histórico dos valores ainda não está no banco")).toBeInTheDocument();
  });
  it("desenha o tracejado pelos segmentos, sem animação", () => {
    const src = readFileSync("src/modules/financas/components/investimentos/EvolucaoGrafico.tsx", "utf8");
    expect(src).toMatch(/segmentos\(/);
    expect(src).toMatch(/strokeDasharray/);
    expect(src).toMatch(/isAnimationActive=\{false\}/);
  });
});
