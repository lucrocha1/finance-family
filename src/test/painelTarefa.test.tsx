import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CampoData } from "@/modules/tarefas/components/CampoData";
import { CampoRepeticao } from "@/modules/tarefas/components/CampoRepeticao";
import { ChecklistEditor } from "@/modules/tarefas/components/ChecklistEditor";
import { PainelTarefa } from "@/modules/tarefas/components/PainelTarefa";
import type { Area, ChecklistItem, Project, Task } from "@/modules/tarefas/lib/tipos";

const tarefa: Task = {
  id: "t1", title: "Ler cap. 4", description: null, status: "a_fazer", priority: "media",
  do_date: null, due_date: null, area_id: null, project_id: null, repeat_every: null, repeat_unit: null,
  repeated_from_id: null, completed_at: null, created_at: "2026-12-01T10:00:00",
};
const areas: Area[] = [{ id: "a1", name: "Faculdade", position: 0 }];
const projetos: Project[] = [
  { id: "p1", name: "Macro", description: null, area_id: "a1", status: "em_andamento", due_date: null, completed_at: null, links: [], created_at: "2026-12-01T10:00:00" },
];

function elemento(t: Task | null, onChange = vi.fn(), onOpenChange = vi.fn()) {
  return (
    <PainelTarefa
      tarefa={t} checklist={[]} areas={areas} projetos={projetos} hoje="2026-12-17"
      onOpenChange={onOpenChange} onChange={onChange} onCancelar={vi.fn()} onApagar={vi.fn()}
      onAdicionar={vi.fn()} onAlternar={vi.fn()} onEditar={vi.fn()} onMover={vi.fn()} onRemover={vi.fn()}
    />
  );
}

function painel(t: Partial<Task> = {}, onChange = vi.fn()) {
  render(elemento({ ...tarefa, ...t }, onChange));
  return onChange;
}

describe("PainelTarefa", () => {
  it("título vazio volta o anterior; novo título salva no Enter", () => {
    const onChange = painel();
    const campo = screen.getByLabelText("Título") as HTMLInputElement;
    fireEvent.change(campo, { target: { value: "" } });
    fireEvent.blur(campo);
    expect(onChange).not.toHaveBeenCalled();
    expect(campo.value).toBe("Ler cap. 4");
    fireEvent.change(campo, { target: { value: "Ler cap. 5" } });
    campo.focus();
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ title: "Ler cap. 5" }, "t1");
  });

  it("fechar com o título editado grava uma vez só", () => {
    const onChange = vi.fn();
    const onOpenChange = vi.fn();
    const { rerender } = render(elemento(tarefa, onChange, onOpenChange));
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Novo" } });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    rerender(elemento(null, onChange, onOpenChange));
    expect(onChange.mock.calls.filter(([p]) => "title" in p)).toEqual([[{ title: "Novo" }, "t1"]]);
  });

  it("fechar com a descrição editada grava uma vez só", () => {
    const onChange = vi.fn();
    const { rerender } = render(elemento(tarefa, onChange));
    fireEvent.change(screen.getByLabelText("Descrição"), { target: { value: "Detalhe" } });
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    rerender(elemento(null, onChange));
    expect(onChange.mock.calls.filter(([p]) => "description" in p)).toEqual([[{ description: "Detalhe" }, "t1"]]);
  });

  it("trocar de tarefa com o mesmo título mostra a nova e grava o rascunho na antiga", () => {
    const onChange = vi.fn();
    const { rerender } = render(elemento(tarefa, onChange));
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Rascunho" } });
    rerender(elemento({ ...tarefa, id: "t2", title: "Ler cap. 4" }, onChange));
    expect((screen.getByLabelText("Título") as HTMLInputElement).value).toBe("Ler cap. 4");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ title: "Rascunho" }, "t1");
  });

  it("clicar em Fazendo muda a situação", () => {
    const onChange = painel();
    fireEvent.click(screen.getByRole("button", { name: "Fazendo" }));
    expect(onChange).toHaveBeenCalledWith({ status: "fazendo" });
  });

  it("com projeto, a área mostra a do projeto e fica desligada", () => {
    painel({ project_id: "p1" });
    const area = screen.getByRole("combobox", { name: "Área" });
    expect(area).toBeDisabled();
    expect(screen.getByText("Faculdade (do projeto)")).toBeInTheDocument();
  });

  it("avisa quando o quando fazer cai depois do prazo", () => {
    painel({ do_date: "2026-12-22", due_date: "2026-12-20" });
    expect(screen.getByText("O quando fazer está depois do prazo.")).toBeInTheDocument();
  });
});

describe("CampoData", () => {
  it("atalhos Amanhã e Sem data", () => {
    const onChange = vi.fn();
    render(<CampoData label="Quando fazer" valor="2026-12-20" hoje="2026-12-17" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Quando fazer" }));
    fireEvent.click(screen.getByRole("button", { name: "Amanhã" }));
    expect(onChange).toHaveBeenCalledWith("2026-12-18");
    fireEvent.click(screen.getByRole("button", { name: "Quando fazer" }));
    fireEvent.click(screen.getByRole("button", { name: "Sem data" }));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe("CampoRepeticao", () => {
  it("explica a repetição", () => {
    render(<CampoRepeticao every={5} unit="semana" onChange={vi.fn()} />);
    expect(screen.getByText("A próxima nasce 5 semanas depois de você marcar esta como feita.")).toBeInTheDocument();
  });
});

describe("ChecklistEditor", () => {
  const itens: ChecklistItem[] = [
    { id: "i1", task_id: "t1", content: "Um", done: true, position: 0 },
    { id: "i2", task_id: "t1", content: "Dois", done: false, position: 1 },
    { id: "i3", task_id: "t1", content: "Três", done: false, position: 2 },
  ];
  it("mostra progresso, adiciona e remove", () => {
    const onAdicionar = vi.fn();
    const onRemover = vi.fn();
    render(<ChecklistEditor itens={itens} onAdicionar={onAdicionar} onAlternar={vi.fn()} onEditar={vi.fn()} onMover={vi.fn()} onRemover={onRemover} />);
    expect(screen.getByText("1/3")).toBeInTheDocument();
    const novo = screen.getByLabelText("Adicionar item");
    fireEvent.change(novo, { target: { value: "Fazer o resumo" } });
    fireEvent.keyDown(novo, { key: "Enter" });
    expect(onAdicionar).toHaveBeenCalledWith("Fazer o resumo");
    fireEvent.click(screen.getAllByRole("button", { name: "Remover item" })[1]);
    expect(onRemover).toHaveBeenCalledWith("i2");
  });

  it("editar: Enter salva uma vez; Escape não salva", () => {
    const onEditar = vi.fn();
    render(<ChecklistEditor itens={itens} onAdicionar={vi.fn()} onAlternar={vi.fn()} onEditar={onEditar} onMover={vi.fn()} onRemover={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Dois" }));
    let campo = screen.getByLabelText("Editar item");
    fireEvent.change(campo, { target: { value: "Dois b" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    fireEvent.blur(campo);
    expect(onEditar).toHaveBeenCalledTimes(1);
    expect(onEditar).toHaveBeenCalledWith("i2", "Dois b");
    fireEvent.click(screen.getByRole("button", { name: "Três" }));
    campo = screen.getByLabelText("Editar item");
    fireEvent.change(campo, { target: { value: "Três b" } });
    fireEvent.keyDown(campo, { key: "Escape" });
    fireEvent.blur(campo);
    expect(onEditar).toHaveBeenCalledTimes(1);
  });
});
