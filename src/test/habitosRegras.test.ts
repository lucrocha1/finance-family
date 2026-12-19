import { describe, expect, it } from "vitest";
import { normalizarDias, textoDosDias, ehDoDia, diaDaSemana, isoDoDia } from "@/modules/habitos/lib/dias";
import {
  agruparDeHoje,
  gradeDoHistorico,
  ordenarHabitos,
  resumoDeHoje,
  situacaoDoDia,
} from "@/modules/habitos/lib/habitos";
import {
  fimDaMeditacaoVencida,
  formatarCronometro,
  formatarDuracao,
  rodandoHaMuito,
  segundosDoRegistro,
  semanaDe,
  sobrepostas,
  totaisDaSemana,
  totalDoDia,
} from "@/modules/habitos/lib/metricas";
import type { Habit, HabitDay, MetricEntry } from "@/modules/habitos/lib/tipos";

const HOJE = "2026-12-17"; // quinta

function habito(p: Partial<Habit> & { id: string }): Habit {
  return {
    name: p.id,
    weekdays: [1, 2, 3, 4, 5, 6, 7],
    part_of_day: "manha",
    position: 0,
    metric: null,
    link_path: null,
    archived_at: null,
    created_at: new Date(2026, 11, 1, 9, 0).toISOString(),
    ...p,
  };
}

function marca(habit_id: string, day: string, status: "fazendo" | "feito"): HabitDay {
  return { id: `${habit_id}-${day}`, habit_id, day, status };
}

function registro(p: Partial<MetricEntry> & { id: string }): MetricEntry {
  return {
    metric: "trabalho",
    day: "2026-12-17",
    started_at: null,
    ended_at: null,
    planned_minutes: null,
    value: null,
    created_at: "2026-12-17T12:00:00.000Z",
    ...p,
  };
}

describe("dias", () => {
  it("isoDoDia e diaDaSemana", () => {
    expect(isoDoDia(new Date(2026, 11, 17))).toBe("2026-12-17");
    expect(diaDaSemana("2026-12-14")).toBe(1);
    expect(diaDaSemana("2026-12-20")).toBe(7);
    expect(ehDoDia({ weekdays: [1, 4] }, HOJE)).toBe(true);
    expect(ehDoDia({ weekdays: [1] }, HOJE)).toBe(false);
  });

  it("textoDosDias e normalizarDias", () => {
    expect(textoDosDias([1, 2, 3, 4, 5, 6, 7])).toBe("Todo dia");
    expect(textoDosDias([1, 2, 3, 4, 5])).toBe("Seg a sex");
    expect(textoDosDias([6, 7])).toBe("Fim de semana");
    expect(textoDosDias([4, 1])).toBe("seg · qui");
    expect(normalizarDias([4, 1, 4])).toEqual([1, 4]);
  });
});

describe("habitos", () => {
  const manha = habito({ id: "m", part_of_day: "manha" });
  const tarde = habito({ id: "t", part_of_day: "tarde" });
  const arquivado = habito({ id: "a", part_of_day: "noite", archived_at: "2026-12-05T10:00:00.000Z" });
  const segunda = habito({ id: "s", part_of_day: "noite", weekdays: [1] });
  const todos = [segunda, arquivado, tarde, manha];
  const dias = [marca("m", HOJE, "feito"), marca("t", HOJE, "fazendo")];

  it("situacaoDoDia", () => {
    expect(situacaoDoDia("m", dias, HOJE)).toBe("feito");
    expect(situacaoDoDia("t", dias, HOJE)).toBe("fazendo");
    expect(situacaoDoDia("s", dias, HOJE)).toBe("a_fazer");
  });

  it("no dia seguinte tudo volta a A fazer", () => {
    expect(situacaoDoDia("m", dias, "2026-12-18")).toBe("a_fazer");
  });

  it("agruparDeHoje", () => {
    const g = agruparDeHoje(todos, dias, HOJE);
    expect(g.map((x) => x.titulo)).toEqual(["Manhã", "Tarde", "Fora de hoje"]);
    expect(g[0].feitos).toBe(1);
    expect(g[1].feitos).toBe(0);
    expect(g[2].habitos.map((h) => h.id)).toEqual(["s"]);
    expect(g.flatMap((x) => x.habitos).some((h) => h.id === "a")).toBe(false);
  });

  it("resumoDeHoje", () => {
    expect(resumoDeHoje(todos, dias, HOJE)).toEqual({ feitos: 1, total: 2 });
  });

  it("ordenarHabitos: parte, position, nome", () => {
    const hs = [
      habito({ id: "1", name: "b", part_of_day: "noite" }),
      habito({ id: "2", name: "z", part_of_day: "manha", position: 2 }),
      habito({ id: "3", name: "y", part_of_day: "manha", position: 1 }),
      habito({ id: "4", name: "a", part_of_day: "manha", position: 1 }),
      habito({ id: "5", name: "c", part_of_day: "tarde" }),
    ];
    expect(ordenarHabitos(hs).map((h) => h.id)).toEqual(["4", "3", "2", "5", "1"]);
  });

  it("gradeDoHistorico", () => {
    const h = habito({ id: "g", weekdays: [1, 2, 3, 4, 5], created_at: new Date(2026, 11, 10, 15, 0).toISOString() });
    const g = gradeDoHistorico(h, [marca("g", "2026-12-10", "feito"), marca("g", "2026-12-11", "feito")], HOJE);
    expect(g.semanas).toHaveLength(4);
    expect(g.semanas.every((s) => s.length === 7)).toBe(true);
    expect(g.semanas[0][0].dia).toBe("2026-11-23");
    const estado = (dia: string) => g.semanas.flat().find((c) => c.dia === dia)?.estado;
    expect(estado("2026-11-23")).toBe("antes");
    expect(estado("2026-12-10")).toBe("feito");
    expect(estado("2026-12-12")).toBe("fora");
    expect(estado("2026-12-14")).toBe("faltou");
    expect(estado("2026-12-17")).toBe("faltou");
    expect(estado("2026-12-18")).toBe("futuro");
    expect(g.feitos).toBe(2);
    expect(g.devidos).toBe(6);
  });

  it("gradeDoHistorico: hoje feito conta como feito", () => {
    const h = habito({ id: "g", created_at: new Date(2026, 11, 16, 8, 0).toISOString() });
    const g = gradeDoHistorico(h, [marca("g", HOJE, "feito")], HOJE);
    expect(g.semanas.flat().find((c) => c.dia === HOJE)?.estado).toBe("feito");
    expect(g.feitos).toBe(1);
    expect(g.devidos).toBe(2);
  });
});

describe("metricas", () => {
  const T = (hhmm: string) => `2026-12-17T${hhmm}:00.000Z`;
  const ms = (iso: string) => new Date(iso).getTime();

  it("segundosDoRegistro", () => {
    expect(segundosDoRegistro(registro({ id: "a", value: 120 }), 0)).toBe(7200);
    expect(segundosDoRegistro(registro({ id: "b", started_at: T("10:00"), ended_at: T("10:30") }), 0)).toBe(1800);
    expect(segundosDoRegistro(registro({ id: "c", started_at: T("10:00") }), ms(T("10:20")))).toBe(1200);
    const med = registro({ id: "d", metric: "meditacao", started_at: T("10:00"), planned_minutes: 10 });
    expect(segundosDoRegistro(med, ms(T("10:30")))).toBe(600);
  });

  it("totalDoDia usa o day do registro", () => {
    const noite = registro({
      id: "n",
      day: "2026-12-17",
      started_at: "2026-12-17T23:00:00.000Z",
      ended_at: "2026-12-18T01:00:00.000Z",
    });
    const lancado = registro({ id: "l", day: "2026-12-17", value: 120 });
    const outra = registro({ id: "o", metric: "estudo", day: "2026-12-17", value: 30 });
    expect(totalDoDia([noite], "trabalho", "2026-12-17", 0)).toBe(7200);
    expect(totalDoDia([noite], "trabalho", "2026-12-18", 0)).toBe(0);
    expect(totalDoDia([lancado], "trabalho", "2026-12-17", 0)).toBe(7200);
    expect(totalDoDia([noite, lancado, outra], "trabalho", "2026-12-17", 0)).toBe(14400);
  });

  it("semanaDe e totaisDaSemana", () => {
    expect(semanaDe("2026-12-20")).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
    expect(semanaDe("2026-12-14")).toEqual({ de: "2026-12-14", ate: "2026-12-20" });
    const es = [
      registro({ id: "1", day: "2026-12-14", value: 60 }),
      registro({ id: "2", metric: "estudo", day: "2026-12-16", value: 30 }),
      registro({ id: "3", metric: "meditacao", day: "2026-12-20", value: 10 }),
      registro({ id: "4", day: "2026-12-21", value: 99 }),
    ];
    const t = totaisDaSemana(es, "2026-12-14", 0);
    expect(t).toHaveLength(7);
    expect(t[0]).toEqual({ dia: "2026-12-14", trabalho: 3600, estudo: 0, meditacao: 0 });
    expect(t[2]).toEqual({ dia: "2026-12-16", trabalho: 0, estudo: 1800, meditacao: 0 });
    expect(t[6]).toEqual({ dia: "2026-12-20", trabalho: 0, estudo: 0, meditacao: 600 });
  });

  it("fimDaMeditacaoVencida", () => {
    const med = registro({ id: "m", metric: "meditacao", started_at: T("10:00"), planned_minutes: 10 });
    expect(fimDaMeditacaoVencida(med, ms(T("10:30")))).toBe(T("10:10"));
    expect(fimDaMeditacaoVencida(med, ms(T("10:05")))).toBeNull();
    expect(fimDaMeditacaoVencida({ ...med, planned_minutes: null }, ms(T("10:30")))).toBeNull();
    expect(fimDaMeditacaoVencida({ ...med, ended_at: T("10:08") }, ms(T("10:30")))).toBeNull();
    expect(fimDaMeditacaoVencida({ ...med, metric: "trabalho" }, ms(T("10:30")))).toBeNull();
  });

  it("formatarCronometro e formatarDuracao", () => {
    expect(formatarCronometro(2530)).toBe("42:10");
    expect(formatarCronometro(3723)).toBe("1:02:03");
    expect(formatarCronometro(5)).toBe("00:05");
    expect(formatarDuracao(720)).toBe("12 min");
    expect(formatarDuracao(7500)).toBe("2h05");
    expect(formatarDuracao(7200)).toBe("2h");
  });

  it("rodandoHaMuito", () => {
    const r = registro({ id: "r", started_at: T("00:00") });
    expect(rodandoHaMuito(r, ms(T("11:59")))).toBe(false);
    expect(rodandoHaMuito(r, ms(T("12:00")))).toBe(true);
    expect(rodandoHaMuito({ ...r, ended_at: T("01:00") }, ms(T("23:00")))).toBe(false);
  });

  it("sobrepostas", () => {
    const a = registro({ id: "a", started_at: T("10:00"), ended_at: T("11:00") });
    const b = registro({ id: "b", started_at: T("10:30"), ended_at: T("11:30") });
    const c = registro({ id: "c", started_at: T("11:00"), ended_at: T("12:00") });
    const d = registro({ id: "d", started_at: T("10:45") });
    const l = registro({ id: "l", value: 30 });
    expect(sobrepostas(a, [a, b, c, d, l]).map((x) => x.id)).toEqual(["b"]);
    expect(sobrepostas({ id: "novo", started_at: T("09:00"), ended_at: T("10:15") }, [a, b]).map((x) => x.id)).toEqual(["a"]);
  });
});
