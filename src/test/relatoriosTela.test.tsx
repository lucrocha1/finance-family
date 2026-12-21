import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { MaioresGastos } from "@/modules/financas/components/relatorios/MaioresGastos";
import { OQueMudou } from "@/modules/financas/components/relatorios/OQueMudou";
import { ParaOndeFoi } from "@/modules/financas/components/relatorios/ParaOndeFoi";
import { RelatoriosResumo } from "@/modules/financas/components/relatorios/RelatoriosResumo";
import { SobrouPorMes } from "@/modules/financas/components/relatorios/SobrouPorMes";
import { montarRelatorio, type Gasto } from "@/modules/financas/lib/relatorios";

import { HOJE, dados } from "./relatoriosFixture";

// As peças dos Relatórios, com o cenário do mockup (12 meses de 2026, dezembro até o dia 21).
const r = montarRelatorio(dados(), "12meses", HOJE);

describe("RelatoriosResumo", () => {
  it("os quatro números do mockup", () => {
    render(<RelatoriosResumo resumo={r.resumo} />);
    expect(screen.getByText("Entrou")).toBeInTheDocument();
    expect(screen.getByText("R$ 82.900,00")).toBeInTheDocument();
    expect(screen.getByText("R$ 6.908,33 por mês")).toBeInTheDocument();
    expect(screen.getByText("R$ 68.003,35")).toBeInTheDocument();
    expect(screen.getByText("R$ 5.666,95 por mês")).toBeInTheDocument();
    expect(screen.getByText("R$ 14.896,65")).toHaveClass("text-success");
    expect(screen.getByText("você guardou 18% do que entrou")).toBeInTheDocument();
    expect(screen.getByText("Melhor e pior mês")).toBeInTheDocument();
    expect(screen.getByText("jun · ago")).toBeInTheDocument();
    expect(screen.getByText("sobrou R$ 1.780,00 · faltou R$ 380,00")).toBeInTheDocument();
  });

  it("sobrou negativo e sem melhor nem pior", () => {
    render(<RelatoriosResumo resumo={{ ...r.resumo, sobrou: -200, guardou: -3, melhor: null, pior: null }} />);
    expect(screen.getByText("-R$ 200,00")).toHaveClass("text-destructive");
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("precisa de 2 meses fechados")).toBeInTheDocument();
  });
});

describe("SobrouPorMes", () => {
  it("as barras, a tabela e o mês incompleto", () => {
    const { container } = render(<SobrouPorMes meses={r.meses} />);
    expect(screen.getByText("Quanto sobrou em cada mês")).toBeInTheDocument();
    expect(container.querySelectorAll("[data-mes]")).toHaveLength(12);
    const ago = container.querySelector('[data-mes="2026-08"]') as HTMLElement;
    expect(within(ago).getByText("−380")).toBeInTheDocument();
    expect(ago.querySelector("[data-barra]")).toHaveClass("bg-destructive");
    const dez = container.querySelector('[data-mes="2026-12"]') as HTMLElement;
    expect(within(dez).getByText("3.477")).toBeInTheDocument();
    expect(dez.querySelector("[data-barra]")).toHaveClass("barra-incompleta");
    expect(screen.getByRole("img", { name: /Sobrou por mês: jan 1\.020/ })).toBeInTheDocument();
    const tabela = screen.getByRole("table", { name: "Mês a mês" });
    for (const t of ["Entrou", "Saiu", "Guardou", "dez*"]) expect(within(tabela).getByText(t)).toBeInTheDocument();
    expect(within(tabela).getByText("−6%")).toHaveClass("text-destructive");
    expect(within(tabela).getByText("4.223")).toBeInTheDocument();
    expect(screen.getByText("* dezembro até hoje: o que ainda vai sair no mês não entrou na conta.")).toBeInTheDocument();
  });
});

describe("no celular", () => {
  it("as barras têm o mês embaixo e os valores só aparecem do tablet para cima", () => {
    const { container } = render(<SobrouPorMes meses={r.meses} />);
    const jan = container.querySelector('[data-mes="2026-01"]') as HTMLElement;
    expect(within(jan).getByText("jan", { selector: "[data-rotulo]" })).toBeInTheDocument();
    expect(within(jan).getByText("1.020").className).toMatch(/\bhidden\b.*\bsm:block\b|\bsm:block\b.*\bhidden\b/);
  });

  it("o mês atual no vermelho continua riscado", () => {
    const meses = r.meses.map((m) => (m.atual ? { ...m, sobrou: -250 } : m));
    const { container } = render(<SobrouPorMes meses={meses} />);
    expect((container.querySelector('[data-mes="2026-12"]') as HTMLElement).querySelector("[data-barra]")).toHaveClass("barra-incompleta-negativa");
  });

  it("'para onde foi' empilha nome e barra; 'o que mudou' esconde o antes e depois", () => {
    const { container, unmount } = render(<ParaOndeFoi paraOnde={r.paraOnde} />);
    const linha = container.querySelector("[data-categoria]") as HTMLElement;
    expect(linha.className).toMatch(/\bflex-col\b/);
    expect(linha.className).toMatch(/\bsm:grid\b/);
    unmount();
    render(<OQueMudou mudou={r.mudou} />);
    expect(screen.getByText("R$ 455,00 → R$ 628,00").className).toMatch(/\bhidden\b/);
    expect(screen.getByText("R$ 455,00 → R$ 628,00").className).toMatch(/\bsm:inline\b/);
  });
});

describe("OQueMudou", () => {
  it("subiram e caíram", () => {
    render(<OQueMudou mudou={r.mudou} />);
    expect(screen.getByText("os últimos 3 meses (set a nov) contra a média dos 8 anteriores, por mês")).toBeInTheDocument();
    expect(screen.getByText("Subiram")).toBeInTheDocument();
    expect(screen.getByText("Restaurantes")).toBeInTheDocument();
    expect(screen.getByText("R$ 455,00 → R$ 628,00")).toBeInTheDocument();
    expect(screen.getByText("+38%")).toHaveClass("text-warning");
    expect(screen.getByText("Caíram")).toBeInTheDocument();
    expect(screen.getByText("−45%")).toHaveClass("text-success");
  });

  it("categoria nova e meses insuficientes", () => {
    const { unmount } = render(
      <OQueMudou mudou={{ ...r.mudou, subiram: [{ id: "x", nome: "Academia", antes: 0, agora: 120, variacao: Number.POSITIVE_INFINITY }], cairam: [] }} />,
    );
    expect(screen.getByText("nova")).toBeInTheDocument();
    unmount();
    render(<OQueMudou mudou={{ suficiente: false, recentes: [], anteriores: 0, subiram: [], cairam: [] }} />);
    expect(screen.getByText("Ainda não há meses fechados suficientes para comparar.")).toBeInTheDocument();
  });
});

describe("ParaOndeFoi", () => {
  it("as categorias, a parte de cada uma e Outras", () => {
    const { unmount } = render(<ParaOndeFoi paraOnde={r.paraOnde} />);
    const moradia = screen.getByText("Moradia").closest("[data-categoria]") as HTMLElement;
    expect(within(moradia).getByText("R$ 21.600,00")).toBeInTheDocument();
    expect(within(moradia).getByText("32%")).toBeInTheDocument();
    unmount();
    render(<ParaOndeFoi paraOnde={{ ...r.paraOnde, outras: { quantidade: 3, valor: 900, parte: 0.1 } }} />);
    expect(screen.getByText("Outras 3")).toHaveClass("text-muted-foreground");
  });
});

describe("MaioresGastos", () => {
  const gasto = (k: number, over: Partial<Gasto> = {}): Gasto => ({ chave: `g${k}`, data: "2026-08-03", descricao: `Compra ${k}`, categoria: "Diversos", valor: 1000 - k, parcelas: null, ...over });

  it("5 na tela, a compra parcelada e mostrar os 20", () => {
    const lista = [gasto(0, { descricao: "Notebook", valor: 5400, parcelas: 10, data: "2026-03-22", categoria: "Tecnologia" }), ...Array.from({ length: 11 }, (_, k) => gasto(k + 1))];
    render(<MaioresGastos maiores={lista} />);
    expect(screen.getByText("Maiores gastos do período")).toBeInTheDocument();
    expect(screen.getByText("fora as contas que se repetem todo mês")).toBeInTheDocument();
    const nb = screen.getByText("Notebook").closest("[data-gasto]") as HTMLElement;
    for (const t of ["22/03", "Tecnologia", "R$ 5.400,00", "10×"]) expect(within(nb).getByText(t)).toBeInTheDocument();
    expect(document.querySelectorAll("[data-gasto]")).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "Mostrar os 12 maiores" }));
    expect(document.querySelectorAll("[data-gasto]")).toHaveLength(12);
  });

  it("sem gastos", () => {
    render(<MaioresGastos maiores={[]} />);
    expect(screen.getByText("Nenhum gasto fora das contas que se repetem.")).toBeInTheDocument();
  });
});
