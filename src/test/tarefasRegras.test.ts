import { describe, expect, it } from "vitest";
import { agruparAbertas, fechadasRecentes, filtrarTarefas, FILTRO_PADRAO } from "@/modules/tarefas/lib/filtros";
import { ordenarProjetos, progresso, proximaTarefa } from "@/modules/tarefas/lib/projetos";
import { explicacaoDaRepeticao, fraseDaRepeticao } from "@/modules/tarefas/lib/repeticao";
import type { Project, Task } from "@/modules/tarefas/lib/tipos";

const hoje = "2026-12-17";

function tarefa(p: Partial<Task>): Task {
  return {
    id: "x",
    title: "t",
    description: null,
    status: "a_fazer",
    priority: "media",
    do_date: null,
    due_date: null,
    area_id: null,
    project_id: null,
    repeat_every: null,
    repeat_unit: null,
    repeated_from_id: null, deliverable_id: null,
    completed_at: null,
    created_at: "2026-12-01T10:00:00Z",
    ...p,
  };
}

function projeto(p: Partial<Project>): Project {
  return {
    id: "p",
    name: "Projeto",
    description: null,
    area_id: null,
    status: "em_andamento",
    due_date: null,
    completed_at: null,
    links: [],
    created_at: "2026-12-01T10:00:00Z",
    ...p,
  };
}

function mapa(ps: Project[]) {
  return new Map(ps.map((p) => [p.id, p]));
}

function diasAtras(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

describe("filtrarTarefas", () => {
  const projetos = mapa([
    projeto({ id: "pa", status: "em_andamento", area_id: "fac" }),
    projeto({ id: "pp", status: "pausado" }),
    projeto({ id: "pc", status: "concluido" }),
  ]);

  it("some com tarefa de projeto pausado ou concluído", () => {
    const ts = [
      tarefa({ id: "1", project_id: "pp" }),
      tarefa({ id: "2", project_id: "pc" }),
      tarefa({ id: "3", project_id: "pa" }),
    ];
    expect(filtrarTarefas(ts, projetos, FILTRO_PADRAO).map((t) => t.id)).toEqual(["3"]);
  });

  it("área acha a solta e a de projeto da área", () => {
    const ts = [
      tarefa({ id: "solta", area_id: "fac" }),
      tarefa({ id: "doProjeto", project_id: "pa" }),
      tarefa({ id: "outra", area_id: "trab" }),
    ];
    const r = filtrarTarefas(ts, projetos, { ...FILTRO_PADRAO, areaId: "fac" });
    expect(r.map((t) => t.id)).toEqual(["solta", "doProjeto"]);
  });

  it("projeto 'sem' só as sem projeto e id específico filtra", () => {
    const ts = [tarefa({ id: "a" }), tarefa({ id: "b", project_id: "pa" })];
    expect(filtrarTarefas(ts, projetos, { ...FILTRO_PADRAO, projeto: "sem" }).map((t) => t.id)).toEqual(["a"]);
    expect(filtrarTarefas(ts, projetos, { ...FILTRO_PADRAO, projeto: "pa" }).map((t) => t.id)).toEqual(["b"]);
  });

  it("busca sem acento e sem maiúscula", () => {
    const ts = [tarefa({ id: "a", title: "Ler o capítulo 4 de Macro" }), tarefa({ id: "b", title: "Outra" })];
    expect(filtrarTarefas(ts, projetos, { ...FILTRO_PADRAO, busca: "macro" }).map((t) => t.id)).toEqual(["a"]);
    expect(filtrarTarefas(ts, projetos, { ...FILTRO_PADRAO, busca: "capitulo" }).map((t) => t.id)).toEqual(["a"]);
  });
});

describe("agruparAbertas", () => {
  it("só abertas, sem grupos vazios, na ordem dos grupos", () => {
    const ts = [
      tarefa({ id: "sd" }),
      tarefa({ id: "feita", status: "feito", do_date: hoje }),
      tarefa({ id: "atr", due_date: "2026-12-10" }),
      tarefa({ id: "hj", do_date: hoje, status: "fazendo" }),
    ];
    const g = agruparAbertas(ts, hoje);
    expect(g.map((x) => x.id)).toEqual(["atrasadas", "hoje", "semData"]);
    expect(g[0].titulo).toBe("Atrasadas");
    expect(g.flatMap((x) => x.tarefas.map((t) => t.id))).toEqual(["atr", "hj", "sd"]);
  });
});

describe("fechadasRecentes", () => {
  it("14 dias, mais recente primeiro", () => {
    const ts = [
      tarefa({ id: "velha", status: "feito", completed_at: diasAtras(15) }),
      tarefa({ id: "tres", status: "feito", completed_at: diasAtras(3) }),
      tarefa({ id: "ontem", status: "cancelado", completed_at: diasAtras(1) }),
      tarefa({ id: "aberta" }),
    ];
    const h = new Date();
    const hojeLocal = `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`;
    expect(fechadasRecentes(ts, hojeLocal).map((t) => t.id)).toEqual(["ontem", "tres"]);
  });
});

describe("progresso", () => {
  it("conta sem canceladas", () => {
    const p = progresso([{ status: "feito" }, { status: "feito" }, { status: "a_fazer" }, { status: "cancelado" }]);
    expect(p).toEqual({ feitas: 2, total: 3, pct: 67 });
    expect(progresso([])).toEqual({ feitas: 0, total: 0, pct: 0 });
  });
});

describe("proximaTarefa", () => {
  it("a de data mais perto; ignora feitas; null sem abertas", () => {
    const ts = [
      tarefa({ id: "sem" }),
      tarefa({ id: "dia21", do_date: "2026-12-21" }),
      tarefa({ id: "feita", status: "feito", do_date: "2026-12-18" }),
    ];
    expect(proximaTarefa(ts)?.id).toBe("dia21");
    expect(proximaTarefa([tarefa({ status: "feito" })])).toBeNull();
  });
});

describe("ordenarProjetos", () => {
  it("ativos por status e prazo; concluídos fora", () => {
    const ps = [
      projeto({ id: "plan", status: "planejado" }),
      projeto({ id: "semPrazo", status: "em_andamento" }),
      projeto({ id: "comPrazo", status: "em_andamento", due_date: "2027-02-15" }),
      projeto({ id: "conc", status: "concluido", completed_at: "2026-12-01T10:00:00Z" }),
    ];
    expect(ordenarProjetos(ps, "ativos").map((p) => p.id)).toEqual(["comPrazo", "semPrazo", "plan"]);
    expect(ordenarProjetos(ps, "concluidos").map((p) => p.id)).toEqual(["conc"]);
  });
});

describe("repetição", () => {
  it("frases", () => {
    expect(fraseDaRepeticao(5, "semana")).toBe("a cada 5 semanas");
    expect(fraseDaRepeticao(1, "mes")).toBe("todo mês");
    expect(fraseDaRepeticao(1, "dia")).toBe("todo dia");
    expect(fraseDaRepeticao(1, "semana")).toBe("toda semana");
    expect(fraseDaRepeticao(1, "ano")).toBe("todo ano");
    expect(fraseDaRepeticao(3, "mes")).toBe("a cada 3 meses");
    expect(explicacaoDaRepeticao(2, "mes")).toBe("A próxima nasce 2 meses depois de você marcar esta como feita.");
    expect(explicacaoDaRepeticao(1, "semana")).toBe("A próxima nasce 1 semana depois de você marcar esta como feita.");
  });
});
