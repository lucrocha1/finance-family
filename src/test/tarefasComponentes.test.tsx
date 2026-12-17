import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";

import { FileiraDeAreas } from "@/modules/tarefas/components/FileiraDeAreas";
import { ListaDeTarefas } from "@/modules/tarefas/components/ListaDeTarefas";
import { NovaTarefaInput } from "@/modules/tarefas/components/NovaTarefaInput";
import { TarefaLinha } from "@/modules/tarefas/components/TarefaLinha";
import type { Area, Task } from "@/modules/tarefas/lib/tipos";

const HOJE = "2026-12-17";

const tarefa = (p: Partial<Task> = {}): Task => ({
  id: "t1",
  title: "Pagar taxa",
  description: null,
  status: "a_fazer",
  priority: "media",
  do_date: null,
  due_date: null,
  area_id: null,
  project_id: null,
  repeat_every: null,
  repeat_unit: null,
  repeated_from_id: null,
  completed_at: null,
  created_at: "2026-12-01T10:00:00Z",
  ...p,
});

const linha = (t: Task, extra: Partial<Parameters<typeof TarefaLinha>[0]> = {}) =>
  render(<TarefaLinha tarefa={t} contexto={null} checklist={null} hoje={HOJE} onAlternar={() => {}} onAbrir={() => {}} {...extra} />);

describe("TarefaLinha", () => {
  it("prazo vencido em vermelho", () => {
    linha(tarefa({ due_date: "2026-12-15" }));
    expect(screen.getByText("prazo venceu há 2 dias")).toHaveClass("text-destructive");
  });

  it("prazo hoje em amarelo", () => {
    linha(tarefa({ due_date: HOJE }));
    expect(screen.getByText("prazo hoje")).toHaveClass("text-warning");
  });

  it("Alta mostra ! em amarelo", () => {
    linha(tarefa({ priority: "alta" }));
    expect(screen.getByText("!")).toHaveClass("text-warning");
  });

  it("mostra a repetição e o checklist", () => {
    linha(tarefa({ repeat_every: 5, repeat_unit: "semana" }), { checklist: { feitos: 1, total: 3 } });
    expect(screen.getByText(/a cada 5 semanas/)).toBeInTheDocument();
    expect(screen.getByText("1/3")).toBeInTheDocument();
  });

  it("clicar no círculo chama onAlternar", () => {
    const onAlternar = vi.fn();
    linha(tarefa(), { onAlternar });
    fireEvent.click(screen.getByRole("button", { name: "Marcar como feita" }));
    expect(onAlternar).toHaveBeenCalledOnce();
  });

  it("feita fica riscada e o círculo vira Desmarcar", () => {
    linha(tarefa({ status: "feito", completed_at: "2026-12-16T10:00:00Z" }));
    expect(screen.getByRole("button", { name: "Desmarcar" })).toBeInTheDocument();
    expect(screen.getByText("Pagar taxa")).toHaveClass("line-through");
  });
});

describe("NovaTarefaInput", () => {
  it("Enter com texto cria sem espaços nas pontas e limpa o campo", async () => {
    const onCriar = vi.fn().mockResolvedValue(undefined);
    render(<NovaTarefaInput onCriar={onCriar} />);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "  Comprar pão  " } });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(onCriar).toHaveBeenCalledWith("Comprar pão");
    await waitFor(() => expect(campo).toHaveValue(""));
  });

  it("só espaços não cria", () => {
    const onCriar = vi.fn();
    render(<NovaTarefaInput onCriar={onCriar} />);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "   " } });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(onCriar).not.toHaveBeenCalled();
  });

  it("Esc chama onFechar", () => {
    const onFechar = vi.fn();
    render(<NovaTarefaInput onCriar={vi.fn()} onFechar={onFechar} />);
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(onFechar).toHaveBeenCalledOnce();
  });
});

describe("FileiraDeAreas", () => {
  const areas: Area[] = [
    { id: "a1", name: "Faculdade", position: 0 },
    { id: "a2", name: "Casa", position: 1 },
  ];
  const props = () => ({
    areas,
    selecionada: null,
    onSelecionar: vi.fn(),
    onCriar: vi.fn().mockResolvedValue(undefined),
    onRenomear: vi.fn().mockResolvedValue(undefined),
    onReordenar: vi.fn().mockResolvedValue(undefined),
    onApagar: vi.fn().mockResolvedValue(undefined),
    usoDaArea: () => ({ tarefas: 3, projetos: 1 }),
  });

  it("clicar na pílula seleciona a área", () => {
    const p = props();
    render(<FileiraDeAreas {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Faculdade" }));
    expect(p.onSelecionar).toHaveBeenCalledWith("a1");
  });

  it("apagar pede confirmação com a contagem", async () => {
    const p = props();
    render(<FileiraDeAreas {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar áreas" }));
    fireEvent.click(await screen.findByRole("button", { name: "Apagar Faculdade" }));
    expect(await screen.findByText("3 tarefas e 1 projeto ficam sem área.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(p.onApagar).toHaveBeenCalledWith("a1");
  });
});

describe("ListaDeTarefas", () => {
  it("grupos na ordem e Feitas recentes recolhida", () => {
    const tarefas = [
      tarefa({ id: "a", title: "De amanhã", do_date: "2026-12-18" }),
      tarefa({ id: "b", title: "Vencida", due_date: "2026-12-15" }),
      tarefa({ id: "c", title: "Já feita", status: "feito", completed_at: "2026-12-16T12:00:00" }),
    ];
    render(
      <ListaDeTarefas
        tarefas={tarefas}
        hoje={HOJE}
        contextoDe={() => null}
        checklistDe={() => null}
        onAlternar={() => {}}
        onAbrir={() => {}}
        vazio={<p>vazio</p>}
      />,
    );
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toEqual(["Atrasadas · 1", "Amanhã · 1"]);
    const feitas = screen.getByRole("button", { name: /Feitas recentes/ });
    expect(feitas).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Já feita")).toBeNull();
  });

  it("sem tarefas mostra o vazio", () => {
    render(
      <ListaDeTarefas tarefas={[]} hoje={HOJE} contextoDe={() => null} checklistDe={() => null} onAlternar={() => {}} onAbrir={() => {}} vazio={<p>vazio</p>} />,
    );
    expect(screen.getByText("vazio")).toBeInTheDocument();
  });
});
