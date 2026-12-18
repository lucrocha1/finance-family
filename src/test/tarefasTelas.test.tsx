import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate, useNavigationType } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { useAreas } from "@/modules/tarefas/hooks/useAreas";
import { useEntregaveis } from "@/modules/tarefas/hooks/useEntregaveis";
import { useProjetos } from "@/modules/tarefas/hooks/useProjetos";
import { useTarefas } from "@/modules/tarefas/hooks/useTarefas";
import type { Area, Project, Task } from "@/modules/tarefas/lib/tipos";
import ProjetoPage from "@/modules/tarefas/pages/Projeto";
import ProjetosPage from "@/modules/tarefas/pages/Projetos";
import TarefasPage from "@/modules/tarefas/pages/Tarefas";

// As três telas de Tarefas & Projetos, com os hooks de leitura e gravação no lugar do banco.

vi.mock("@/modules/tarefas/hooks/useAreas", () => ({ useAreas: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useEntregaveis", () => ({ useEntregaveis: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useProjetos", () => ({ useProjetos: vi.fn() }));
vi.mock("@/modules/tarefas/hooks/useTarefas", () => ({ useTarefas: vi.fn() }));
vi.mock("@/hooks/useToday", () => ({ useToday: () => new Date(2026, 11, 17) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const HOJE = "2026-12-17";
const AREAS: Area[] = [
  { id: "a1", name: "Faculdade", position: 0 },
  { id: "a2", name: "Casa", position: 1 },
];

const tarefa = (over: Partial<Task>): Task => ({
  id: "t", title: "Tarefa", description: null, status: "a_fazer", priority: "media",
  do_date: null, due_date: null, area_id: null, project_id: null, repeat_every: null, repeat_unit: null,
  repeated_from_id: null, deliverable_id: null, completed_at: null, created_at: "2026-12-01T10:00:00", ...over,
});

const projeto = (over: Partial<Project>): Project => ({
  id: "p1", name: "Organizar a faculdade", description: null, area_id: "a1", status: "em_andamento",
  due_date: null, completed_at: null, links: [], created_at: "2026-12-01T10:00:00", ...over,
});

function mockAreas(areas: Area[] = AREAS) {
  const api = { areas, loading: false, criar: vi.fn(), renomear: vi.fn(), reordenar: vi.fn(), apagar: vi.fn(async () => {}) };
  vi.mocked(useAreas).mockReturnValue(api as unknown as ReturnType<typeof useAreas>);
  return api;
}

function mockProjetos(projetos: Project[] = [], tarefasDeProjetos: Task[] = []) {
  const api = {
    projetos, tarefasDeProjetos, loading: false,
    criar: vi.fn(async (n: Partial<Project>) => projeto({ ...n, id: "p9" })),
    atualizar: vi.fn(async () => true), concluir: vi.fn(async () => 2), apagar: vi.fn(async () => {}), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(useProjetos).mockReturnValue(api as unknown as ReturnType<typeof useProjetos>);
  return api;
}

function mockTarefas(tarefas: Task[] = []) {
  const api = {
    tarefas, checklist: new Map(), loading: false,
    criar: vi.fn(async (n: { title: string }) => tarefa({ id: "nova", title: n.title })),
    atualizar: vi.fn(async () => {}), apagar: vi.fn(async () => {}), carregarFechadasAntigas: vi.fn(async () => true),
    adicionarItem: vi.fn(), atualizarItem: vi.fn(), moverItem: vi.fn(), removerItem: vi.fn(), recarregar: vi.fn(async () => {}),
  };
  vi.mocked(useTarefas).mockReturnValue(api as unknown as ReturnType<typeof useTarefas>);
  return api;
}

const Endereco = () => {
  const l = useLocation();
  // Como se chegou aqui: POP = voltou no histórico, PUSH = passo novo, REPLACE = trocou o passo.
  const tipo = useNavigationType();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="endereco">{l.pathname + l.search}</output>
      <output data-testid="navegacao">{tipo}</output>
      <button type="button" data-testid="avancar" onClick={() => navigate(1)} />
    </>
  );
};

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/tarefas" element={<TarefasPage />} />
        <Route path="/tarefas/projetos" element={<ProjetosPage />} />
        <Route path="/tarefas/projetos/:id" element={<ProjetoPage />} />
      </Routes>
      <Endereco />
    </MemoryRouter>,
  );
}

const endereco = () => screen.getByTestId("endereco").textContent;
const navegacao = () => screen.getByTestId("navegacao").textContent;
const titulosDeGrupo = () => screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
const paragrafo = (texto: string) => screen.getByText((_, el) => el?.tagName === "P" && el.textContent === texto);

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.mocked(useEntregaveis).mockReturnValue({ entregaveis: [], loading: false, criar: vi.fn(), atualizar: vi.fn(), mover: vi.fn(), apagar: vi.fn(), recarregar: vi.fn() } as unknown as ReturnType<typeof useEntregaveis>);
  // Radix Select precisa disto no jsdom.
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

describe("Tarefas", () => {
  const LISTA = [
    tarefa({ id: "t1", title: "Ler cap. 4", do_date: HOJE, area_id: "a1" }),
    tarefa({ id: "t2", title: "Pagar taxa", due_date: "2026-12-15" }),
    tarefa({ id: "t3", title: "Separar roupas", do_date: "2026-12-18" }),
    tarefa({ id: "t4", title: "Do projeto pausado", do_date: HOJE, project_id: "p2" }),
  ];
  const PROJETOS = [projeto({}), projeto({ id: "p2", name: "Imposto", status: "pausado" })];

  it("mostra os grupos e o resumo do topo, sem as tarefas de projeto pausado", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas");
    expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1", "Amanhã · 1"]);
    expect(screen.queryByText("Do projeto pausado")).toBeNull();
    expect(paragrafo("3 abertas · 2 para hoje")).toBeInTheDocument();
    // A pílula da área e o contexto da tarefa solta (o nome da área dela).
    expect(screen.getAllByText("Faculdade")).toHaveLength(2);
  });

  it("sem tarefas mostra o vazio", () => {
    mockAreas();
    mockProjetos();
    mockTarefas([]);
    abrir("/tarefas");
    expect(screen.getByText("Nenhuma tarefa por aqui")).toBeInTheDocument();
  });

  it("?tarefa=t1 abre o painel; fechar tira só esse parâmetro", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas?tarefa=t1&x=1");
    expect(screen.getByLabelText("Título")).toHaveValue("Ler cap. 4");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(endereco()).toBe("/tarefas?x=1"));
    // Aberto por link: não há passo do app para voltar, só sai o parâmetro.
    expect(navegacao()).toBe("REPLACE");
  });

  it("aberto pela tela, fechar volta o passo do histórico (Voltar não cai numa cópia da tela)", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas?x=1");
    fireEvent.click(screen.getByRole("button", { name: "Pagar taxa" }));
    expect(endereco()).toBe("/tarefas?x=1&tarefa=t2");
    expect(navegacao()).toBe("PUSH");
    // Trocar de tarefa com o painel aberto não cria outro passo.
    fireEvent.click(screen.getByRole("button", { name: "Ler cap. 4", hidden: true }));
    expect(endereco()).toBe("/tarefas?x=1&tarefa=t1");
    expect(navegacao()).toBe("REPLACE");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(endereco()).toBe("/tarefas?x=1"));
    expect(navegacao()).toBe("POP");
  });

  it("depois de fechar, o Avançar do navegador reabre e fechar de novo ainda fecha", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: "Pagar taxa" }));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(endereco()).toBe("/tarefas"));
    fireEvent.click(screen.getByTestId("avancar"));
    expect(endereco()).toBe("/tarefas?tarefa=t2");
    expect(await screen.findByLabelText("Título")).toHaveValue("Pagar taxa");
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    await waitFor(() => expect(endereco()).toBe("/tarefas"));
    expect(navegacao()).toBe("POP");
  });

  it("?tarefa= de uma tarefa que a tela não tem sai do endereço", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas?tarefa=nao-existe&x=1");
    await waitFor(() => expect(endereco()).toBe("/tarefas?x=1"));
    expect(navegacao()).toBe("REPLACE");
    expect(screen.queryByLabelText("Título")).toBeNull();
  });

  it("o título da linha abre o painel pelo endereço", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: "Pagar taxa" }));
    expect(endereco()).toBe("/tarefas?tarefa=t2");
    expect(screen.getByLabelText("Título")).toHaveValue("Pagar taxa");
  });

  it("o painel grava o rascunho na tarefa dona, mesmo trocando de tarefa", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas(LISTA);
    abrir("/tarefas?tarefa=t1");
    fireEvent.change(screen.getByLabelText("Título"), { target: { value: "Ler cap. 5" } });
    fireEvent.click(screen.getByRole("button", { name: "Pagar taxa", hidden: true }));
    expect(api.atualizar).toHaveBeenCalledWith("t1", { title: "Ler cap. 5" });
  });

  describe("período", () => {
    const COM_DATAS = [
      ...LISTA,
      tarefa({ id: "t5", title: "Revisar prova", do_date: "2026-12-28" }),
      tarefa({ id: "t6", title: "Sem data nenhuma" }),
    ];
    const abrirPeriodo = () => fireEvent.click(screen.getByRole("button", { name: /^Período:/ }));

    it("Esta semana (segunda a domingo) deixa as atrasadas e tira as de depois e as sem data; a escolha fica salva", () => {
      mockAreas();
      mockProjetos(PROJETOS);
      mockTarefas(COM_DATAS);
      abrir("/tarefas");
      expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1", "Amanhã · 1", "Depois · 1", "Sem data · 1"]);
      abrirPeriodo();
      fireEvent.click(screen.getByRole("button", { name: "Esta semana" }));
      expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1", "Amanhã · 1"]);
      expect(screen.getByRole("button", { name: "Período: Esta semana" })).toBeInTheDocument();
      expect(localStorage.getItem("flow.tarefas.periodo")).toBe("semana");
    });

    it("Hoje mostra as atrasadas e as de hoje", () => {
      localStorage.setItem("flow.tarefas.periodo", "hoje");
      mockAreas();
      mockProjetos(PROJETOS);
      mockTarefas(COM_DATAS);
      abrir("/tarefas");
      expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1"]);
    });

    it("personalizado: o primeiro e o último dia no calendário, que começa na segunda e fala português", () => {
      mockAreas();
      mockProjetos(PROJETOS);
      mockTarefas(COM_DATAS);
      abrir("/tarefas");
      abrirPeriodo();
      expect(screen.getByText("dezembro 2026")).toBeInTheDocument();
      const cabecalho = screen.getAllByRole("columnheader").map((c) => c.textContent);
      expect(cabecalho[0]).toBe("seg");
      fireEvent.click(screen.getByRole("gridcell", { name: "28" }));
      expect(screen.getByText("Agora escolha o último dia")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("gridcell", { name: "31" }));
      expect(screen.getByRole("button", { name: "Período: 28/12 – 31/12" })).toBeInTheDocument();
      expect(titulosDeGrupo()).toEqual(["Depois · 1"]);
      expect(screen.getByText("Revisar prova")).toBeInTheDocument();
    });

    it("período sem nenhuma tarefa mostra o vazio do período", () => {
      localStorage.setItem("flow.tarefas.periodo", "hoje");
      mockAreas();
      mockProjetos(PROJETOS);
      mockTarefas([tarefa({ id: "x", title: "Mais tarde", do_date: "2027-01-10" })]);
      abrir("/tarefas");
      expect(screen.getByText("Nenhuma tarefa neste período")).toBeInTheDocument();
    });
  });

  it("trocar para Quadro mostra as colunas e a escolha fica salva", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: "Quadro" }));
    const tons = { "A fazer": "warning", Fazendo: "data", Feito: "success" };
    for (const [coluna, tom] of Object.entries(tons)) expect(screen.getByRole("region", { name: coluna })).toHaveAttribute("data-tone", tom);
    expect(localStorage.getItem("flow.tarefas.vista")).toBe("quadro");
  });

  it("vista e área salvas que não valem mais voltam para Lista e Todas", () => {
    localStorage.setItem("flow.tarefas.vista", "calendario");
    localStorage.setItem("flow.tarefas.area", "area-apagada");
    mockAreas();
    mockProjetos(PROJETOS);
    mockTarefas(LISTA);
    abrir("/tarefas");
    expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Todas" })).toHaveAttribute("aria-pressed", "true");
    expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1", "Amanhã · 1"]);
  });

  it("no celular não há Quadro: a vista salva vira Lista", () => {
    const largura = window.innerWidth;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 });
    try {
      localStorage.setItem("flow.tarefas.vista", "quadro");
      mockAreas();
      mockProjetos(PROJETOS);
      mockTarefas(LISTA);
      abrir("/tarefas");
      expect(screen.queryByRole("button", { name: "Quadro" })).toBeNull();
      expect(titulosDeGrupo()).toEqual(["Atrasadas · 1", "Hoje · 1", "Amanhã · 1"]);
    } finally {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: largura });
    }
  });

  it("Nova tarefa nasce com a área do filtro", async () => {
    localStorage.setItem("flow.tarefas.area", "a1");
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas(LISTA);
    abrir("/tarefas");
    expect(screen.getByRole("button", { name: "Faculdade" })).toHaveAttribute("aria-pressed", "true");
    expect(titulosDeGrupo()).toEqual(["Hoje · 1"]);
    fireEvent.click(screen.getByRole("button", { name: "Nova tarefa" }));
    const campo = screen.getByRole("textbox", { name: "Nova tarefa" });
    fireEvent.change(campo, { target: { value: "Comprar o livro" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(api.criar).toHaveBeenCalledWith({ title: "Comprar o livro", area_id: "a1", project_id: null }));
  });

  it("marcar a linha como feita grava a situação", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas(LISTA);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: 'Marcar "Pagar taxa" como feita' }));
    expect(api.atualizar).toHaveBeenCalledWith("t2", { status: "feito" });
  });

  it("Ver todas as feitas busca as antigas e mostra todas", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas([
      tarefa({ id: "f1", title: "Feita ontem", status: "feito", completed_at: "2026-12-16T12:00:00" }),
      tarefa({ id: "f2", title: "Feita há um mês", status: "feito", completed_at: "2026-11-10T12:00:00" }),
    ]);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: /Feitas recentes/ }));
    expect(screen.getByText("Feita ontem")).toBeInTheDocument();
    expect(screen.queryByText("Feita há um mês")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as feitas" }));
    expect(api.carregarFechadasAntigas).toHaveBeenCalled();
    expect(await screen.findByText("Feita há um mês")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ver todas as feitas" })).toBeNull();
  });

  it("se as antigas não vierem, continua em Feitas recentes com o botão", async () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas([
      tarefa({ id: "f1", title: "Feita ontem", status: "feito", completed_at: "2026-12-16T12:00:00" }),
      tarefa({ id: "f2", title: "Feita há um mês", status: "feito", completed_at: "2026-11-10T12:00:00" }),
    ]);
    api.carregarFechadasAntigas.mockResolvedValue(false);
    abrir("/tarefas");
    fireEvent.click(screen.getByRole("button", { name: /Feitas recentes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as feitas" }));
    await waitFor(() => expect(api.carregarFechadasAntigas).toHaveBeenCalled());
    await Promise.resolve();
    expect(screen.getByRole("button", { name: /Feitas recentes/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ver todas as feitas" })).toBeInTheDocument();
    expect(screen.queryByText("Feita há um mês")).toBeNull();
  });

  it("sem nenhuma feita nos últimos 14 dias, Ver todas as feitas continua na tela", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas([
      tarefa({ id: "t1", title: "Aberta", do_date: HOJE }),
      tarefa({ id: "f2", title: "Feita há um mês", status: "feito", completed_at: "2026-11-10T12:00:00" }),
    ]);
    abrir("/tarefas");
    expect(screen.queryByRole("button", { name: /Feitas recentes/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as feitas" }));
    expect(api.carregarFechadasAntigas).toHaveBeenCalled();
  });

  it("só com feitas antigas: o vazio e, embaixo, Ver todas as feitas", () => {
    mockAreas();
    mockProjetos(PROJETOS);
    const api = mockTarefas([tarefa({ id: "f2", title: "Feita há um mês", status: "feito", completed_at: "2026-11-10T12:00:00" })]);
    abrir("/tarefas");
    expect(screen.getByText("Nenhuma tarefa por aqui")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ver todas as feitas" }));
    expect(api.carregarFechadasAntigas).toHaveBeenCalled();
  });
});

describe("Projetos", () => {
  it("cartões na ordem, filtro de área e Concluídos", () => {
    mockAreas();
    mockProjetos([
      projeto({ id: "p2", name: "Reforma", area_id: "a2", status: "planejado" }),
      projeto({ id: "p1", name: "Organizar a faculdade" }),
      projeto({ id: "p3", name: "Antigo", area_id: "a2", status: "concluido", completed_at: "2026-12-01T10:00:00" }),
    ]);
    mockTarefas();
    abrir("/tarefas/projetos");
    expect(titulosDeGrupo()).toEqual(["Organizar a faculdade", "Reforma"]);
    fireEvent.click(screen.getByRole("button", { name: "Casa" }));
    expect(titulosDeGrupo()).toEqual(["Reforma"]);
    expect(localStorage.getItem("flow.tarefas.area")).toBe("a2");
    fireEvent.click(screen.getByRole("button", { name: "Concluídos" }));
    expect(titulosDeGrupo()).toEqual(["Antigo"]);
  });

  it("sem projetos mostra o vazio", () => {
    mockAreas();
    mockProjetos([]);
    mockTarefas();
    abrir("/tarefas/projetos");
    expect(screen.getByText("Nenhum projeto ainda")).toBeInTheDocument();
  });

  it("Novo projeto cria e leva à página dele", async () => {
    mockAreas();
    const api = mockProjetos([]);
    mockTarefas();
    abrir("/tarefas/projetos");
    fireEvent.click(screen.getAllByRole("button", { name: "Novo projeto" })[0]);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "TCC" } });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Área" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("option", { name: "Faculdade" }));
    fireEvent.click(screen.getByRole("button", { name: "Criar projeto" }));
    await waitFor(() => expect(endereco()).toBe("/tarefas/projetos/p9"));
    expect(api.criar).toHaveBeenCalledWith(expect.objectContaining({ name: "TCC", area_id: "a1" }));
  });
});

describe("Projeto", () => {
  const DO_PROJETO = [
    tarefa({ id: "t1", title: "Ler cap. 4", project_id: "p1", do_date: HOJE }),
    tarefa({ id: "t2", title: "Fazer o resumo", project_id: "p1", status: "fazendo" }),
    tarefa({ id: "t3", title: "Comprar a apostila", project_id: "p1", status: "feito", completed_at: "2026-11-01T10:00:00" }),
  ];

  it("Concluir com tarefas abertas avisa e, confirmando, conclui", async () => {
    mockAreas();
    const projetos = mockProjetos([projeto({})]);
    const tarefas = mockTarefas(DO_PROJETO);
    abrir("/tarefas/projetos/p1");
    expect(useTarefas).toHaveBeenCalledWith({ projectId: "p1" });
    fireEvent.click(screen.getByRole("button", { name: "Concluir" }));
    const aviso = await screen.findByRole("alertdialog");
    expect(within(aviso).getByText("Ainda há 2 tarefas abertas. Concluir cancela essas tarefas.")).toBeInTheDocument();
    fireEvent.click(within(aviso).getByRole("button", { name: "Concluir" }));
    await waitFor(() => expect(projetos.concluir).toHaveBeenCalledWith("p1"));
    await waitFor(() => expect(tarefas.recarregar).toHaveBeenCalled());
    expect(toast.success).toHaveBeenCalledWith("Projeto concluído.");
  });

  it("mostra a linha do topo, o aviso de pausado, o progresso e todas as feitas", () => {
    mockAreas();
    mockProjetos([projeto({ status: "pausado", due_date: "2027-02-15" })]);
    mockTarefas(DO_PROJETO);
    abrir("/tarefas/projetos/p1");
    expect(screen.getByRole("heading", { level: 2, name: "Organizar a faculdade" })).toBeInTheDocument();
    expect(paragrafo("Faculdade · Pausado · prazo 15/02/2027 · faltam 60 dias")).toBeInTheDocument();
    expect(screen.getByText("Pausado: as tarefas deste projeto não aparecem em Tarefas.")).toBeInTheDocument();
    expect(paragrafo("1 de 3 tarefas")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Projetos/ })).toHaveAttribute("href", "/tarefas/projetos");
    expect(screen.getByRole("button", { name: /^Feitas · 1/ })).toBeInTheDocument();
  });

  it("Nova tarefa neste projeto cria pelo hook do projeto", async () => {
    mockAreas();
    mockProjetos([projeto({})]);
    const api = mockTarefas(DO_PROJETO);
    abrir("/tarefas/projetos/p1");
    const campo = screen.getByPlaceholderText("Nova tarefa neste projeto");
    fireEvent.change(campo, { target: { value: "Imprimir o resumo" } });
    fireEvent.keyDown(campo, { key: "Enter" });
    await waitFor(() => expect(api.criar).toHaveBeenCalledWith({ title: "Imprimir o resumo" }));
  });

  it("projeto concluído não tem o campo de nova tarefa", () => {
    mockAreas();
    mockProjetos([projeto({ status: "concluido", completed_at: "2026-12-10T10:00:00" })]);
    mockTarefas(DO_PROJETO);
    abrir("/tarefas/projetos/p1");
    expect(screen.getByRole("button", { name: "Reabrir" })).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Nova tarefa neste projeto")).toBeNull();
  });

  it("Editar que não grava deixa o diálogo aberto com o que foi digitado", async () => {
    mockAreas();
    const api = mockProjetos([projeto({})]);
    mockTarefas(DO_PROJETO);
    api.atualizar.mockResolvedValueOnce(false);
    abrir("/tarefas/projetos/p1");
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    const dialogo = await screen.findByRole("dialog");
    fireEvent.change(within(dialogo).getByLabelText("Nome"), { target: { value: "Faculdade 2027" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(api.atualizar).toHaveBeenCalledWith("p1", expect.objectContaining({ name: "Faculdade 2027" })));
    await waitFor(() => expect(within(dialogo).getByRole("button", { name: "Salvar" })).toBeEnabled());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(within(dialogo).getByLabelText("Nome")).toHaveValue("Faculdade 2027");
    // Gravou na segunda: fecha.
    fireEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("projeto que não existe leva de volta para Projetos", () => {
    mockAreas();
    mockProjetos([projeto({})]);
    mockTarefas([]);
    abrir("/tarefas/projetos/nada");
    expect(screen.getByText("Projeto não encontrado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver os projetos" })).toHaveAttribute("href", "/tarefas/projetos");
  });
});
