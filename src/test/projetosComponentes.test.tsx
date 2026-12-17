import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { CartaoProjeto } from "@/modules/tarefas/components/CartaoProjeto";
import { ProjetoDialog } from "@/modules/tarefas/components/ProjetoDialog";
import { LinksDoProjeto } from "@/modules/tarefas/components/LinksDoProjeto";
import type { Area, Project, Task, TaskStatus } from "@/modules/tarefas/lib/tipos";

const HOJE = "2026-12-17";

const projeto = (over: Partial<Project> = {}): Project => ({
  id: "p1",
  name: "TCC",
  description: null,
  area_id: "a1",
  status: "em_andamento",
  due_date: null,
  completed_at: null,
  links: [],
  created_at: "2026-12-01T00:00:00Z",
  ...over,
});

const tarefa = (i: number, status: TaskStatus, over: Partial<Task> = {}): Task => ({
  id: `t${i}`,
  title: `Tarefa ${i}`,
  description: null,
  status,
  priority: "media",
  do_date: null,
  due_date: null,
  area_id: null,
  project_id: "p1",
  repeat_every: null,
  repeat_unit: null,
  repeated_from_id: null,
  completed_at: null,
  created_at: "2026-12-01T00:00:00Z",
  ...over,
});

const doze = (): Task[] => [
  ...Array.from({ length: 8 }, (_, i) => tarefa(i, "feito")),
  ...Array.from({ length: 4 }, (_, i) => tarefa(10 + i, "a_fazer")),
  tarefa(20, "cancelado"),
];

const area: Area = { id: "a1", name: "Faculdade", position: 0 };

const cartao = (p: Project, a: Area | null = area, tarefas: Task[] = doze()) =>
  render(
    <MemoryRouter>
      <CartaoProjeto projeto={p} area={a} tarefas={tarefas} hoje={HOJE} />
    </MemoryRouter>,
  );

describe("CartaoProjeto", () => {
  it("mostra o progresso sem contar as canceladas", () => {
    cartao(projeto());
    expect(screen.getByText("8 de 12 tarefas")).toBeInTheDocument();
    expect(screen.getByText("Faculdade · Em andamento")).toBeInTheDocument();
  });

  it("mostra quantos dias faltam para o prazo", () => {
    cartao(projeto({ due_date: "2027-02-15" }));
    expect(screen.getByText("faltam 60 dias")).toBeInTheDocument();
  });

  it("atrasado fica em vermelho", () => {
    cartao(projeto({ due_date: "2026-12-16" }));
    expect(screen.getByText("atrasado 1 dia")).toHaveClass("text-destructive");
  });

  it("sem prazo e sem área", () => {
    cartao(projeto(), null);
    expect(screen.getByText("sem prazo")).toBeInTheDocument();
    expect(screen.getByText("Sem área · Em andamento")).toBeInTheDocument();
  });

  it("mostra a próxima tarefa com a data", () => {
    cartao(projeto(), area, [tarefa(1, "a_fazer", { do_date: "2026-12-17" }), tarefa(2, "a_fazer", { do_date: "2026-12-30" })]);
    expect(screen.getByText("Próxima: Tarefa 1 · hoje")).toBeInTheDocument();
  });

  it("aponta para a tela do projeto", () => {
    cartao(projeto());
    expect(screen.getByRole("link")).toHaveAttribute("href", "/tarefas/projetos/p1");
  });
});

describe("ProjetoDialog", () => {
  it("só habilita Criar projeto com nome e área, e salva em andamento", async () => {
    // Radix Select precisa disto no jsdom.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.scrollIntoView ??= () => {};
    const onSalvar = vi.fn().mockResolvedValue(undefined);
    render(
      <ProjetoDialog open onOpenChange={() => {}} areas={[area]} onCriarArea={vi.fn()} onSalvar={onSalvar} />,
    );
    const criar = screen.getByRole("button", { name: "Criar projeto" });
    expect(criar).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "TCC" } });
    expect(criar).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Área" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Faculdade" }));
    expect(criar).toBeEnabled();
    fireEvent.click(criar);
    await waitFor(() => expect(onSalvar).toHaveBeenCalled());
    expect(onSalvar).toHaveBeenCalledWith({
      name: "TCC",
      area_id: "a1",
      status: "em_andamento",
      due_date: null,
      description: null,
    });
  });
});

describe("LinksDoProjeto", () => {
  it("adiciona um link e põe https:// no endereço", () => {
    const onChange = vi.fn();
    render(<LinksDoProjeto links={[]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "+ Adicionar link" }));
    fireEvent.change(screen.getByLabelText("Rótulo"), { target: { value: "Drive" } });
    fireEvent.change(screen.getByLabelText("Endereço"), { target: { value: "drive.google.com/x" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar" }));
    expect(onChange).toHaveBeenCalledWith([{ label: "Drive", url: "https://drive.google.com/x" }]);
  });
});
