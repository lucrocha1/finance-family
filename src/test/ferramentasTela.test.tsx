import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AVistaOuParcelado } from "@/modules/financas/components/ferramentas/AVistaOuParcelado";
import { FaixaTaxa } from "@/modules/financas/components/ferramentas/FaixaTaxa";

// As peças da tela Ferramentas. Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md
// ("Tela") e o mockup "Flow · Ferramentas".

const digitar = (rotulo: string | RegExp, valor: string) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

describe("FaixaTaxa", () => {
  const faixa = () => screen.getByRole("region", { name: "Quanto o seu dinheiro rende" });

  it("mostra a taxa ao ano e a mensal equivalente", () => {
    render(<FaixaTaxa texto="12" onTexto={() => {}} sugestao={null} />);
    expect(screen.getByLabelText("Seu dinheiro rende")).toHaveValue("12");
    expect(faixa()).toHaveTextContent("≈ 0,95% ao mês");
    expect(faixa()).toHaveTextContent("já sem imposto");
  });

  it("com a taxa inválida, sem a mensal", () => {
    render(<FaixaTaxa texto="abc" onTexto={() => {}} sugestao={null} />);
    expect(faixa()).not.toHaveTextContent("≈");
  });

  it("digitar avisa a tela", () => {
    const onTexto = vi.fn();
    render(<FaixaTaxa texto="12" onTexto={onTexto} sugestao={null} />);
    digitar("Seu dinheiro rende", "12,5");
    expect(onTexto).toHaveBeenCalledWith("12,5");
  });

  it("a sugestão da carteira e o Usar", () => {
    const onTexto = vi.fn();
    render(<FaixaTaxa texto="12" onTexto={onTexto} sugestao={{ taxaAno: 0.1138, meses: 12, doze: true }} />);
    expect(faixa()).toHaveTextContent("Sua carteira rendeu 11,4% nos últimos 12 meses");
    fireEvent.click(screen.getByRole("button", { name: "Usar 11,4%" }));
    expect(onTexto).toHaveBeenCalledWith("11,4");
  });

  it("período curto diz o equivalente ao ano", () => {
    render(<FaixaTaxa texto="12" onTexto={() => {}} sugestao={{ taxaAno: 0.08357, meses: 9, doze: false }} />);
    expect(faixa()).toHaveTextContent("Sua carteira rendeu o equivalente a 8,4% ao ano nos últimos 9 meses");
  });

  it("sem botão quando a taxa já é a sugerida ou quando a sugestão é negativa", () => {
    const { rerender } = render(<FaixaTaxa texto="11,4" onTexto={() => {}} sugestao={{ taxaAno: 0.1138, meses: 12, doze: true }} />);
    expect(screen.queryByRole("button", { name: /Usar/ })).toBeNull();
    rerender(<FaixaTaxa texto="12" onTexto={() => {}} sugestao={{ taxaAno: -0.032, meses: 12, doze: true }} />);
    expect(faixa()).toHaveTextContent("Sua carteira rendeu −3,2% nos últimos 12 meses");
    expect(screen.queryByRole("button", { name: /Usar/ })).toBeNull();
  });
});

describe("À vista ou parcelado", () => {
  const preencher = (aVista = "420000") => {
    digitar("Quantas parcelas", "10");
    digitar("Valor da parcela", "45000");
    digitar("À vista", aVista);
  };
  const resposta = () => screen.getByRole("region", { name: "Resposta" });

  it("o cenário do mockup", () => {
    render(<AVistaOuParcelado anoPct={12} />);
    preencher();
    expect(screen.getByText("R$ 4.500,00 no total")).toBeInTheDocument();
    expect(screen.getByText("6,7% de desconto")).toBeInTheDocument();
    expect(resposta()).toHaveTextContent("Pagar à vista");
    const economia = screen.getByText("R$ 73,80");
    expect(economia).toHaveClass("text-success");
    expect(resposta()).toHaveTextContent("Você economiza R$ 73,80");
    expect(resposta()).toHaveTextContent("R$ 4.273,80");
    expect(resposta()).toHaveTextContent("O desconto que empata é 5,0%");
    expect(resposta()).toHaveTextContent("rendendo 12% ao ano, para pagar as 10 parcelas");
  });

  it("com a primeira hoje, e parcelar quando o à vista é alto", () => {
    render(<AVistaOuParcelado anoPct={12} />);
    preencher();
    fireEvent.click(screen.getByRole("button", { name: "Hoje" }));
    expect(resposta()).toHaveTextContent("R$ 4.314,35");
    digitar("À vista", "440000");
    fireEvent.click(screen.getByRole("button", { name: "Daqui a 1 mês" }));
    expect(resposta()).toHaveTextContent("Parcelar");
    expect(resposta()).toHaveTextContent("deixando o dinheiro rendendo");
  });

  it("diferença pequena dá no mesmo", () => {
    render(<AVistaOuParcelado anoPct={12} />);
    preencher("427330");
    expect(resposta()).toHaveTextContent("Dá no mesmo");
  });

  it("sem a taxa, pede a taxa", () => {
    render(<AVistaOuParcelado anoPct={null} />);
    preencher();
    expect(resposta()).toHaveTextContent("Digite quanto o seu dinheiro rende, de 0 a 100% ao ano.");
    expect(resposta()).not.toHaveTextContent("R$");
  });

  it("campos vazios ou parcelas fora da faixa: diz o que falta, sem números", () => {
    render(<AVistaOuParcelado anoPct={12} />);
    expect(resposta()).not.toHaveTextContent("R$");
    expect(resposta()).toHaveTextContent("Preencha");
    preencher();
    digitar("Quantas parcelas", "121");
    expect(resposta()).toHaveTextContent("de 1 a 120 parcelas");
    expect(resposta()).not.toHaveTextContent("R$");
  });
});
