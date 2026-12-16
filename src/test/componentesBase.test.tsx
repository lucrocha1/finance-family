import { fireEvent, render, screen } from "@testing-library/react";
import { Target } from "lucide-react";
import { vi } from "vitest";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { SegmentedControl } from "@/components/base/SegmentedControl";

describe("PageHeader", () => {
  it("título opcional vira h2, com descrição e ações", () => {
    render(<PageHeader title="Empréstimo do carro" description="Parcelas e pagamentos" actions={<button>Pagar</button>} />);
    expect(screen.getByRole("heading", { level: 2, name: "Empréstimo do carro" })).toBeInTheDocument();
    expect(screen.getByText("Parcelas e pagamentos")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pagar" })).toBeInTheDocument();
  });

  it("sem título não repete o cabeçalho do app", () => {
    render(
      <PageHeader description="Calculadoras financeiras">
        <p>abas</p>
      </PageHeader>,
    );
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Calculadoras financeiras")).toBeInTheDocument();
    expect(screen.getByText("abas")).toBeInTheDocument();
  });
});

describe("EmptyState", () => {
  it("mostra título, texto e ação", () => {
    const { container } = render(
      <EmptyState icon={Target} title="Nenhuma meta" description="Crie a primeira" action={<button>+ Nova meta</button>} />,
    );
    expect(screen.getByText("Nenhuma meta")).toBeInTheDocument();
    expect(screen.getByText("Crie a primeira")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "+ Nova meta" })).toBeInTheDocument();
    expect(container.firstElementChild?.className).toMatch(/min-h-\[300px\]/);
  });

  it("compacto, para seção vazia, é menor", () => {
    const { container } = render(<EmptyState compact icon={Target} title="Nenhum pagamento registrado." />);
    expect(screen.getByText("Nenhum pagamento registrado.")).toBeInTheDocument();
    expect(container.firstElementChild?.className).not.toMatch(/min-h-\[300px\]/);
  });
});

describe("SegmentedControl", () => {
  // Como numa tela: o valor vem de um estado com o tipo das abas.
  type View = "current" | "planned";
  const inicial = "current" as View;
  const options: { value: View; label: string }[] = [
    { value: "current", label: "Atuais" },
    { value: "planned", label: "Planejados (2)" },
  ];

  it("marca a aba ativa com a pílula do design system", () => {
    render(<SegmentedControl value={inicial} onChange={() => {}} options={options} />);
    const atual = screen.getByRole("button", { name: "Atuais" });
    expect(atual).toHaveAttribute("aria-pressed", "true");
    expect(atual.className).toMatch(/bg-white\/10/);
    expect(screen.getByRole("button", { name: "Planejados (2)" })).toHaveAttribute("aria-pressed", "false");
  });

  it("clicar noutra aba avisa o valor dela", () => {
    const onChange = vi.fn();
    render(<SegmentedControl value={inicial} onChange={onChange} options={options} />);
    fireEvent.click(screen.getByRole("button", { name: "Planejados (2)" }));
    expect(onChange).toHaveBeenCalledWith("planned");
  });

  it("desligado, mostra a aba ativa e não deixa trocar", () => {
    const onChange = vi.fn();
    render(<SegmentedControl disabled value={inicial} onChange={onChange} options={options} />);
    const outra = screen.getByRole("button", { name: "Planejados (2)" });
    expect(outra).toBeDisabled();
    fireEvent.click(outra);
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Atuais" })).toHaveAttribute("aria-pressed", "true");
  });

  it("tamanho pequeno usa texto menor", () => {
    render(<SegmentedControl size="sm" value={inicial} onChange={() => {}} options={options} />);
    expect(screen.getByRole("button", { name: "Atuais" }).className).toMatch(/text-xs/);
  });

  it("o trilho tem a largura das abas, mesmo dentro de uma coluna (PageHeader)", () => {
    render(<SegmentedControl value={inicial} onChange={() => {}} options={options} aria-label="Visão" />);
    expect(screen.getByRole("group", { name: "Visão" }).className).toMatch(/\bw-fit\b/);
  });

  it("num cartão estreito o trilho não encolhe e o texto da aba não quebra", () => {
    render(<SegmentedControl value={inicial} onChange={() => {}} options={options} aria-label="Visão" />);
    expect(screen.getByRole("group", { name: "Visão" }).className).toMatch(/\bshrink-0\b/);
    expect(screen.getByRole("button", { name: "Planejados (2)" }).className).toMatch(/\bwhitespace-nowrap\b/);
  });
});
