import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { AvisoDeTarefas } from "@/modules/faculdade/components/AvisoDeTarefas";
import { BarraDeFaltas } from "@/modules/faculdade/components/BarraDeFaltas";
import { JanelaDaEntrega } from "@/modules/faculdade/components/JanelaDaEntrega";
import { resumoDasFaltas } from "@/modules/faculdade/lib/faltas";
import { enderecoDaTarefa } from "@/modules/faculdade/lib/tela";
import type { Avaliacao, Bloco, DiaDaSemana, Entrega, Materia } from "@/modules/faculdade/lib/tipos";
import SemestrePage from "@/modules/faculdade/pages/Semestre";
import { banco } from "./faculdadeBancoFalso";

// A tela Semestre, com o banco em memória. Hoje é quarta, 14/04/2027. Dados inventados.
// Com a suíte inteira rodando, a primeira tela demora a montar.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./faculdadeBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));
// O Switch do Radix mede o próprio tamanho, e o jsdom não tem ResizeObserver.
vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });

const agora = (dia: string) => {
  const [ano, mes, numero] = dia.split("-").map(Number);
  vi.setSystemTime(new Date(ano, mes - 1, numero, 12));
};

const noite = (weekday: DiaDaSemana): Bloco[] => [
  { weekday, start: "19:30", end: "21:10" },
  { weekday, start: "21:20", end: "23:00" },
];

const materia = (id: string, curto: string, slots: Bloco[], extra: object = {}) => ({
  id,
  term_id: "s1",
  name: `${curto} de Exemplo`,
  short_name: curto,
  kind: "obrigatoria",
  class_credits: 4,
  slots,
  deliverable_id: `d-${id}`,
  ...extra,
});

function semear() {
  banco.semear("projects", { id: "p1", name: "FEA · 1º semestre de 2027", due_date: "2027-07-07" });
  banco.semear("college_terms", {
    id: "s1", number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07",
    days_off: [{ from: "2027-03-22", to: "2027-03-27", reason: "Semana Santa" }], project_id: "p1",
  });
  const cursos = [
    materia("micro", "Microeconomia", noite(1), { position: 0 }),
    materia("comp", "Computação", [{ weekday: 2, start: "19:30", end: "21:10" }, { weekday: 4, start: "21:20", end: "23:00" }], { position: 1 }),
    materia("mat", "Matemática", [{ weekday: 2, start: "21:20", end: "23:00" }, { weekday: 4, start: "19:30", end: "21:10" }], { position: 2 }),
    materia("direito", "Direito", noite(5), { position: 3, result: "trancada" }),
    materia("contab", "Contabilidade", noite(3), { position: 4, class_code: "29", code: "EAC0111" }),
  ];
  banco.semear("deliverables", ...cursos.map((c) => ({ id: c.deliverable_id, project_id: "p1", name: c.short_name })));
  banco.semear("college_courses", ...cursos);
}

const tarefa = (id: string, title: string, due_date: string | null, curso: string, extra: object = {}) =>
  banco.semear("tasks", { id, title, due_date, project_id: "p1", deliverable_id: `d-${curso}`, ...extra });

const avaliacao = (id: string, course_id: string, extra: object = {}) =>
  banco.semear("college_assessments", { id, course_id, name: id, kind: "prova", weight: 40, ...extra });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  agora("2027-04-14");
  banco.zerar();
  vi.clearAllMocks();
  semear();
});
afterEach(() => {
  vi.useRealTimers();
});

const rotas = { v7_startTransition: true, v7_relativeSplatPath: true };
const abrir = async () => {
  const tela = render(
    <MemoryRouter initialEntries={["/fea"]} future={rotas}>
      <SemestrePage />
    </MemoryRouter>,
  );
  await screen.findByRole("region", { name: "Aula de hoje" });
  return tela;
};
const regiao = (nome: string) => within(screen.getByRole("region", { name: nome }));
const hojeR = () => regiao("Aula de hoje");
const proximas = () => regiao("Próximas provas e entregas");
const materiasR = () => regiao("Matérias");
const semana = () => regiao("Semana");
const clicar = (nome: string | RegExp, onde: Pick<typeof screen, "getByRole"> = screen) =>
  fireEvent.click(onde.getByRole("button", { name: nome }));
const faltas = () => banco.linhas.college_absences.map((f) => `${f.course_id} ${f.day} ${f.starts_at}`).sort();
const janela = () => within(screen.getByRole("dialog"));
const digitar = (rotulo: string | RegExp, valor: string) =>
  fireEvent.change(janela().getByLabelText(rotulo), { target: { value: valor } });
const abrirMenu = async (item: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: "Opções do semestre" }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};

describe("faltas de hoje", () => {
  it("'a noite toda' grava as duas aulas, vira uma linha com Desfazer e continua assim ao voltar", async () => {
    const tela = await abrir();
    expect(hojeR().getByText("Você conta como presente. Só toque se faltar:")).toBeInTheDocument();
    clicar("Faltei a noite toda", hojeR());
    expect(await hojeR().findByText("Falta registrada: 2 aulas de hoje.")).toBeInTheDocument();
    for (const nome of ["Faltei a noite toda", "Só a primeira", "Só a segunda"]) {
      expect(hojeR().queryByRole("button", { name: nome })).toBeNull();
    }
    await waitFor(() => expect(faltas()).toEqual(["contab 2027-04-14 19:30:00", "contab 2027-04-14 21:20:00"]));
    expect(banco.enviadosPara("college_absences.upsert")).toHaveLength(1);

    tela.unmount();
    await abrir();
    expect(hojeR().getByText("Falta registrada: 2 aulas de hoje.")).toBeInTheDocument();
    clicar("Desfazer", hojeR());
    expect(await hojeR().findByRole("button", { name: "Faltei a noite toda" })).toBeInTheDocument();
    await waitFor(() => expect(faltas()).toEqual([]));
  });

  it("o segundo toque cai no Desfazer, que ainda não responde", async () => {
    await abrir();
    clicar("Faltei a noite toda", hojeR());
    clicar("Desfazer", hojeR());
    expect(hojeR().getByText("Falta registrada: 2 aulas de hoje.")).toBeInTheDocument();
    await waitFor(() => expect(faltas()).toHaveLength(2));
    expect(banco.enviadosPara("college_absences.delete")).toHaveLength(0);

    await waitFor(() => expect(hojeR().getByRole("button", { name: "Desfazer" })).toBeEnabled());
    clicar("Desfazer", hojeR());
    await waitFor(() => expect(faltas()).toEqual([]));
  });

  it("toque duplo em Desfazer não marca a falta de novo", async () => {
    banco.semear("college_absences", { id: "f1", course_id: "contab", day: "2027-04-14", starts_at: "19:30" });
    await abrir();
    clicar("Desfazer", hojeR());
    clicar("Faltei a noite toda", hojeR());
    await waitFor(() => expect(hojeR().getByRole("button", { name: "Faltei a noite toda" })).toBeEnabled());
    expect(faltas()).toEqual([]);
    expect(banco.enviadosPara("college_absences.upsert")).toHaveLength(0);
  });

  it("'Só a segunda' grava só a das 21:20", async () => {
    await abrir();
    clicar("Só a segunda", hojeR());
    expect(await hojeR().findByText("Falta registrada: 1 aula de hoje.")).toBeInTheDocument();
    await waitFor(() => expect(faltas()).toEqual(["contab 2027-04-14 21:20:00"]));
  });

  it("falta que não gravou volta atrás", async () => {
    banco.falhar["college_absences.upsert"] = "XX000";
    await abrir();
    clicar("Faltei a noite toda", hojeR());
    expect(await hojeR().findByRole("button", { name: "Faltei a noite toda" })).toBeInTheDocument();
    expect(hojeR().queryByText(/Falta registrada/)).toBeNull();
  });

  it("noite com duas matérias: uma falta para cada", async () => {
    agora("2027-04-13");
    await abrir();
    expect(hojeR().getByRole("link", { name: "Computação de Exemplo" })).toHaveAttribute("href", "/fea/materias/comp");
    expect(hojeR().getByRole("link", { name: "Matemática de Exemplo" })).toBeInTheDocument();
    clicar("Faltei a noite toda", hojeR());
    await waitFor(() => expect(faltas()).toEqual(["comp 2027-04-13 19:30:00", "mat 2027-04-13 21:20:00"]));
  });

  it("noite com duas matérias: a linha diz de qual foi a falta", async () => {
    agora("2027-04-13");
    await abrir();
    clicar("Só a primeira", hojeR());
    expect(await hojeR().findByText("Falta registrada: 1 aula de hoje (Computação).")).toBeInTheDocument();
  });

  it("dia com três aulas: marcar uma deixa os botões das outras", async () => {
    banco.mudar("college_courses", "comp", { slots: [{ weekday: 3, start: "10:00", end: "11:40" }] });
    await abrir();
    clicar("10:00 Computação", hojeR());
    expect(await hojeR().findByText("Falta registrada: 1 aula de hoje (Computação).")).toBeInTheDocument();
    expect(hojeR().queryByRole("button", { name: "10:00 Computação" })).toBeNull();
    for (const nome of ["Faltei a tudo", "19:30 Contabilidade", "21:20 Contabilidade", "Desfazer"]) {
      expect(hojeR().getByRole("button", { name: nome })).toBeInTheDocument();
    }
    await waitFor(() => expect(hojeR().getByRole("button", { name: "19:30 Contabilidade" })).toBeEnabled());
    clicar("19:30 Contabilidade", hojeR());
    expect(await hojeR().findByText("Falta registrada: 2 aulas de hoje (Computação e Contabilidade).")).toBeInTheDocument();
    expect(hojeR().queryByRole("button", { name: "Faltei a tudo" })).toBeNull();
    await waitFor(() => expect(hojeR().getByRole("button", { name: "21:20 Contabilidade" })).toBeEnabled());
    clicar("21:20 Contabilidade", hojeR());
    expect(await hojeR().findByText("Falta registrada: 3 aulas de hoje.")).toBeInTheDocument();
    expect(hojeR().queryByText("Você conta como presente. Só toque se faltar:")).toBeNull();
  });

  it("dia com três aulas: 'a tudo' e um botão por aula", async () => {
    banco.mudar("college_courses", "comp", { slots: [{ weekday: 3, start: "10:00", end: "11:40" }] });
    await abrir();
    expect(hojeR().queryByRole("button", { name: "Faltei a noite toda" })).toBeNull();
    for (const nome of ["Faltei a tudo", "10:00 Computação", "19:30 Contabilidade", "21:20 Contabilidade"]) {
      expect(hojeR().getByRole("button", { name: nome })).toBeInTheDocument();
    }
    clicar("10:00 Computação", hojeR());
    await waitFor(() => expect(faltas()).toEqual(["comp 2027-04-14 10:00:00"]));
  });

  it("mostra a turma, o horário e as faltas da matéria de hoje", async () => {
    await abrir();
    expect(hojeR().getByText("Hoje · quarta, 14/04")).toBeInTheDocument();
    expect(hojeR().getByText("19:30 às 23:00")).toBeInTheDocument();
    expect(hojeR().getByText("Turma 29 · 2 aulas na mesma noite")).toBeInTheDocument();
    expect(hojeR().getByText("0 de 9 faltas")).toBeInTheDocument();
  });
});

describe("hoje sem aula", () => {
  it("diz o motivo e a próxima aula", async () => {
    agora("2027-03-24");
    await abrir();
    expect(hojeR().getByText("Hoje não tem aula: Semana Santa")).toBeInTheDocument();
    expect(hojeR().getByText("Próxima aula: segunda, 29/03 · Microeconomia")).toBeInTheDocument();
    expect(hojeR().queryByRole("button")).toBeNull();
  });

  it("antes do começo", async () => {
    agora("2027-02-17");
    await abrir();
    expect(hojeR().getByText("As aulas começam em 1º de março, faltam 12 dias")).toBeInTheDocument();
  });

  it("depois do fim", async () => {
    agora("2027-07-08");
    await abrir();
    expect(hojeR().getByText("As aulas terminaram em 7 de julho")).toBeInTheDocument();
  });

  it("vira o dia com a tela aberta", async () => {
    await abrir();
    agora("2027-04-15");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(await hojeR().findByText("Hoje · quinta, 15/04")).toBeInTheDocument();
  });
});

describe("próximas provas e entregas", () => {
  it("a de hoje aparece em Hoje e continua em Próximas", async () => {
    tarefa("t1", "Lista 4", "2027-04-14", "contab");
    await abrir();
    expect(hojeR().getByRole("link", { name: "Entregar hoje: Lista 4" })).toHaveAttribute("href", "/tarefas/projetos/p1?tarefa=t1");
    expect(proximas().getByRole("link", { name: "Lista 4" })).toHaveAttribute("href", "/tarefas/projetos/p1?tarefa=t1");
    expect(proximas().getByText("hoje")).toBeInTheDocument();
  });

  it("só abertas e com prazo, por data, atrasada em vermelho, no máximo 6, sem trancada", async () => {
    tarefa("t1", "Sem prazo", null, "contab");
    tarefa("t2", "Já feita", "2027-04-20", "contab", { status: "feito" });
    tarefa("t3", "Cancelada", "2027-04-20", "contab", { status: "cancelado" });
    tarefa("t4", "Da trancada", "2027-04-20", "direito");
    tarefa("t5", "Atrasada", "2027-04-01", "micro", { status: "fazendo" });
    for (const n of [6, 5, 4, 3, 2, 1]) tarefa(`n${n}`, `Entrega ${n}`, `2027-05-0${n}`, "comp");
    await abrir();
    const nomes = proximas().getAllByRole("listitem").map((li) => within(li).getAllByRole("link")[0].textContent);
    expect(nomes).toEqual(["Atrasada", "Entrega 1", "Entrega 2", "Entrega 3", "Entrega 4", "Entrega 5"]);
    expect(proximas().getByText("qui 01/04")).toHaveClass("text-destructive");
    expect(proximas().getByText("sáb 01/05")).not.toHaveClass("text-destructive");
    expect(proximas().getByRole("link", { name: "Ver em Tarefas" })).toHaveAttribute("href", "/tarefas/projetos/p1");
  });

  it("selo Prova só para a avaliação do tipo prova", async () => {
    tarefa("t1", "P1", "2027-04-19", "micro");
    tarefa("t2", "Seminário", "2027-04-20", "micro");
    tarefa("t3", "Lista", "2027-04-21", "micro");
    avaliacao("a1", "micro", { task_id: "t1" });
    avaliacao("a2", "micro", { task_id: "t2", kind: "trabalho", weight: 20 });
    await abrir();
    const [p1, seminario, lista] = proximas().getAllByRole("listitem").map((li) => within(li));
    expect(p1.getByText("Prova")).toBeInTheDocument();
    expect(p1.getByText("Microeconomia · vale 40%")).toBeInTheDocument();
    expect(seminario.getByText("Entrega")).toBeInTheDocument();
    expect(lista.getByText("Entrega")).toBeInTheDocument();
  });

  it("marcar conclui a tarefa", async () => {
    tarefa("t1", "Lista 4", "2027-04-20", "contab");
    await abrir();
    fireEvent.click(proximas().getByRole("checkbox", { name: 'Marcar "Lista 4" como feita' }));
    await waitFor(() => expect(banco.achar("tasks", "t1")!.status).toBe("feito"));
    expect(proximas().queryByRole("link", { name: "Lista 4" })).toBeNull();
    expect(proximas().getByText("Nada com prazo por enquanto.")).toBeInTheDocument();
  });

  it("o segundo toque, já na que subiu para o lugar, não conclui outra", async () => {
    tarefa("t1", "Lista 1", "2027-04-19", "micro");
    tarefa("t2", "Lista 2", "2027-04-20", "comp");
    await abrir();
    let soltar = () => {};
    const lenta = new Promise<void>((ok) => (soltar = ok));
    banco.segurar = (alvo) => (alvo === "tasks.update" ? lenta : undefined);
    fireEvent.click(proximas().getAllByRole("checkbox")[0]);
    // A marcada já saiu da lista: a primeira caixa agora é a da Lista 2.
    const outra = proximas().getByRole("checkbox", { name: 'Marcar "Lista 2" como feita' });
    expect(outra).toBeDisabled();
    fireEvent.click(outra);
    await act(async () => soltar());
    await waitFor(() => expect(outra).toBeEnabled());
    expect(banco.enviadosPara("tasks.update")).toHaveLength(1);
    expect(banco.achar("tasks", "t2")?.status).toBe("a_fazer");
  });

  it("com o banco rápido, o segundo toque logo depois ainda não conclui outra; passado o tempo, a caixa volta", async () => {
    tarefa("t1", "Lista 1", "2027-04-19", "micro");
    tarefa("t2", "Lista 2", "2027-04-20", "comp");
    await abrir();
    fireEvent.click(proximas().getAllByRole("checkbox")[0]);
    // Gravou e releu: o aviso já saiu, sem esperar a trava.
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    await act(() => new Promise<void>((ok) => setTimeout(ok, 90)));
    const outra = proximas().getByRole("checkbox", { name: 'Marcar "Lista 2" como feita' });
    fireEvent.click(outra);
    expect(outra).toBeDisabled();
    expect(banco.enviadosPara("tasks.update")).toHaveLength(1);
    await waitFor(() => expect(outra).toBeEnabled());
    fireEvent.click(outra);
    await waitFor(() => expect(banco.achar("tasks", "t2")?.status).toBe("feito"));
  });

  it("avisa que concluiu, e 'Desfazer' reabre a certa", async () => {
    tarefa("t1", "Lista 1", "2027-04-19", "micro");
    tarefa("t2", "Lista 2", "2027-04-20", "comp");
    await abrir();
    fireEvent.click(proximas().getByRole("checkbox", { name: 'Marcar "Lista 2" como feita' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledTimes(1));
    const [mensagem, opcoes] = vi.mocked(toast.success).mock.calls[0];
    expect(mensagem).toBe('"Lista 2" concluída.');
    const { label, onClick } = opcoes!.action as { label: string; onClick(): void };
    expect(label).toBe("Desfazer");
    await act(async () => onClick());
    await waitFor(() => expect(banco.achar("tasks", "t2")?.status).toBe("a_fazer"));
    expect(await proximas().findByRole("link", { name: "Lista 2" })).toBeInTheDocument();
    expect(banco.achar("tasks", "t1")?.status).toBe("a_fazer");
  });

  it("não gravou: não diz que concluiu", async () => {
    tarefa("t1", "Lista 1", "2027-04-19", "micro");
    banco.falhar["tasks.update"] = "XX000";
    await abrir();
    fireEvent.click(proximas().getByRole("checkbox"));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("a prova movida continua; a entrega sem nota movida sai", async () => {
    banco.semear("projects", { id: "p2", name: "Outro" });
    tarefa("t1", "P1", "2027-04-14", "micro", { project_id: null, deliverable_id: null });
    tarefa("t2", "P2", "2027-04-20", "micro", { project_id: "p2", deliverable_id: null });
    tarefa("t3", "Lista movida", "2027-04-20", "micro", { project_id: "p2", deliverable_id: null });
    avaliacao("a1", "micro", { task_id: "t1" });
    avaliacao("a2", "micro", { task_id: "t2" });
    await abrir();
    expect(proximas().getByRole("link", { name: "P1" })).toHaveAttribute("href", "/tarefas?tarefa=t1");
    expect(proximas().getByRole("link", { name: "P2" })).toHaveAttribute("href", "/tarefas/projetos/p2?tarefa=t2");
    expect(proximas().queryByRole("link", { name: "Lista movida" })).toBeNull();
    expect(hojeR().getByRole("link", { name: "Prova hoje: P1" })).toBeInTheDocument();
    clicar("Próxima semana", semana());
    expect(semana().getByText("Prova: P2 · Microeconomia")).toBeInTheDocument();
    expect(within(materiasR().getAllByRole("row")[1]).getByText("14/04")).toBeInTheDocument();
  });

  it("sem projeto, a tarefa abre em Tarefas", () => {
    expect(enderecoDaTarefa({ id: "t9", project_id: null })).toBe("/tarefas?tarefa=t9");
    expect(enderecoDaTarefa({ id: "t9", project_id: "p2" })).toBe("/tarefas/projetos/p2?tarefa=t9");
  });
});

describe("matérias", () => {
  it("faltas em amarelo, notas, próxima data e a trancada no fim", async () => {
    banco.semear(
      "college_absences",
      ...["2027-03-03", "2027-03-10", "2027-03-17"].flatMap((day, i) => [
        { id: `f${i}a`, course_id: "contab", day, starts_at: "19:30" },
        { id: `f${i}b`, course_id: "contab", day, starts_at: "21:20" },
      ]),
    );
    avaliacao("a1", "contab", { grade: 6.5 });
    tarefa("t1", "Lista 4", "2027-04-20", "contab");
    await abrir();
    const linhas = materiasR().getAllByRole("row").slice(1);
    expect(linhas.map((l) => within(l).getByRole("link").textContent)).toEqual([
      "Microeconomia de Exemplo", "Computação de Exemplo", "Matemática de Exemplo", "Contabilidade de Exemplo", "Direito de Exemplo",
    ]);
    const contab = within(linhas[3]);
    expect(contab.getByRole("link")).toHaveAttribute("href", "/fea/materias/contab");
    expect(contab.getByText("EAC0111 · quarta · 4 créditos")).toBeInTheDocument();
    expect(contab.getByText("6 aulas · dá para faltar 1 noite")).toHaveClass("text-warning");
    expect(contab.getByRole("img", { name: "Dá para faltar só mais 1 noite" })).toBeInTheDocument();
    expect(contab.getByText("6,5")).toBeInTheDocument();
    expect(contab.getByText("4,0")).toBeInTheDocument();
    expect(contab.getByText("20/04")).toBeInTheDocument();
    expect(within(linhas[0]).getByText("5,0")).toBeInTheDocument();
    expect(linhas[4]).toHaveTextContent("Trancada");
    expect(linhas[4]).toHaveClass("opacity-60");
  });

  it("no celular vira cartões, e o cartão inteiro abre a matéria", async () => {
    const largura = window.innerWidth;
    window.innerWidth = 390;
    try {
      await abrir();
      expect(materiasR().queryByRole("table")).toBeNull();
      expect(materiasR().getByRole("link", { name: /Contabilidade de Exemplo/ })).toHaveTextContent("Precisa tirar");
    } finally {
      window.innerWidth = largura;
    }
  });

  it.each([[900, false], [1024, true]])("a %i px, tabela: %s", async (px, tabela) => {
    const largura = window.innerWidth;
    window.innerWidth = px;
    try {
      await abrir();
      expect(materiasR().queryByRole("table") !== null).toBe(tabela);
    } finally {
      window.innerWidth = largura;
    }
  });

  it("a barra tem segmentos até 12, contínua acima disso e nada sem limite", () => {
    const resumo = (class_credits: number, n: number) => resumoDasFaltas({ class_credits, absence_limit: null, slots: [] }, n);
    const { container, rerender } = render(<BarraDeFaltas resumo={resumo(4, 2)} />);
    expect(container.querySelectorAll("i")).toHaveLength(9);
    expect(container.querySelectorAll("i.bg-data")).toHaveLength(2);
    rerender(<BarraDeFaltas resumo={resumo(8, 2)} />);
    expect(container.querySelectorAll("i")).toHaveLength(1);
    rerender(<BarraDeFaltas resumo={resumo(0, 2)} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Nova prova ou entrega", () => {
  const abrirJanela = async () => {
    await abrir();
    clicar("Nova prova ou entrega");
  };
  const escolher = (id: string) => digitar("Matéria", id);
  const salvar = () => janela().getByRole("button", { name: "Salvar" });
  const valeNota = () => janela().getByRole("switch", { name: "Vale nota?" });

  it("sem nota, pede matéria, nome e data", async () => {
    await abrirJanela();
    expect(salvar()).toBeDisabled();
    escolher("contab");
    expect(salvar()).toBeDisabled();
    digitar("Nome", "  Lista 5  ");
    expect(salvar()).toBeDisabled();
    digitar("Data", "2027-04-28");
    fireEvent.click(salvar());
    fireEvent.click(screen.queryByRole("button", { name: "Salvar" })!);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.linhas.tasks).toMatchObject([{ title: "Lista 5", due_date: "2027-04-28", deliverable_id: "d-contab" }]);
    expect(banco.linhas.tasks).toHaveLength(1);
    expect(await proximas().findByRole("link", { name: "Lista 5" })).toBeInTheDocument();
  });

  it("com nota, aceita peso com vírgula e sem data", async () => {
    await abrirJanela();
    escolher("contab");
    digitar("Nome", "P3");
    fireEvent.click(valeNota());
    expect(salvar()).toBeDisabled();
    digitar("Peso (%)", "33,33");
    expect(janela().getByLabelText("Nome")).toHaveAttribute("maxLength", "120");
    fireEvent.click(salvar());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.linhas.college_assessments).toMatchObject([{ name: "P3", kind: "prova", weight: 33.33, course_id: "contab" }]);
  });

  it.each([["0"], ["101"], ["10,555"], ["abc"]])("peso %s é barrado", async (peso) => {
    await abrirJanela();
    escolher("contab");
    digitar("Nome", "P3");
    fireEvent.click(valeNota());
    digitar("Peso (%)", peso);
    expect(janela().getByRole("status")).toHaveTextContent("O peso vai de mais que 0 até 100, com até duas casas.");
    expect(salvar()).toBeDisabled();
  });

  it("ano pela metade não passa", async () => {
    await abrirJanela();
    escolher("contab");
    digitar("Nome", "Lista 5");
    digitar("Data", "0027-04-28");
    expect(janela().getByRole("status")).toHaveTextContent("Confira a data.");
    expect(salvar()).toBeDisabled();
  });

  it("soma acima de 100 diz quanto sobra", async () => {
    avaliacao("a1", "contab", { weight: 80 });
    await abrirJanela();
    escolher("contab");
    digitar("Nome", "P2");
    fireEvent.click(valeNota());
    digitar("Peso (%)", "20,5");
    expect(janela().getByRole("status")).toHaveTextContent("Os pesos passam de 100%: sobram 20%.");
    expect(salvar()).toBeDisabled();
    digitar("Peso (%)", "20");
    expect(salvar()).toBeEnabled();
  });

  it("não gravou: a janela continua com o digitado", async () => {
    banco.falhar["tasks.insert"] = "XX000";
    await abrirJanela();
    escolher("contab");
    digitar("Nome", "Lista 5");
    digitar("Data", "2027-04-28");
    fireEvent.click(salvar());
    await waitFor(() => expect(salvar()).toBeEnabled());
    expect(banco.enviadosPara("tasks.insert")).toHaveLength(1);
    expect(janela().getByLabelText("Nome")).toHaveValue("Lista 5");
    expect(janela().getByLabelText("Data")).toHaveValue("2027-04-28");
  });

  const materiaPronta = (id: string, extra: Partial<Materia> = {}) =>
    ({ id, short_name: "Contabilidade", result: "cursando", deliverable_id: "d-contab", ...extra }) as Materia;
  const pronta = (extra: Partial<Avaliacao> = {}) =>
    ({ id: "a1", course_id: "contab", name: "P1", kind: "prova", weight: 40, grade: 7, task_id: "t1", due_date: "2027-04-19", ...extra }) as Avaliacao;
  const onSalvar = vi.fn(async () => true);
  const editar = (inicial: Parameters<typeof JanelaDaEntrega>[0]["inicial"], projetoConcluido = false) =>
    render(
      <JanelaDaEntrega
        aberta
        materias={[materiaPronta("contab"), materiaPronta("micro", { deliverable_id: "d-micro" })]}
        avaliacoes={inicial.avaliacao ? [inicial.avaliacao] : []}
        inicial={inicial}
        projetoConcluido={projetoConcluido}
        onSalvar={onSalvar}
        onFechar={() => {}}
      />,
    );

  it("editando, a matéria não muda; desligar a nota avisa o que se perde", async () => {
    editar({ avaliacao: pronta() });
    expect(janela().getByLabelText("Matéria")).toBeDisabled();
    expect(janela().getByLabelText("Matéria")).toHaveValue("contab");
    expect(janela().getByLabelText("Peso (%)")).toHaveValue("40");
    expect(screen.queryByText("O peso e a nota desta avaliação se perdem.")).toBeNull();
    fireEvent.click(valeNota());
    expect(janela().getByText("O peso e a nota desta avaliação se perdem.")).toBeInTheDocument();
    fireEvent.click(salvar());
    await waitFor(() =>
      expect(onSalvar).toHaveBeenCalledWith({ courseId: "contab", nome: "P1", data: "2027-04-19", nota: null, mudou: { nome: false, data: false } }, { avaliacaoId: "a1" }),
    );
  });

  it("editando, diz o que mudou desde que abriu", async () => {
    editar({
      tarefa: { id: "t1", title: "Lista", status: "a_fazer", due_date: "2027-04-20", project_id: "p1", deliverable_id: "d-contab" },
    });
    digitar("Data", "2027-04-22");
    clicar("Salvar", janela());
    await waitFor(() => expect(onSalvar).toHaveBeenCalled());
    expect(onSalvar.mock.calls[0]).toMatchObject([{ mudou: { nome: false, data: true } }, { tarefaId: "t1" }]);
  });

  it("matéria trancada: a entrega comum não passa a valer nota", () => {
    render(
      <JanelaDaEntrega
        aberta
        materias={[materiaPronta("contab", { result: "trancada" })]}
        avaliacoes={[]}
        inicial={{ tarefa: { id: "t1", title: "Lista", status: "a_fazer", due_date: "2027-04-20", project_id: "p1", deliverable_id: "d-contab" } }}
        onSalvar={onSalvar}
        onFechar={() => {}}
      />,
    );
    expect(valeNota()).toBeDisabled();
    expect(janela().getByText("Matéria trancada: a entrega não vale nota.")).toBeInTheDocument();
  });

  it("avaliação sem tarefa não deixa desligar a nota", () => {
    editar({ avaliacao: pronta({ task_id: null, due_date: null }) });
    expect(valeNota()).toBeDisabled();
    expect(valeNota()).toBeChecked();
  });

  const solta = (deliverable_id: string) => ({ id: "t1", title: "Lista", due_date: "2027-04-19", deliverable_id }) as Entrega;

  it("'Vale nota?' só em tarefa do entregável da matéria", () => {
    const { unmount } = editar({ courseId: "contab", tarefa: solta("d-contab") });
    expect(valeNota()).toBeEnabled();
    unmount();
    editar({ courseId: "contab", tarefa: solta("d-outro") });
    expect(valeNota()).toBeDisabled();
  });

  it("projeto concluído: não põe data no que ainda não tem tarefa", () => {
    editar({ avaliacao: pronta({ task_id: null, due_date: null }) }, true);
    expect(janela().getByLabelText("Data")).toBeDisabled();
    expect(janela().getByText("Reabra o projeto em Tarefas para dar data.")).toBeInTheDocument();
  });
});

describe("o que mudou em Tarefas", () => {
  it("projeto apagado: cria de novo", async () => {
    banco.apagar("projects", "p1");
    await abrir();
    expect(screen.getByText(/foi apagado em Tarefas/)).toHaveTextContent("as entregas sem nota apagadas junto não voltam");
    clicar("Criar de novo em Tarefas");
    await waitFor(() => expect(screen.queryByText(/foi apagado em Tarefas/)).toBeNull());
    expect(banco.linhas.projects).toHaveLength(1);
  });

  it("projeto pausado: retoma", async () => {
    banco.mudar("projects", "p1", { status: "pausado" });
    await abrir();
    expect(screen.getByText("As provas e entregas não aparecem em Tarefas enquanto o projeto estiver pausado.")).toBeInTheDocument();
    clicar("Retomar");
    await waitFor(() => expect(banco.achar("projects", "p1")!.status).toBe("em_andamento"));
    expect(screen.queryByRole("button", { name: "Retomar" })).toBeNull();
  });

  it("projeto concluído: reabre, e até lá não há prova nova", async () => {
    banco.mudar("projects", "p1", { status: "concluido" });
    await abrir();
    expect(screen.getByText("As provas e entregas não aparecem em Tarefas enquanto o projeto estiver concluído.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Nova prova ou entrega" })).toBeDisabled();
    clicar("Reabrir");
    await waitFor(() => expect(screen.getByRole("button", { name: "Nova prova ou entrega" })).toBeEnabled());
  });

  it("concluído depois do fim das aulas não avisa", async () => {
    agora("2027-07-07");
    banco.mudar("projects", "p1", { status: "concluido" });
    await abrir();
    expect(screen.queryByRole("button", { name: "Reabrir" })).toBeNull();
    expect(screen.getByRole("button", { name: "Nova prova ou entrega" })).toBeDisabled();
    expect(
      screen.getByText("O projeto deste semestre está concluído em Tarefas. Reabra lá para criar outra prova ou entrega."),
    ).toBeInTheDocument();
  });

  it("sem nada a avisar, não mostra nada", () => {
    const { container } = render(<AvisoDeTarefas projeto="ok" onLigar={async () => true} onRetomar={async () => true} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("avaliação que sumiu de Tarefas", () => {
  const aviso = () => screen.queryByRole("region", { name: "Avaliações sem tarefa" });
  const dentro = () => within(aviso()!);
  const semear = () => {
    tarefa("t-canc", "Trabalho de Micro", "2027-04-26", "micro", { status: "cancelado" });
    avaliacao("cancelada", "micro", { name: "Trabalho de Micro", task_id: "t-canc", due_date: "2027-04-26" });
    avaliacao("apagada", "comp", { name: "P1 de Computação", due_date: "2027-04-19" });
    avaliacao("trancada", "direito", { name: "P1 de Direito", due_date: "2027-04-20" });
    avaliacao("com-nota", "mat", { name: "P1 de Matemática", due_date: "2027-04-21", grade: 7 });
    avaliacao("sem-data", "contab", { name: "P1 de Contabilidade" });
  };

  it("lista a apagada e a cancelada, por data, com o link da matéria", async () => {
    semear();
    await abrir();
    expect(dentro().getByText(/continuam contando na média/)).toHaveTextContent("é só excluir na matéria");
    expect(dentro().getAllByRole("link").map((l) => [l.textContent, l.getAttribute("href")])).toEqual([
      ["P1 de Computação · Computação · 19/04 · sem tarefa", "/fea/materias/comp"],
      ["Trabalho de Micro · Microeconomia · 26/04 · cancelada", "/fea/materias/micro"],
    ]);
  });

  it("'Criar de novo em Tarefas' recria a que está sem tarefa; a cancelada continua", async () => {
    semear();
    await abrir();
    clicar("Criar de novo em Tarefas", dentro());
    await waitFor(() => expect(dentro().getAllByRole("link")).toHaveLength(1));
    expect(banco.enviadosPara("rpc.college_link_term")).toHaveLength(1);
    expect(banco.achar("college_assessments", "apagada")?.task_id).toBeTruthy();
    expect(dentro().queryByRole("button")).toBeNull();
  });

  it("sem nenhuma assim, não há aviso", async () => {
    await abrir();
    expect(aviso()).toBeNull();
  });

  it("projeto pausado: só o aviso de pausado", async () => {
    semear();
    banco.mudar("projects", "p1", { status: "pausado" });
    await abrir();
    expect(screen.getByText(/enquanto o projeto estiver pausado/)).toBeInTheDocument();
    expect(aviso()).toBeNull();
  });
});

describe("semana", () => {
  it("antes do começo das aulas, abre na primeira semana delas, e as setas andam a partir dela", async () => {
    agora("2027-02-17");
    await abrir();
    expect(semana().getByRole("heading", { name: "Semana de 1º a 5 de março" })).toBeInTheDocument();
    clicar("Próxima semana", semana());
    expect(semana().getByRole("heading", { name: "Semana de 8 a 12 de março" })).toBeInTheDocument();
  });

  it("segunda a sexta, setas trocam e a entrega aparece no dia dela", async () => {
    tarefa("t1", "Lista 4", "2027-04-22", "contab");
    await abrir();
    expect(semana().getByRole("heading", { name: "Semana de 12 a 16 de abril" })).toBeInTheDocument();
    expect(semana().getAllByRole("columnheader")).toHaveLength(5);
    expect(semana().queryByText(/Lista 4/)).toBeNull();
    clicar("Próxima semana", semana());
    expect(semana().getByRole("heading", { name: "Semana de 19 a 23 de abril" })).toBeInTheDocument();
    const celulas = semana().getAllByRole("row").at(-1)!.querySelectorAll("td");
    expect(celulas[4]).toHaveTextContent("Entregar: Lista 4 · Contabilidade");
    clicar("Semana anterior", semana());
    clicar("Semana anterior", semana());
    expect(semana().getByRole("heading", { name: "Semana de 5 a 9 de abril" })).toBeInTheDocument();
  });

  it("sábado só com aula no sábado", async () => {
    banco.mudar("college_courses", "micro", { slots: [{ weekday: 6, start: "08:00", end: "09:40" }] });
    await abrir();
    expect(semana().getByRole("columnheader", { name: "Sáb 17" })).toBeInTheDocument();
  });

  it("semana sem aula não diz que falta horário", async () => {
    agora("2027-07-14");
    await abrir();
    expect(semana().getByText("Sem aula nesta semana.")).toBeInTheDocument();
  });
});

describe("o semestre", () => {
  it("edita nome, datas e dias sem aula, com as regras de Montar", async () => {
    await abrir();
    await abrirMenu("Editar semestre");
    const salvar = () => janela().getByRole("button", { name: "Salvar" });
    digitar("Termina em", "2027-02-01");
    expect(janela().getByRole("status")).toHaveTextContent("As aulas precisam terminar depois de começar.");
    expect(salvar()).toBeDisabled();
    digitar("Termina em", "2027-07-10");
    digitar("Até", "2027-03-01");
    expect(janela().getByRole("status")).toHaveTextContent("Confira as datas dos dias sem aula.");
    digitar("Até", "2027-03-27");
    digitar("Nome do semestre", "Primeiro semestre");
    fireEvent.click(salvar());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.achar("college_terms", "s1")).toMatchObject({ name: "Primeiro semestre", ends_on: "2027-07-10" });
  });

  it("acrescenta matéria pelo menu", async () => {
    await abrir();
    await abrirMenu("Acrescentar matéria");
    digitar("Nome", "Estatística de Exemplo");
    digitar("Nome curto", "Estatística");
    fireEvent.click(janela().getByRole("button", { name: "Acrescentar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await materiasR().findByRole("link", { name: "Estatística de Exemplo" })).toBeInTheDocument();
  });

  it("excluir diz o que some, e o projeto só vai se ele pedir", async () => {
    tarefa("t1", "Lista 4", "2027-04-20", "contab");
    tarefa("t2", "Lista 5", null, "contab", { status: "feito" });
    await abrir();
    await abrirMenu("Excluir semestre");
    const pergunta = within(screen.getByRole("alertdialog"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Somem as matérias, as faltas, as provas e as notas");
    expect(screen.getByRole("alertdialog")).toHaveTextContent("As anotações continuam no Conhecimento, sem a matéria.");
    const tambem = pergunta.getByRole("checkbox", { name: "Apagar também o projeto em Tarefas e as 2 tarefas dele" });
    expect(tambem).not.toBeChecked();
    fireEvent.click(pergunta.getByRole("button", { name: "Excluir semestre" }));
    expect(await screen.findByText("Seu 1º semestre começa em 1º de março de 2027")).toBeInTheDocument();
    expect(banco.achar("projects", "p1")).toBeDefined();
  });

  it("com a opção marcada, o projeto vai junto; se falhar, a pergunta continua", async () => {
    banco.falhar["rpc.college_delete_term"] = "XX000";
    await abrir();
    await abrirMenu("Excluir semestre");
    const pergunta = () => within(screen.getByRole("alertdialog"));
    fireEvent.click(pergunta().getByRole("checkbox"));
    const excluir = () => pergunta().getByRole("button", { name: "Excluir semestre" });
    fireEvent.click(excluir());
    fireEvent.click(excluir());
    await waitFor(() => expect(excluir()).toBeEnabled());
    expect(banco.enviadosPara("rpc.college_delete_term")).toHaveLength(1);
    expect(pergunta().getByRole("checkbox")).toBeChecked();
    delete banco.falhar["rpc.college_delete_term"];
    fireEvent.click(excluir());
    expect(await screen.findByText("Seu 1º semestre começa em 1º de março de 2027")).toBeInTheDocument();
    expect(banco.achar("projects", "p1")).toBeUndefined();
  });

  const s2 = () =>
    banco.semear("college_terms", { id: "s2", number: 2, name: "2º semestre de 2027", starts_on: "2027-08-02", ends_on: "2027-12-10" });
  const Onde = () => <p data-testid="busca">{useLocation().search}</p>;
  const abrirEm = async (rota: string) => {
    render(
      <MemoryRouter initialEntries={[rota]} future={rotas}>
        <SemestrePage />
        <Onde />
      </MemoryRouter>,
    );
    await screen.findByRole("region", { name: "Aula de hoje" });
  };
  const busca = () => screen.getByTestId("busca").textContent;

  it("o semestre escolhido fica no endereço, e o endereço abre nele", async () => {
    s2();
    await abrirEm("/fea?semestre=s2");
    expect(screen.getByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Semestre"), { target: { value: "s1" } });
    await waitFor(() => expect(busca()).toBe("?semestre=s1"));
  });

  it("id que não existe: o de hoje", async () => {
    s2();
    await abrirEm("/fea?semestre=nao-existe");
    expect(screen.getByRole("heading", { name: "1º semestre de 2027" })).toBeInTheDocument();
  });

  it("depois de excluir, o parâmetro sai", async () => {
    s2();
    await abrirEm("/fea?semestre=s2");
    await abrirMenu("Excluir semestre");
    clicar("Excluir semestre", within(screen.getByRole("alertdialog")));
    await waitFor(() => expect(busca()).toBe(""));
    expect(await screen.findByRole("heading", { name: "1º semestre de 2027" })).toBeInTheDocument();
  });

  it("o seletor só aparece com mais de um semestre, e troca", async () => {
    const tela = await abrir();
    expect(screen.queryByLabelText("Semestre")).toBeNull();
    tela.unmount();
    banco.semear("college_terms", { id: "s2", number: 2, name: "2º semestre de 2027", starts_on: "2027-08-02", ends_on: "2027-12-10" });
    await abrir();
    expect(screen.getByLabelText("Semestre")).toHaveValue("s1");
    fireEvent.change(screen.getByLabelText("Semestre"), { target: { value: "s2" } });
    expect(await screen.findByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
  });
});

describe("janela aberta e o semestre da tela muda", () => {
  const segundo = () =>
    banco.semear("college_terms", { id: "s2", number: 2, name: "2º semestre de 2027", starts_on: "2027-08-02", ends_on: "2027-12-10" });
  const virarODia = (dia: string) => {
    agora(dia);
    act(() => void window.dispatchEvent(new Event("focus")));
  };

  const aJanela = () => screen.queryByRole("dialog") ?? screen.queryByRole("alertdialog");

  it.each([
    ["a de nova entrega", async () => clicar("Nova prova ou entrega")],
    ["a de matéria", () => abrirMenu("Acrescentar matéria")],
    ["a de editar", () => abrirMenu("Editar semestre")],
    ["a de excluir", () => abrirMenu("Excluir semestre")],
  ])("%s fecha na virada para o outro, e não reabre", async (_qual, abrirJanela) => {
    segundo();
    agora("2027-07-07");
    await abrir();
    await abrirJanela();
    expect(aJanela()).not.toBeNull();
    virarODia("2027-07-08");
    expect(await screen.findByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
    expect(aJanela()).toBeNull();
    virarODia("2027-07-07");
    expect(await screen.findByRole("heading", { name: "1º semestre de 2027" })).toBeInTheDocument();
    expect(aJanela()).toBeNull();
  });

  it("excluído por fora: tocar em excluir não leva o outro", async () => {
    segundo();
    await abrir();
    await abrirMenu("Excluir semestre");
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("checkbox"));
    banco.apagar("college_terms", "s1");
    banco.falhar["rpc.college_delete_term"] = "XX000";
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir semestre" }));
    expect(await screen.findByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(banco.achar("college_terms", "s2")).toBeDefined();
    expect(banco.enviadosPara("rpc.college_delete_term")).toHaveLength(1);
  });

  it("excluído por fora com a de editar aberta: ela fecha sem gravar no outro", async () => {
    segundo();
    await abrir();
    await abrirMenu("Editar semestre");
    digitar("Nome do semestre", "Primeiro semestre");
    banco.apagar("college_terms", "s1");
    virarODia("2027-04-15");
    expect(await screen.findByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(banco.achar("college_terms", "s2")!.name).toBe("2º semestre de 2027");
  });
});
