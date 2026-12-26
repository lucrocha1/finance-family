import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { useAnotacoes } from "@/modules/faculdade/hooks/useAnotacoes";
import { useSemestre, type AlvoDaEntrega, type DadosDaEntrega } from "@/modules/faculdade/hooks/useSemestre";
import type { Rascunho } from "@/modules/faculdade/lib/montar";
import { banco, supabaseFalso, type Linha, type Tabela } from "./faculdadeBancoFalso";

// Ler e gravar o semestre e as anotações, com o banco em memória. O que o banco faz sozinho (gatilhos, chaves,
// funções) está em faculdadeBancoFalso.ts; o de verdade é testado em migrationFea.test.ts.
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./faculdadeBancoFalso")).supabaseFalso }));
const auth = vi.hoisted(() => ({ user: { id: "eu" } as { id: string } | null }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const ERRO = "Não deu para salvar. Tente de novo.";
const HOJE = "2027-04-14"; // uma quarta, dia de Contabilidade
const bloco = (weekday: number, start: string, end: string) => ({ weekday, start, end });
const S1 = {
  id: "s1", number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07", project_id: "p1",
  days_off: [{ from: "2027-03-22", to: "2027-03-27", reason: "Semana Santa" }],
};
const S2 = { id: "s2", number: 2, name: "2º semestre de 2027", starts_on: "2027-08-02", ends_on: "2027-12-13", project_id: "p2" };
const CONT = {
  id: "cont", term_id: "s1", code: "EAC0111", name: "Fundamentos de Contabilidade", short_name: "Contabilidade", kind: "obrigatoria",
  class_credits: 4, class_code: "29", slots: [bloco(3, "19:30", "21:10"), bloco(3, "21:20", "23:00")], deliverable_id: "d-cont", position: 0,
};
const COMP = { id: "comp", term_id: "s1", name: "Computação", short_name: "Computação", kind: "obrigatoria", class_credits: 4, deliverable_id: "d-comp", position: 1 };
const CUSTOS = { id: "custos", term_id: "s2", name: "Custos", short_name: "Custos", kind: "obrigatoria", deliverable_id: "d-custos" };

const agora = (dia: string, hora = 12) => {
  const [ano, mes, numero] = dia.split("-").map(Number);
  vi.setSystemTime(new Date(ano, mes - 1, numero, hora));
};
const adiar = () => {
  let soltar = () => {};
  const promessa = new Promise<void>((ok) => (soltar = ok));
  return { promessa, soltar };
};

function semearSemestre() {
  banco.semear("projects", { id: "p1", name: "FEA · 1º semestre de 2027", due_date: "2027-07-07" });
  banco.semear("college_terms", S1);
  banco.semear("deliverables", { id: "d-cont", project_id: "p1", name: "Contabilidade" }, { id: "d-comp", project_id: "p1", name: "Computação", position: 1 });
  banco.semear("college_courses", CONT, COMP);
  banco.semear(
    "tasks",
    { id: "t-p1", title: "P1", due_date: "2027-04-28", project_id: "p1", deliverable_id: "d-cont" },
    { id: "t-lista", title: "Lista 2", due_date: "2027-04-20", project_id: "p1", deliverable_id: "d-comp" },
  );
  banco.semear("college_assessments", { id: "a-p1", course_id: "cont", name: "P1", kind: "prova", weight: 40, task_id: "t-p1", due_date: "2027-04-28" });
}
function semearSegundo() {
  banco.semear("projects", { id: "p2", name: "FEA · 2º semestre de 2027" });
  banco.semear("college_terms", S2);
  banco.semear("deliverables", { id: "d-custos", project_id: "p2", name: "Custos" });
  banco.semear("college_courses", CUSTOS);
  banco.semear("tasks", { id: "t-custos", title: "P1 de Custos", project_id: "p2", deliverable_id: "d-custos" });
}

let contas = 0;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  agora(HOJE);
  // Outra pessoa a cada teste: o app lembra, por conta, o semestre que acabou de começar.
  auth.user = { id: `eu-${++contas}` };
  banco.zerar();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

type Alvo = Parameters<typeof useSemestre>[0];
const abrir = (alvo?: Alvo) => renderHook((a: Alvo) => useSemestre(a), { initialProps: alvo });
type Tela = ReturnType<typeof abrir>;
const montar = async (alvo?: Alvo) => {
  const r = abrir(alvo);
  await waitFor(() => expect(r.result.current.carregando).toBe(false));
  return r;
};
/** Chama uma ação e espera ela acabar. */
const fazer = async <T,>(acao: () => Promise<T>): Promise<T> => {
  let r!: T;
  await act(async () => {
    r = await acao();
  });
  return r;
};
const faltasDa = (r: Tela) => r.result.current.faltas.map((f) => [f.course_id, f.day, f.starts_at]);
const entrega = (r: Tela, id: string) => r.result.current.entregas.find((t) => t.id === id);
const avaliacao = (r: Tela, id = "a-p1") => r.result.current.avaliacoes.find((a) => a.id === id);
const materia = (r: Tela, id = "cont") => r.result.current.materias.find((m) => m.id === id);
const alvos = () => banco.enviados.map((e) => e.alvo);
const TABELAS_LIDAS = ["college_terms", "college_courses", "college_absences", "college_assessments", "projects", "tasks", "notes", "note_links"];
/** Sem internet: nenhum pedido chega, nem as leituras. `rede()` traz ela de volta. */
const cairALeitura = () => void (banco.naoChegar = { ...banco.naoChegar, ...Object.fromEntries(TABELAS_LIDAS.map((x) => [`${x}.select`, 99])) });
const rede = () => void ((banco.naoChegar = {}), (banco.perder = {}));

// ---------- ler ----------

describe("useSemestre: ler", () => {
  it("sem nenhum semestre no banco: nada para mostrar, e não é erro", async () => {
    const r = await montar();
    expect(r.result.current).toMatchObject({ erro: false, semestres: [], semestre: null, materias: [], faltas: [], avaliacoes: [], entregas: [] });
  });

  it.each(["college_terms", "college_courses", "college_absences", "college_assessments", "projects", "tasks"])(
    "não leu %s: é erro, nunca \"você ainda não tem semestre\"; tentar de novo limpa",
    async (tabela) => {
      semearSemestre();
      banco.falhar[`${tabela}.select`] = "XX000";
      const r = await montar();
      expect(r.result.current).toMatchObject({ erro: true, semestres: [] });

      await fazer(() => r.result.current.recarregar());
      expect(r.result.current.erro).toBe(true);
      expect(toast.error).toHaveBeenCalledTimes(1);

      banco.falhar = {};
      await fazer(() => r.result.current.recarregar());
      expect(r.result.current).toMatchObject({ erro: false, carregando: false, semestre: { id: "s1" } });
    },
  );

  it("com o semestre na tela, uma releitura que falha não o derruba", async () => {
    semearSemestre();
    const r = await montar();
    banco.falhar["tasks.select"] = "XX000";
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current).toMatchObject({ erro: false, carregando: false, semestre: { id: "s1" } });
    expect(r.result.current.entregas).toHaveLength(2);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("tentar de novo com a lista vazia: enquanto relê, está carregando, e não \"sem semestre\"", async () => {
    const r = await montar();
    banco.falhar["college_terms.select"] = "XX000";
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current).toMatchObject({ erro: true, carregando: false });
    const lenta = adiar();
    banco.falhar = {};
    banco.segurar = (alvo) => (alvo === "college_terms.select" ? lenta.promessa : undefined);
    let releu!: Promise<void>;
    await act(async () => {
      releu = r.result.current.recarregar();
    });
    expect(r.result.current).toMatchObject({ erro: false, carregando: true, semestre: null });
    lenta.soltar();
    await fazer(() => releu);
    expect(r.result.current).toMatchObject({ erro: false, carregando: false, semestre: null });
  });

  it("leitura que estoura é erro de leitura, não \"carregando\" para sempre, e deixa rastro", async () => {
    const rastro = vi.spyOn(console, "error").mockImplementation(() => {});
    const estouro = new Error("defeito");
    vi.mocked(supabaseFalso.from).mockImplementationOnce(() => {
      throw estouro;
    });
    const r = abrir();
    await waitFor(() => expect(r.result.current).toMatchObject({ erro: true, carregando: false }));
    expect(rastro).toHaveBeenCalledWith(estouro);
    rastro.mockRestore();
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current.erro).toBe(false);
  });

  it("traz as colunas dos tipos, na ordem das matérias, e a hora sem os segundos", async () => {
    semearSemestre();
    banco.semear("college_courses", { ...COMP, id: "adm", name: "Administração", short_name: "Administração", deliverable_id: null, position: -1 });
    banco.semear("college_absences", { id: "f1", course_id: "cont", day: "2027-04-07", starts_at: "19:30:00" });
    const r = await montar();
    expect(r.result.current.semestres).toEqual([S1]);
    expect(r.result.current.materias.map((m) => m.id)).toEqual(["adm", "cont", "comp"]);
    expect(materia(r)).toEqual({ ...CONT, work_credits: 0, professor: null, room: null, links: [], absence_limit: null, result: "cursando" });
    expect(r.result.current.faltas).toEqual([{ id: "f1", course_id: "cont", day: "2027-04-07", starts_at: "19:30" }]);
    expect(r.result.current.avaliacoes).toEqual([
      { id: "a-p1", course_id: "cont", name: "P1", kind: "prova", weight: 40, grade: null, task_id: "t-p1", due_date: "2027-04-28", position: 0 },
    ]);
    expect(entrega(r, "t-lista")).toEqual({
      id: "t-lista", title: "Lista 2", status: "a_fazer", due_date: "2027-04-20", project_id: "p1", deliverable_id: "d-comp",
    });
  });

  it("mais de 1000 faltas: conta todas", async () => {
    semearSemestre();
    const dia = (n: number) => new Date(Date.UTC(2020, 0, 1 + n)).toISOString().slice(0, 10);
    banco.semear("college_absences", ...Array.from({ length: 1001 }, (_, n) => ({ course_id: "cont", day: dia(n), starts_at: "19:30:00" })));
    const r = await montar();
    expect(r.result.current.faltas).toHaveLength(1001);
  });

  it("mostra o semestre de hoje; termId e courseId trocam", async () => {
    semearSemestre();
    semearSegundo();
    banco.semear("college_absences", { course_id: "custos", day: "2027-08-03", starts_at: "19:30:00" });
    const hoje = await montar();
    expect(hoje.result.current.semestre?.id).toBe("s1");
    expect(hoje.result.current.semestres.map((s) => s.id)).toEqual(["s1", "s2"]);
    expect(hoje.result.current.materias.map((m) => m.id)).toEqual(["cont", "comp"]);
    expect(hoje.result.current.faltas).toEqual([]);

    for (const alvo of [{ termId: "s2" }, { courseId: "custos" }, { courseId: "custos", termId: "s1" }]) {
      const outro = await montar(alvo);
      expect(outro.result.current.semestre?.id, JSON.stringify(alvo)).toBe("s2");
      expect(outro.result.current.materias.map((m) => m.id)).toEqual(["custos"]);
      expect(outro.result.current.entregas.map((t) => t.id)).toEqual(["t-custos"]);
      expect(outro.result.current.faltas).toHaveLength(1);
      expect(outro.result.current.avaliacoes).toEqual([]);
    }
  });

  it("matéria ou semestre que não existe: mostra o de hoje, sem ela e sem erro", async () => {
    semearSemestre();
    for (const alvo of [{ courseId: "x" }, { termId: "x" }, { termId: null }]) {
      const r = await montar(alvo);
      expect(r.result.current).toMatchObject({ erro: false, semestre: { id: "s1" } });
      expect(r.result.current.materias.map((m) => m.id)).toEqual(["cont", "comp"]);
    }
  });

  it("resposta atrasada do semestre de antes é ignorada", async () => {
    semearSemestre();
    semearSegundo();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "tasks.select" ? lenta.promessa : undefined);
    const r = abrir({ termId: "s1" });
    await waitFor(() => expect(banco.segurar).not.toBeNull());
    await act(async () => {});
    expect(r.result.current.carregando).toBe(true);
    banco.segurar = null;
    r.rerender({ termId: "s2" });
    await waitFor(() => expect(r.result.current.carregando).toBe(false));
    await act(async () => {
      lenta.soltar();
    });
    expect(r.result.current).toMatchObject({ carregando: false, semestre: { id: "s2" } });
    expect(r.result.current.entregas.map((t) => t.id)).toEqual(["t-custos"]);
  });

  it("trocou de semestre e a leitura falhou: é erro, sem as entregas do outro", async () => {
    semearSemestre();
    semearSegundo();
    const r = await montar({ termId: "s1" });
    banco.falhar["tasks.select"] = "XX000";
    r.rerender({ termId: "s2" });
    expect(r.result.current).toMatchObject({ carregando: true, entregas: [] });
    await waitFor(() => expect(r.result.current.erro).toBe(true));
    expect(r.result.current).toMatchObject({ carregando: false, entregas: [] });
  });

  it("virou o dia com o app aberto: passa para o semestre seguinte", async () => {
    semearSemestre();
    semearSegundo();
    agora("2027-07-07", 23);
    const r = await montar();
    expect(r.result.current.semestre?.id).toBe("s1");
    agora("2027-07-08", 0);
    act(() => void window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(r.result.current).toMatchObject({ carregando: false, semestre: { id: "s2" } }));
    expect(r.result.current.entregas.map((t) => t.id)).toEqual(["t-custos"]);
  });

  it("entregas: as do projeto e a de avaliação que foi para outro lugar; as dos outros projetos, não", async () => {
    semearSemestre();
    banco.semear("projects", { id: "casa", name: "Casa" });
    banco.semear("tasks", { id: "t-casa", title: "Pintar", project_id: "casa" }, { id: "t-solta", title: "Banco" });
    banco.mudar("tasks", "t-p1", { project_id: "casa", deliverable_id: null });
    const r = await montar();
    expect(r.result.current.entregas.map((t) => t.id).sort()).toEqual(["t-lista", "t-p1"]);
    expect(entrega(r, "t-p1")).toMatchObject({ project_id: "casa", deliverable_id: null });
  });
});

describe("useSemestre: o projeto em Tarefas", () => {
  const estado = async (mexer: () => void) => {
    banco.zerar();
    semearSemestre();
    mexer();
    return (await montar()).result.current.projeto;
  };

  it("diz se está tudo ligado, apagado, pausado ou concluído", async () => {
    expect(await estado(() => {})).toBe("ok");
    expect(await estado(() => banco.mudar("projects", "p1", { status: "planejado" }))).toBe("ok");
    expect(await estado(() => banco.mudar("projects", "p1", { status: "pausado" }))).toBe("pausado");
    expect(await estado(() => banco.mudar("projects", "p1", { status: "concluido" }))).toBe("concluido");
    expect(await estado(() => banco.apagar("projects", "p1"))).toBe("apagado");
  });

  it("falta o entregável de uma matéria: apagado; de uma trancada, não", async () => {
    expect(await estado(() => banco.apagar("deliverables", "d-comp"))).toBe("apagado");
    expect(
      await estado(() => {
        banco.apagar("deliverables", "d-comp");
        banco.mudar("college_courses", "comp", { result: "trancada" });
      }),
    ).toBe("ok");
  });

  it("concluído e sem um entregável: primeiro reabrir (ligar criaria tarefa aberta em projeto concluído)", async () => {
    expect(
      await estado(() => {
        banco.apagar("deliverables", "d-comp");
        banco.mudar("projects", "p1", { status: "concluido" });
      }),
    ).toBe("concluido");
  });
});

// ---------- o semestre e as matérias ----------

const RASCUNHO: Rascunho = {
  number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07", days_off: S1.days_off,
  materias: [
    {
      code: "EAC0111", name: "Fundamentos de Contabilidade", short_name: "Contabilidade", kind: "obrigatoria", class_credits: 4, work_credits: 0,
      class_code: "29", slots: CONT.slots as Rascunho["materias"][number]["slots"],
    },
  ],
};

describe("useSemestre: começar, editar e excluir o semestre", () => {
  it("começar manda o rascunho, devolve o id e mostra o semestre já ligado", async () => {
    const r = await montar();
    const id = await fazer(() => r.result.current.comecar(RASCUNHO));
    const { materias, ...termo } = RASCUNHO;
    expect(banco.enviados).toEqual([{ alvo: "rpc.college_start_term", corpo: { p_term: termo, p_courses: materias }, filtros: {} }]);
    expect(id).toBe(banco.linhas.college_terms[0].id);
    expect(r.result.current).toMatchObject({ semestre: { id }, projeto: "ok", carregando: false });
    expect(r.result.current.materias.map((m) => m.short_name)).toEqual(["Contabilidade"]);
  });

  it("recusado: nulo, o aviso, e nada criado", async () => {
    const r = await montar();
    expect(await fazer(() => r.result.current.comecar({ ...RASCUNHO, ends_on: "2027-01-01" }))).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    expect(banco.linhas.college_terms).toEqual([]);
    expect(r.result.current).toMatchObject({ erro: false, semestres: [] });
  });

  it("a resposta se perdeu, mas o semestre nasceu: é ele, sem aviso", async () => {
    const r = await montar();
    banco.perder["rpc.college_start_term"] = 1;
    const id = await fazer(() => r.result.current.comecar(RASCUNHO));
    expect(id).toBe(banco.linhas.college_terms[0].id);
    expect(toast.error).not.toHaveBeenCalled();
    expect(banco.linhas.college_terms).toHaveLength(1);
  });

  it("o número já é de outro semestre: não abre o outro no lugar", async () => {
    banco.semear("college_terms", { ...S1, name: "Outro", project_id: null });
    const r = await montar();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("o número já é de outro semestre, começado em outro aparelho: relê e mostra o que existe", async () => {
    const r = await montar();
    banco.inserir("college_terms", { ...S1, project_id: null });
    expect(await fazer(() => r.result.current.comecar({ ...RASCUNHO, name: "Outro" }))).toBeNull();
    expect(toast.error).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(r.result.current.semestre?.id).toBe("s1"));
  });

  const deOutroAparelho = (materias = RASCUNHO.materias) => {
    const { days_off, number, name, starts_on, ends_on } = RASCUNHO;
    banco.inserir("college_terms", { id: "s1", number, name, starts_on, ends_on, days_off });
    materias.forEach((m, position) => banco.inserir("college_courses", { ...m, term_id: "s1", position }));
  };

  it("um semestre igual, de outro aparelho, sem resposta perdida aqui: é recusa", async () => {
    const r = await montar();
    deOutroAparelho();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    await waitFor(() => expect(r.result.current.semestre?.id).toBe("s1"));
  });

  it("sem resposta, e o número já é de um semestre com outras matérias: é ele, com o aviso para conferir", async () => {
    const r = await montar();
    deOutroAparelho([{ ...RASCUNHO.materias[0], class_code: "21" }]);
    banco.naoChegar["rpc.college_start_term"] = 1;
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBeNull();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO)), "agora com 23505").toBe("s1");
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.info).toHaveBeenCalledWith("O semestre já tinha sido criado. Confira as turmas.");
  });

  it("começou, e nem a releitura respondeu: tentar de novo acha o que nasceu", async () => {
    const r = await montar();
    banco.perder["rpc.college_start_term"] = 1;
    cairALeitura();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    rede();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBe(banco.linhas.college_terms[0].id);
    expect(banco.linhas.college_terms).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("começou, e a releitura veio velha: é erro, aqui e na tela seguinte, até uma leitura trazer o semestre", async () => {
    const r = await montar();
    banco.redeLenta = true;
    const id = await fazer(() => r.result.current.comecar(RASCUNHO));
    expect(id).toBe(banco.linhas.college_terms[0].id);
    expect(r.result.current).toMatchObject({ erro: true, carregando: false });
    r.unmount();

    const seguinte = await montar();
    expect(seguinte.result.current).toMatchObject({ erro: true, semestre: null });
    banco.redeLenta = false;
    await fazer(() => seguinte.result.current.recarregar());
    expect(seguinte.result.current).toMatchObject({ erro: false, semestre: { id } });
    // Daí em diante, se ele for excluído em outro aparelho, a lista vazia é verdade.
    banco.apagar("college_terms", String(id));
    await fazer(() => seguinte.result.current.recarregar());
    expect(seguinte.result.current).toMatchObject({ erro: false, semestre: null });
  });

  it("começou o segundo, e a releitura veio velha: não fica no primeiro como se nada fosse", async () => {
    semearSemestre();
    const r = await montar();
    banco.redeLenta = true;
    await fazer(() => r.result.current.comecar({ ...RASCUNHO, number: 2, name: "Outro" }));
    expect(r.result.current).toMatchObject({ erro: true, carregando: false });
    banco.redeLenta = false;
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current).toMatchObject({ erro: false, semestre: { id: "s1" } });
    expect(r.result.current.semestres).toHaveLength(2);
  });

  it("o semestre que a leitura nunca trouxe, excluído em outro aparelho, não vira erro para sempre", async () => {
    const r = await montar();
    banco.redeLenta = true;
    const id = await fazer(() => r.result.current.comecar(RASCUNHO));
    r.unmount();
    banco.redeLenta = false;
    banco.apagar("college_terms", String(id));
    vi.setSystemTime(Date.now() + 6 * 60_000);
    expect((await montar()).result.current).toMatchObject({ erro: false, semestre: null });
  });

  it("excluir o semestre que a leitura não trouxe também o esquece", async () => {
    const r = await montar();
    await fazer(() => r.result.current.comecar(RASCUNHO));
    expect(await fazer(() => r.result.current.excluirSemestre(true))).toBe(true);
    expect(r.result.current).toMatchObject({ erro: false, semestre: null });
    expect((await montar()).result.current).toMatchObject({ erro: false, semestre: null });
  });

  it("começou, mas não deu para reler: é erro, nunca \"você ainda não tem semestre\"", async () => {
    const r = await montar();
    banco.falhar["college_terms.select"] = "XX000";
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).not.toBeNull();
    expect(r.result.current).toMatchObject({ erro: true, semestres: [] });
  });

  it("editar grava só o que mudou, com o nome sem espaço nas pontas", async () => {
    semearSemestre();
    const r = await montar();
    const dias = [{ from: "2027-04-21", to: "2027-04-21", reason: "Tiradentes" }];
    expect(await fazer(() => r.result.current.editarSemestre({ name: " Primeiro ", days_off: dias }))).toBe(true);
    expect(banco.enviados).toMatchObject([{ alvo: "college_terms.update", corpo: { name: "Primeiro", days_off: dias }, filtros: { id: "s1" } }]);
    expect(r.result.current.semestre).toEqual({ ...S1, name: "Primeiro", days_off: dias });
  });

  it("excluir leva o projeto só se pedir, nunca uma página, e mostra o semestre que sobrou", async () => {
    for (const comProjeto of [false, true]) {
      banco.zerar();
      semearSemestre();
      semearSegundo();
      banco.semear("notes", { id: "n1", kind: "nota", title: "Aula 1", college_course_id: "cont" });
      const r = await montar();
      expect(await fazer(() => r.result.current.excluirSemestre(comProjeto))).toBe(true);
      expect(r.result.current).toMatchObject({ carregando: false, semestre: { id: "s2" } });
      expect(banco.linhas.projects.map((p) => p.id)).toEqual(comProjeto ? ["p2"] : ["p1", "p2"]);
      expect(banco.linhas.notes).toMatchObject([{ id: "n1", college_course_id: null }]);
    }
  });

  it("já excluído em outro aparelho, que deixou o projeto: vai o projeto se ele pediu", async () => {
    for (const comProjeto of [false, true]) {
      banco.zerar();
      semearSemestre();
      const r = await montar();
      banco.apagar("college_terms", "s1");
      expect(await fazer(() => r.result.current.excluirSemestre(comProjeto))).toBe(true);
      expect(banco.linhas.projects.map((p) => p.id)).toEqual(comProjeto ? [] : ["p1"]);
    }
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("excluir o que já foi excluído em outro aparelho dá certo", async () => {
    semearSemestre();
    const r = await montar();
    banco.apagar("college_terms", "s1");
    expect(await fazer(() => r.result.current.excluirSemestre(false))).toBe(true);
    expect(r.result.current).toMatchObject({ erro: false, semestres: [], semestre: null });
    expect(toast.error).not.toHaveBeenCalled();
  });
});

const NOVA = {
  code: " ", name: " Jiu-jitsu ", short_name: " Jiu-jitsu", kind: "extra" as const, class_credits: 0, work_credits: 0, class_code: "", slots: [],
};

describe("useSemestre: matérias", () => {
  it("criar entra no fim, sem texto vazio nem espaço nas pontas, e já com o entregável que o banco criou", async () => {
    semearSemestre();
    const r = await montar();
    const doFormulario = { ...NOVA, professor: "", room: " Sala 3 ", links: [] };
    expect(await fazer(() => r.result.current.criarMateria(doFormulario))).toBe(true);
    expect(banco.enviados).toMatchObject([
      {
        alvo: "college_courses.insert",
        corpo: { term_id: "s1", position: 2, name: "Jiu-jitsu", short_name: "Jiu-jitsu", code: null, class_code: null, professor: null, room: "Sala 3" },
      },
    ]);
    const nova = r.result.current.materias[2];
    expect(nova.name).toBe("Jiu-jitsu");
    expect(banco.achar("deliverables", nova.deliverable_id)?.name).toBe("Jiu-jitsu");
    expect(r.result.current.projeto).toBe("ok");
  });

  describe("criar com a resposta perdida", () => {
    const novas = () => banco.linhas.college_courses.filter((c) => c.id !== "cont" && c.id !== "comp");
    const criar = (r: Tela, extra = {}) => fazer(() => r.result.current.criarMateria({ ...NOVA, ...extra }));
    /** Gravou, a resposta se perdeu e nem a releitura respondeu. */
    const perder = async () => {
      semearSemestre();
      const r = await montar();
      banco.perder["college_courses.insert"] = 1;
      cairALeitura();
      expect(await criar(r)).toBe(false);
      expect(toast.error).toHaveBeenCalledTimes(1);
      rede();
      return r;
    };

    it("tentar de novo não cria outra", async () => {
      const r = await perder();
      expect(await criar(r)).toBe(true);
      expect(novas()).toHaveLength(1);
      expect(r.result.current.materias.map((m) => m.short_name)).toEqual(["Contabilidade", "Computação", "Jiu-jitsu"]);
      expect(toast.error).toHaveBeenCalledTimes(1);
    });

    it("corrigiu algo antes de tentar de novo: vale o texto novo, na mesma matéria", async () => {
      const r = await perder();
      expect(await criar(r, { room: "Sala 3" })).toBe(true);
      expect(novas()).toMatchObject([{ name: "Jiu-jitsu", room: "Sala 3" }]);
    });

    it("desistiu dela e criou outra: a primeira não é trocada pela segunda", async () => {
      const r = await perder();
      expect(await criar(r, { name: "Natação", short_name: "Natação" })).toBe(true);
      expect(novas().map((c) => c.name)).toEqual(["Jiu-jitsu", "Natação"]);
    });

    it("a primeira já apareceu na tela: outra com o mesmo nome é outra", async () => {
      const r = await perder();
      await fazer(() => r.result.current.recarregar());
      expect(await criar(r, { room: "Sala 3" })).toBe(true);
      expect(novas()).toHaveLength(2);
    });
  });

  it("a primeira matéria de um semestre vazio fica na posição 0", async () => {
    banco.semear("college_terms", { ...S1, project_id: null });
    const r = await montar();
    await fazer(() => r.result.current.criarMateria(NOVA));
    expect(banco.enviados[0].corpo).toMatchObject({ position: 0 });
  });

  it("editar muda na hora, tira espaço e vazio, e não manda de volta o que é do banco", async () => {
    semearSemestre();
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_courses.update" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.editarMateria("cont", { ...materia(r), deliverable_id: null, short_name: " Contábil ", professor: " ", absence_limit: 6 });
    });
    expect(materia(r)).toMatchObject({ short_name: "Contábil", professor: null, absence_limit: 6, deliverable_id: "d-cont" });
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    const { corpo, filtros } = banco.enviados[0];
    expect(filtros).toEqual({ id: "cont" });
    expect(corpo).toMatchObject({ short_name: "Contábil", professor: null, absence_limit: 6 });
    for (const coluna of ["id", "term_id", "deliverable_id"]) expect(corpo).not.toHaveProperty(coluna);
    expect(banco.achar("college_courses", "cont")).toMatchObject({ short_name: "Contábil", deliverable_id: "d-cont" });
  });

  it("limite de faltas nulo volta para a conta", async () => {
    semearSemestre();
    banco.mudar("college_courses", "cont", { absence_limit: 4 });
    const r = await montar();
    await fazer(() => r.result.current.editarMateria("cont", { absence_limit: null }));
    expect(banco.enviados[0].corpo).toEqual({ absence_limit: null });
    expect(materia(r)?.absence_limit).toBeNull();
  });

  it("destrancar refaz a ligação: a prova que ganhou data com a matéria trancada ganha a tarefa", async () => {
    semearSemestre();
    banco.mudar("college_courses", "comp", { result: "trancada" });
    banco.semear("college_assessments", { id: "a-comp", course_id: "comp", name: "Prova", kind: "prova", weight: 50, due_date: "2027-05-20" });
    const r = await montar();
    expect(await fazer(() => r.result.current.editarMateria("comp", { result: "cursando" }))).toBe(true);
    expect(alvos()).toEqual(["college_courses.update", "rpc.college_link_term"]);
    expect(entrega(r, avaliacao(r, "a-comp")!.task_id!)).toMatchObject({ title: "Prova", due_date: "2027-05-20", deliverable_id: "d-comp" });

    await fazer(() => r.result.current.editarMateria("comp", { result: "trancada" }));
    expect(banco.enviadosPara("rpc.college_link_term"), "trancar não liga nada").toHaveLength(1);
  });

  it("destrancou, mas não ligou: continua trancada, para ele tentar de novo", async () => {
    semearSemestre();
    banco.mudar("college_courses", "comp", { result: "trancada" });
    const r = await montar();
    banco.falhar["rpc.college_link_term"] = "XX000";
    expect(await fazer(() => r.result.current.editarMateria("comp", { result: "cursando" }))).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    expect(banco.achar("college_courses", "comp")?.result).toBe("trancada");
    expect(materia(r, "comp")?.result).toBe("trancada");
  });

  describe("destrancar com a rede caindo no meio", () => {
    const preparar = async () => {
      semearSemestre();
      banco.mudar("college_courses", "comp", { result: "trancada" });
      banco.semear("college_assessments", { id: "a-comp", course_id: "comp", name: "Prova", kind: "prova", weight: 50, due_date: "2027-05-20" });
      return montar();
    };
    const destrancar = (r: Tela) => fazer(() => r.result.current.editarMateria("comp", { result: "cursando" }));

    it.each(["college_courses.update", "rpc.college_link_term"])("perdeu a resposta de %s: termina destrancada e ligada, sem aviso", async (alvo) => {
      const r = await preparar();
      banco.perder[alvo] = 1;
      expect(await destrancar(r)).toBe(true);
      expect(materia(r, "comp")?.result).toBe("cursando");
      expect(entrega(r, avaliacao(r, "a-comp")!.task_id!)).toMatchObject({ title: "Prova" });
      expect(banco.enviadosPara("rpc.college_link_term").length).toBeLessThanOrEqual(2);
      expect(toast.error).not.toHaveBeenCalled();
    });

    it("não ligou, e a volta também não chegou: a tela diz o que está no banco", async () => {
      const r = await preparar();
      banco.naoChegar["rpc.college_link_term"] = 9;
      // Só a volta se perde: a rede cai depois da primeira gravação.
      banco.segurar = (alvo) => void (alvo === "college_courses.update" && (banco.naoChegar[alvo] = 9));
      expect(await destrancar(r)).toBe(false);
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(banco.achar("college_courses", "comp")?.result).toBe("cursando");
      expect(materia(r, "comp")?.result).toBe("cursando");
      expect(avaliacao(r, "a-comp")?.task_id).toBeNull();
      expect(banco.enviadosPara("rpc.college_link_term"), "repete uma vez só").toHaveLength(2);
    });
  });

  it("excluir apaga faltas e notas, e deixa as tarefas e as páginas", async () => {
    semearSemestre();
    banco.semear("college_absences", { course_id: "cont", day: "2027-04-07", starts_at: "19:30:00" });
    banco.semear("notes", { id: "n1", kind: "nota", title: "Aula 1", college_course_id: "cont" });
    const r = await montar();
    expect(await fazer(() => r.result.current.excluirMateria("cont"))).toBe(true);
    expect(r.result.current.materias.map((m) => m.id)).toEqual(["comp"]);
    expect(r.result.current).toMatchObject({ faltas: [], avaliacoes: [] });
    expect(entrega(r, "t-p1")).toBeDefined();
    expect(banco.linhas.notes).toMatchObject([{ id: "n1", college_course_id: null }]);
  });

  it("excluir só tira da tela depois de gravar (a página da matéria não pode piscar \"não encontrada\")", async () => {
    semearSemestre();
    const r = await montar({ courseId: "cont" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_courses.delete" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.excluirMateria("cont");
    });
    expect(materia(r)).toBeDefined();
    lenta.soltar();
    await fazer(() => fim);
    expect(materia(r)).toBeUndefined();
  });
});

// ---------- faltas ----------

const NOITE = [{ courseId: "cont", start: "19:30" }, { courseId: "cont", start: "21:20" }];
const FALTAS_DA_NOITE = [["cont", HOJE, "19:30"], ["cont", HOJE, "21:20"]];

describe("useSemestre: faltas", () => {
  beforeEach(semearSemestre);

  it("marca na hora, uma por aula, sem duplicar no banco", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_absences.upsert" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(banco.enviados).toMatchObject([
      {
        alvo: "college_absences.upsert",
        corpo: [{ course_id: "cont", day: HOJE, starts_at: "19:30" }, { course_id: "cont", day: HOJE, starts_at: "21:20" }],
        opcoes: { onConflict: "course_id,day,starts_at", ignoreDuplicates: true },
      },
    ]);
    expect(r.result.current.faltas.map((f) => f.id)).toEqual(banco.linhas.college_absences.map((f) => f.id));
  });

  it("duas vezes seguidas termina com uma falta por aula, sem aviso", async () => {
    const r = await montar();
    await fazer(() => r.result.current.marcarFaltas(HOJE, NOITE));
    expect(await fazer(() => r.result.current.marcarFaltas(HOJE, NOITE))).toBe(true);
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    expect(banco.linhas.college_absences).toHaveLength(2);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("já marcada em outro aparelho: uma falta por aula, a do banco, sem aviso", async () => {
    const r = await montar();
    banco.inserir("college_absences", { id: "do-outro", course_id: "cont", day: HOJE, starts_at: "19:30" });
    expect(await fazer(() => r.result.current.marcarFaltas(HOJE, NOITE))).toBe(true);
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    expect(r.result.current.faltas[0].id).toBe("do-outro");
    expect(banco.linhas.college_absences).toHaveLength(2);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("a que já estava marcada não aparece em dobro enquanto grava", async () => {
    banco.semear("college_absences", { id: "f1", course_id: "cont", day: HOJE, starts_at: "19:30:00" });
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_absences.upsert" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
  });

  it("não gravou: a marca volta e avisa; a que já existia fica", async () => {
    banco.semear("college_absences", { id: "f1", course_id: "cont", day: HOJE, starts_at: "19:30:00" });
    const r = await montar();
    banco.naoChegar["college_absences.upsert"] = 1;
    expect(await fazer(() => r.result.current.marcarFaltas(HOJE, NOITE))).toBe(false);
    expect(faltasDa(r)).toEqual([["cont", HOJE, "19:30"]]);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("desmarcar tira só as pedidas, e volta se não gravar", async () => {
    banco.semear(
      "college_absences",
      { id: "f1", course_id: "cont", day: HOJE, starts_at: "19:30:00" },
      { id: "f2", course_id: "cont", day: HOJE, starts_at: "21:20:00" },
      { id: "f3", course_id: "cont", day: "2027-04-07", starts_at: "19:30:00" },
      { id: "f4", course_id: "comp", day: HOJE, starts_at: "21:20:00" },
    );
    const r = await montar();
    banco.naoChegar["college_absences.delete"] = 1;
    expect(await fazer(() => r.result.current.desmarcarFaltas(["f1"]))).toBe(false);
    expect(r.result.current.faltas).toHaveLength(4);
    expect(toast.error).toHaveBeenCalledWith(ERRO);

    expect(await fazer(() => r.result.current.desmarcarFaltas(["f1", "f4"]))).toBe(true);
    expect(r.result.current.faltas.map((f) => f.id).sort()).toEqual(["f2", "f3"]);
    expect(banco.linhas.college_absences.map((f) => f.id)).toEqual(["f2", "f3"]);
  });

  it("Desfazer antes de o banco responder: termina sem falta, na tela e no banco", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_absences.upsert" ? lenta.promessa : undefined);
    let marcou!: Promise<boolean>;
    let desfez!: Promise<boolean>;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    const ids = r.result.current.faltas.map((f) => f.id);
    act(() => {
      desfez = r.result.current.desmarcarFaltas(ids);
    });
    expect(r.result.current.faltas).toEqual([]);
    lenta.soltar();
    expect(await fazer(() => Promise.all([marcou, desfez]))).toEqual([true, true]);
    expect(r.result.current.faltas).toEqual([]);
    expect(banco.linhas.college_absences).toEqual([]);
  });

  it("Desfazer com os ids de antes da releitura também apaga", async () => {
    const r = await montar();
    let marcou!: Promise<boolean>;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    const ids = r.result.current.faltas.map((f) => f.id);
    await fazer(() => marcou);
    expect(await fazer(() => r.result.current.desmarcarFaltas(ids))).toBe(true);
    expect(banco.linhas.college_absences).toEqual([]);
  });

  it("sem internet, marcar e desfazer não deixam na tela uma falta que não gravou", async () => {
    const r = await montar();
    banco.naoChegar = { "college_absences.upsert": 1, "college_absences.delete": 1 };
    cairALeitura();
    let marcou!: Promise<boolean>;
    let desfez!: Promise<boolean>;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    const ids = r.result.current.faltas.map((f) => f.id);
    act(() => {
      desfez = r.result.current.desmarcarFaltas(ids);
    });
    expect(await fazer(() => Promise.all([marcou, desfez]))).toEqual([false, false]);
    expect(r.result.current.faltas).toEqual([]);
  });

  it("uma leitura que saiu antes da falta não a apaga da tela", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_absences.select" ? lenta.promessa : undefined);
    let releu!: Promise<void>;
    await act(async () => {
      releu = r.result.current.recarregar();
    });
    banco.segurar = null;
    let marcou!: Promise<boolean>;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    lenta.soltar();
    await fazer(() => Promise.all([releu, marcou]));
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
  });

  it("uma leitura velha que chega com a falta ainda a caminho também não a apaga", async () => {
    const r = await montar();
    const [leitura, gravacao] = [adiar(), adiar()];
    banco.segurar = (alvo) => (alvo === "college_absences.select" ? leitura.promessa : alvo === "college_absences.upsert" ? gravacao.promessa : undefined);
    let releu!: Promise<void>;
    let marcou!: Promise<boolean>;
    await act(async () => {
      releu = r.result.current.recarregar();
    });
    banco.naoChegar["college_absences.upsert"] = 1;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    leitura.soltar();
    await fazer(() => releu);
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    // E, como ela não gravou, some.
    gravacao.soltar();
    expect(await fazer(() => marcou)).toBe(false);
    expect(r.result.current.faltas).toEqual([]);
  });

  it("saiu da tela e a falta não gravou: avisa do mesmo jeito", async () => {
    const r = await montar();
    banco.naoChegar["college_absences.upsert"] = 1;
    let marcou!: Promise<boolean>;
    act(() => {
      marcou = r.result.current.marcarFaltas(HOJE, NOITE);
    });
    r.unmount();
    expect(await marcou).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });
});

// ---------- provas e entregas ----------

const PROVA: DadosDaEntrega = { courseId: "cont", nome: " P2 ", data: "2027-06-30", nota: { tipo: "prova", peso: 60 } };
const LEITURA: DadosDaEntrega = { courseId: "cont", nome: " Ler o capítulo 2 ", data: "2027-04-21", nota: null };

describe("useSemestre: salvar uma entrega", () => {
  beforeEach(semearSemestre);
  const salvar = (r: Tela, d: DadosDaEntrega, alvo: AlvoDaEntrega = {}) => fazer(() => r.result.current.salvarEntrega(d, alvo));

  it("nova sem nota: uma tarefa no entregável da matéria, com o prazo", async () => {
    const r = await montar();
    expect(await salvar(r, LEITURA)).toBe(true);
    expect(banco.enviados).toMatchObject([
      { alvo: "tasks.insert", corpo: { title: "Ler o capítulo 2", project_id: "p1", deliverable_id: "d-cont", due_date: "2027-04-21" } },
    ]);
    expect(r.result.current.entregas.find((t) => t.title === "Ler o capítulo 2")).toMatchObject({ status: "a_fazer", deliverable_id: "d-cont" });
    expect(r.result.current.avaliacoes).toHaveLength(1);
  });

  it("nova com nota: a função do banco cria a avaliação e a tarefa", async () => {
    const r = await montar();
    expect(await salvar(r, PROVA)).toBe(true);
    expect(banco.enviados).toEqual([
      {
        alvo: "rpc.college_save_assessment", filtros: {},
        corpo: { p_id: null, p_course_id: "cont", p_name: "P2", p_kind: "prova", p_weight: 60, p_due_date: "2027-06-30", p_task_id: null },
      },
    ]);
    const nova = r.result.current.avaliacoes.find((a) => a.name === "P2")!;
    expect(nova).toMatchObject({ course_id: "cont", kind: "prova", weight: 60, grade: null });
    expect(entrega(r, nova.task_id!)).toMatchObject({ title: "P2", due_date: "2027-06-30", deliverable_id: "d-cont" });
  });

  it("uma tarefa que passa a valer nota é aproveitada", async () => {
    const r = await montar();
    expect(await salvar(r, { ...PROVA, courseId: "comp", nome: "Lista 2", nota: { tipo: "trabalho", peso: 20 } }, { tarefaId: "t-lista" })).toBe(true);
    expect(banco.enviados).toMatchObject([{ alvo: "rpc.college_save_assessment", corpo: { p_id: null, p_task_id: "t-lista", p_kind: "trabalho" } }]);
    expect(r.result.current.avaliacoes.find((a) => a.task_id === "t-lista")).toMatchObject({ course_id: "comp", weight: 20 });
    expect(r.result.current.entregas).toHaveLength(2);
    expect(entrega(r, "t-lista")?.due_date).toBe("2027-06-30");
  });

  it("editar uma avaliação manda o id dela e nenhuma tarefa, e aparece já", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo.startsWith("rpc") ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.salvarEntrega({ courseId: "cont", nome: "Prova 1", data: "2027-05-05", nota: { tipo: "prova", peso: 35 } }, { avaliacaoId: "a-p1", tarefaId: "t-p1" });
    });
    expect(avaliacao(r)).toMatchObject({ name: "Prova 1", weight: 35, due_date: "2027-05-05" });
    expect(entrega(r, "t-p1")).toMatchObject({ title: "Prova 1", due_date: "2027-05-05" });
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(banco.enviados).toMatchObject([{ corpo: { p_id: "a-p1", p_course_id: "cont", p_task_id: null } }]);
    expect(avaliacao(r)).toMatchObject({ name: "Prova 1", weight: 35, due_date: "2027-05-05", task_id: "t-p1" });
  });

  it("a tarefa com o nome trocado à mão em Tarefas não muda de nome", async () => {
    banco.mudar("tasks", "t-p1", { title: "Estudar para a P1" });
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo.startsWith("rpc") ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.salvarEntrega({ courseId: "cont", nome: "Prova 1", data: "2027-04-28", nota: { tipo: "prova", peso: 40 } }, { avaliacaoId: "a-p1" });
    });
    expect(entrega(r, "t-p1")?.title).toBe("Estudar para a P1");
    lenta.soltar();
    await fazer(() => fim);
    expect(entrega(r, "t-p1")?.title).toBe("Estudar para a P1");
  });

  it("deixou de valer nota: a avaliação sai, e a tarefa fica com o nome e a data novos", async () => {
    const r = await montar();
    expect(await salvar(r, { courseId: "cont", nome: "Simulado", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(true);
    expect(banco.enviadosPara("rpc.college_delete_assessment")).toMatchObject([{ corpo: { p_id: "a-p1", p_delete_task: false } }]);
    expect(r.result.current.avaliacoes).toEqual([]);
    expect(entrega(r, "t-p1")).toMatchObject({ title: "Simulado", due_date: "2027-05-03", deliverable_id: "d-cont" });
    expect(r.result.current.entregas).toHaveLength(2);
  });

  it("deixou de valer nota, mas a avaliação não saiu: a tarefa volta ao que era", async () => {
    const r = await montar();
    banco.falhar["rpc.college_delete_assessment"] = "XX000";
    expect(await salvar(r, { courseId: "cont", nome: "Simulado", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(banco.achar("tasks", "t-p1")).toMatchObject({ title: "P1", due_date: "2027-04-28" });
    expect(banco.achar("college_assessments", "a-p1")).toMatchObject({ weight: 40, due_date: "2027-04-28" });
    expect(entrega(r, "t-p1")).toMatchObject({ title: "P1", due_date: "2027-04-28" });
    expect(avaliacao(r)).toBeDefined();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("deixou de valer nota com a tarefa já apagada em outra aba: a prova não some", async () => {
    const r = await montar();
    banco.apagar("tasks", "t-p1");
    expect(await salvar(r, { courseId: "cont", nome: "P1", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(banco.achar("college_assessments", "a-p1")).toMatchObject({ weight: 40, due_date: "2027-04-28" });
    await waitFor(() => expect(avaliacao(r)?.task_id).toBeNull());
    // Agora se sabe que não há tarefa: apagar a avaliação perderia tudo, então nem tenta.
    banco.enviados = [];
    expect(await salvar(r, { courseId: "cont", nome: "P1", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(banco.enviados).toEqual([]);
  });

  it("deixou de valer nota, e a resposta se perdeu depois de a avaliação sair: a tarefa fica com o nome novo", async () => {
    const r = await montar();
    banco.perder["rpc.college_delete_assessment"] = 1;
    expect(await salvar(r, { courseId: "cont", nome: "Simulado", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(true);
    expect(r.result.current.avaliacoes).toEqual([]);
    expect(entrega(r, "t-p1")).toMatchObject({ title: "Simulado", due_date: "2027-05-03" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("deixou de valer nota, não gravou e a volta também se perdeu: a tela diz o que está no banco", async () => {
    const r = await montar();
    banco.naoChegar["rpc.college_delete_assessment"] = 9;
    banco.segurar = (alvo) => void (alvo === "tasks.update" && (banco.naoChegar[alvo] = 9));
    expect(await salvar(r, { courseId: "cont", nome: "Simulado", data: "2027-05-03", nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(entrega(r, "t-p1")).toMatchObject({ title: "Simulado", due_date: "2027-05-03" });
    expect(avaliacao(r)).toMatchObject({ weight: 40, due_date: "2027-05-03" });
  });

  it("avaliação excluída em outra aba: salvar de novo não cria outra no lugar", async () => {
    const r = await montar();
    banco.apagar("college_assessments", "a-p1");
    for (const vez of [1, 2]) {
      expect(await salvar(r, PROVA, { avaliacaoId: "a-p1", tarefaId: "t-p1" })).toBe(false);
      expect(toast.error).toHaveBeenCalledTimes(vez);
      await waitFor(() => expect(avaliacao(r)).toBeUndefined());
    }
    expect(banco.linhas.college_assessments).toEqual([]);

    // Sem a nota, o que resta dela é a tarefa: muda essa, sem criar outra.
    expect(await salvar(r, { ...PROVA, nota: null }, { avaliacaoId: "a-p1", tarefaId: "t-p1" })).toBe(true);
    expect(entrega(r, "t-p1")).toMatchObject({ title: "P2", due_date: "2027-06-30" });
    expect(await salvar(r, { ...PROVA, nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(banco.linhas.tasks).toHaveLength(2);
  });

  it("editar uma tarefa comum só muda o nome e a data", async () => {
    const r = await montar();
    expect(await salvar(r, { courseId: "comp", nome: " Lista 3 ", data: null, nota: null }, { tarefaId: "t-lista" })).toBe(true);
    expect(banco.enviados).toMatchObject([{ alvo: "tasks.update", filtros: { id: "t-lista" } }]);
    expect(banco.enviados[0].corpo).toEqual({ title: "Lista 3", due_date: null });
    expect(entrega(r, "t-lista")).toMatchObject({ title: "Lista 3", due_date: null, deliverable_id: "d-comp" });
  });

  it("só o id da tarefa de uma avaliação: é a avaliação que se edita", async () => {
    const r = await montar();
    expect(await salvar(r, { ...PROVA, nome: "P1" }, { tarefaId: "t-p1" })).toBe(true);
    expect(banco.enviados).toMatchObject([{ corpo: { p_id: "a-p1", p_task_id: null } }]);
    expect(r.result.current.avaliacoes).toHaveLength(1);
  });

  it("sem entregável na tela: liga, relê e cria no novo", async () => {
    banco.apagar("deliverables", "d-cont");
    const r = await montar();
    expect(await salvar(r, LEITURA)).toBe(true);
    expect(alvos()).toEqual(["rpc.college_link_term", "tasks.insert"]);
    const novo = materia(r)!.deliverable_id;
    expect(novo).not.toBeNull();
    expect(r.result.current.entregas.find((t) => t.title === "Ler o capítulo 2")).toMatchObject({ project_id: "p1", deliverable_id: novo });
    expect(r.result.current.projeto).toBe("ok");
  });

  it("projeto apagado em outra aba: o banco recusa, liga de novo e a tarefa nasce no projeto novo", async () => {
    const r = await montar();
    banco.apagar("projects", "p1");
    expect(await salvar(r, LEITURA)).toBe(true);
    expect(alvos()).toEqual(["tasks.insert", "rpc.college_link_term", "tasks.insert"]);
    const { project_id } = r.result.current.semestre!;
    expect(project_id).not.toBe("p1");
    expect(r.result.current.entregas.find((t) => t.title === "Ler o capítulo 2")).toMatchObject({ project_id, deliverable_id: materia(r)!.deliverable_id });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("recusou de novo depois de ligar: tenta uma vez só, avisa e não cria nada", async () => {
    const r = await montar();
    banco.falhar["tasks.insert"] = "23503";
    expect(await salvar(r, LEITURA)).toBe(false);
    expect(alvos()).toEqual(["tasks.insert", "rpc.college_link_term", "tasks.insert"]);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    expect(banco.linhas.tasks).toHaveLength(2);
  });

  it("não deu para ligar: avisa, sem tentar criar a tarefa solta", async () => {
    banco.apagar("projects", "p1");
    const r = await montar();
    banco.falhar["rpc.college_link_term"] = "XX000";
    expect(await salvar(r, LEITURA)).toBe(false);
    expect(alvos()).toEqual(["rpc.college_link_term"]);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("outra recusa não refaz a ligação", async () => {
    const r = await montar();
    expect(await salvar(r, { ...LEITURA, nome: "x".repeat(201) })).toBe(false);
    expect(alvos()).toEqual(["tasks.insert"]);
  });

  it("prova nova com o projeto apagado em outra aba: o banco refaz a ligação, e a tela mostra", async () => {
    const r = await montar();
    banco.apagar("projects", "p1");
    expect(await salvar(r, PROVA)).toBe(true);
    const nova = r.result.current.avaliacoes.find((a) => a.name === "P2")!;
    expect(entrega(r, nova.task_id!)).toMatchObject({ title: "P2", project_id: r.result.current.semestre!.project_id });
    expect(r.result.current.projeto).toBe("ok");
  });
});

describe("useSemestre: criar uma entrega com a resposta perdida", () => {
  beforeEach(semearSemestre);
  const salvar = (r: Tela, d: DadosDaEntrega) => fazer(() => r.result.current.salvarEntrega(d, {}));
  const tarefas = () => banco.linhas.tasks.filter((x) => x.id !== "t-p1" && x.id !== "t-lista").map((x) => x.title);
  const provas = () => banco.linhas.college_assessments.filter((a) => a.id !== "a-p1");
  const perder = async (d: DadosDaEntrega) => {
    const r = await montar();
    banco.perder = { "tasks.insert": 1, "rpc.college_save_assessment": 1 };
    cairALeitura();
    expect(await salvar(r, d)).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    rede();
    return r;
  };

  it("sem nota: tentar de novo não cria outra tarefa", async () => {
    const r = await perder(LEITURA);
    expect(await salvar(r, LEITURA)).toBe(true);
    expect(tarefas()).toEqual(["Ler o capítulo 2"]);
    expect(r.result.current.entregas.map((x) => x.title)).toEqual(["P1", "Lista 2", "Ler o capítulo 2"]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("prova: tentar de novo não cria outra, que pesaria duas vezes na média", async () => {
    const r = await perder(PROVA);
    expect(await salvar(r, PROVA)).toBe(true);
    expect(provas()).toMatchObject([{ name: "P2", weight: 60 }]);
    expect(tarefas()).toEqual(["P2"]);
    expect(r.result.current.avaliacoes.map((a) => a.name)).toEqual(["P1", "P2"]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });

  it("prova: a rede cai de novo na segunda tentativa, já com outro peso, e a terceira ainda acha a mesma", async () => {
    const r = await perder(PROVA);
    const outroPeso: DadosDaEntrega = { ...PROVA, nota: { tipo: "prova", peso: 55 } };
    banco.perder["rpc.college_save_assessment"] = 1;
    // A procura responde; a gravação e a releitura, não.
    banco.segurar = (alvo) => void (alvo === "rpc.college_save_assessment" && cairALeitura());
    expect(await salvar(r, outroPeso)).toBe(false);
    banco.segurar = null;
    rede();
    expect(await salvar(r, outroPeso)).toBe(true);
    expect(provas()).toMatchObject([{ name: "P2", weight: 55 }]);
  });

  it("corrigiu a data antes de tentar de novo: vale a nova, na mesma entrega", async () => {
    for (const d of [LEITURA, PROVA]) {
      banco.zerar();
      vi.clearAllMocks();
      semearSemestre();
      const r = await perder(d);
      expect(await salvar(r, { ...d, data: "2027-06-15" })).toBe(true);
      expect(banco.linhas.tasks.slice(2)).toMatchObject([{ title: d.nome.trim(), due_date: "2027-06-15" }]);
      expect(provas()).toHaveLength(d.nota ? 1 : 0);
    }
  });

  it("ligou \"Vale nota\" antes de tentar de novo: a tarefa que nasceu passa a valer", async () => {
    const r = await perder(LEITURA);
    expect(await salvar(r, { ...LEITURA, nota: { tipo: "trabalho", peso: 10 } })).toBe(true);
    expect(tarefas()).toEqual(["Ler o capítulo 2"]);
    expect(provas()).toMatchObject([{ name: "Ler o capítulo 2", weight: 10, task_id: banco.linhas.tasks[2].id }]);
  });

  it("desistiu dela e criou outra: a primeira fica, e não vira a segunda", async () => {
    for (const d of [LEITURA, PROVA]) {
      banco.zerar();
      vi.clearAllMocks();
      semearSemestre();
      const r = await perder(d);
      expect(await salvar(r, { ...d, nome: "Outra" })).toBe(true);
      expect(tarefas()).toEqual([d.nome.trim(), "Outra"]);
    }
  });

  it("a primeira já apareceu na tela: outra com o mesmo nome e outra data é outra", async () => {
    const r = await perder(LEITURA);
    await fazer(() => r.result.current.recarregar());
    expect(await salvar(r, { ...LEITURA, data: "2027-06-15" })).toBe(true);
    expect(tarefas()).toEqual(["Ler o capítulo 2", "Ler o capítulo 2"]);
  });

  it("não chegou no banco: tentar de novo cria uma", async () => {
    for (const d of [LEITURA, PROVA]) {
      banco.zerar();
      vi.clearAllMocks();
      semearSemestre();
      const r = await montar();
      banco.naoChegar = { "tasks.insert": 1, "rpc.college_save_assessment": 1 };
      expect(await salvar(r, d)).toBe(false);
      expect(await salvar(r, d)).toBe(true);
      expect(tarefas()).toEqual([d.nome.trim()]);
    }
  });

  it("uma prova igual que já estava na tela não se passa pela nova, que não gravou", async () => {
    const r = await montar();
    const igual: DadosDaEntrega = { courseId: "cont", nome: "P1", data: "2027-04-28", nota: { tipo: "prova", peso: 40 } };
    banco.naoChegar["rpc.college_save_assessment"] = 1;
    expect(await salvar(r, igual)).toBe(false);
    expect(await salvar(r, igual)).toBe(true);
    expect(provas()).toHaveLength(1);
  });

  it("nem a procura respondeu: avisa e não arrisca criar", async () => {
    const r = await perder(PROVA);
    cairALeitura();
    banco.enviados = [];
    expect(await salvar(r, PROVA)).toBe(false);
    expect(banco.enviados).toEqual([]);
    expect(toast.error).toHaveBeenCalledTimes(2);
  });
});

describe("useSemestre: a releitura velha não tira o que acabou de nascer", () => {
  beforeEach(semearSemestre);
  const tela = ({ materias, avaliacoes, entregas, projeto, erro }: ReturnType<typeof useSemestre>) => ({ materias, avaliacoes, entregas, projeto, erro });

  it.each<[string, (h: ReturnType<typeof useSemestre>) => Promise<boolean>, (h: ReturnType<typeof useSemestre>) => unknown[]]>([
    ["entrega", (h) => h.salvarEntrega(LEITURA, {}), (h) => h.entregas.filter((x) => x.title === "Ler o capítulo 2")],
    ["prova", (h) => h.salvarEntrega(PROVA, {}), (h) => [...h.avaliacoes.filter((a) => a.name === "P2"), ...h.entregas.filter((x) => x.title === "P2")]],
    ["matéria", (h) => h.criarMateria(NOVA), (h) => h.materias.filter((m) => m.name === "Jiu-jitsu")],
  ])("%s", async (nome, criar, achar) => {
    const r = await montar();
    banco.redeLenta = true;
    expect(await fazer(() => criar(r.result.current))).toBe(true);
    const velha = tela(r.result.current);
    expect(achar(r.result.current)).toHaveLength(nome === "prova" ? 2 : 1);
    await fazer(() => r.result.current.recarregar());
    expect(tela(r.result.current), "outra leitura velha").toEqual(velha);

    banco.redeLenta = false;
    await fazer(() => r.result.current.recarregar());
    expect(tela(r.result.current), "a linha era a do banco, e não dobra").toEqual(velha);
    expect(toast.error).not.toHaveBeenCalled();
  });

  // A resposta da primeira se perdeu, e a tela só soube dela ao tentar de novo.
  it.each<[string, DadosDaEntrega, DadosDaEntrega]>([
    ["a entrega", LEITURA, LEITURA],
    ["a entrega, com outra data", LEITURA, { ...LEITURA, data: "2027-06-15" }],
    ["a entrega, agora com nota", LEITURA, { ...LEITURA, nota: { tipo: "trabalho", peso: 10 } }],
    ["a prova", PROVA, PROVA],
    ["a prova, com outro peso e outra data", PROVA, { ...PROVA, data: "2027-06-15", nota: { tipo: "prova", peso: 55 } }],
    ["a prova, agora sem nota", PROVA, { ...PROVA, nota: null }],
  ])("%s achada na segunda tentativa", async (_nome, primeira, segunda) => {
    const r = await montar();
    banco.perder = { "tasks.insert": 1, "rpc.college_save_assessment": 1 };
    cairALeitura();
    expect(await fazer(() => r.result.current.salvarEntrega(primeira, {}))).toBe(false);
    rede();

    banco.redeLenta = true;
    expect(await fazer(() => r.result.current.salvarEntrega(segunda, {}))).toBe(true);
    const velha = tela(r.result.current);
    expect(velha.entregas).toHaveLength(3);
    expect(velha.avaliacoes).toHaveLength(segunda.nota ? 2 : 1);
    banco.redeLenta = false;
    await fazer(() => r.result.current.recarregar());
    expect(tela(r.result.current)).toEqual(velha);
  });

  it("a matéria criada logo antes de a rede cair fica como foi mandada, sem acusar o projeto", async () => {
    const r = await montar();
    banco.redeLenta = true;
    cairALeitura();
    expect(await fazer(() => r.result.current.criarMateria(NOVA))).toBe(true);
    expect(r.result.current).toMatchObject({ erro: false, projeto: "ok" });
    const { deliverable_id: _porSaber, ...mandada } = r.result.current.materias[2];
    banco.redeLenta = false;
    rede();
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current.materias).toHaveLength(3);
    expect(r.result.current.materias[2]).toMatchObject(mandada);
  });

  it("criada e excluída com a rede lenta: a leitura seguinte não a traz de volta", async () => {
    const r = await montar();
    banco.redeLenta = true;
    await fazer(() => r.result.current.salvarEntrega(LEITURA, {}));
    await fazer(() => r.result.current.criarMateria(NOVA));
    const [t, m] = [r.result.current.entregas.at(-1)!, r.result.current.materias.at(-1)!];
    expect(await fazer(() => r.result.current.excluirEntrega({ tarefaId: t.id }, true))).toBe(true);
    expect(await fazer(() => r.result.current.excluirMateria(m.id))).toBe(true);
    banco.redeLenta = false;
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current.entregas.map((x) => x.id)).toEqual(["t-p1", "t-lista"]);
    expect(r.result.current.materias.map((x) => x.id)).toEqual(["cont", "comp"]);
  });

  it("a entrega de um semestre não aparece no outro", async () => {
    semearSegundo();
    const r = await montar({ termId: "s1" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "tasks.insert" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.salvarEntrega(LEITURA, {});
    });
    r.rerender({ termId: "s2" });
    await waitFor(() => expect(r.result.current.carregando).toBe(false));
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(r.result.current.entregas.map((x) => x.id)).toEqual(["t-custos"]);
  });
});

describe("useSemestre: excluir, dar nota e concluir", () => {
  beforeEach(semearSemestre);

  it("excluir uma avaliação leva a tarefa só se pedir", async () => {
    const r = await montar();
    expect(await fazer(() => r.result.current.excluirEntrega({ avaliacaoId: "a-p1" }, false))).toBe(true);
    expect(r.result.current.avaliacoes).toEqual([]);
    expect(entrega(r, "t-p1")).toBeDefined();

    banco.inserir("college_assessments", { id: "a2", course_id: "cont", name: "P1", kind: "prova", weight: 40, task_id: "t-p1" });
    await fazer(() => r.result.current.recarregar());
    expect(await fazer(() => r.result.current.excluirEntrega({ tarefaId: "t-p1" }, true))).toBe(true);
    expect(banco.enviadosPara("rpc.college_delete_assessment")[1].corpo).toEqual({ p_id: "a2", p_delete_task: true });
    expect(r.result.current.avaliacoes).toEqual([]);
    expect(entrega(r, "t-p1")).toBeUndefined();
  });

  it("excluir a avaliação que já foi excluída em outra aba dá certo, também depois de a tela saber", async () => {
    const r = await montar();
    banco.apagar("college_assessments", "a-p1");
    for (const _vez of [1, 2]) {
      expect(await fazer(() => r.result.current.excluirEntrega({ avaliacaoId: "a-p1", tarefaId: "t-p1" }, false))).toBe(true);
      expect(r.result.current.avaliacoes).toEqual([]);
    }
    expect(entrega(r, "t-p1"), "ele pediu para deixar a tarefa").toBeDefined();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("já excluída em outra aba, que deixou a tarefa: vai a tarefa se ele pediu", async () => {
    const r = await montar();
    banco.apagar("college_assessments", "a-p1");
    expect(await fazer(() => r.result.current.excluirEntrega({ avaliacaoId: "a-p1" }, true))).toBe(true);
    expect(banco.achar("tasks", "t-p1")).toBeUndefined();
    expect(entrega(r, "t-p1")).toBeUndefined();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("excluir uma entrega comum apaga a tarefa", async () => {
    const r = await montar();
    expect(await fazer(() => r.result.current.excluirEntrega({ tarefaId: "t-lista" }, true))).toBe(true);
    expect(banco.enviados).toMatchObject([{ alvo: "tasks.delete", filtros: { id: "t-lista" } }]);
    expect(r.result.current.entregas.map((t) => t.id)).toEqual(["t-p1"]);
  });

  it("lançar a nota marca a tarefa como feita, na hora e no banco; apagar a nota não reabre", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_assessments.update" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.lancarNota("a-p1", 6.5);
    });
    expect(avaliacao(r)?.grade).toBe(6.5);
    expect(entrega(r, "t-p1")?.status).toBe("feito");
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(banco.enviados).toMatchObject([{ corpo: { grade: 6.5 }, filtros: { id: "a-p1" } }]);
    expect(banco.achar("tasks", "t-p1")?.status).toBe("feito");

    await fazer(() => r.result.current.lancarNota("a-p1", null));
    expect(avaliacao(r)?.grade).toBeNull();
    expect(entrega(r, "t-p1")?.status).toBe("feito");
  });

  it("a nota não conclui uma tarefa cancelada, nem a que ele reabriu ao corrigir", async () => {
    banco.mudar("tasks", "t-p1", { status: "cancelado" });
    const r = await montar();
    await fazer(() => r.result.current.lancarNota("a-p1", 7));
    expect(entrega(r, "t-p1")?.status).toBe("cancelado");
    await fazer(() => r.result.current.voltarAValer("t-p1"));
    await fazer(() => r.result.current.lancarNota("a-p1", 8));
    expect(entrega(r, "t-p1")?.status).toBe("a_fazer");
  });

  it.each([
    ["cancelada", "cancelado", null],
    ["que ele reabriu, ao corrigir a nota", "a_fazer", 5],
  ])("enquanto grava, a nota também não conclui na tela uma tarefa %s", async (_caso, status, grade) => {
    banco.mudar("college_assessments", "a-p1", { grade });
    banco.mudar("tasks", "t-p1", { status });
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_assessments.update" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.lancarNota("a-p1", 7);
    });
    expect(avaliacao(r)?.grade).toBe(7);
    expect(entrega(r, "t-p1")?.status).toBe(status);
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(entrega(r, "t-p1")?.status).toBe(status);
  });

  it("nota recusada: volta a nota e a tarefa", async () => {
    const r = await montar();
    expect(await fazer(() => r.result.current.lancarNota("a-p1", 11))).toBe(false);
    expect(avaliacao(r)?.grade).toBeNull();
    expect(entrega(r, "t-p1")?.status).toBe("a_fazer");
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("concluir grava feito; desfazer, a_fazer; voltar a valer reabre a cancelada", async () => {
    const r = await montar();
    await fazer(() => r.result.current.concluirEntrega("t-lista", true));
    expect(entrega(r, "t-lista")?.status).toBe("feito");
    await fazer(() => r.result.current.concluirEntrega("t-lista", false));
    expect(entrega(r, "t-lista")?.status).toBe("a_fazer");
    banco.mudar("tasks", "t-lista", { status: "cancelado" });
    await fazer(() => r.result.current.voltarAValer("t-lista"));
    expect(entrega(r, "t-lista")?.status).toBe("a_fazer");
    expect(banco.enviados.map((e) => e.corpo)).toEqual([{ status: "feito" }, { status: "a_fazer" }, { status: "a_fazer" }]);
  });

  it("marcar e desmarcar rápido grava na ordem dos toques", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "tasks.update" ? lenta.promessa : undefined);
    const fins: Promise<boolean>[] = [];
    for (const feita of [true, false, true]) act(() => void fins.push(r.result.current.concluirEntrega("t-lista", feita)));
    expect(entrega(r, "t-lista")?.status).toBe("feito");
    await act(async () => {});
    expect(banco.enviados, "a segunda espera a primeira").toHaveLength(1);
    banco.segurar = null;
    lenta.soltar();
    expect(await fazer(() => Promise.all(fins))).toEqual([true, true, true]);
    expect(banco.enviados.map((e) => (e.corpo as Linha).status)).toEqual(["feito", "a_fazer", "feito"]);
    expect(entrega(r, "t-lista")?.status).toBe("feito");
  });

  it("uma tarefa que se repete: a próxima aparece", async () => {
    banco.mudar("tasks", "t-lista", { repeat_every: 7 });
    const r = await montar();
    await fazer(() => r.result.current.concluirEntrega("t-lista", true));
    expect(r.result.current.entregas.filter((t) => t.title === "Lista 2").map((t) => t.status)).toEqual(["feito", "a_fazer"]);
  });

  it("ligar traz de volta o projeto e as provas; retomar reabre o projeto", async () => {
    banco.apagar("projects", "p1");
    const r = await montar();
    expect(r.result.current).toMatchObject({ projeto: "apagado", entregas: [] });
    expect(await fazer(() => r.result.current.ligarATarefas())).toBe(true);
    expect(banco.enviados).toMatchObject([{ corpo: { p_term_id: "s1" } }]);
    expect(r.result.current.projeto).toBe("ok");
    expect(r.result.current.entregas.map((t) => t.title)).toEqual(["P1"]);

    const { project_id } = r.result.current.semestre!;
    banco.mudar("projects", project_id!, { status: "pausado" });
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current.projeto).toBe("pausado");
    expect(await fazer(() => r.result.current.retomarProjeto())).toBe(true);
    expect(banco.achar("projects", project_id)?.status).toBe("em_andamento");
    expect(r.result.current.projeto).toBe("ok");
  });
});

describe("useSemestre: ligar a Tarefas sem resposta", () => {
  beforeEach(semearSemestre);

  it("sobrou avaliação sem tarefa: não diz que criou", async () => {
    banco.mudar("college_assessments", "a-p1", { task_id: null });
    const r = await montar();
    banco.naoChegar["rpc.college_link_term"] = 9;
    expect(await fazer(() => r.result.current.ligarATarefas())).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });
});

describe("useSemestre: editar só grava o que mudou", () => {
  beforeEach(semearSemestre);

  const nada = { nome: false, data: false };
  const PESO: DadosDaEntrega = { courseId: "cont", nome: "P1", data: "2027-04-28", nota: { tipo: "prova", peso: 50 }, mudou: nada };
  const LISTA: DadosDaEntrega = { courseId: "comp", nome: "Lista 2", data: "2027-04-20", nota: null, mudou: nada };
  const adiarEmTarefas = () => banco.mudar("tasks", "t-p1", { due_date: "2027-05-05" });
  const salvar = (r: Tela, d: DadosDaEntrega, alvo: AlvoDaEntrega) => fazer(() => r.result.current.salvarEntrega(d, alvo));

  it("data mudada por fora e peso corrigido: a data de fora fica", async () => {
    const r = await montar();
    adiarEmTarefas();
    expect(await salvar(r, PESO, { avaliacaoId: "a-p1" })).toBe(true);
    expect(banco.achar("tasks", "t-p1")?.due_date).toBe("2027-05-05");
    expect(banco.achar("college_assessments", "a-p1")).toMatchObject({ weight: 50, due_date: "2027-05-05" });
    expect(entrega(r, "t-p1")?.due_date).toBe("2027-05-05");
  });

  it("título mudado por fora e data corrigida: o título fica", async () => {
    const r = await montar();
    banco.mudar("tasks", "t-lista", { title: "Lista 2 (grupo)" });
    expect(await salvar(r, { ...LISTA, data: "2027-04-22", mudou: { nome: false, data: true } }, { tarefaId: "t-lista" })).toBe(true);
    expect(banco.achar("tasks", "t-lista")).toMatchObject({ title: "Lista 2 (grupo)", due_date: "2027-04-22" });
  });

  it("nada mudou na entrega comum: não grava", async () => {
    const r = await montar();
    expect(await salvar(r, LISTA, { tarefaId: "t-lista" })).toBe(true);
    expect(banco.enviados).toEqual([]);
  });

  it("desligar 'Vale nota?' não devolve a data velha", async () => {
    const r = await montar();
    adiarEmTarefas();
    expect(await salvar(r, { ...PESO, nota: null }, { avaliacaoId: "a-p1" })).toBe(true);
    expect(banco.linhas.college_assessments).toEqual([]);
    expect(banco.achar("tasks", "t-p1")).toMatchObject({ title: "P1", due_date: "2027-05-05" });
  });

  it("desligar 'Vale nota?' com a tarefa já apagada: a avaliação fica", async () => {
    const r = await montar();
    banco.apagar("tasks", "t-p1");
    expect(await salvar(r, { ...PESO, nota: null }, { avaliacaoId: "a-p1" })).toBe(false);
    expect(banco.achar("college_assessments", "a-p1")).toBeDefined();
  });

  const VIRA_PROVA: DadosDaEntrega = { ...LISTA, nota: { tipo: "trabalho", peso: 10 } };

  it("ligar 'Vale nota?' depois da data mudada por fora: vale a de agora", async () => {
    const r = await montar();
    banco.mudar("tasks", "t-lista", { due_date: "2027-05-05" });
    expect(await salvar(r, VIRA_PROVA, { tarefaId: "t-lista" })).toBe(true);
    expect(banco.achar("tasks", "t-lista")?.due_date).toBe("2027-05-05");
    expect(banco.linhas.college_assessments.at(-1)).toMatchObject({ task_id: "t-lista", due_date: "2027-05-05" });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["a leitura da data falha", () => void (banco.falhar["tasks.select"] = "XX000")],
    ["a tarefa não existe mais", () => void banco.apagar("tasks", "t-lista")],
  ])("ligar 'Vale nota?' e %s: não grava", async (_nome, quebrar) => {
    const r = await montar();
    quebrar();
    expect(await salvar(r, VIRA_PROVA, { tarefaId: "t-lista" })).toBe(false);
    expect(banco.enviados).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });
});

describe("useSemestre: voltar para a tela relê", () => {
  const voltar = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));

  it("traz o que mudou por fora, e depois de sair não lê mais", async () => {
    semearSemestre();
    const r = await montar();
    banco.mudar("tasks", "t-p1", { due_date: "2027-05-05" });
    await voltar();
    await waitFor(() => expect(entrega(r, "t-p1")?.due_date).toBe("2027-05-05"));
    r.unmount();
    vi.mocked(supabaseFalso.from).mockClear();
    await voltar();
    expect(supabaseFalso.from).not.toHaveBeenCalled();
  });

  it.each([
    ["com o semestre", semearSemestre],
    ["sem semestre nenhum", () => {}],
  ])("%s, a releitura que falha não troca a tela nem avisa", async (_nome, semear) => {
    semear();
    const r = await montar();
    const antes = r.result.current.semestres;
    cairALeitura();
    await voltar();
    await act(async () => {});
    expect(r.result.current).toMatchObject({ erro: false, carregando: false });
    expect(r.result.current.semestres).toEqual(antes);
    expect(toast.error).not.toHaveBeenCalled();
  });
});

describe("useSemestre: a gravação que acaba depois de ele trocar de tela", () => {
  it("a tela nova, que leu antes, mostra a nota quando ela chega", async () => {
    semearSemestre();
    const materia = await montar({ courseId: "cont" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_assessments.update" ? lenta.promessa : undefined);
    let gravando!: Promise<boolean>;
    act(() => void (gravando = materia.result.current.lancarNota("a-p1", 8.5)));
    materia.unmount();
    const semestre = await montar();
    expect(avaliacao(semestre)?.grade).toBeNull();
    lenta.soltar();
    await act(async () => void (await gravando));
    await waitFor(() => expect(avaliacao(semestre)?.grade).toBe(8.5));
  });

  it("a que falhou não faz a tela nova reler", async () => {
    semearSemestre();
    const materia = await montar({ courseId: "cont" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "college_assessments.update" ? lenta.promessa : undefined);
    let gravando!: Promise<boolean>;
    act(() => void (gravando = materia.result.current.lancarNota("a-p1", 11))); // o banco recusa
    materia.unmount();
    await montar();
    vi.mocked(supabaseFalso.from).mockClear();
    lenta.soltar();
    await act(async () => void expect(await gravando).toBe(false));
    expect(vi.mocked(supabaseFalso.from).mock.calls.map(([tabela]) => tabela)).not.toContain("college_terms");
  });
});

describe("useSemestre: a leitura velha logo depois de começar", () => {
  it("veio o semestre, mas não as matérias dele: é leitura velha, não um semestre vazio", async () => {
    const r = await montar();
    // Só as matérias vêm da cópia de antes: o resto é do banco.
    for (const chave of [...banco.copias.keys()]) if (!chave.startsWith('["college_courses"')) banco.copias.delete(chave);
    banco.redeLenta = true;
    await fazer(() => r.result.current.comecar(RASCUNHO));
    expect(r.result.current).toMatchObject({ erro: true, materias: [] });

    banco.redeLenta = false;
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current).toMatchObject({ erro: false });
    expect(r.result.current.materias).toHaveLength(1);
  });

  it("sem sessão e sem semestre lembrado, ler não estoura", async () => {
    auth.user = null;
    semearSemestre();
    const rastro = vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await montar();
    expect(r.result.current).toMatchObject({ erro: false, semestre: { id: "s1" } });
    expect(rastro).not.toHaveBeenCalled();
    rastro.mockRestore();
  });
});

describe("useSemestre: excluir sem certeza", () => {
  beforeEach(semearSemestre);

  it.each<[string, (h: Semestre_) => Promise<boolean>, string, (h: Semestre_) => Promise<boolean>, (h: Semestre_) => unknown[]]>([
    [
      "a entrega recém-criada",
      (h) => h.salvarEntrega(LEITURA, {}),
      "tasks.delete",
      (h) => h.excluirEntrega({ tarefaId: h.entregas.at(-1)!.id }, true),
      (h) => h.entregas.filter((t) => t.title === "Ler o capítulo 2"),
    ],
    [
      "a matéria recém-criada",
      (h) => h.criarMateria(NOVA),
      "college_courses.delete",
      (h) => h.excluirMateria(h.materias.at(-1)!.id),
      (h) => h.materias.filter((m) => m.name === "Jiu-jitsu"),
    ],
  ])("%s, sem o pedido chegar e com a leitura velha: não diz que excluiu", async (_nome, criar, alvo, excluir, achar) => {
    const r = await montar();
    banco.redeLenta = true;
    await fazer(() => criar(r.result.current));
    banco.naoChegar[alvo] = 9;
    expect(await fazer(() => excluir(r.result.current))).toBe(false);
    expect(achar(r.result.current)).toHaveLength(1);

    banco.naoChegar = {};
    expect(await fazer(() => excluir(r.result.current))).toBe(true);
    expect(achar(r.result.current)).toHaveLength(0);
    await fazer(() => r.result.current.recarregar());
    expect(achar(r.result.current), "a leitura seguinte não a traz de volta").toHaveLength(0);
  });

  it("trocou de semestre com a exclusão a caminho, sem ela chegar: não diz que excluiu", async () => {
    semearSegundo();
    const r = await montar({ termId: "s1" });
    const lenta = adiar();
    banco.naoChegar["tasks.delete"] = 9;
    banco.segurar = (alvo) => (alvo === "tasks.delete" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.excluirEntrega({ tarefaId: "t-lista" }, true);
    });
    r.rerender({ termId: "s2" });
    await waitFor(() => expect(r.result.current.semestre?.id).toBe("s2"));
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(false);
  });

  it("excluir o outro semestre com a exclusão do primeiro a caminho: exclui os dois", async () => {
    semearSegundo();
    const r = await montar({ termId: "s1" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "rpc.college_delete_term" ? lenta.promessa : undefined);
    let um!: Promise<boolean>;
    let dois!: Promise<boolean>;
    act(() => {
      um = r.result.current.excluirSemestre(false);
    });
    r.rerender({ termId: "s2" });
    act(() => {
      dois = r.result.current.excluirSemestre(false);
    });
    lenta.soltar();
    expect(await fazer(() => Promise.all([um, dois]))).toEqual([true, true]);
    expect(banco.linhas.college_terms).toEqual([]);
  });

  it("desfazer a falta que a releitura velha já tirou da tela apaga no banco", async () => {
    const r = await montar();
    banco.redeLenta = true;
    expect(await fazer(() => r.result.current.marcarFaltas(HOJE, [{ courseId: "cont", start: "19:30" }]))).toBe(true);
    expect(faltasDa(r)).toEqual([]);
    banco.redeLenta = false;
    expect(await fazer(() => r.result.current.desmarcarFaltas([`cont|${HOJE}|19:30`]))).toBe(true);
    expect(banco.linhas.college_absences).toEqual([]);
  });
});

describe("useSemestre: começar de novo depois de ficar sem resposta", () => {
  it("o semestre já tinha nascido e ele trocou uma turma: leva ao que existe, com um aviso", async () => {
    const r = await montar();
    banco.perder["rpc.college_start_term"] = 1;
    cairALeitura();
    expect(await fazer(() => r.result.current.comecar(RASCUNHO))).toBeNull();
    rede();

    const outro = { ...RASCUNHO, materias: [{ ...RASCUNHO.materias[0], class_code: "21" }] };
    const id = await fazer(() => r.result.current.comecar(outro));
    expect(id).toBe(banco.linhas.college_terms[0].id);
    expect(banco.linhas.college_terms).toHaveLength(1);
    expect(toast.info).toHaveBeenCalledWith("O semestre já tinha sido criado. Confira as turmas.");
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

// ---------- o que vale para toda gravação ----------

type Semestre_ = ReturnType<typeof useSemestre>;
/** [ação, tabela.operação que ela pede primeiro, a chamada, como o banco tem que estar antes] */
const ACOES: [string, string, (h: Semestre_) => Promise<unknown>, (() => void)?][] = [
  ["comecar", "rpc.college_start_term", (h) => h.comecar({ ...RASCUNHO, number: 2, name: "Outro" })],
  ["editarSemestre", "college_terms.update", (h) => h.editarSemestre({ name: "Outro" })],
  ["excluirSemestre", "rpc.college_delete_term", (h) => h.excluirSemestre(true)],
  ["criarMateria", "college_courses.insert", (h) => h.criarMateria(NOVA)],
  ["editarMateria", "college_courses.update", (h) => h.editarMateria("cont", { result: "trancada" })],
  ["excluirMateria", "college_courses.delete", (h) => h.excluirMateria("cont")],
  ["marcarFaltas", "college_absences.upsert", (h) => h.marcarFaltas(HOJE, NOITE)],
  ["desmarcarFaltas", "college_absences.delete", (h) => h.desmarcarFaltas(["f1"])],
  ["salvarEntrega nova", "tasks.insert", (h) => h.salvarEntrega(LEITURA, {})],
  ["salvarEntrega nova com nota", "rpc.college_save_assessment", (h) => h.salvarEntrega(PROVA, {})],
  ["salvarEntrega que muda a prova", "rpc.college_save_assessment", (h) => h.salvarEntrega(PROVA, { avaliacaoId: "a-p1" })],
  ["salvarEntrega que muda a tarefa", "tasks.update", (h) => h.salvarEntrega({ ...LEITURA, courseId: "comp" }, { tarefaId: "t-lista" })],
  ["salvarEntrega que tira a nota", "tasks.update", (h) => h.salvarEntrega(LEITURA, { avaliacaoId: "a-p1" })],
  ["excluirEntrega", "rpc.college_delete_assessment", (h) => h.excluirEntrega({ avaliacaoId: "a-p1" }, true)],
  ["excluirEntrega comum", "tasks.delete", (h) => h.excluirEntrega({ tarefaId: "t-lista" }, true)],
  ["lancarNota", "college_assessments.update", (h) => h.lancarNota("a-p1", 7)],
  ["concluirEntrega", "tasks.update", (h) => h.concluirEntrega("t-lista", true)],
  ["voltarAValer", "tasks.update", (h) => h.voltarAValer("t-lista"), () => banco.mudar("tasks", "t-lista", { status: "cancelado" })],
  ["ligarATarefas", "rpc.college_link_term", (h) => h.ligarATarefas(), () => banco.apagar("projects", "p1")],
  ["retomarProjeto", "projects.update", (h) => h.retomarProjeto(), () => banco.mudar("projects", "p1", { status: "pausado" })],
];
const oQueMostra = ({ semestres, semestre, materias, faltas, avaliacoes, entregas, projeto, erro, carregando }: Semestre_) => ({
  semestres, semestre, materias, faltas, avaliacoes, entregas, projeto, erro, carregando,
});

describe.each(ACOES)("%s", (_nome, alvo, chamar, antes) => {
  beforeEach(() => {
    semearSemestre();
    banco.semear("college_absences", { id: "f1", course_id: "cont", day: "2027-04-07", starts_at: "19:30:00" });
    antes?.();
  });

  // Na última a tela não tem como reler: quem devolve o que havia é o próprio desfazer.
  it.each([
    ["recusada", () => void (banco.falhar[alvo] = "XX000")],
    ["não chegou", () => void (banco.naoChegar[alvo] = 9)],
    ["sem internet nem para reler", () => (void (banco.naoChegar[alvo] = 9), cairALeitura())],
  ])(
    "%s: a tela volta ao que era, avisa uma vez, e nada muda no banco",
    async (_motivo, quebrar) => {
      const r = await montar();
      const tela = oQueMostra(r.result.current);
      const linhas = structuredClone(banco.linhas);
      quebrar();
      expect(await fazer(() => chamar(r.result.current))).toBeFalsy();
      expect(oQueMostra(r.result.current)).toEqual(tela);
      expect(banco.linhas).toEqual(linhas);
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledWith(ERRO);
    },
  );

  it("gravou, e só a resposta se perdeu: relê, vê que gravou e não avisa que falhou", async () => {
    const r = await montar();
    banco.perder[alvo] = 1;
    expect(await fazer(() => chamar(r.result.current))).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
    expect(oQueMostra(r.result.current)).toEqual(oQueMostra((await montar()).result.current));
  });

  it("gravou, a resposta se perdeu e ele já saiu da tela: também não avisa que falhou", async () => {
    const r = await montar();
    banco.perder[alvo] = 1;
    let fim!: Promise<unknown>;
    act(() => {
      fim = chamar(r.result.current);
    });
    r.unmount();
    expect(await fim).toBeTruthy();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("dois toques rápidos gravam uma vez", async () => {
    const r = await montar();
    let fins!: Promise<unknown[]>;
    act(() => {
      fins = Promise.all([chamar(r.result.current), chamar(r.result.current)]);
    });
    const [um, dois] = await fazer(() => fins);
    expect(um).toBeTruthy();
    expect(dois).toBe(um);
    expect(banco.enviadosPara(alvo)).toHaveLength(1);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("saiu da tela no meio: a gravação termina e a tela não é lida à toa", async () => {
    const r = await montar();
    const lenta = adiar();
    banco.segurar = (a) => (a === alvo ? lenta.promessa : undefined);
    let fim!: Promise<unknown>;
    act(() => {
      fim = chamar(r.result.current);
    });
    r.unmount();
    lenta.soltar();
    const lidas: string[] = [];
    banco.segurar = (a) => void (a === "college_terms.select" && lidas.push(a));
    expect(await fim).toBeTruthy();
    expect(lidas).toEqual([]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("sem sessão não grava", async () => {
    const r = await montar();
    auth.user = null;
    r.rerender();
    expect(await fazer(() => chamar(r.result.current))).toBeFalsy();
    expect(banco.enviados).toEqual([]);
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});

describe("useSemestre: a tela atrasada", () => {
  beforeEach(semearSemestre);

  it.each<[string, Tabela, string, (h: Semestre_) => Promise<boolean>]>([
    ["matéria", "college_courses", "cont", (h) => h.editarMateria("cont", { room: "Sala 3" })],
    ["avaliação", "college_assessments", "a-p1", (h) => h.lancarNota("a-p1", 7)],
    ["tarefa", "tasks", "t-lista", (h) => h.concluirEntrega("t-lista", true)],
    ["projeto", "projects", "p1", (h) => h.retomarProjeto()],
  ])("%s apagada em outra aba: não finge que gravou, e relê", async (_nome, tabela, id, chamar) => {
    const r = await montar();
    banco.apagar(tabela, id);
    expect(await fazer(() => chamar(r.result.current))).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    await waitFor(() => expect(JSON.stringify(oQueMostra(r.result.current))).not.toContain(`"id":"${id}"`));
    await waitFor(() => expect(r.result.current.projeto).toBe(tabela === "projects" ? "apagado" : "ok"));
  });

  it("apagada em outra aba, e a resposta se perdeu: não finge que gravou", async () => {
    const r = await montar();
    banco.apagar("college_assessments", "a-p1");
    banco.naoChegar["college_assessments.update"] = 1;
    expect(await fazer(() => r.result.current.lancarNota("a-p1", 7))).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(avaliacao(r)).toBeUndefined();
  });

  it("gravação que estoura: avisa, volta ao que era e deixa rastro", async () => {
    const r = await montar();
    const rastro = vi.spyOn(console, "error").mockImplementation(() => {});
    const estouro = new Error("defeito");
    vi.mocked(supabaseFalso.from).mockImplementationOnce(() => {
      throw estouro;
    });
    expect(await fazer(() => r.result.current.lancarNota("a-p1", 7))).toBe(false);
    expect(rastro).toHaveBeenCalledWith(estouro);
    rastro.mockRestore();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    expect(avaliacao(r)?.grade).toBeNull();
  });

  it("gravou, mas não deu para reler: fica na tela e diz que está desatualizada", async () => {
    const r = await montar();
    banco.falhar["tasks.select"] = "XX000";
    expect(await fazer(() => r.result.current.marcarFaltas(HOJE, NOITE))).toBe(true);
    expect(faltasDa(r)).toEqual(FALTAS_DA_NOITE);
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).not.toHaveBeenCalledWith(ERRO);
  });

  it("trocou de semestre com uma gravação a caminho: fica no novo", async () => {
    semearSegundo();
    const r = await montar({ termId: "s1" });
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "tasks.update" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.concluirEntrega("t-lista", true);
    });
    r.rerender({ termId: "s2" });
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    await waitFor(() => expect(r.result.current.carregando).toBe(false));
    expect(r.result.current).toMatchObject({ semestre: { id: "s2" }, erro: false });
    expect(r.result.current.entregas.map((t) => t.id)).toEqual(["t-custos"]);
  });
});

// ---------- anotações ----------

describe("useAnotacoes", () => {
  const CURTA = { id: "cont", short_name: "Contabilidade" };
  const abrirNotas = (m: typeof CURTA | null = CURTA) => renderHook((x: typeof CURTA | null) => useAnotacoes(x), { initialProps: m });
  const montarNotas = async (m: typeof CURTA | null = CURTA) => {
    const r = abrirNotas(m);
    await waitFor(() => expect(r.result.current.carregando).toBe(false));
    return r;
  };
  const criadas = () =>
    banco.enviadosPara("notes.insert").map(({ corpo }) => {
      const { id: _id, ...campos } = corpo as Linha;
      return campos;
    });

  beforeEach(() => {
    semearSemestre();
    banco.semear(
      "notes",
      { id: "n-velha", kind: "nota", title: "Balanço", college_course_id: "cont", class_day: "2027-03-10", created_at: "2027-04-13T15:00:00Z" },
      { id: "n-nova", kind: "conteudo", title: "Partidas dobradas", status: "quero", college_course_id: "cont", class_day: "2027-04-07", created_at: "2027-03-01T15:00:00Z" },
      { id: "n-sem-dia", kind: "nota", title: "Resumo", college_course_id: "cont", created_at: "2027-03-20T15:00:00Z" },
      { id: "n-outra", kind: "nota", title: "Laços", college_course_id: "comp", class_day: "2027-04-06" },
      { id: "n-solta", kind: "nota", title: "Lucro", created_at: "2027-01-01T15:00:00Z" },
      { id: "l-cont", kind: "livro", title: "Contabilidade Introdutória", author: "Autor Exemplo", status: "quero", college_course_id: "cont" },
      { id: "l-comp", kind: "livro", title: "Algoritmos", status: "quero", college_course_id: "comp" },
      { id: "l-livre", kind: "livro", title: "Zero a Um", status: "quero" },
      { id: "f1", kind: "frase", title: "Frase solta" },
    );
    banco.semear(
      "note_links",
      { from_note_id: "n-velha", to_title: "lucro" },
      { from_note_id: "n-velha", to_title: "contabilidade introdutória" },
      { from_note_id: "n-velha", to_title: "não existe" },
      { from_note_id: "n-outra", to_title: "balanço" },
    );
  });

  it("as anotações vêm da mais recente para trás, com as páginas que cada uma liga", async () => {
    const r = await montarNotas();
    expect(r.result.current.anotacoes).toEqual([
      { id: "n-nova", kind: "conteudo", title: "Partidas dobradas", dia: "2027-04-07", ligaPara: [] },
      { id: "n-sem-dia", kind: "nota", title: "Resumo", dia: "2027-03-20", ligaPara: [] },
      { id: "n-velha", kind: "nota", title: "Balanço", dia: "2027-03-10", ligaPara: ["Contabilidade Introdutória", "Lucro"] },
    ]);
  });

  it("no mesmo dia, a criada por último vem primeiro", async () => {
    banco.semear("notes", { id: "n-tarde", kind: "nota", title: "Mais", college_course_id: "cont", class_day: "2027-04-07", created_at: "2027-04-08T15:00:00Z" });
    const r = await montarNotas();
    expect(r.result.current.anotacoes.slice(0, 2).map((a) => a.id)).toEqual(["n-tarde", "n-nova"]);
  });

  it("os livros da matéria, e os outros para escolher, com a matéria em que estão", async () => {
    const r = await montarNotas();
    expect(r.result.current.livros).toEqual([{ id: "l-cont", title: "Contabilidade Introdutória", author: "Autor Exemplo" }]);
    expect(r.result.current.livrosParaEscolher).toEqual([
      { id: "l-comp", title: "Algoritmos", author: null, emOutra: "Computação" },
      { id: "l-livre", title: "Zero a Um", author: null, emOutra: null },
    ]);
  });

  it.each(["notes", "note_links", "college_courses"])("não leu %s: é erro, não uma lista vazia; tentar de novo limpa", async (tabela) => {
    banco.falhar[`${tabela}.select`] = "XX000";
    const r = await montarNotas();
    expect(r.result.current).toMatchObject({ erro: true, anotacoes: [], livros: [] });
    banco.falhar = {};
    await fazer(() => r.result.current.recarregar());
    expect(r.result.current).toMatchObject({ erro: false, carregando: false });
    expect(r.result.current.anotacoes).toHaveLength(3);
  });

  it("sem matéria ainda, nada para ler; quando ela chega, lê; ao trocar, some o que era da outra", async () => {
    const r = await montarNotas(null);
    expect(r.result.current).toMatchObject({ carregando: false, erro: false, anotacoes: [] });
    expect(await fazer(() => r.result.current.anotar(HOJE))).toBeNull();
    r.rerender(CURTA);
    expect(r.result.current.carregando).toBe(true);
    await waitFor(() => expect(r.result.current.anotacoes).toHaveLength(3));
    r.rerender({ id: "comp", short_name: "Computação" });
    expect(r.result.current).toMatchObject({ carregando: true, anotacoes: [] });
    await waitFor(() => expect(r.result.current.anotacoes.map((a) => a.id)).toEqual(["n-outra"]));
    expect(r.result.current.livros.map((l) => l.id)).toEqual(["l-comp"]);
  });

  it("anotar a aula de hoje cria a página já com a matéria e o dia", async () => {
    const r = await montarNotas();
    const nova = await fazer(() => r.result.current.anotar(HOJE));
    expect(criadas()).toEqual([{ kind: "nota", title: "Contabilidade 14/04/2027", college_course_id: "cont", class_day: HOJE }]);
    expect(nova).toEqual({ id: banco.linhas.notes.find((n) => n.title === "Contabilidade 14/04/2027")!.id, nova: true });
    expect(r.result.current.anotacoes[0]).toMatchObject({ id: nova!.id, dia: HOJE, ligaPara: [] });
  });

  it("de novo no mesmo dia abre a mesma página, mesmo com outro título ou outro tipo", async () => {
    const r = await montarNotas();
    const primeira = await fazer(() => r.result.current.anotar(HOJE));
    banco.mudar("notes", primeira!.id, { title: "Razonetes", kind: "conteudo" });
    expect(await fazer(() => r.result.current.anotar(HOJE))).toEqual({ id: primeira!.id, nova: false });
    expect(criadas()).toHaveLength(1);
    expect(await fazer(() => r.result.current.anotar("2027-04-28")), "outro dia, outra página").toMatchObject({ nova: true });
  });

  it("a página do dia criada em outro aparelho é achada; a de outra matéria ou um livro, não", async () => {
    const r = await montarNotas();
    banco.semear("notes", { id: "do-outro", kind: "nota", title: "Aula de hoje", college_course_id: "cont", class_day: HOJE });
    expect(await fazer(() => r.result.current.anotar(HOJE))).toEqual({ id: "do-outro", nova: false });
    expect(r.result.current.anotacoes[0].id).toBe("do-outro");
    expect(criadas()).toEqual([]);

    banco.semear("notes", { kind: "nota", title: "De Computação", college_course_id: "comp", class_day: "2027-04-28" });
    banco.semear("notes", { kind: "livro", title: "Um livro", status: "quero", college_course_id: "cont", class_day: "2027-04-28" });
    expect(await fazer(() => r.result.current.anotar("2027-04-28"))).toMatchObject({ nova: true });
  });

  it("não deu para procurar a página do dia: avisa, em vez de arriscar uma segunda", async () => {
    const r = await montarNotas();
    banco.falhar["notes.select"] = "XX000";
    expect(await fazer(() => r.result.current.anotar(HOJE))).toBeNull();
    expect(criadas()).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
  });

  it("dois toques juntos criam uma página, com dia e sem dia", async () => {
    const r = await montarNotas();
    for (const dia of [HOJE, null]) {
      let fins!: Promise<unknown[]>;
      act(() => {
        fins = Promise.all([r.result.current.anotar(dia), r.result.current.anotar(dia)]);
      });
      const [um, dois] = await fazer(() => fins);
      expect(dois).toEqual(um);
    }
    expect(criadas()).toHaveLength(3); // o título da segunda já era da primeira: "(2)"
    expect(banco.linhas.notes.filter((n) => String(n.title).startsWith("Contabilidade 14/04"))).toHaveLength(2);
  });

  it("título já usado, sem diferença de maiúscula, ganha (2), e depois (3)", async () => {
    banco.semear("notes", { kind: "frase", title: "contabilidade 14/04/2027" });
    const r = await montarNotas();
    await fazer(() => r.result.current.anotar(HOJE));
    await fazer(() => r.result.current.anotar(null));
    expect(banco.linhas.notes.slice(-2).map((n) => n.title)).toEqual(["Contabilidade 14/04/2027 (2)", "Contabilidade 14/04/2027 (3)"]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["C#", "C 14/04/2027"],
    ["Direito | Trabalho", "Direito Trabalho 14/04/2027"],
    ["#", "14/04/2027"],
  ])("nome curto %s: o título sai %s", async (short_name, title) => {
    const r = await montarNotas({ id: "cont", short_name });
    expect(await fazer(() => r.result.current.anotar(HOJE))).toMatchObject({ nova: true });
    expect(criadas()[0].title).toBe(title);
  });

  it("fora do dia de aula: a data de hoje no título, sem dia da aula, e uma nova a cada vez", async () => {
    agora("2027-04-16", 23);
    const r = await montarNotas();
    const uma = await fazer(() => r.result.current.anotar(null));
    expect(criadas()).toEqual([{ kind: "nota", title: "Contabilidade 16/04/2027", college_course_id: "cont", class_day: null }]);
    const outra = await fazer(() => r.result.current.anotar(null));
    expect(outra!.id).not.toBe(uma!.id);
  });

  it.each([["com o dia", HOJE], ["fora do dia de aula", null]])("%s, a página nasceu e a resposta se perdeu: abre ela, sem criar outra", async (_caso, dia) => {
    const r = await montarNotas();
    banco.perder["notes.insert"] = 1;
    const uma = await fazer(() => r.result.current.anotar(dia));
    expect(uma).toEqual({ id: banco.linhas.notes.at(-1)!.id, nova: true });
    expect(toast.error).not.toHaveBeenCalled();
    expect(r.result.current.anotacoes.map((a) => a.id)).toContain(uma!.id);

    // Nem a procura respondeu: tentar de novo acha a mesma.
    agora("2027-04-28");
    act(() => void window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(r.result.current.carregando).toBe(false));
    const outroDia = dia && "2027-04-28";
    banco.perder["notes.insert"] = 1;
    banco.segurar = (alvo) => void (alvo === "notes.insert" && cairALeitura());
    expect(await fazer(() => r.result.current.anotar(outroDia))).toBeNull();
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    const total = banco.linhas.notes.length;
    banco.segurar = null;
    rede();
    expect(await fazer(() => r.result.current.anotar(outroDia))).toMatchObject({ id: banco.linhas.notes.at(-1)!.id });
    expect(banco.linhas.notes).toHaveLength(total);
  });

  it("a página do dia é procurada no banco mesmo com a rede lenta", async () => {
    const r = await montarNotas();
    const primeira = await fazer(() => r.result.current.anotar(HOJE));
    banco.apagar("notes", primeira!.id);
    banco.semear("notes", { id: "do-outro", kind: "nota", title: "Aula de hoje", college_course_id: "cont", class_day: HOJE });
    banco.redeLenta = true;
    expect(await fazer(() => r.result.current.anotar(HOJE))).toEqual({ id: "do-outro", nova: false });
  });

  it("uma leitura que saiu antes de a página nascer não a tira da lista", async () => {
    const r = await montarNotas();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "notes.select" ? lenta.promessa : undefined);
    let releu!: Promise<void>;
    await act(async () => {
      releu = r.result.current.recarregar();
    });
    banco.segurar = null;
    const nova = await fazer(() => r.result.current.anotar(HOJE));
    lenta.soltar();
    await fazer(() => releu);
    expect(r.result.current.anotacoes[0].id).toBe(nova!.id);
  });

  it("não criou: nulo e o aviso, sem tentar outros títulos", async () => {
    const r = await montarNotas();
    banco.falhar["notes.insert"] = "23514";
    expect(await fazer(() => r.result.current.anotar(HOJE))).toBeNull();
    expect(criadas()).toHaveLength(1);
    expect(toast.error).toHaveBeenCalledWith(ERRO);
    expect(r.result.current.anotacoes).toHaveLength(3);
  });

  it("escolher um livro marca a matéria só nele, na hora; tirar desmarca", async () => {
    const r = await montarNotas();
    const lenta = adiar();
    banco.segurar = (alvo) => (alvo === "notes.update" ? lenta.promessa : undefined);
    let fim!: Promise<boolean>;
    act(() => {
      fim = r.result.current.escolherLivro("l-comp");
    });
    expect(r.result.current.livros.map((l) => l.id)).toEqual(["l-comp", "l-cont"]);
    lenta.soltar();
    expect(await fazer(() => fim)).toBe(true);
    expect(banco.enviados).toMatchObject([{ alvo: "notes.update", corpo: { college_course_id: "cont" }, filtros: { id: "l-comp" } }]);
    expect(banco.linhas.notes.filter((n) => n.kind === "livro").map((n) => n.college_course_id)).toEqual(["cont", "cont", null]);

    expect(await fazer(() => r.result.current.tirarLivro("l-comp"))).toBe(true);
    expect(banco.achar("notes", "l-comp")?.college_course_id).toBeNull();
    expect(r.result.current.livrosParaEscolher.map((l) => [l.id, l.emOutra])).toEqual([["l-comp", null], ["l-livre", null]]);
  });

  it("livro que não gravou, ou que foi apagado em outra aba, volta e avisa", async () => {
    const r = await montarNotas();
    banco.naoChegar["notes.update"] = 1;
    expect(await fazer(() => r.result.current.escolherLivro("l-livre"))).toBe(false);
    expect(r.result.current.livros.map((l) => l.id)).toEqual(["l-cont"]);
    banco.apagar("notes", "l-livre");
    expect(await fazer(() => r.result.current.escolherLivro("l-livre"))).toBe(false);
    expect(toast.error).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(r.result.current.livrosParaEscolher.map((l) => l.id)).toEqual(["l-comp"]));
  });

  it("dois toques no mesmo livro gravam uma vez, e sem sessão nada grava", async () => {
    const r = await montarNotas();
    let fins!: Promise<unknown[]>;
    act(() => {
      fins = Promise.all([r.result.current.escolherLivro("l-livre"), r.result.current.escolherLivro("l-livre")]);
    });
    expect(await fazer(() => fins)).toEqual([true, true]);
    expect(banco.enviados).toHaveLength(1);
    auth.user = null;
    r.rerender(CURTA);
    expect(await fazer(() => r.result.current.tirarLivro("l-livre"))).toBe(false);
    expect(await fazer(() => r.result.current.anotar(HOJE))).toBeNull();
    expect(banco.enviados).toHaveLength(1);
  });

  it("nada nos dois hooks apaga uma página", async () => {
    const r = await montarNotas();
    await fazer(() => r.result.current.tirarLivro("l-cont"));
    expect(alvos().filter((a) => a === "notes.delete")).toEqual([]);
    expect(banco.linhas.notes).toHaveLength(9);
  });
});
