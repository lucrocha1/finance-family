import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

import { DetailPanel } from "@/components/base/DetailPanel";
import { GroupedList } from "@/components/base/GroupedList";
import { KanbanBoard } from "@/components/base/KanbanBoard";

describe("GroupedList", () => {
  it("mostra o título com a contagem e o item; seção vazia não aparece", () => {
    render(
      <GroupedList
        sections={[
          { id: "a", title: "Atrasadas", items: ["Pagar luz"] },
          { id: "b", title: "Hoje", items: [] },
        ]}
        getKey={(i) => i}
        renderItem={(i) => <p>{i}</p>}
      />,
    );
    expect(screen.getByText("Atrasadas · 1")).toBeInTheDocument();
    expect(screen.getByText("Pagar luz")).toBeInTheDocument();
    expect(screen.queryByText(/Hoje/)).toBeNull();
  });

  it("count troca o número, hint e action aparecem", () => {
    render(
      <GroupedList
        sections={[{ id: "e", title: "Macro", items: ["x"], count: "2/5", hint: <span>vence amanhã</span>, action: <button>Editar</button> }]}
        getKey={(i) => i}
        renderItem={(i) => <p>{i}</p>}
      />,
    );
    expect(screen.getByText("Macro · 2/5")).toBeInTheDocument();
    expect(screen.queryByText("Macro · 1")).toBeNull();
    expect(screen.getByText("vence amanhã")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Editar" })).toBeInTheDocument();
  });

  it("seção recolhível começa fechada e abre ao clicar no título", () => {
    render(
      <GroupedList
        sections={[{ id: "c", title: "Concluídas", items: ["Feito 1"], collapsible: true, defaultCollapsed: true }]}
        getKey={(i) => i}
        renderItem={(i) => <p>{i}</p>}
      />,
    );
    const botao = screen.getByRole("button", { name: /Concluídas · 1/ });
    expect(botao).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Feito 1")).toBeNull();
    fireEvent.click(botao);
    expect(botao).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Feito 1")).toBeInTheDocument();
  });
});

describe("KanbanBoard", () => {
  const columns = [
    { id: "fazer", title: "A fazer", items: ["t1"] },
    { id: "fazendo", title: "Fazendo", items: [] as string[] },
    { id: "feito", title: "Feito", items: [] as string[] },
  ];
  const fakeDt = () => {
    const store: Record<string, string> = {};
    return {
      setData: (k: string, v: string) => {
        store[k] = v;
      },
      getData: (k: string) => store[k] ?? "",
      effectAllowed: "",
      dropEffect: "",
    };
  };
  const setup = (onMove = vi.fn()) => {
    render(<KanbanBoard columns={columns} getKey={(i) => i} renderCard={(i) => <span>{i}</span>} onMove={onMove} aria-label="Quadro" />);
    return onMove;
  };

  it("mostra as três colunas", () => {
    setup();
    for (const t of ["A fazer", "Fazendo", "Feito"]) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it("pinta a coluna pelo tom e usa neutro quando não tem", () => {
    render(
      <KanbanBoard
        columns={[
          { id: "a", title: "Pendente", tone: "warning", items: [] as string[] },
          { id: "b", title: "Sem tom", items: [] as string[] },
        ]}
        getKey={(i) => i}
        renderCard={(i) => <span>{i}</span>}
        onMove={vi.fn()}
      />,
    );
    const pendente = screen.getByRole("region", { name: "Pendente" });
    expect(pendente).toHaveAttribute("data-tone", "warning");
    expect(pendente.className).toContain("border-t-warning/70");
    expect(screen.getByRole("region", { name: "Sem tom" })).toHaveAttribute("data-tone", "neutral");
  });

  it("soltar noutra coluna chama onMove e mostra 'Solte aqui' no alvo", () => {
    const onMove = setup();
    const dataTransfer = fakeDt();
    const card = screen.getByText("t1").closest("[draggable]")!;
    const col = screen.getByText("Fazendo").closest("section")!;
    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(col, { dataTransfer });
    expect(screen.getByText("Solte aqui")).toBeInTheDocument();
    fireEvent.drop(col, { dataTransfer });
    expect(onMove).toHaveBeenCalledWith("t1", "fazendo");
  });

  it("soltar na própria coluna não chama onMove", () => {
    const onMove = setup();
    const dataTransfer = fakeDt();
    const card = screen.getByText("t1").closest("[draggable]")!;
    const col = screen.getByText("A fazer").closest("section")!;
    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(col, { dataTransfer });
    fireEvent.drop(col, { dataTransfer });
    expect(onMove).not.toHaveBeenCalled();
  });
});

describe("DetailPanel", () => {
  it("aberto mostra título e conteúdo; Fechar avisa", () => {
    const onOpenChange = vi.fn();
    render(
      <DetailPanel open onOpenChange={onOpenChange} title="Detalhe" footer={<button>Salvar</button>}>
        <p>conteúdo</p>
      </DetailPanel>,
    );
    expect(screen.getByText("Detalhe")).toBeInTheDocument();
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("no iPhone, o topo e o Fechar descem da barra de status e o rodapé sobe da barra de início", () => {
    render(
      <DetailPanel open onOpenChange={vi.fn()} title="Detalhe" footer={<button>Salvar</button>}>
        <p>conteúdo</p>
      </DetailPanel>,
    );
    expect(screen.getByRole("button", { name: "Fechar" }).className).toContain("top-[calc(1rem+env(safe-area-inset-top))]");
    expect(screen.getByText("Detalhe").parentElement).toHaveClass("pt-[calc(1rem+env(safe-area-inset-top))]");
    expect(screen.getByRole("button", { name: "Salvar" }).parentElement).toHaveClass("pb-[calc(1rem+env(safe-area-inset-bottom))]");
  });
});
