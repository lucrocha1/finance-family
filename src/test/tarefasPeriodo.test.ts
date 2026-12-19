import { describe, expect, it } from "vitest";

import { filtrarPorPeriodo, intervaloDoPeriodo, PERIODOS_RAPIDOS, tarefaNoPeriodo, textoDoPeriodo } from "@/modules/tarefas/lib/periodo";
import type { Task } from "@/modules/tarefas/lib/tipos";

// O filtro de período de Tarefas: Hoje, Esta semana (de segunda a domingo), Este mês e um intervalo escolhido.

const HOJE = "2026-12-17"; // quinta-feira

const tarefa = (over: Partial<Task>): Task => ({
  id: "t", title: "Tarefa", description: null, status: "a_fazer", priority: "media",
  do_date: null, due_date: null, area_id: null, project_id: null, repeat_every: null, repeat_unit: null,
  repeated_from_id: null, deliverable_id: null, completed_at: null, created_at: "2026-12-01T10:00:00", ...over,
});

describe("intervaloDoPeriodo", () => {
  it("Todas não tem intervalo", () => {
    expect(intervaloDoPeriodo({ tipo: "todas" }, HOJE)).toBeNull();
  });

  it("Hoje é só o dia", () => {
    expect(intervaloDoPeriodo({ tipo: "hoje" }, HOJE)).toEqual({ de: HOJE, ate: HOJE });
  });

  it("a semana começa na segunda e acaba no domingo", () => {
    expect(intervaloDoPeriodo({ tipo: "semana" }, HOJE)).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
  });

  it("no domingo, a semana ainda é a que começou na segunda anterior", () => {
    expect(intervaloDoPeriodo({ tipo: "semana" }, "2026-12-20")).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
  });

  it("na segunda, a semana começa no próprio dia", () => {
    expect(intervaloDoPeriodo({ tipo: "semana" }, "2026-12-21")).toEqual({ de: "2026-12-21", ate: "2026-12-27" });
  });

  it("o mês vai do dia 1 ao último dia", () => {
    expect(intervaloDoPeriodo({ tipo: "mes" }, HOJE)).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    expect(intervaloDoPeriodo({ tipo: "mes" }, "2027-02-10")).toEqual({ de: "2027-02-01", ate: "2027-02-28" });
  });

  it("o personalizado é o intervalo escolhido", () => {
    expect(intervaloDoPeriodo({ tipo: "personalizado", de: "2026-12-01", ate: "2026-12-05" }, HOJE)).toEqual({
      de: "2026-12-01",
      ate: "2026-12-05",
    });
  });
});

describe("tarefaNoPeriodo", () => {
  const semana = { de: "2026-12-14", ate: "2026-12-20" };

  it("entra pela data de quando fazer ou pelo prazo", () => {
    expect(tarefaNoPeriodo(tarefa({ do_date: "2026-12-19" }), semana, HOJE)).toBe(true);
    expect(tarefaNoPeriodo(tarefa({ due_date: "2026-12-20" }), semana, HOJE)).toBe(true);
    expect(tarefaNoPeriodo(tarefa({ do_date: "2026-12-30", due_date: "2026-12-16" }), semana, HOJE)).toBe(true);
  });

  it("fora do período ou sem data não entra", () => {
    expect(tarefaNoPeriodo(tarefa({ do_date: "2026-12-21" }), semana, HOJE)).toBe(false);
    expect(tarefaNoPeriodo(tarefa({}), semana, HOJE)).toBe(false);
  });

  it("aberta de antes entra quando o período inclui hoje: ainda está pendente", () => {
    expect(tarefaNoPeriodo(tarefa({ due_date: "2026-12-01" }), semana, HOJE)).toBe(true);
    expect(tarefaNoPeriodo(tarefa({ do_date: "2026-11-30", status: "fazendo" }), { de: HOJE, ate: HOJE }, HOJE)).toBe(true);
  });

  it("aberta de antes não entra num período que não inclui hoje", () => {
    expect(tarefaNoPeriodo(tarefa({ due_date: "2026-12-01" }), { de: "2026-12-21", ate: "2026-12-27" }, HOJE)).toBe(false);
    expect(tarefaNoPeriodo(tarefa({ due_date: "2026-11-01" }), { de: "2026-12-01", ate: "2026-12-10" }, HOJE)).toBe(false);
  });

  it("feita ou cancelada entra pelo dia em que foi fechada", () => {
    const feita = tarefa({ status: "feito", do_date: "2026-12-01", completed_at: "2026-12-16T15:00:00" });
    expect(tarefaNoPeriodo(feita, semana, HOJE)).toBe(true);
    expect(tarefaNoPeriodo(feita, { de: "2026-12-01", ate: "2026-12-01" }, HOJE)).toBe(false);
    const cancelada = tarefa({ status: "cancelado", completed_at: "2026-12-10T09:00:00" });
    expect(tarefaNoPeriodo(cancelada, semana, HOJE)).toBe(false);
  });
});

describe("filtrarPorPeriodo", () => {
  it("sem intervalo devolve tudo", () => {
    const lista = [tarefa({ id: "a" }), tarefa({ id: "b", do_date: "2027-01-01" })];
    expect(filtrarPorPeriodo(lista, null, HOJE)).toBe(lista);
  });

  it("com intervalo fica só o que entra", () => {
    const lista = [tarefa({ id: "a" }), tarefa({ id: "b", do_date: HOJE }), tarefa({ id: "c", do_date: "2027-01-01" })];
    expect(filtrarPorPeriodo(lista, { de: HOJE, ate: HOJE }, HOJE).map((t) => t.id)).toEqual(["b"]);
  });
});

describe("textoDoPeriodo", () => {
  it("nomeia os rápidos e mostra as datas do personalizado", () => {
    expect(PERIODOS_RAPIDOS.map((p) => textoDoPeriodo({ tipo: p }, HOJE))).toEqual(["Todas", "Hoje", "Esta semana", "Este mês"]);
    expect(textoDoPeriodo({ tipo: "personalizado", de: "2026-12-01", ate: "2026-12-05" }, HOJE)).toBe("01/12 – 05/12");
    expect(textoDoPeriodo({ tipo: "personalizado", de: "2026-12-28", ate: "2027-01-03" }, HOJE)).toBe("28/12 – 03/01/2027");
    expect(textoDoPeriodo({ tipo: "personalizado", de: HOJE, ate: HOJE }, HOJE)).toBe("17/12");
  });
});
