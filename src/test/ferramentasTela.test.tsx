import { createEvent, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { AVistaOuParcelado } from "@/modules/financas/components/ferramentas/AVistaOuParcelado";
import { FaixaTaxa } from "@/modules/financas/components/ferramentas/FaixaTaxa";
import { QuantoVaiRender } from "@/modules/financas/components/ferramentas/QuantoVaiRender";
import { QuitarOuInvestir } from "@/modules/financas/components/ferramentas/QuitarOuInvestir";
import { brl } from "@/modules/financas/components/ferramentas/formato";
import type { Divida } from "@/modules/financas/lib/dividas";
import { pagamentosDaDivida, valorPresente } from "@/modules/financas/lib/ferramentas";

// O jsdom não tem ResizeObserver, que o ResponsiveContainer do Recharts usa (o gráfico fica com largura 0).
class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

const tela = vi.hoisted(() => ({ celular: false }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => tela.celular }));

// O jsdom não tem estes dois, que a lista do Radix usa.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

const HOJE = "2026-12-22";
const nbsp = (s: string) => s.replace(/\u00a0/g, " ");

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

  it("no celular é mais curta, com o Usar de nome completo para o leitor de tela", () => {
    tela.celular = true;
    try {
      const { rerender } = render(<FaixaTaxa texto="12" onTexto={() => {}} sugestao={{ taxaAno: 0.1138, meses: 12, doze: true }} />);
      expect(faixa()).toHaveTextContent("Sua carteira: 11,4% em 12 meses");
      expect(faixa()).not.toHaveTextContent("≈");
      expect(screen.getByRole("button", { name: "Usar 11,4%" })).toHaveTextContent(/^Usar$/);
      rerender(<FaixaTaxa texto="12" onTexto={() => {}} sugestao={{ taxaAno: 0.08357, meses: 9, doze: false }} />);
      expect(faixa()).toHaveTextContent("Sua carteira: 8,4% ao ano em 9 meses");
    } finally {
      tela.celular = false;
    }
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

describe("Quitar ou investir", () => {
  // A 19ª de 36 parcelas de R$ 980,00 vence daqui a um mês.
  const carro = (campos: Partial<Divida> = {}): Divida => ({
    id: "d1",
    name: "Financiamento do carro",
    description: null,
    type: "loan",
    direction: "i_owe",
    counterpart_name: "Banco",
    counterpart_type: "company",
    original_amount: 28000,
    total_with_interest: 35280,
    iof_amount: null,
    amount_paid: 17640,
    has_interest: true,
    interest_rate: 1.89,
    interest_type: "monthly",
    has_installments: true,
    total_installments: 36,
    installments_paid: 18,
    installment_amount: 980,
    start_date: "2025-06-22",
    due_date: "2027-01-22",
    status: "active",
    priority: "medium",
    created_at: "2025-06-22T12:00:00Z",
    renegotiated_from: null,
    ...campos,
  });
  const moto = carro({ id: "d2", name: "Moto", total_installments: 12, installments_paid: 6, installment_amount: 500, total_with_interest: 6000, amount_paid: 3000, original_amount: 5200, start_date: "2026-06-25", due_date: "2027-01-25" });
  const estimativa = (d: Divida, juro: number) => nbsp(brl(valorPresente(pagamentosDaDivida(d, HOJE), juro)));

  const abrir = (dividas: Divida[], anoPct: number | null = 12) =>
    render(
      <MemoryRouter>
        <QuitarOuInvestir anoPct={anoPct} dividas={dividas} hojeIso={HOJE} />
      </MemoryRouter>,
    );
  const resposta = () => screen.getByRole("region", { name: "Resposta" });
  const campoQuitar = () => screen.getByLabelText("Para quitar hoje") as HTMLInputElement;
  const escolher = async (nome: string) => {
    fireEvent.click(screen.getByRole("combobox", { name: "Qual dívida" }));
    fireEvent.click(await screen.findByRole("option", { name: nome }));
  };

  it("a dívida do mockup: fatos, estimativa e a resposta", () => {
    abrir([carro()]);
    expect(screen.getByRole("combobox", { name: "Qual dívida" })).toHaveTextContent("Financiamento do carro");
    const fatos = screen.getByRole("list", { name: "A dívida" });
    expect(fatos).toHaveTextContent("R$ 980,00");
    expect(fatos).toHaveTextContent("18 de 36 · R$ 17.640,00");
    expect(fatos).toHaveTextContent("1,89% ao mês");
    expect(nbsp(campoQuitar().value)).toBe(estimativa(carro(), 0.0189));
    expect(screen.getByText("Estimado pelos juros da dívida. Peça ao credor o valor exato e troque aqui.")).toBeInTheDocument();
    expect(resposta()).toHaveTextContent("Quitar agora");
    expect(resposta()).toHaveTextContent("Você economiza");
    const taxas = within(resposta()).getByRole("list", { name: "Taxas" });
    expect(taxas).toHaveTextContent("A dívida cobra");
    expect(taxas).toHaveTextContent("1,89% ao mês");
    expect(taxas).toHaveTextContent("0,95% ao mês");
    expect(screen.getByRole("link", { name: /Ver a dívida/ })).toHaveAttribute("href", "/debts/d1");
  });

  it("valor digitado volta à estimativa ao trocar de dívida", async () => {
    abrir([carro(), moto]);
    fireEvent.change(campoQuitar(), { target: { value: "1000000" } });
    expect(nbsp(campoQuitar().value)).toBe("R$ 10.000,00");
    await escolher("Moto");
    expect(nbsp(campoQuitar().value)).toBe(estimativa(moto, 0.0189));
  }, 15000);

  it("dívida sem taxa conhecida pede o valor ao credor, sem resposta", () => {
    abrir([carro({ interest_rate: null, interest_type: null, total_with_interest: null })]);
    expect(campoQuitar().value).toBe("");
    expect(screen.getByText("Pergunte ao credor quanto fica para quitar hoje e digite aqui.")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "A dívida" })).toHaveTextContent("não informados");
    expect(resposta()).not.toHaveTextContent("Sai mais barato");
    expect(resposta()).not.toHaveTextContent("R$");
  });

  it("valor para quitar acima do papel não dá desconto", () => {
    abrir([carro()]);
    fireEvent.change(campoQuitar(), { target: { value: "1800000" } });
    expect(resposta()).toHaveTextContent("Quitar hoje não dá desconto");
    expect(resposta()).toHaveTextContent("Manter as parcelas");
    expect(resposta()).toHaveTextContent("deixando o dinheiro rendendo");
  });

  it("sem dívidas, começa em Outra", () => {
    abrir([]);
    expect(screen.getByRole("combobox", { name: "Qual dívida" })).toHaveTextContent("Outra");
    expect(screen.getByText("Você não tem dívidas em aberto com parcelas ou vencimento. Digite os números de uma.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Ver a dívida/ })).toBeNull();
  });

  it("Outra: o campo acompanha a estimativa pelos juros digitados", () => {
    abrir([]);
    digitar("Parcela", "98000");
    digitar("Quantas faltam", "18");
    expect(resposta()).toHaveTextContent("Digite os juros da dívida ou o valor para quitar hoje.");
    digitar("Juros ao mês", "1,89");
    expect(nbsp(campoQuitar().value)).toBe("R$ 14.835,28");
    expect(resposta()).toHaveTextContent("Quitar agora");
    expect(within(resposta()).getByText("R$ 1.310,37")).toHaveClass("text-success");
  });

  it("Outra: digitar os juros não apaga o valor que o credor passou", () => {
    abrir([]);
    digitar("Parcela", "98000");
    digitar("Quantas faltam", "18");
    fireEvent.change(campoQuitar(), { target: { value: "1550000" } });
    digitar("Juros ao mês", "1,89");
    expect(nbsp(campoQuitar().value)).toBe("R$ 15.500,00");
    fireEvent.click(screen.getByRole("button", { name: /Voltar à estimativa/ }));
    expect(nbsp(campoQuitar().value)).toBe("R$ 14.835,28");
  });

  it("Outra: com o campo apagado, os juros digitados trazem a estimativa", () => {
    abrir([]);
    digitar("Parcela", "98000");
    digitar("Quantas faltam", "18");
    fireEvent.change(campoQuitar(), { target: { value: "1550000" } });
    fireEvent.change(campoQuitar(), { target: { value: "" } });
    digitar("Juros ao mês", "1,89");
    expect(nbsp(campoQuitar().value)).toBe("R$ 14.835,28");
  });

  const vencida = carro({ id: "d3", name: "Vencida", original_amount: 1000, total_with_interest: null, amount_paid: 0, has_interest: false, interest_rate: null, interest_type: null, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, start_date: "2026-01-10", due_date: "2026-11-10" });

  it("dívida vencida com desconto: mostra o desconto, sem taxa inventada", () => {
    abrir([vencida]);
    fireEvent.change(campoQuitar(), { target: { value: "80000" } });
    expect(resposta()).toHaveTextContent("Quitar agora");
    expect(resposta()).toHaveTextContent("Quitar hoje dá R$ 200,00 de desconto sobre o que falta pagar.");
    expect(resposta()).not.toHaveTextContent("não dá desconto");
    expect(resposta()).not.toHaveTextContent("A dívida cobra");
  });

  it("sem juros, a ajuda não fala em estimativa pelos juros", () => {
    abrir([vencida]);
    expect(screen.queryByText(/Estimado pelos juros/)).toBeNull();
    expect(screen.getByText("Sem juros, quitar hoje custa o que falta. Se o credor der desconto, troque aqui.")).toBeInTheDocument();
  });

  it("pagamento único com juros simples explica a taxa que a conta usa", () => {
    abrir([carro({ original_amount: 10000, total_with_interest: 12400, interest_rate: 2, amount_paid: 0, has_installments: false, total_installments: null, installments_paid: null, installment_amount: null, start_date: "2026-12-22", due_date: "2027-12-17" })]);
    expect(screen.getByRole("list", { name: "A dívida" })).toHaveTextContent("1,83% ao mês");
    expect(screen.getByText("São os 2% ao mês da dívida, que são juros simples, na taxa composta que dá o mesmo total.")).toBeInTheDocument();
  });

  it("com erro na leitura, não diz que não há dívidas", () => {
    render(
      <MemoryRouter>
        <QuitarOuInvestir anoPct={12} dividas={[]} hojeIso={HOJE} semLeitura />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/Você não tem dívidas/)).toBeNull();
    expect(screen.getByText("Digite os números da dívida.")).toBeInTheDocument();
  });

  it("sem a taxa da pessoa, pede a taxa", () => {
    abrir([carro()], null);
    expect(resposta()).toHaveTextContent("Digite quanto o seu dinheiro rende, de 0 a 100% ao ano.");
  });
});

describe("Quanto vai render", () => {
  const abrir = (anoPct: number | null = 12, valorCarteira = 48320, aporteMedio = 1150) =>
    render(<QuantoVaiRender anoPct={anoPct} valorCarteira={valorCarteira} aporteMedio={aporteMedio} hojeIso={HOJE} />);
  const resposta = () => screen.getByRole("region", { name: "Resposta" });
  const valor = (rotulo: string | RegExp) => nbsp((screen.getByLabelText(rotulo) as HTMLInputElement).value);

  it("os campos vêm com a carteira e o aporte médio", () => {
    abrir();
    expect(valor("Hoje você tem")).toBe("R$ 48.320,00");
    expect(screen.getByText("sua carteira hoje, em Investimentos")).toBeInTheDocument();
    expect(valor("Põe por mês")).toBe("R$ 1.150,00");
    expect(screen.getByText("a média do que entrou na carteira nos últimos 6 meses")).toBeInTheDocument();
    expect(valor("Por quanto tempo")).toBe("10");
  });

  it("10 anos a 12%: o valor final, o que foi seu e o rendimento", () => {
    abrir();
    expect(resposta()).toHaveTextContent("Em 10 anos · dez/2036");
    expect(resposta()).toHaveTextContent("R$ 405.294,13");
    expect(resposta()).toHaveTextContent("R$ 186.320,00 seus");
    expect(resposta()).toHaveTextContent("R$ 218.974,13 de rendimento");
    expect(screen.getByRole("img", { name: /R\$\s405\.294,13/ })).toBeInTheDocument();
    const marcos = within(resposta()).getByRole("list", { name: "Marcos" });
    expect(marcos).toHaveTextContent("Em 1 ano");
    expect(marcos).toHaveTextContent("Em 5 anos");
    expect(marcos).toHaveTextContent("Em 10 anos");
    expect(resposta()).toHaveTextContent("não descontam a inflação");
  });

  it("a meta: no prazo, já alcançada e depois do prazo", () => {
    abrir();
    digitar(/Meta/, "30000000");
    expect(resposta()).toHaveTextContent("Você chega a R$ 300.000,00 em jan/2035, daqui a 8 anos e 1 mês.");
    digitar(/Meta/, "4000000");
    expect(resposta()).toHaveTextContent("Você já tem a meta.");
    digitar(/Meta/, "50000000");
    expect(resposta()).toHaveTextContent("No prazo não chega: em 10 anos você tem R$ 405.294,13. Mantendo o plano, chega em jun/2038.");
  });

  it("sem prazo, ou fora de 1 a 50 anos, pede o prazo", () => {
    abrir();
    digitar("Por quanto tempo", "0");
    expect(resposta()).toHaveTextContent("Digite por quanto tempo, de 1 a 50 anos.");
    expect(resposta()).not.toHaveTextContent("R$");
  });

  it("sem a taxa, pede a taxa; sem carteira, os campos vêm vazios", () => {
    abrir(null, 0, 0);
    expect(resposta()).toHaveTextContent("Digite quanto o seu dinheiro rende, de 0 a 100% ao ano.");
    expect(valor("Hoje você tem")).toBe("");
    expect(screen.queryByText("sua carteira hoje, em Investimentos")).toBeNull();
  });
});

describe("Quanto vai render: sem valores e o gráfico", () => {
  const abrir = (hojeIso = HOJE, valorCarteira = 48320, aporteMedio = 1150) =>
    render(<QuantoVaiRender anoPct={12} valorCarteira={valorCarteira} aporteMedio={aporteMedio} hojeIso={hojeIso} />);
  const resposta = () => screen.getByRole("region", { name: "Resposta" });

  it("sem nenhum valor, pede um deles em vez de mostrar R$ 0,00", () => {
    abrir(HOJE, 0, 0);
    expect(resposta()).toHaveTextContent("Digite quanto você tem hoje ou quanto põe por mês.");
    expect(resposta()).not.toHaveTextContent("R$");
    digitar("Põe por mês", "10000");
    expect(resposta()).toHaveTextContent("Em 10 anos · dez/2036");
  });

  // Com um tamanho de verdade, o Recharts desenha no jsdom.
  describe("o gráfico", () => {
    const original = HTMLElement.prototype.getBoundingClientRect;
    const larguraOriginal = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth")!;
    beforeEach(() => {
      // A posição do mouse é dividida por getBoundingClientRect().width / offsetWidth, que no jsdom é 0.
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => 760 });
      HTMLElement.prototype.getBoundingClientRect = function (this: HTMLElement) {
        // O Recharts mede os textos dos eixos num span próprio; o resto é o quadro do gráfico.
        const [width, height] = this.id === "recharts_measurement_span" ? [(this.textContent ?? "").length * 6.6, 14] : [760, 214];
        return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height, toJSON: () => ({}) } as DOMRect;
      };
    });
    afterEach(() => {
      HTMLElement.prototype.getBoundingClientRect = original;
      Object.defineProperty(HTMLElement.prototype, "offsetWidth", larguraOriginal);
    });
    const textos = (c: HTMLElement, eixo: "x" | "y") =>
      [...c.querySelectorAll(`.recharts-${eixo}Axis .recharts-cartesian-axis-tick-value`)].map((t) => nbsp(t.textContent ?? ""));

    it("os valores do eixo ficam numa linha só, sem R$ e sem casa à toa", () => {
      const { container } = abrir();
      const valores = textos(container, "y");
      expect(valores.length).toBeGreaterThan(2);
      for (const v of valores) expect(v).toMatch(/^\d+(,\d)?( mil| mi)?$/);
      for (const t of container.querySelectorAll(".recharts-yAxis text")) expect(t.querySelectorAll("tspan")).toHaveLength(1);
    });

    it("o último ano cabe no gráfico", () => {
      const { container } = abrir();
      expect(textos(container, "x").at(0)).toBe("hoje");
      expect(textos(container, "x").at(-1)).toBe("2036");
      const xs = [...container.querySelectorAll(".recharts-xAxis .recharts-cartesian-axis-tick text")].map((t) => Number(t.getAttribute("x")));
      expect(760 - Math.max(...xs)).toBeGreaterThanOrEqual(16);
    });

    it("a marca da meta fica no mês em que ela é alcançada", () => {
      const { container } = abrir();
      digitar(/Meta/, "30000000");
      const xs = [...container.querySelectorAll(".recharts-xAxis .recharts-cartesian-axis-tick text")].map((t) => Number(t.getAttribute("x")));
      const [inicio, fim] = [Math.min(...xs), Math.max(...xs)];
      const marca = Number(container.querySelector(".recharts-reference-dot circle")!.getAttribute("cx"));
      expect(marca).toBeCloseTo(inicio + ((fim - inicio) * 97) / 120, 1);
    });

    it("a dica diz o mês e o ano do ponto, também fora de dezembro", () => {
      const { container } = abrir("2027-03-10");
      const xs = [...container.querySelectorAll(".recharts-xAxis .recharts-cartesian-axis-tick text")].map((t) => Number(t.getAttribute("x")));
      const umAno = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) / 10;
      // O jsdom não tem pageX/pageY, que o Recharts usa.
      const quadro = container.querySelector(".recharts-wrapper")!;
      const mover = createEvent.mouseMove(quadro);
      Object.defineProperties(mover, { pageX: { value: umAno }, pageY: { value: 100 } });
      fireEvent(quadro, mover);
      const dica = container.querySelector(".recharts-tooltip-wrapper")!;
      expect(dica).toHaveTextContent("mar/2028");
      expect(dica).not.toHaveTextContent("Fim de");
      expect(dica).toHaveTextContent("R$ 68.661,87");
    });
  });
});
