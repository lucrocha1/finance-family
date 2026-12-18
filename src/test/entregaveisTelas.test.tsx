import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { EntregaveisDoProjeto } from "@/modules/tarefas/components/EntregaveisDoProjeto";
import { PainelTarefa } from "@/modules/tarefas/components/PainelTarefa";
import { useAreas } from "@/modules/tarefas/hooks/useAreas";
import { useEntregaveis } from "@/modules/tarefas/hooks/useEntregaveis";
import { useProjetos } from "@/modules/tarefas/hooks/useProjetos";
import { useTarefas } from "@/modules/tarefas/hooks/useTarefas";
import type { Area, Deliverable, Project, Task } from "@/modules/tarefas/lib/tipos";
import ProjetoPage from "@/modules/tarefas/pages/Projeto";
import TarefasPage from "@/modules/tarefas/pages/Tarefas";

vi.mock("@/modules/tarefas/hooks/useAreas", () => ({ useAreas: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useProjetos", () => ({ useProjetos: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useTarefas", () => ({ useTarefas: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useEntregaveis", () => ({ useEntregaveis: vi.fn() }));
vi.mock("@/hooks/useToday", () => ({ useToday: () => new Date(2026, 11, 17) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const HOJE = "2026-12-17";
const AREAS: Area[] = [{ id: "a1", name: "Faculdade", position: 0 }];

const tarefa = (over: Partial<Task>): Task => ({
  id: "t", title: "Tarefa", description: null, status: "a_fazer", priority: "media",
  do_date: null, due_date: null, area_id: null, project_id: "p1", repeat_every: null, repeat_unit: null,
  repeated_from_id: null, deliverable_id: null, completed_at: null, created_at: "2026-12-01T10:00:00", ...over,
});
const projeto = (over: Partial<Project> = {}): Project => ({
  id: "p1", name: "Organizar a faculdade", description: null, area_id: "a1", status: "em_andamento",
  due_date: null, completed_at: null, links: [], created_at: "2026-12-01T10:00:00", ...over,
});
const entregavel = (over: Partial<Deliverable>): Deliverable => ({
  id: "e1", project_id: "p1", name: "Trabalho de Macro", due_date: null, position: 0, created_at: "2026-12-01T10:00:00", ...over,
});

const MACRO = entregavel({});
const PROVA = entregavel({ id: "e2", name: "Prova", position: 1 });
const TAREFAS = [
  tarefa({ id: "t1", title: "Ler artigo", deliverable_id: "e1" }),
  tarefa({ id: "t2", title: "Escrever", deliverable_id: "e1" }),
  tarefa({ id: "t3", title: "Entregar", deliverable_id: "e1", status: "feito", completed_at: "2026-12-16T10:00:00" }),
  tarefa({ id: "t4", title: "Solta" }),
];

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

describe("EntregaveisDoProjeto", () => {
  const props = () => ({
    entregaveis: [MACRO, PROVA],
    tarefas: [
      ...TAREFAS,
      tarefa({ id: "t5", title: "Estudar", deliverable_id: "e2", status: "feito" }),
    ],
    hoje: HOJE,
    somenteLeitura: false,
    onCriar: vi.fn(async () => true),
    onAtualizar: vi.fn(async () => true),
    onMover: vi.fn(),
    onApagar: vi.fn(),
  });

  it("mostra nome, contagem e o ✓ só no de 100%", () => {
    render(<EntregaveisDoProjeto {...props()} />);
    expect(screen.getByRole("button", { name: "Trabalho de Macro" })).toBeInTheDocument();
    expect(screen.getByText("1/3")).toBeInTheDocument();
    expect(screen.getByText("1/1")).toBeInTheDocument();
    const marcas = screen.getAllByLabelText("Concluído");
    expect(marcas).toHaveLength(1);
    expect(marcas[0].getAttribute("class")).toContain("text-success");
  });

  it("100% arredondado não é concluído: 199 de 200 não mostra o ✓", () => {
    const p = props();
    p.entregaveis = [MACRO];
    p.tarefas = Array.from({ length: 200 }, (_, i) => tarefa({ id: `m${i}`, deliverable_id: "e1", status: i < 199 ? "feito" : "a_fazer" }));
    render(<EntregaveisDoProjeto {...p} />);
    expect(screen.getByText("199/200")).toBeInTheDocument();
    expect(screen.queryByLabelText("Concluído")).toBeNull();
  });

  it("entregável concluído com prazo vencido não mostra o prazo", () => {
    const p = props();
    p.entregaveis = [entregavel({ due_date: "2026-12-10" })];
    p.tarefas = [tarefa({ id: "f1", deliverable_id: "e1", status: "feito" })];
    render(<EntregaveisDoProjeto {...p} />);
    expect(screen.getByLabelText("Concluído")).toBeInTheDocument();
    expect(screen.queryByText(/prazo/)).toBeNull();
  });

  it("a ordem da lateral desempata como a lista (created_at, depois nome)", () => {
    const p = props();
    p.entregaveis = [
      entregavel({ id: "c", name: "Beta", position: 0, created_at: "2026-12-02T10:00:00" }),
      entregavel({ id: "b", name: "Alfa", position: 0, created_at: "2026-12-02T10:00:00" }),
      entregavel({ id: "a", name: "Zeta", position: 0, created_at: "2026-12-01T10:00:00" }),
    ];
    p.tarefas = [];
    render(<EntregaveisDoProjeto {...p} />);
    const nomes = screen.getAllByRole("listitem").map((li) => within(li).getAllByRole("button")[0].textContent);
    expect(nomes).toEqual(["Zeta", "Alfa", "Beta"]);
  });

  it("novo entregável: nome + Salvar chama onCriar", () => {
    const p = props();
    render(<EntregaveisDoProjeto {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Novo entregável" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Prova de Cálculo" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(p.onCriar).toHaveBeenCalledWith("Prova de Cálculo");
  });

  it("se não gravar, o formulário fica aberto com o que foi digitado", async () => {
    const p = props();
    p.onCriar = vi.fn(async () => false);
    render(<EntregaveisDoProjeto {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Novo entregável" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Prova de Cálculo" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(p.onCriar).toHaveBeenCalled());
    expect(screen.getByLabelText("Nome")).toHaveValue("Prova de Cálculo");
  });

  it("gravou: o formulário fecha", async () => {
    render(<EntregaveisDoProjeto {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Novo entregável" }));
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "X" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByLabelText("Nome")).toBeNull());
  });

  it("sem nome o Salvar fica desligado", () => {
    render(<EntregaveisDoProjeto {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Novo entregável" }));
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("apagar com 2 tarefas pergunta antes e diz quantas ficam sem entregável", async () => {
    const p = props();
    p.tarefas = [tarefa({ id: "a", deliverable_id: "e1" }), tarefa({ id: "b", deliverable_id: "e1" })];
    render(<EntregaveisDoProjeto {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Trabalho de Macro" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText("Apagar o entregável? As 2 tarefas dele ficam sem entregável.")).toBeInTheDocument();
    expect(p.onApagar).not.toHaveBeenCalled();
    const alerta = screen.getByRole("alertdialog");
    fireEvent.click(within(alerta).getByRole("button", { name: "Apagar" }));
    expect(p.onApagar).toHaveBeenCalledWith("e1");
  });

  it("sem tarefa o texto do apagar é curto", async () => {
    const p = props();
    p.tarefas = [];
    render(<EntregaveisDoProjeto {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Prova" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText("Apagar o entregável?", { selector: "p" })).toBeInTheDocument();
  });

  it("subir e descer chamam onMover", () => {
    const p = props();
    render(<EntregaveisDoProjeto {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Descer Trabalho de Macro" }));
    fireEvent.click(screen.getByRole("button", { name: "Subir Prova" }));
    expect(p.onMover).toHaveBeenCalledWith("e1", "baixo");
    expect(p.onMover).toHaveBeenCalledWith("e2", "cima");
  });

  it("somente leitura esconde criar, editar e ordenar", () => {
    render(<EntregaveisDoProjeto {...props()} somenteLeitura />);
    expect(screen.queryByRole("button", { name: "Novo entregável" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Trabalho de Macro" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Subir|Descer/ })).toBeNull();
    expect(screen.getByText("Trabalho de Macro")).toBeInTheDocument();
  });

  it("sem entregável mostra o convite", () => {
    render(<EntregaveisDoProjeto {...props()} entregaveis={[]} />);
    expect(screen.getByText("Separe o projeto em partes.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Novo entregável" })).toBeInTheDocument();
  });

  it("prazo vencido sai em vermelho e o de hoje em amarelo", () => {
    const p = props();
    p.entregaveis = [entregavel({ due_date: "2026-12-10" }), entregavel({ id: "e2", name: "Prova", due_date: HOJE })];
    p.tarefas = [];
    render(<EntregaveisDoProjeto {...p} />);
    expect(screen.getByText("prazo venceu há 7 dias").className).toContain("text-destructive");
    expect(screen.getByText("prazo hoje").className).toContain("text-warning");
  });
});

function mocks(opc: { tarefas?: Task[]; entregaveis?: Deliverable[]; projeto?: Project } = {}) {
  const proj = opc.projeto ?? projeto();
  vi.mocked(useAreas).mockReturnValue({ areas: AREAS, loading: false, criar: vi.fn(), renomear: vi.fn(), reordenar: vi.fn(), apagar: vi.fn() } as unknown as ReturnType<typeof useAreas>);
  vi.mocked(useProjetos).mockReturnValue({
    projetos: [proj], tarefasDeProjetos: [], loading: false, criar: vi.fn(), atualizar: vi.fn(async () => true),
    concluir: vi.fn(), apagar: vi.fn(), recarregar: vi.fn(),
  } as unknown as ReturnType<typeof useProjetos>);
  const tarefasApi = {
    tarefas: opc.tarefas ?? TAREFAS, checklist: new Map(), loading: false,
    criar: vi.fn(async (n: { title: string }) => tarefa({ id: "nova", title: n.title })),
    atualizar: vi.fn(async () => {}), apagar: vi.fn(async () => {}), carregarFechadasAntigas: vi.fn(async () => true),
    adicionarItem: vi.fn(), atualizarItem: vi.fn(), moverItem: vi.fn(), removerItem: vi.fn(), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(useTarefas).mockReturnValue(tarefasApi as unknown as ReturnType<typeof useTarefas>);
  const entApi = {
    entregaveis: opc.entregaveis ?? [MACRO], loading: false,
    criar: vi.fn(async (_p: string, name: string) => entregavel({ id: "e9", name })),
    atualizar: vi.fn(async () => true), mover: vi.fn(async () => {}), apagar: vi.fn(async () => true), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(useEntregaveis).mockReturnValue(entApi as unknown as ReturnType<typeof useEntregaveis>);
  return { tarefasApi, entApi };
}

const abrirProjeto = () =>
  render(
    <MemoryRouter initialEntries={["/tarefas/projetos/p1"]}>
      <Routes>
        <Route path="/tarefas/projetos/:id" element={<ProjetoPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Projeto com entregáveis", () => {
  it("agrupa a lista por entregável, com Sem entregável no fim", () => {
    mocks();
    abrirProjeto();
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos).toContain("Trabalho de Macro · 1/3");
    expect(titulos).toContain("Sem entregável · 0/1");
    expect(titulos.indexOf("Trabalho de Macro · 1/3")).toBeLessThan(titulos.indexOf("Sem entregável · 0/1"));
  });

  it("o [+] do grupo cria a tarefa dentro do entregável com Enter", async () => {
    const { tarefasApi } = mocks();
    abrirProjeto();
    fireEvent.click(screen.getByRole("button", { name: "Nova tarefa em Trabalho de Macro" }));
    const campo = screen.getByPlaceholderText("Nova tarefa em Trabalho de Macro");
    fireEvent.change(campo, { target: { value: "Revisar" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(tarefasApi.criar).toHaveBeenCalledWith({ title: "Revisar", deliverable_id: "e1" }));
  });

  it("o campo de cima continua criando sem entregável", async () => {
    const { tarefasApi } = mocks();
    abrirProjeto();
    const campo = screen.getByPlaceholderText("Nova tarefa neste projeto");
    fireEvent.change(campo, { target: { value: "Avulsa" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(tarefasApi.criar).toHaveBeenCalledWith({ title: "Avulsa" }));
  });

  it("na lista agrupada a linha não repete o nome do grupo; nas feitas, sim", () => {
    mocks();
    abrirProjeto();
    const linha = screen.getByText("Ler artigo").closest("div.rounded-lg") as HTMLElement;
    expect(within(linha).queryByText("Trabalho de Macro")).toBeNull();
    expect(within(screen.getByText("Solta").closest("div.rounded-lg") as HTMLElement).queryByText("Trabalho de Macro")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Feitas/ }));
    const feita = screen.getByText("Entregar").closest("div.rounded-lg") as HTMLElement;
    expect(within(feita).getByText("Trabalho de Macro")).toBeInTheDocument();
  });

  it("a caixa do [+] fecha ao sair do foco vazia e fica se tem texto", () => {
    mocks();
    abrirProjeto();
    fireEvent.click(screen.getByRole("button", { name: "Nova tarefa em Trabalho de Macro" }));
    const campo = screen.getByPlaceholderText("Nova tarefa em Trabalho de Macro");
    fireEvent.change(campo, { target: { value: "Rascunho" } });
    fireEvent.blur(campo);
    expect(screen.getByPlaceholderText("Nova tarefa em Trabalho de Macro")).toBeInTheDocument();
    fireEvent.change(campo, { target: { value: "" } });
    fireEvent.blur(campo);
    expect(screen.queryByPlaceholderText("Nova tarefa em Trabalho de Macro")).toBeNull();
  });

  it("o cartão do quadro mostra o nome do entregável", () => {
    localStorage.setItem("flow.tarefas.vista", "quadro");
    mocks();
    abrirProjeto();
    const cartao = screen.getByText("Ler artigo").closest("div.rounded-lg") as HTMLElement;
    expect(within(cartao).getByText("Trabalho de Macro")).toBeInTheDocument();
  });

  it("apagar o entregável pela lateral relê as tarefas", async () => {
    const { tarefasApi, entApi } = mocks();
    abrirProjeto();
    fireEvent.click(screen.getByRole("button", { name: "Trabalho de Macro" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    const alerta = await screen.findByRole("alertdialog");
    expect(within(alerta).getByText("Apagar o entregável? As 3 tarefas dele ficam sem entregável.")).toBeInTheDocument();
    fireEvent.click(within(alerta).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(entApi.apagar).toHaveBeenCalledWith("e1"));
    await waitFor(() => expect(tarefasApi.recarregar).toHaveBeenCalled());
    expect(entApi.apagar.mock.invocationCallOrder[0]).toBeLessThan(tarefasApi.recarregar.mock.invocationCallOrder[0]);
  });

  it("se apagar falhar, as tarefas não são relidas", async () => {
    const { tarefasApi, entApi } = mocks();
    entApi.apagar.mockResolvedValue(false);
    abrirProjeto();
    fireEvent.click(screen.getByRole("button", { name: "Trabalho de Macro" }));
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    const alerta = await screen.findByRole("alertdialog");
    fireEvent.click(within(alerta).getByRole("button", { name: "Apagar" }));
    await waitFor(() => expect(entApi.apagar).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(tarefasApi.recarregar).not.toHaveBeenCalled();
  });

  it("projeto concluído não deixa criar entregável nem tarefa dentro dele", () => {
    mocks({ projeto: projeto({ status: "concluido", completed_at: "2026-12-10T10:00:00" }) });
    abrirProjeto();
    expect(screen.queryByRole("button", { name: "Novo entregável" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Nova tarefa em/ })).toBeNull();
  });

  it("sem entregável nenhum a lista segue por data", () => {
    mocks({ entregaveis: [] });
    abrirProjeto();
    const titulos = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(titulos.some((t) => t?.startsWith("Sem entregável"))).toBe(false);
    expect(screen.queryByRole("button", { name: /^Nova tarefa em/ })).toBeNull();
  });
});

describe("Tarefas com entregáveis", () => {
  it("a linha mostra Projeto · Entregável", () => {
    mocks({ tarefas: [tarefa({ id: "t1", title: "Ler artigo", deliverable_id: "e1", do_date: HOJE })] });
    render(
      <MemoryRouter initialEntries={["/tarefas"]}>
        <Routes>
          <Route path="/tarefas" element={<TarefasPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Organizar a faculdade · Trabalho de Macro")).toBeInTheDocument();
  });
});

describe("PainelTarefa com entregáveis", () => {
  const projetos = [projeto(), projeto({ id: "p2", name: "Outro" })];
  const elemento = (t: Task, entregaveis: Deliverable[], onChange = vi.fn()) => (
    <PainelTarefa
      tarefa={t} checklist={[]} areas={AREAS} projetos={projetos} entregaveis={entregaveis} hoje={HOJE}
      onOpenChange={vi.fn()} onChange={onChange} onCancelar={vi.fn()} onApagar={vi.fn()}
      onAdicionar={vi.fn()} onAlternar={vi.fn()} onEditar={vi.fn()} onMover={vi.fn()} onRemover={vi.fn()}
    />
  );

  it("trocar o projeto manda deliverable_id nulo junto", async () => {
    const onChange = vi.fn();
    render(elemento(tarefa({ deliverable_id: "e1" }), [MACRO], onChange));
    fireEvent.click(screen.getByRole("combobox", { name: "Projeto" }));
    fireEvent.click(await screen.findByRole("option", { name: "Outro" }));
    expect(onChange).toHaveBeenCalledWith({ project_id: "p2", deliverable_id: null });
  });

  it("o campo Entregável só aparece se o projeto tem entregáveis, e escolher grava", async () => {
    const onChange = vi.fn();
    const { unmount } = render(elemento(tarefa({}), [], onChange));
    expect(screen.queryByRole("combobox", { name: "Entregável" })).toBeNull();
    unmount();
    render(elemento(tarefa({}), [MACRO, entregavel({ id: "x", project_id: "p2", name: "De outro" })], onChange));
    fireEvent.click(screen.getByRole("combobox", { name: "Entregável" }));
    expect(screen.queryByRole("option", { name: "De outro" })).toBeNull();
    expect(await screen.findByRole("option", { name: "Nenhum" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "Trabalho de Macro" }));
    expect(onChange).toHaveBeenCalledWith({ deliverable_id: "e1" });
  });
});
