import { describe, expect, it } from "vitest";
import {
  atalhosDeData,
  desde,
  formatarData,
  grupoDaTarefa,
  isoDoDia,
  textoDoPrazo,
  textoDoPrazoProjeto,
} from "@/modules/tarefas/lib/datas";
import { compararFechadas, compararTarefas } from "@/modules/tarefas/lib/ordem";
import type { Task } from "@/modules/tarefas/lib/tipos";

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

describe("isoDoDia", () => {
  it("usa a data local", () => {
    expect(isoDoDia(new Date(2026, 11, 17, 23, 59))).toBe("2026-12-17");
    expect(isoDoDia(new Date(2026, 11, 18, 0, 0))).toBe("2026-12-18");
  });
});

describe("grupoDaTarefa", () => {
  it("agrupa pela data de referência", () => {
    expect(grupoDaTarefa({ do_date: null, due_date: "2026-12-16" }, hoje)).toBe("atrasadas");
    expect(grupoDaTarefa({ do_date: "2026-12-18", due_date: "2026-12-17" }, hoje)).toBe("hoje");
    expect(grupoDaTarefa({ do_date: "2026-12-15", due_date: null }, hoje)).toBe("hoje");
    expect(grupoDaTarefa({ do_date: "2026-12-17", due_date: "2026-12-20" }, hoje)).toBe("hoje");
    expect(grupoDaTarefa({ do_date: "2026-12-18", due_date: null }, hoje)).toBe("amanha");
    expect(grupoDaTarefa({ do_date: null, due_date: "2026-12-24" }, hoje)).toBe("proximos7");
    expect(grupoDaTarefa({ do_date: null, due_date: "2026-12-25" }, hoje)).toBe("depois");
    expect(grupoDaTarefa({ do_date: null, due_date: null }, hoje)).toBe("semData");
  });
});

describe("desde", () => {
  it("avisa quando o quando fazer ficou para trás", () => {
    expect(desde({ do_date: "2026-12-15" }, hoje)).toBe("desde 15/12");
    expect(desde({ do_date: "2026-12-17" }, hoje)).toBeNull();
    expect(desde({ do_date: null }, hoje)).toBeNull();
  });

  it("de outro ano mostra o ano", () => {
    expect(desde({ do_date: "2025-12-30" }, "2026-01-02")).toBe("desde 30/12/2025");
  });
});

describe("formatarData", () => {
  it("omite o ano quando é o de hoje", () => {
    expect(formatarData("2027-02-15", hoje)).toBe("15/02/2027");
    expect(formatarData("2026-12-20", hoje)).toBe("20/12");
  });
});

describe("textoDoPrazo", () => {
  it("descreve o prazo", () => {
    expect(textoDoPrazo("2026-12-15", hoje)).toEqual({ texto: "prazo venceu há 2 dias", tom: "atrasado" });
    expect(textoDoPrazo("2026-12-16", hoje)).toEqual({ texto: "prazo venceu ontem", tom: "atrasado" });
    expect(textoDoPrazo("2026-12-17", hoje)).toEqual({ texto: "prazo hoje", tom: "hoje" });
    expect(textoDoPrazo("2026-12-18", hoje)).toEqual({ texto: "prazo amanhã", tom: "normal" });
    expect(textoDoPrazo("2026-12-20", hoje)).toEqual({ texto: "prazo 20/12", tom: "normal" });
  });
});

describe("textoDoPrazoProjeto", () => {
  it("descreve o prazo do projeto", () => {
    expect(textoDoPrazoProjeto("2027-02-15", hoje).texto).toBe("faltam 60 dias");
    expect(textoDoPrazoProjeto("2026-12-16", hoje)).toEqual({ texto: "atrasado 1 dia", tom: "atrasado" });
    expect(textoDoPrazoProjeto("2026-12-10", hoje)).toEqual({ texto: "atrasado 7 dias", tom: "atrasado" });
    expect(textoDoPrazoProjeto("2026-12-17", hoje)).toEqual({ texto: "vence hoje", tom: "hoje" });
    expect(textoDoPrazoProjeto("2026-12-18", hoje)).toEqual({ texto: "falta 1 dia", tom: "normal" });
  });
});

describe("atalhosDeData", () => {
  it("devolve hoje, amanhã, próxima semana e sem data", () => {
    expect(atalhosDeData(hoje).map((a) => a.valor)).toEqual(["2026-12-17", "2026-12-18", "2026-12-21", null]);
    expect(atalhosDeData("2026-12-21")[2].valor).toBe("2026-12-28");
  });
});

describe("compararTarefas", () => {
  it("ordena por status, prioridade, data e criação", () => {
    const fazendo = tarefa({ id: "fazendo", status: "fazendo", priority: "baixa" });
    const alta = tarefa({ id: "alta", priority: "alta" });
    const m18 = tarefa({ id: "m18", do_date: "2026-12-18" });
    const m20 = tarefa({ id: "m20", do_date: "2026-12-20" });
    const semA = tarefa({ id: "semA", created_at: "2026-12-02T10:00:00Z" });
    const semB = tarefa({ id: "semB", created_at: "2026-12-03T10:00:00Z" });
    const lista = [semB, m20, alta, semA, fazendo, m18].sort(compararTarefas);
    expect(lista.map((t) => t.id)).toEqual(["fazendo", "alta", "m18", "m20", "semA", "semB"]);
  });
});

describe("compararFechadas", () => {
  it("põe a concluída mais recente primeiro", () => {
    const a = tarefa({ id: "a", completed_at: "2026-12-10T10:00:00Z" });
    const b = tarefa({ id: "b", completed_at: "2026-12-12T10:00:00Z" });
    expect([a, b].sort(compararFechadas).map((t) => t.id)).toEqual(["b", "a"]);
  });
});
