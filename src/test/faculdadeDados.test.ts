// @vitest-environment node
import { describe, expect, it } from "vitest";
import { CALENDARIO } from "@/modules/faculdade/lib/calendario";
import { OBRIGATORIAS } from "@/modules/faculdade/lib/grade";
import { choques, minutos } from "@/modules/faculdade/lib/horario";
import { problemaDoRascunho, rascunhoDoSemestre, turmasDe, type Rascunho } from "@/modules/faculdade/lib/montar";
import type { Bloco, DiaDaSemana, Semestre } from "@/modules/faculdade/lib/tipos";
import { TURMAS } from "@/modules/faculdade/lib/turmas";

const cedo = (weekday: DiaDaSemana): Bloco => ({ weekday, start: "19:30", end: "21:10" });
const tarde = (weekday: DiaDaSemana): Bloco => ({ weekday, start: "21:20", end: "23:00" });
const noite = (weekday: DiaDaSemana) => [cedo(weekday), tarde(weekday)];

const semestre = (number: number, starts_on: string, ends_on: string): Semestre => ({
  id: `s${number}`, number, name: `${number}º semestre`, starts_on, ends_on, days_off: [], project_id: null,
});
const S1 = semestre(1, "2027-03-01", "2027-07-07");
const S2 = semestre(2, "2027-08-02", "2027-12-13");

const creditos = (materias: { class_credits: number }[]) => materias.reduce((soma, m) => soma + m.class_credits, 0);

describe("grade", () => {
  it("tem as 35 obrigatórias, com 118 créditos-aula e códigos únicos", () => {
    expect(OBRIGATORIAS).toHaveLength(35);
    expect(creditos(OBRIGATORIAS)).toBe(118);
    expect(new Set(OBRIGATORIAS.map((m) => m.code)).size).toBe(35);
  });

  it("só pede matéria que existe e é de um semestre anterior", () => {
    for (const m of OBRIGATORIAS) {
      for (const codigo of m.pede) {
        const pedida = OBRIGATORIAS.find((o) => o.code === codigo);
        expect(pedida, `${m.code} pede ${codigo}`).toBeDefined();
        expect(pedida!.semestre, `${m.code} pede ${codigo}`).toBeLessThan(m.semestre);
      }
    }
  });

  it("soma os créditos-aula de cada semestre", () => {
    const porSemestre = Array.from({ length: 10 }, (_, i) =>
      creditos(OBRIGATORIAS.filter((m) => m.semestre === i + 1)),
    );
    expect(porSemestre).toEqual([20, 18, 20, 20, 12, 12, 6, 5, 3, 2]);
  });
});

describe("turmas", () => {
  it("são as que a FEA publicou para o 1º semestre de 2027", () => {
    const computacao21 = [cedo(2), tarde(4)];
    const computacao22 = [tarde(2), cedo(4)];
    expect(TURMAS).toEqual({
      "2027/1": {
        EAD0912: { "21": noite(5), "22": noite(5) },
        EAC0111: { "29": noite(3), "30": noite(3) },
        EAE0110: { "29": noite(1) },
        MAC0113: { "21": computacao21, "22": computacao22 },
        MAT0103: { "21": computacao22, "22": computacao21 },
      },
    });
  });

  it("não têm bloco com mais de 120 minutos", () => {
    const blocos = Object.values(TURMAS).flatMap((p) => Object.values(p).flatMap((m) => Object.values(m).flat()));
    expect(blocos.length).toBeGreaterThan(0);
    for (const b of blocos) expect(minutos(b.end) - minutos(b.start)).toBeLessThanOrEqual(120);
  });

  it("Computação e Matemática da mesma turma não batem", () => {
    for (const turma of ["21", "22"]) {
      const materias = ["MAC0113", "MAT0103"].map((c) => ({ short_name: c, slots: TURMAS["2027/1"][c][turma] }));
      expect(choques(materias)).toEqual([]);
    }
  });

  it("turmasDe acha as do período em que as aulas começam", () => {
    expect(Object.keys(turmasDe("MAC0113", "2027-03-01"))).toEqual(["21", "22"]);
    expect(turmasDe("MAC0113", "2027-08-02")).toEqual({});
    expect(turmasDe("EAC0205", "2027-03-01")).toEqual({});
    expect(turmasDe(null, "2027-03-01")).toEqual({});
    expect(turmasDe("MAC0113", "")).toEqual({});
  });

  it("turmasDe entrega uma cópia, porque a tela edita o horário", () => {
    turmasDe("MAC0113", "2027-03-01")["21"][0].start = "08:00";
    expect(TURMAS["2027/1"].MAC0113["21"][0].start).toBe("19:30");
  });
});

describe("calendário", () => {
  it("tem os dois períodos de 2027", () => {
    expect(CALENDARIO.map(({ ano, metade, starts_on, ends_on }) => [ano, metade, starts_on, ends_on])).toEqual([
      [2027, 1, "2027-03-01", "2027-07-07"],
      [2027, 2, "2027-08-02", "2027-12-13"],
    ]);
  });

  it("tem os dias sem aula, cada um com o motivo, dentro do período", () => {
    expect(CALENDARIO.map((p) => p.days_off.map((d) => [d.from, d.to, d.reason]))).toEqual([
      [
        ["2027-03-22", "2027-03-27", "Semana Santa"],
        ["2027-04-21", "2027-04-21", "Tiradentes"],
        ["2027-05-01", "2027-05-01", "Dia do Trabalho"],
        ["2027-05-27", "2027-05-29", "Corpus Christi"],
      ],
      [
        ["2027-09-06", "2027-09-11", "Semana da Pátria"],
        ["2027-10-11", "2027-10-12", "Nossa Senhora Aparecida"],
        ["2027-10-28", "2027-10-30", "Dia do Servidor Público"],
        ["2027-11-01", "2027-11-02", "Finados"],
        ["2027-11-15", "2027-11-15", "Proclamação da República"],
        ["2027-11-20", "2027-11-20", "Consciência Negra"],
      ],
    ]);
    for (const p of CALENDARIO) {
      for (const d of p.days_off) {
        expect(d.from >= p.starts_on && d.from <= d.to && d.to <= p.ends_on, d.reason).toBe(true);
      }
    }
  });
});

describe("rascunhoDoSemestre", () => {
  it("sem nenhum semestre, é o 1º de 2027 com a primeira turma de cada matéria, sem choque", () => {
    const r = rascunhoDoSemestre([], "2026-12-26");
    expect(r).toMatchObject({ number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    expect(r.days_off).toEqual(CALENDARIO[0].days_off);
    expect(r.materias.map((m) => [m.code, m.class_code])).toEqual([
      ["EAD0912", "21"], ["EAC0111", "29"], ["EAE0110", "29"], ["MAC0113", "21"], ["MAT0103", "21"],
    ]);
    expect(r.materias[0]).toEqual({
      code: "EAD0912", name: "Administração", short_name: "Administração", kind: "obrigatoria",
      class_credits: 4, work_credits: 2, class_code: "21", slots: noite(5),
    });
    expect(choques(r.materias)).toEqual([]);
    expect(problemaDoRascunho(r)).toBeNull();
  });

  it("depois do 1º, é o 2º de 2027 com as matérias sem turma", () => {
    const r = rascunhoDoSemestre([S1], "2027-07-10");
    expect(r).toMatchObject({ number: 2, name: "2º semestre de 2027", starts_on: "2027-08-02", ends_on: "2027-12-13" });
    expect(r.materias).toHaveLength(5);
    for (const m of r.materias) expect(m).toMatchObject({ class_code: null, slots: [] });
  });

  it("não repete o período do último semestre, mesmo que ele ainda não tenha terminado", () => {
    expect(rascunhoDoSemestre([S1], "2026-12-26").starts_on).toBe("2027-08-02");
  });

  it("sem calendário, deixa as datas em branco", () => {
    const r = rascunhoDoSemestre([S2, S1], "2027-12-20");
    expect(r).toMatchObject({ number: 3, name: "3º semestre", starts_on: "", ends_on: "", days_off: [] });
    expect(r.materias).toHaveLength(5);
  });

  it("depois do 10º, a grade não tem matéria", () => {
    const r = rascunhoDoSemestre([semestre(10, "2031-08-04", "2031-12-12")], "2031-12-20");
    expect(r).toMatchObject({ number: 11, materias: [] });
  });

  it("entrega cópias, porque a tela edita tudo", () => {
    const r = rascunhoDoSemestre([], "2026-12-26");
    r.days_off[0].reason = "outro";
    r.materias[0].slots[0].start = "08:00";
    expect(CALENDARIO[0].days_off[0].reason).toBe("Semana Santa");
    expect(TURMAS["2027/1"].EAD0912["21"][0].start).toBe("19:30");
  });
});

describe("problemaDoRascunho", () => {
  const base = () => rascunhoDoSemestre([], "2026-12-26");

  it("diz quais matérias caem no mesmo horário", () => {
    const r: Rascunho = base();
    r.materias = r.materias.map((m) =>
      m.code === "MAT0103" ? { ...m, class_code: "22", slots: TURMAS["2027/1"].MAT0103["22"] } : m,
    );
    expect(problemaDoRascunho(r)).toBe("Computação e Matemática caem no mesmo horário.");
  });

  it("pede as duas datas", () => {
    const frase = "Diga quando as aulas começam e terminam.";
    expect(problemaDoRascunho({ ...base(), starts_on: "" })).toBe(frase);
    expect(problemaDoRascunho({ ...base(), ends_on: "" })).toBe(frase);
  });

  it("pede pelo menos uma matéria", () => {
    expect(problemaDoRascunho({ ...base(), materias: [] })).toBe("Deixe pelo menos uma matéria.");
  });

  it("matéria sem horário não é problema", () => {
    const r = base();
    r.materias = r.materias.map((m) => ({ ...m, class_code: null, slots: [] }));
    expect(problemaDoRascunho(r)).toBeNull();
  });
});
