import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { OrcamentoLinha } from "@/modules/financas/components/orcamento/OrcamentoLinha";
import { OrcamentoLista } from "@/modules/financas/components/orcamento/OrcamentoLista";
import { OrcamentoResumo } from "@/modules/financas/components/orcamento/OrcamentoResumo";
import { SemLimiteLinha } from "@/modules/financas/components/orcamento/SemLimiteLinha";
import { mesDe } from "@/modules/financas/lib/agenda";
import { montarOrcamento, type ItemOrcamento } from "@/modules/financas/lib/orcamento";

import { HOJE, dados } from "./orcamentoFixture";

// As peças do Orçamento, com o cenário do mockup (hoje 21/12/2026).
const dez = mesDe(HOJE);
const o = montarOrcamento(dados(), dez, HOJE);
const item = (nome: string) => o.itens.find((i) => i.nome === nome)!;
const parte = (container: HTMLElement, nome: string) => container.querySelector(`[data-parte="${nome}"]`) as HTMLElement | null;

describe("OrcamentoResumo", () => {
  it("os quatro números do mockup", () => {
    render(<OrcamentoResumo resumo={o.resumo} mes={dez} quando="atual" />);
    expect(screen.getByText("Orçado em dezembro")).toBeInTheDocument();
    expect(screen.getByText("R$ 5.300,00")).toBeInTheDocument();
    expect(screen.getByText("6 limites e 1 grupo")).toBeInTheDocument();
    expect(screen.getByText("R$ 4.223,35")).toBeInTheDocument();
    expect(screen.getByText("80% do orçado · 1 categoria estourou")).toBeInTheDocument();
    expect(screen.getByText("Ainda previsto")).toBeInTheDocument();
    expect(screen.getByText("R$ 236,27")).toBeInTheDocument();
    expect(screen.getByText("2 contas até 31/12")).toBeInTheDocument();
    expect(screen.getByText("R$ 840,38")).toHaveClass("text-data");
    expect(screen.getByText("dá R$ 76,40 por dia até 31/12")).toBeInTheDocument();
  });

  it("sobra negativa em vermelho; mês passado diz que sobrou", () => {
    const { unmount } = render(<OrcamentoResumo resumo={{ ...o.resumo, sobra: -120, porDia: null }} mes={dez} quando="atual" />);
    expect(screen.getByText("-R$ 120,00")).toHaveClass("text-destructive");
    expect(screen.getByText("passou R$ 120,00 do orçado")).toBeInTheDocument();
    unmount();
    render(<OrcamentoResumo resumo={{ ...o.resumo, porDia: null }} mes={mesDe("2026-11-01")} quando="passado" />);
    expect(screen.getByText("Orçado em novembro")).toBeInTheDocument();
    expect(screen.getByText("sobrou no mês")).toBeInTheDocument();
  });
});

describe("OrcamentoLinha", () => {
  const props = { marcaHoje: o.marcaHoje, editavel: true, onEditar: vi.fn() };

  it("com previsto: o texto, a barra em amarelo com o riscado e a marca de hoje", () => {
    const { container } = render(<OrcamentoLinha {...props} item={item("Contas da casa")} />);
    expect(screen.getByText("R$ 119,90 de R$ 400,00 · R$ 214,37 previsto")).toBeInTheDocument();
    expect(screen.getByText("sobra R$ 65,73")).toBeInTheDocument();
    expect(screen.getByText("R$ 5,98 por dia")).toBeInTheDocument();
    expect(parte(container, "gasto")).toHaveClass("bg-warning");
    expect(parseFloat(parte(container, "gasto")!.style.width)).toBeCloseTo(29.98, 1);
    expect(parte(container, "previsto")).toHaveClass("barra-prevista-atencao");
    expect(parseFloat(parte(container, "previsto")!.style.width)).toBeCloseTo(53.59, 1);
    expect(parseFloat(parte(container, "hoje")!.style.left)).toBeCloseTo(67.74, 1);
  });

  it("estourou, no limite e ok", () => {
    const { unmount, container } = render(<OrcamentoLinha {...props} item={item("Transporte")} />);
    expect(screen.getByText("estourou R$ 28,20")).toHaveClass("text-destructive");
    expect(screen.getByText("109% do limite")).toBeInTheDocument();
    expect(parte(container, "gasto")).toHaveClass("bg-destructive");
    unmount();
    const moradia = render(<OrcamentoLinha {...props} item={item("Moradia")} />);
    expect(screen.getByText("no limite")).toHaveClass("text-warning");
    moradia.unmount();
    const mercado = render(<OrcamentoLinha {...props} item={item("Mercado")} />);
    expect(parte(mercado.container, "gasto")).toHaveClass("bg-data");
    expect(parte(mercado.container, "previsto")).toBeNull();
  });

  it("grupo: as categorias dele e o lápis", () => {
    const onEditar = vi.fn();
    const grupo = o.itens.find((i) => i.tipo === "grupo")!;
    render(<OrcamentoLinha {...props} item={grupo} onEditar={onEditar} />);
    expect(screen.getByText("grupo · R$ 742,30 de R$ 1.000,00")).toBeInTheDocument();
    expect(screen.getByText("Lazer").closest("[data-membro]")).toHaveTextContent("LazerR$ 410,00");
    fireEvent.click(screen.getByRole("button", { name: "Editar o grupo Lazer & Cuidados" }));
    expect(onEditar).toHaveBeenCalledWith(grupo);
  });

  it("sem editar não há lápis; sem marca de hoje não desenha a marca", () => {
    const { container } = render(<OrcamentoLinha item={item("Mercado")} marcaHoje={null} editavel={false} onEditar={vi.fn()} />);
    expect(screen.queryByRole("button", { name: /Editar/ })).toBeNull();
    expect(parte(container, "hoje")).toBeNull();
  });

  it("a linha inteira abre o limite (no celular, tocar na linha)", () => {
    const onEditar = vi.fn();
    render(<OrcamentoLinha {...props} item={item("Mercado")} onEditar={onEditar} />);
    const botao = screen.getByRole("button", { name: "Editar o limite de Mercado" });
    expect(botao).toHaveTextContent("Mercado");
    expect(botao.className).toMatch(/after:absolute/);
    expect(botao.className).toMatch(/after:inset-0/);
  });

  it("lápis da categoria", () => {
    const onEditar = vi.fn();
    render(<OrcamentoLinha {...props} item={item("Mercado")} onEditar={onEditar} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar o limite de Mercado" }));
    expect(onEditar).toHaveBeenCalledWith(item("Mercado") as ItemOrcamento);
  });
});

describe("SemLimiteLinha", () => {
  it("categoria, grupo sem teto e sem categoria", () => {
    const onDefinir = vi.fn();
    const farmacia = o.semLimite.find((s) => s.nome === "Farmácia")!;
    const { unmount } = render(<SemLimiteLinha linha={farmacia} editavel onDefinir={onDefinir} />);
    expect(screen.getByText("média de 3 meses R$ 71,20")).toBeInTheDocument();
    expect(screen.getByText("R$ 86,40")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Definir limite" }));
    expect(onDefinir).toHaveBeenCalledWith(farmacia);
    unmount();
    const grupo = render(<SemLimiteLinha linha={{ chave: "grupo:g1", tipo: "grupo", id: "g1", nome: "Lazer & Cuidados", total: 742.3, media: 968.4, lancamentos: 3 }} editavel onDefinir={vi.fn()} />);
    expect(screen.getByText("grupo sem teto neste mês")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Definir teto" })).toBeInTheDocument();
    grupo.unmount();
    render(
      <MemoryRouter>
        <SemLimiteLinha linha={o.semLimite.at(-1)!} editavel onDefinir={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText("2 lançamentos sem categoria não entram em nenhum limite")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver em Transações" })).toHaveAttribute("href", "/transactions");
  });

  it("sem editar não há botão", () => {
    render(<SemLimiteLinha linha={o.semLimite[0]} editavel={false} onDefinir={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("OrcamentoLista", () => {
  it("os grupos, a legenda e as sem gasto", () => {
    const onDefinirCategoria = vi.fn();
    render(
      <MemoryRouter>
        <OrcamentoLista orcamento={o} onEditar={vi.fn()} onDefinir={vi.fn()} onDefinirCategoria={onDefinirCategoria} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Com limite · 7")).toBeInTheDocument();
    expect(screen.getByText("Sem limite · 3")).toBeInTheDocument();
    expect(screen.getByText("hoje · dia 21 de 31")).toBeInTheDocument();
    expect(screen.queryByText("Pets")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar as 9 categorias sem gasto no mês" }));
    const pets = screen.getByText("Pets").closest("[data-linha]") as HTMLElement;
    fireEvent.click(within(pets).getByRole("button", { name: "Definir limite" }));
    expect(onDefinirCategoria).toHaveBeenCalledWith({ id: "pets", name: "Pets" });
  });

  it("mês passado: sem a legenda de hoje", () => {
    const nov = montarOrcamento(dados(), mesDe("2026-11-01"), HOJE);
    render(
      <MemoryRouter>
        <OrcamentoLista orcamento={nov} onEditar={vi.fn()} onDefinir={vi.fn()} onDefinirCategoria={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/hoje · dia/)).toBeNull();
  });
});
