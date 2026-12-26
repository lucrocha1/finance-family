// @vitest-environment node
import { describe, expect, it } from "vitest";
import { aulasDoDia, botoesDeFalta, diasDaSemana, semestreDaTela, situacaoDoDia, type Aula } from "@/modules/faculdade/lib/dias";
import { limiteDeFaltas, resumoDasFaltas } from "@/modules/faculdade/lib/faltas";
import { BLOCO_MAXIMO, choques, dividirBloco, horarioDoDia, mesmosBlocos, minutos, problemaDoBloco, problemaDosBlocos, textoDoHorario } from "@/modules/faculdade/lib/horario";
import { lerDecimal, mediaAteAgora, pesoSomado, precisaTirar, simular } from "@/modules/faculdade/lib/medias";
import type { Bloco, DiaDaSemana, Materia, Semestre } from "@/modules/faculdade/lib/tipos";

const bloco = (weekday: DiaDaSemana, start: string, end: string): Bloco => ({ weekday, start, end });
const noite = (dia: DiaDaSemana) => [bloco(dia, "19:30", "21:10"), bloco(dia, "21:20", "23:00")];
const TERCA_E_QUINTA = [bloco(2, "19:30", "21:10"), bloco(4, "21:20", "23:00")];

const materia = (short_name: string, slots: Bloco[], mais: Partial<Materia> = {}): Materia => ({
  id: short_name, term_id: "s1", code: null, name: short_name, short_name, kind: "obrigatoria", class_credits: 4,
  work_credits: 0, class_code: null, slots, professor: null, room: null, links: [], absence_limit: null,
  deliverable_id: null, result: "cursando", position: 0, ...mais,
});

const semestre = (id: string, starts_on: string, ends_on: string, mais: Partial<Semestre> = {}): Semestre => ({
  id, number: 1, name: id, starts_on, ends_on, days_off: [], project_id: null, ...mais,
});

const S1 = semestre("s1", "2027-03-01", "2027-07-07", {
  days_off: [{ from: "2027-03-22", to: "2027-03-27", reason: "Semana Santa" }],
});

const MATERIAS = [
  materia("Microeconomia", noite(1)),
  materia("Matemática", [bloco(2, "21:20", "23:00"), bloco(4, "19:30", "21:10")]),
  materia("Computação", [bloco(2, "19:30", "21:10"), bloco(4, "21:20", "23:00")]),
  materia("Contabilidade", noite(3)),
  materia("Administração", noite(5)),
];

describe("limite de faltas", () => {
  it("é 30% das aulas, para baixo; sem créditos não há limite", () => {
    const limite = (class_credits: number) => limiteDeFaltas({ class_credits, absence_limit: null });
    expect([limite(4), limite(2), limite(1), limite(0)]).toEqual([9, 4, 2, null]);
  });

  it("o limite dito pelo professor vale no lugar da conta, mesmo zero", () => {
    expect(limiteDeFaltas({ class_credits: 4, absence_limit: 12 })).toBe(12);
    expect(limiteDeFaltas({ class_credits: 4, absence_limit: 0 })).toBe(0);
  });
});

describe("resumo das faltas em noites", () => {
  const quarta = (faltas: number) => resumoDasFaltas({ class_credits: 4, absence_limit: null, slots: noite(3) }, faltas);

  it("sem falta, fala em noites", () => {
    expect(quarta(0)).toEqual({
      faltas: 0, limite: 9, restam: 9, noites: 4, tom: "normal",
      curto: "nenhuma · dá para faltar 4 noites", frase: "Dá para faltar 4 noites",
    });
  });

  it("com um terço do limite, atenção", () => {
    expect(quarta(6)).toEqual({
      faltas: 6, limite: 9, restam: 3, noites: 1, tom: "atencao",
      curto: "6 aulas · dá para faltar 1 noite", frase: "Dá para faltar só mais 1 noite",
    });
  });

  it("com uma aula só, nenhuma noite inteira", () => {
    expect(quarta(8)).toMatchObject({
      restam: 1, noites: 0, tom: "atencao", curto: "8 aulas · resta 1 aula", frase: "Só resta 1 aula: nenhuma noite inteira",
    });
  });

  it("no limite e acima dele", () => {
    expect(quarta(9)).toMatchObject({
      restam: 0, noites: 0, tom: "atencao", curto: "9 aulas · limite atingido", frase: "Limite atingido: mais uma falta reprova",
    });
    expect(quarta(10)).toMatchObject({
      restam: -1, noites: 0, tom: "estourou", curto: "10 aulas · passou do limite por 1 aula", frase: "Passou do limite por 1 aula",
    });
    expect(quarta(11).frase).toBe("Passou do limite por 2 aulas");
  });
});

describe("resumo das faltas em aulas", () => {
  const resumo = (faltas: number, class_credits = 4) =>
    resumoDasFaltas({ class_credits, absence_limit: null, slots: TERCA_E_QUINTA }, faltas);

  it("dia com uma aula só: conta em aulas", () => {
    expect(resumo(1)).toEqual({
      faltas: 1, limite: 9, restam: 8, noites: null, tom: "normal", curto: "1 aula · restam 8", frase: "Dá para faltar 8 aulas",
    });
    expect(resumo(0).curto).toBe("nenhuma · restam 9");
    expect(resumo(5).tom).toBe("normal");
    expect(resumo(6)).toMatchObject({ tom: "atencao", frase: "Dá para faltar só mais 3 aulas" });
    expect(resumo(8)).toMatchObject({ curto: "8 aulas · resta 1", frase: "Dá para faltar só mais 1 aula" });
  });

  it("um dia com 2 aulas e outro com 1 também conta em aulas", () => {
    const m = { class_credits: 4, absence_limit: null, slots: [...noite(1), bloco(3, "19:30", "21:10")] };
    expect(resumoDasFaltas(m, 0).noites).toBeNull();
    expect(resumoDasFaltas({ ...m, slots: [] }, 0).noites).toBeNull();
  });

  it("sem créditos, só o total", () => {
    expect(resumo(3, 0)).toEqual({
      faltas: 3, limite: null, restam: null, noites: null, tom: "normal", curto: "3 aulas", frase: "3 faltas",
    });
    expect(resumo(1, 0)).toMatchObject({ curto: "1 aula", frase: "1 falta" });
    expect(resumo(0, 0)).toMatchObject({ curto: "nenhuma", frase: "Nenhuma falta" });
  });
});

describe("horário", () => {
  it("minutos desde a meia-noite, e o bloco máximo", () => {
    expect(minutos("19:30")).toBe(1170);
    expect(BLOCO_MAXIMO).toBe(120);
  });

  it("divide o bloco longo em partes iguais", () => {
    expect(dividirBloco(bloco(3, "19:30", "23:00"))).toEqual([bloco(3, "19:30", "21:15"), bloco(3, "21:15", "23:00")]);
    expect(dividirBloco(bloco(3, "19:30", "21:10"))).toEqual([bloco(3, "19:30", "21:10")]);
    expect(dividirBloco(bloco(6, "08:00", "10:00"))).toEqual([bloco(6, "08:00", "10:00")]);
    expect(dividirBloco(bloco(6, "08:00", "12:10"))).toEqual([
      bloco(6, "08:00", "09:23"), bloco(6, "09:23", "10:47"), bloco(6, "10:47", "12:10"),
    ]);
    expect(dividirBloco(bloco(6, "08:00", ""))).toEqual([bloco(6, "08:00", "")]);
  });

  it("diz o problema do bloco", () => {
    expect(problemaDoBloco(bloco(1, "19:30", "21:10"))).toBeNull();
    expect(problemaDoBloco(bloco(1, "19:30", ""))).toBe("Preencha o começo e o fim da aula.");
    expect(problemaDoBloco(bloco(1, "1:30", "21:10"))).toBe("Preencha o começo e o fim da aula.");
    expect(problemaDoBloco(bloco(1, "21:10", "19:30"))).toBe("O fim precisa ser depois do começo.");
    expect(problemaDoBloco(bloco(1, "19:30", "19:30"))).toBe("O fim precisa ser depois do começo.");
  });

  it("choque só com sobreposição, entre matérias diferentes", () => {
    const a = { short_name: "A", slots: [bloco(1, "19:30", "21:10"), bloco(3, "19:30", "21:10")] };
    const com = (...slots: Bloco[]) => choques([a, { short_name: "B", slots }]);
    expect(com(bloco(1, "21:20", "23:00"))).toEqual([]);
    expect(com(bloco(1, "21:10", "23:00"))).toEqual([]);
    expect(com(bloco(2, "19:30", "21:10"))).toEqual([]);
    expect(com(bloco(1, "21:09", "23:00"))).toEqual([["A", "B"]]);
    // dois blocos batendo: o par sai uma vez
    expect(com(bloco(1, "19:30", "21:10"), bloco(3, "19:30", "21:10"))).toEqual([["A", "B"]]);
    expect(choques([a])).toEqual([]);
  });

  it("não deixa a matéria ter duas aulas no mesmo horário", () => {
    const erro = "Há duas aulas no mesmo horário.";
    expect(problemaDosBlocos([bloco(3, "19:30", "21:10"), bloco(3, "19:30", "21:10")])).toBe(erro);
    expect(problemaDosBlocos([bloco(3, "19:30", "21:10"), bloco(1, "19:30", "21:10"), bloco(3, "21:09", "23:00")])).toBe(erro);
    expect(problemaDosBlocos([bloco(3, "19:30", "21:10"), bloco(3, "21:10", "23:00")])).toBeNull();
    expect(problemaDosBlocos([bloco(1, "19:30", "21:10"), bloco(3, "19:30", "21:10")])).toBeNull();
    expect(problemaDosBlocos([])).toBeNull();
  });

  it("escreve o horário", () => {
    expect(textoDoHorario(noite(3))).toBe("quarta, 19:30 às 23:00");
    expect(textoDoHorario([...TERCA_E_QUINTA].reverse())).toBe("terça 19:30 · quinta 21:20");
    expect(textoDoHorario([bloco(5, "19:30", "21:10")])).toBe("sexta, 19:30 às 21:10");
    expect(textoDoHorario([...noite(1), bloco(6, "08:00", "09:40")])).toBe("segunda 19:30 às 23:00 · sábado 08:00");
    expect(textoDoHorario([])).toBe("sem horário");
  });

  it("do primeiro começo ao último fim", () => {
    expect(horarioDoDia([...noite(3)].reverse())).toBe("19:30 às 23:00");
    expect(horarioDoDia([])).toBe("");
  });

  it("só junta blocos com até 30 minutos entre um e outro", () => {
    const longe = [bloco(3, "19:30", "21:10"), bloco(3, "08:00", "10:00")];
    expect(horarioDoDia(longe)).toBe("08:00 às 10:00 e 19:30 às 21:10");
    expect(textoDoHorario(longe)).toBe("quarta, 08:00 às 10:00 e 19:30 às 21:10");
    expect(horarioDoDia([bloco(3, "08:00", "10:00"), bloco(3, "10:30", "12:00")])).toBe("08:00 às 12:00");
    expect(horarioDoDia([bloco(3, "08:00", "10:00"), bloco(3, "10:31", "12:00")])).toBe("08:00 às 10:00 e 10:31 às 12:00");
    // um bloco dentro do outro não encurta o intervalo
    expect(horarioDoDia([bloco(3, "08:00", "10:00"), bloco(3, "08:30", "09:00")])).toBe("08:00 às 10:00");
  });
});

describe("mesmo horário", () => {
  const cedo: Bloco = { weekday: 3, start: "19:30", end: "21:10" };
  const tarde: Bloco = { weekday: 3, start: "21:20", end: "23:00" };

  it("não depende da ordem das chaves (o jsonb do banco muda) nem da ordem dos blocos", () => {
    expect(mesmosBlocos([{ end: "23:00", start: "21:20", weekday: 3 }, { end: "21:10", start: "19:30", weekday: 3 }], [cedo, tarde])).toBe(true);
  });

  it("outro dia, outra hora ou outra quantidade não é o mesmo", () => {
    expect(mesmosBlocos([cedo], [cedo, tarde])).toBe(false);
    expect(mesmosBlocos([cedo, cedo], [cedo, tarde])).toBe(false);
    expect(mesmosBlocos([{ ...cedo, weekday: 4 }], [cedo])).toBe(false);
    expect(mesmosBlocos([{ ...cedo, end: "21:00" }], [cedo])).toBe(false);
  });
});

describe("notas", () => {
  const av = (weight: number, grade: number | null, id = "a") => ({ id, weight, grade });

  it("lê decimal com vírgula ou ponto", () => {
    expect([lerDecimal("6,5"), lerDecimal("6.5"), lerDecimal(" 7 ")]).toEqual([6.5, 6.5, 7]);
    expect([lerDecimal(""), lerDecimal("abc"), lerDecimal("1,2,3")]).toEqual([null, null, null]);
  });

  it("soma os pesos sem sobra de ponto flutuante", () => {
    expect(pesoSomado([av(33.33, null), av(33.33, null), av(33.34, null)])).toBe(100);
    expect(pesoSomado([])).toBe(0);
  });

  it("média até agora, só do que tem nota, em uma casa", () => {
    expect(mediaAteAgora([av(40, 6.5), av(40, null)])).toBe(6.5);
    expect(mediaAteAgora([av(40, 9), av(20, 6)])).toBe(8);
    expect(mediaAteAgora([av(50, 4.9), av(50, 5)])).toBe(4.9);
    expect(mediaAteAgora([av(40, null)])).toBeNull();
    expect(mediaAteAgora([])).toBeNull();
  });

  it("quanto precisa tirar, para cima na primeira casa", () => {
    expect(precisaTirar([av(40, 6.5)])).toEqual({ tipo: "tirar", nota: 4 });
    expect(precisaTirar([av(10, 9)])).toEqual({ tipo: "tirar", nota: 4.6 });
    expect(precisaTirar([av(35, 4)])).toEqual({ tipo: "tirar", nota: 5.6 });
    expect(precisaTirar([av(40, null)])).toEqual({ tipo: "tirar", nota: 5 });
    expect(precisaTirar([])).toEqual({ tipo: "tirar", nota: 5 });
  });

  it("já passou, ou só com a recuperação", () => {
    expect(precisaTirar([av(60, 9)])).toEqual({ tipo: "passou" });
    expect(precisaTirar([av(60, 0)])).toEqual({ tipo: "recuperacao" });
  });

  it("com tudo lançado, em quanto fechou", () => {
    expect(precisaTirar([av(40, 6.5), av(60, 3)])).toEqual({ tipo: "fechou", media: 4.4, passa: false });
    expect(precisaTirar([av(100, 4.95)])).toEqual({ tipo: "fechou", media: 4.9, passa: false });
    expect(precisaTirar([av(100, 4.99)])).toEqual({ tipo: "fechou", media: 4.9, passa: false });
    expect(mediaAteAgora([av(100, 4.99)])).toBe(4.9);
  });

  it("o que \"precisa tirar\" pede, posto no \"e se\", passa; um décimo abaixo, não", () => {
    const avs = [av(60, 6, "p1"), av(40, null, "p2")];
    expect(precisaTirar(avs)).toEqual({ tipo: "tirar", nota: 3.5 });
    expect(simular(avs, new Map([["p2", 3.5]]))).toEqual({ tipo: "fecha", media: 5, passa: true });
    expect(simular(avs, new Map([["p2", 3.4]]))).toEqual({ tipo: "fecha", media: 4.9, passa: false });
  });

  it("três de 33,33% com tudo cadastrado: a conta usa a soma dos pesos, e não 100", () => {
    expect(precisaTirar([av(33.33, 6, "a"), av(33.33, 6, "b"), av(33.33, null, "c")])).toEqual({ tipo: "tirar", nota: 3 });
    expect(precisaTirar([av(33.34, 5), av(33.33, 5), av(33.33, 5)])).toEqual({ tipo: "fechou", media: 5, passa: true });
  });

  it("três provas de um terço contam como 100%", () => {
    const fechou = { tipo: "fechou", media: 5, passa: true };
    expect(precisaTirar([av(33.33, 5), av(33.33, 5), av(33.34, 5)])).toEqual(fechou);
    expect(precisaTirar([av(33.33, 5), av(33.33, 5), av(33.33, 5)])).toEqual(fechou);
  });

  it("\"e se\" só fecha com todas preenchidas e os pesos em 100", () => {
    const avs = [av(40, 6.5, "p1"), av(40, null, "p2"), av(20, null, "l")];
    expect(simular(avs, new Map([["p2", 5], ["l", 8]]))).toEqual({ tipo: "fecha", media: 6.2, passa: true });
    expect(simular(avs, new Map([["p2", 5]]))).toEqual({ tipo: "falta-nota" });
    expect(simular([av(100, null, "p1")], new Map([["p1", 4.95]]))).toEqual({ tipo: "fecha", media: 4.9, passa: false });
    expect(simular([av(100, null, "p1")], new Map([["p1", 4.9]]))).toEqual({ tipo: "fecha", media: 4.9, passa: false });
    expect(simular([av(40, 6.5, "p1"), av(40, null, "p2")], new Map([["p2", 5]]))).toEqual({ tipo: "falta-peso", peso: 20 });
    expect(simular([av(80, null, "p1")], new Map())).toEqual({ tipo: "falta-peso", peso: 20 });
  });

  it("\"e se\" não passa por cima de nota lançada", () => {
    expect(simular([av(100, 3, "p1")], new Map([["p1", 9]]))).toEqual({ tipo: "fecha", media: 3, passa: false });
  });
});

describe("dia de aula", () => {
  it("vem por horário, sem a trancada e sem matéria de outro semestre", () => {
    const materias = [
      ...MATERIAS,
      materia("Trancada", noite(2), { result: "trancada" }),
      materia("Antiga", noite(2), { term_id: "s0" }),
    ];
    expect(aulasDoDia(S1, materias, "2027-04-13")).toEqual([
      { courseId: "Computação", curto: "Computação", start: "19:30", end: "21:10" },
      { courseId: "Matemática", curto: "Matemática", start: "21:20", end: "23:00" },
    ]);
  });

  it("nada em dia sem aula nem fora do período", () => {
    expect(aulasDoDia(S1, MATERIAS, "2027-03-24")).toEqual([]);
    expect(aulasDoDia(S1, MATERIAS, "2027-02-24")).toEqual([]);
    expect(aulasDoDia(S1, MATERIAS, "2027-07-14")).toEqual([]);
    expect(aulasDoDia(S1, MATERIAS, "2027-07-07")).toHaveLength(2);
    expect(aulasDoDia(S1, MATERIAS, "2027-03-01")).toHaveLength(2);
  });

  it("diz a situação de hoje", () => {
    expect(situacaoDoDia(S1, MATERIAS, "2027-04-14")).toEqual({ tipo: "aula", aulas: aulasDoDia(S1, MATERIAS, "2027-04-14") });
    expect(situacaoDoDia(S1, MATERIAS, "2027-03-24")).toEqual({
      tipo: "sem-aula", motivo: "Semana Santa",
      proxima: { dia: "2027-03-29", aulas: aulasDoDia(S1, MATERIAS, "2027-03-29") },
    });
    expect(situacaoDoDia(S1, MATERIAS, "2027-02-17")).toEqual({ tipo: "antes", dias: 12 });
    expect(situacaoDoDia(S1, MATERIAS, "2027-07-08")).toEqual({ tipo: "depois" });
    expect(situacaoDoDia(S1, MATERIAS, "2027-04-17")).toMatchObject({ tipo: "sem-aula", motivo: null, proxima: { dia: "2027-04-19" } });
    expect(situacaoDoDia(S1, [], "2027-04-14")).toEqual({ tipo: "sem-aula", motivo: null, proxima: null });
  });

  it("escolhe o semestre da tela", () => {
    const s2 = semestre("s2", "2027-08-02", "2027-12-13");
    const de = (hoje: string) => semestreDaTela([s2, S1], hoje)?.id;
    expect([de("2027-03-01"), de("2027-07-07"), de("2027-12-13")]).toEqual(["s1", "s1", "s2"]);
    expect([de("2027-01-10"), de("2027-07-20"), de("2028-01-10")]).toEqual(["s1", "s2", "s2"]);
    expect(semestreDaTela([], "2027-03-01")).toBeNull();
  });
});

describe("botões de falta", () => {
  const aula = (curto: string, start: string): Aula => ({ courseId: curto, curto, start, end: "23:00" });
  const rotulos = (aulas: Aula[]) => botoesDeFalta(aulas).map((b) => b.rotulo);

  it("duas à noite", () => {
    const a = aula("Computação", "19:30");
    const b = aula("Matemática", "21:20");
    expect(botoesDeFalta([a, b])).toEqual([
      { rotulo: "Faltei a noite toda", aulas: [a, b] },
      { rotulo: "Só a primeira", aulas: [a] },
      { rotulo: "Só a segunda", aulas: [b] },
    ]);
  });

  it("uma, ou nenhuma", () => {
    const a = aula("Contabilidade", "10:00");
    expect(botoesDeFalta([a])).toEqual([{ rotulo: "Faltei", aulas: [a] }]);
    expect(botoesDeFalta([])).toEqual([]);
  });

  it("três, ou alguma antes das 18:00: um botão por aula", () => {
    const tres = [aula("Contabilidade", "10:00"), aula("Computação", "19:30"), aula("Matemática", "21:20")];
    expect(botoesDeFalta(tres)).toEqual([
      { rotulo: "Faltei a tudo", aulas: tres },
      { rotulo: "10:00 Contabilidade", aulas: [tres[0]] },
      { rotulo: "19:30 Computação", aulas: [tres[1]] },
      { rotulo: "21:20 Matemática", aulas: [tres[2]] },
    ]);
    expect(rotulos(tres.slice(0, 2))).toEqual(["Faltei a tudo", "10:00 Contabilidade", "19:30 Computação"]);
    expect(rotulos([aula("A", "17:59"), aula("B", "19:30")])[0]).toBe("Faltei a tudo");
    expect(rotulos([aula("A", "18:00"), aula("B", "19:50")])[0]).toBe("Faltei a noite toda");
  });
});

describe("dias da semana", () => {
  const semana = ["2027-04-19", "2027-04-20", "2027-04-21", "2027-04-22", "2027-04-23"];

  it("no fim de semana, a seguinte; as setas andam de 7 em 7", () => {
    expect(diasDaSemana("2027-04-17", 0, false)).toEqual(semana);
    expect(diasDaSemana("2027-04-18", 0, false)).toEqual(semana);
    expect(diasDaSemana("2027-04-23", 0, false)).toEqual(semana);
    expect(diasDaSemana("2027-04-17", -1, false)).toEqual(["2027-04-12", "2027-04-13", "2027-04-14", "2027-04-15", "2027-04-16"]);
    expect(diasDaSemana("2027-04-19", 0, true)).toEqual([...semana, "2027-04-24"]);
  });

  it("com aula no sábado, o sábado ainda é desta semana e o domingo não", () => {
    expect(diasDaSemana("2027-04-17", 0, true)).toEqual([
      "2027-04-12", "2027-04-13", "2027-04-14", "2027-04-15", "2027-04-16", "2027-04-17",
    ]);
    expect(diasDaSemana("2027-04-18", 0, true)).toEqual([...semana, "2027-04-24"]);
  });

  it("atravessa o mês e o ano", () => {
    expect(diasDaSemana("2027-03-31", 0, false)).toEqual(["2027-03-29", "2027-03-30", "2027-03-31", "2027-04-01", "2027-04-02"]);
    expect(diasDaSemana("2027-12-29", 0, false)).toEqual(["2027-12-27", "2027-12-28", "2027-12-29", "2027-12-30", "2027-12-31"]);
    expect(diasDaSemana("2028-01-01", 0, false)[0]).toBe("2028-01-03");
  });
});
