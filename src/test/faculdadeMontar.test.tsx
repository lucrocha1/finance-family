import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/components/ui/sonner";
import { DiasSemAula } from "@/modules/faculdade/components/DiasSemAula";
import { EditorDeHorario } from "@/modules/faculdade/components/EditorDeHorario";
import { FormularioDaMateria } from "@/modules/faculdade/components/FormularioDaMateria";
import { GradeDaSemana } from "@/modules/faculdade/components/GradeDaSemana";
import type { Materia } from "@/modules/faculdade/lib/tipos";
import MontarPage from "@/modules/faculdade/pages/Montar";
import SemestrePage from "@/modules/faculdade/pages/Semestre";
import { banco, supabaseFalso } from "./faculdadeBancoFalso";

// O começo da FEA: a tela sem semestre e Montar o semestre, com o banco em memória. Dados inventados.
// Com a suíte inteira rodando, a primeira tela demora a montar.
configure({ asyncUtilTimeout: 8_000 });
vi.setConfig({ testTimeout: 20_000 });
vi.mock("@/integrations/supabase/client", async () => ({ supabase: (await import("./faculdadeBancoFalso")).supabaseFalso }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "eu" } }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }));

const agora = (dia: string) => {
  const [ano, mes, numero] = dia.split("-").map(Number);
  vi.setSystemTime(new Date(ano, mes - 1, numero, 12));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  agora("2026-12-26");
  banco.zerar();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

const abrir = (rota: "/fea" | "/fea/montar") =>
  render(
    <MemoryRouter initialEntries={[rota]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/fea" element={<SemestrePage />} />
        <Route path="/fea/montar" element={<MontarPage />} />
      </Routes>
    </MemoryRouter>,
  );
const botao = (nome: string | RegExp) => screen.getByRole("button", { name: nome });
const clicar = (nome: string | RegExp) => fireEvent.click(botao(nome));
const grupo = (nome: string) => within(screen.getByRole("group", { name: nome }));
const turma = (materia: string, t: string) => fireEvent.click(grupo(`Turma de ${materia}`).getByRole("button", { name: t }));
const digitar = (rotulo: string, valor: string, onde: Pick<typeof screen, "getByLabelText"> = screen) =>
  fireEvent.change(onde.getByLabelText(rotulo), { target: { value: valor } });
const comecar = () => botao("Começar o semestre");
const enviados = () => banco.enviados.filter((e) => e.alvo === "rpc.college_start_term");
const montar = async () => {
  abrir("/fea/montar");
  await screen.findByRole("button", { name: "Começar o semestre" });
};
const temTexto = (texto: string) => expect(document.body).toHaveTextContent(texto);

describe("Semestre sem semestre", () => {
  it("diz quando começa e leva para Montar", async () => {
    abrir("/fea");
    expect(await screen.findByText("Seu 1º semestre começa em 1º de março de 2027")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Montar o semestre" }));
    expect(await screen.findByRole("button", { name: "Começar o semestre" })).toBeInTheDocument();
  });

  it("leitura que falhou não vira 'sem semestre'", async () => {
    banco.falhar["college_terms.select"] = "XX000";
    abrir("/fea");
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Montar o semestre" })).toBeNull();
    expect(screen.queryByText(/começa em 1º de março/)).toBeNull();

    delete banco.falhar["college_terms.select"];
    clicar("Tentar de novo");
    expect(await screen.findByRole("link", { name: "Montar o semestre" })).toBeInTheDocument();
  });

  it("com semestre, mostra o topo sem contar a trancada", async () => {
    banco.semear("college_terms", { id: "s1", number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    banco.semear(
      "college_courses",
      { id: "a", term_id: "s1", name: "Contabilidade", short_name: "Contabilidade", kind: "obrigatoria", class_credits: 4 },
      { id: "b", term_id: "s1", name: "Direito", short_name: "Direito", kind: "obrigatoria", class_credits: 2, result: "trancada" },
    );
    abrir("/fea");
    expect(await screen.findByRole("heading", { name: "1º semestre de 2027" })).toBeInTheDocument();
    temTexto("Aulas de 1º de março a 7 de julho · 1 matéria · 4 créditos-aula");
  });
});

describe("Montar o semestre", () => {
  it("abre com as matérias da grade, as turmas e os totais", async () => {
    await montar();
    expect(screen.getByRole("heading", { name: "Montar o 1º semestre de 2027" })).toBeInTheDocument();
    for (const materia of ["Administração", "Contabilidade", "Microeconomia", "Computação", "Matemática"]) {
      expect(botao(`Tirar ${materia}`)).toBeInTheDocument();
    }
    temTexto("20 créditos-aula · 10 aulas por semana");
    temTexto("terça 19:30 · quinta 21:20");
    temTexto("Nenhuma matéria bate com a outra.");
    temTexto("Cria as 5 matérias e o projeto do semestre em Tarefas.");
    expect(screen.getByLabelText("Começa em")).toHaveValue("2027-03-01");
    expect(screen.getByLabelText("Termina em")).toHaveValue("2027-07-07");
    expect(screen.getByLabelText("Nome do semestre")).toHaveAttribute("maxLength", "60");
    expect(comecar()).toBeEnabled();
  });

  it("choque de horário diz quais e desliga o botão", async () => {
    await montar();
    turma("Matemática", "22");
    temTexto("Computação e Matemática caem no mesmo horário.");
    expect(comecar()).toBeDisabled();
    turma("Matemática", "21");
    expect(comecar()).toBeEnabled();
  });

  it("tirar uma matéria atualiza os totais; sem nenhuma, não começa", async () => {
    await montar();
    clicar("Tirar Matemática");
    temTexto("16 créditos-aula · 8 aulas por semana");
    for (const materia of ["Administração", "Contabilidade", "Microeconomia", "Computação"]) clicar(`Tirar ${materia}`);
    temTexto("Deixe pelo menos uma matéria.");
    expect(comecar()).toBeDisabled();
  });

  it("'Outra' abre o horário, e o horário longo vira duas aulas", async () => {
    await montar();
    expect(screen.queryByRole("group", { name: "Horário de Microeconomia" })).toBeNull();
    turma("Microeconomia", "Outra");
    const editor = grupo("Horário de Microeconomia");
    // Sai a segunda-feira e entra um horário livre no sábado.
    fireEvent.click(editor.getByRole("button", { name: "Segunda, 19:30 às 21:10" }));
    fireEvent.click(editor.getByRole("button", { name: "Segunda, 21:20 às 23:00" }));
    temTexto("sem horário");
    digitar("Dia", "6", editor);
    digitar("Começa", "19:30", editor);
    digitar("Termina", "23:00", editor);
    temTexto("19:30 às 23:00 vira 2 aulas");
    fireEvent.click(editor.getByRole("button", { name: "Acrescentar horário" }));
    temTexto("20 créditos-aula · 10 aulas por semana");
    expect(screen.getByRole("columnheader", { name: "Sábado" })).toBeInTheDocument();
    clicar("Começar o semestre");
    await waitFor(() => expect(enviados()).toHaveLength(1));
    const materias = enviados()[0].corpo as { p_courses: Record<string, unknown>[] };
    expect(materias.p_courses.find((c) => c.short_name === "Microeconomia")).toMatchObject({
      class_code: null,
      slots: [
        { weekday: 6, start: "19:30", end: "21:15" },
        { weekday: 6, start: "21:15", end: "23:00" },
      ],
    });
  });

  it("horário torto ou por cima de outro não entra", async () => {
    await montar();
    turma("Microeconomia", "Outra");
    const editor = grupo("Horário de Microeconomia");
    const incluir = () => editor.getByRole("button", { name: "Acrescentar horário" });
    digitar("Começa", "21:00", editor);
    digitar("Termina", "20:00", editor);
    temTexto("O fim precisa ser depois do começo.");
    expect(incluir()).toBeDisabled();
    digitar("Começa", "20:00", editor);
    digitar("Termina", "21:00", editor);
    temTexto("Há duas aulas no mesmo horário.");
    expect(incluir()).toBeDisabled();
  });

  it("mais de 10 aulas numa matéria não passa", async () => {
    await montar();
    // Sem as outras, o aviso não é o de choque.
    for (const materia of ["Administração", "Contabilidade", "Computação", "Matemática"]) clicar(`Tirar ${materia}`);
    turma("Microeconomia", "Outra");
    const editor = grupo("Horário de Microeconomia");
    for (const dia of ["Terça", "Quarta", "Quinta", "Sexta", "Sábado"]) {
      fireEvent.click(editor.getByRole("button", { name: `${dia}, 19:30 às 21:10` }));
      fireEvent.click(editor.getByRole("button", { name: `${dia}, 21:20 às 23:00` }));
    }
    temTexto("Microeconomia: No máximo 10 aulas por matéria.");
    expect(comecar()).toBeDisabled();
  });

  it("mexer no horário não apaga a turma digitada na janela", async () => {
    await montar();
    clicar("Acrescentar matéria");
    const janela = within(screen.getByRole("dialog"));
    digitar("Nome", "Matéria de Exemplo", janela);
    digitar("Nome curto", "Exemplo", janela);
    digitar("Turma", "35", janela);
    fireEvent.click(janela.getByRole("button", { name: "Acrescentar" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    clicar("definir horário");
    fireEvent.click(grupo("Horário de Exemplo").getByRole("button", { name: "Sábado, 19:30 às 21:10" }));
    clicar("Começar o semestre");
    await waitFor(() => expect(enviados()).toHaveLength(1));
    const { p_courses } = enviados()[0].corpo as { p_courses: Record<string, unknown>[] };
    expect(p_courses[5]).toMatchObject({ class_code: "35", slots: [{ weekday: 6 }] });
  });

  it("acrescentar matéria exige nome e nome curto", async () => {
    await montar();
    clicar("Acrescentar matéria");
    const janela = within(screen.getByRole("dialog", { name: "Acrescentar matéria" }));
    const confirmar = () => janela.getByRole("button", { name: "Acrescentar" });
    expect(confirmar()).toBeDisabled();
    digitar("Nome", "  Cálculo de Exemplo  ", janela);
    expect(confirmar()).toBeDisabled();
    digitar("Nome curto", "Cálculo", janela);
    fireEvent.click(confirmar());
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(botao("Tirar Cálculo")).toBeInTheDocument();
    temTexto("24 créditos-aula · 10 aulas por semana");
    temTexto("definir horário");
    clicar("Começar o semestre");
    await waitFor(() => expect(enviados()).toHaveLength(1));
    const { p_courses } = enviados()[0].corpo as { p_courses: Record<string, unknown>[] };
    expect(p_courses[5]).toEqual({
      code: null, name: "Cálculo de Exemplo", short_name: "Cálculo", kind: "eletiva",
      class_credits: 4, work_credits: 0, class_code: null, slots: [],
    });
  });

  it("começar manda uma vez só (dois cliques) e vai para o semestre", async () => {
    await montar();
    digitar("Nome do semestre", "  Primeiro  ");
    const b = comecar();
    fireEvent.click(b);
    fireEvent.click(b);
    expect(await screen.findByRole("heading", { name: "Primeiro" })).toBeInTheDocument();
    expect(enviados()).toHaveLength(1);
    const { p_term, p_courses } = enviados()[0].corpo as { p_term: Record<string, unknown>; p_courses: unknown[] };
    expect(p_term).toMatchObject({ number: 1, name: "Primeiro", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    expect(p_courses).toHaveLength(5);
  });

  it("falhou: continua na tela com as escolhas", async () => {
    banco.falhar["rpc.college_start_term"] = "23514";
    await montar();
    turma("Matemática", "21");
    clicar("Tirar Administração");
    clicar("Começar o semestre");
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    await waitFor(() => expect(comecar()).toBeEnabled());
    temTexto("16 créditos-aula · 8 aulas por semana");
  });

  it("releitura que falha depois não troca o rascunho pela tela de erro", async () => {
    await montar();
    clicar("Tirar Matemática");
    banco.falhar["college_terms.select"] = "XX000";
    const lidas = () => vi.mocked(supabaseFalso.from).mock.calls.length;
    const antes = lidas();
    // Virou o dia: o hook lê de novo, e a leitura falha.
    agora("2026-12-27");
    await act(async () => void window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(lidas()).toBeGreaterThan(antes));
    expect(screen.queryByRole("button", { name: "Tentar de novo" })).toBeNull();
    temTexto("16 créditos-aula");
  });

  it("primeira leitura que falhou mostra só 'Tentar de novo'", async () => {
    banco.falhar["college_terms.select"] = "XX000";
    abrir("/fea/montar");
    expect(await screen.findByRole("button", { name: "Tentar de novo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Começar o semestre" })).toBeNull();
    delete banco.falhar["college_terms.select"];
    clicar("Tentar de novo");
    expect(await screen.findByRole("button", { name: "Começar o semestre" })).toBeInTheDocument();
  });

  it("no semestre 2, sem turmas, dá para começar sem horário", async () => {
    agora("2027-07-20");
    banco.semear("college_terms", { id: "s1", number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    await montar();
    expect(screen.getByRole("heading", { name: "Montar o 2º semestre de 2027" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "definir horário" })).toHaveLength(5);
    expect(screen.queryByRole("group", { name: /^Turma de/ })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "definir horário" })[0]);
    expect(screen.getByRole("group", { name: "Horário de Custos" })).toBeInTheDocument();
    expect(comecar()).toBeEnabled();
    clicar("Começar o semestre");
    await waitFor(() => expect(enviados()).toHaveLength(1));
  });
});

describe("depois de começar", () => {
  it("mostra o semestre que acabou de criar, e não o primeiro da fila", async () => {
    banco.semear("college_terms", { id: "s1", number: 1, name: "1º semestre de 2027", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    await montar();
    clicar("Começar o semestre");
    expect(await screen.findByRole("heading", { name: "2º semestre de 2027" })).toBeInTheDocument();
  });
});

const PENDENTE = "Toque em Acrescentar horário ou apague o horário.";
type Enviada = { short_name: string; code: string | null; class_code: string | null; slots: unknown[] };
const materiasEnviadas = async () => {
  clicar("Começar o semestre");
  await waitFor(() => expect(enviados()).toHaveLength(1));
  return (enviados()[0].corpo as { p_courses: Enviada[] }).p_courses;
};
const pressionado = (grupoDe: string, t: string) =>
  grupo(grupoDe).getByRole("button", { name: t }).getAttribute("aria-pressed") === "true";
/** Acrescenta pela janela; `antes` mexe nos campos extras. */
const acrescentar = async (curto: string, antes: (janela: ReturnType<typeof within>) => void) => {
  clicar("Acrescentar matéria");
  const janela = within(screen.getByRole("dialog"));
  digitar("Nome", `Matéria ${curto}`, janela);
  digitar("Nome curto", curto, janela);
  antes(janela);
  fireEvent.click(janela.getByRole("button", { name: "Acrescentar" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};

describe("horário livre digitado e não acrescentado", () => {
  it("em Montar, trava começar e as turmas até acrescentar ou apagar", async () => {
    await montar();
    turma("Microeconomia", "Outra");
    const editor = grupo("Horário de Microeconomia");
    digitar("Começa", "18:00", editor);
    temTexto(`Microeconomia: ${PENDENTE}`);
    expect(comecar()).toBeDisabled();
    expect(grupo("Turma de Microeconomia").getByRole("button", { name: "29" })).toBeDisabled();
    fireEvent.click(editor.getByRole("button", { name: "Apagar horário" }));
    expect(editor.getByLabelText("Começa")).toHaveValue("");
    expect(document.body).not.toHaveTextContent(PENDENTE);
    expect(comecar()).toBeEnabled();
    expect(grupo("Turma de Microeconomia").getByRole("button", { name: "29" })).toBeEnabled();

    digitar("Termina", "19:00", editor);
    expect(comecar()).toBeDisabled();
    digitar("Começa", "18:00", editor);
    fireEvent.click(editor.getByRole("button", { name: "Acrescentar horário" }));
    expect(comecar()).toBeEnabled();
  });

  it("sem turmas publicadas, 'mudar horário' não descarta; tirar a matéria libera", async () => {
    agora("2027-07-20");
    banco.semear("college_terms", { id: "s1", number: 1, name: "1º", starts_on: "2027-03-01", ends_on: "2027-07-07" });
    await montar();
    fireEvent.click(screen.getAllByRole("button", { name: "definir horário" })[0]);
    digitar("Começa", "18:00", grupo("Horário de Custos"));
    const doCustos = () => within(screen.getByRole("group", { name: "Horário de Custos" }).closest("li")!);
    expect(doCustos().getByRole("button", { name: "definir horário" })).toBeDisabled();
    expect(doCustos().getByText(PENDENTE)).toBeInTheDocument();
    temTexto(`Custos: ${PENDENTE}`);
    expect(comecar()).toBeDisabled();
    fireEvent.click(botao("Tirar Custos"));
    expect(document.body).not.toHaveTextContent(PENDENTE);
    expect(comecar()).toBeEnabled();
  });

  it("na janela, trava salvar e as turmas", () => {
    const onSalvar = vi.fn();
    render(<FormularioDaMateria aberta starts_on="2027-03-01" onSalvar={onSalvar} onFechar={vi.fn()} />);
    digitar("Nome", "Contabilidade");
    digitar("Nome curto", "Contabilidade");
    digitar("Código", "EAC0111");
    digitar("Começa", "18:00");
    temTexto(PENDENTE);
    expect(botao("Acrescentar")).toBeDisabled();
    expect(grupo("Turmas publicadas").getByRole("button", { name: "30" })).toBeDisabled();
    clicar("Apagar horário");
    expect(botao("Acrescentar")).toBeEnabled();
    expect(grupo("Turmas publicadas").getByRole("button", { name: "30" })).toBeEnabled();
  });

  it("o editor avisa quando começa e deixa de haver pendente, também ao desmontar", () => {
    const onPendente = vi.fn();
    const { unmount } = render(<EditorDeHorario slots={[]} onMudar={vi.fn()} onPendente={onPendente} />);
    digitar("Começa", "18:00");
    expect(onPendente).toHaveBeenLastCalledWith(true);
    digitar("Começa", "");
    expect(onPendente).toHaveBeenLastCalledWith(false);
    digitar("Termina", "19:00");
    expect(onPendente).toHaveBeenLastCalledWith(true);
    unmount();
    expect(onPendente).toHaveBeenLastCalledWith(false);
  });
});

describe("turmas e códigos", () => {
  it("na edição, a turma publicada vem marcada mesmo com o jsonb em outra ordem", () => {
    const inicial = {
      id: "m1", term_id: "s1", code: "EAC0111", name: "Contabilidade", short_name: "Contabilidade", kind: "obrigatoria" as const,
      class_credits: 4, work_credits: 0, class_code: "30",
      slots: [
        { end: "23:00", start: "21:20", weekday: 3 as const },
        { end: "21:10", start: "19:30", weekday: 3 as const },
      ],
      professor: null, room: null, links: [], absence_limit: null, deliverable_id: null, result: "cursando" as const, position: 0,
    };
    render(<FormularioDaMateria aberta inicial={inicial} starts_on="2027-03-01" onSalvar={vi.fn()} onFechar={vi.fn()} />);
    expect(pressionado("Turmas publicadas", "30")).toBe(true);
    expect(screen.queryByRole("group", { name: "Horário da matéria" })).toBeNull();
  });

  it("trocar o código não deixa marcada uma turma com o horário de outra", () => {
    render(<FormularioDaMateria aberta starts_on="2027-03-01" onSalvar={vi.fn()} onFechar={vi.fn()} />);
    digitar("Código", "EAC0111");
    fireEvent.click(grupo("Turmas publicadas").getByRole("button", { name: "29" }));
    expect(pressionado("Turmas publicadas", "29")).toBe(true);
    // Microeconomia também tem a turma 29, noutro dia.
    digitar("Código", "EAE0110");
    expect(pressionado("Turmas publicadas", "29")).toBe(false);
    expect(pressionado("Turmas publicadas", "Outra")).toBe(true);
  });

  it("o código vai aparado e em maiúsculas, e mostra as turmas em Montar", async () => {
    await montar();
    await acrescentar("Outra turma", (janela) => digitar("Código", "  eac0111 ", janela));
    expect(screen.getByRole("group", { name: "Turma de Outra turma" })).toBeInTheDocument();
    const enviadas = await materiasEnviadas();
    expect(enviadas[5].code).toBe("EAC0111");
  });

  it("turma digitada à mão não é marcada, e tocar em 'Outra' não a apaga", async () => {
    await montar();
    await acrescentar("Manual", (janela) => {
      digitar("Código", "EAC0111", janela);
      digitar("Turma", "29", janela);
      fireEvent.click(janela.getByRole("button", { name: "Sábado, 19:30 às 21:10" }));
    });
    expect(pressionado("Turma de Manual", "29")).toBe(false);
    expect(pressionado("Turma de Manual", "Outra")).toBe(true);
    turma("Manual", "Outra");
    expect((await materiasEnviadas())[5].class_code).toBe("29");
  });

  it("noutro período, a turma do app vai nula (com o horário) e a digitada fica", async () => {
    await montar();
    // Sai a turma 29 de Contabilidade: a 30 também é na quarta.
    clicar("Tirar Contabilidade");
    await acrescentar("Manual", (janela) => digitar("Turma", "35", janela));
    await acrescentar("Do app", (janela) => {
      digitar("Código", "EAC0111", janela);
      fireEvent.click(within(janela.getByRole("group", { name: "Turmas publicadas" })).getByRole("button", { name: "30" }));
    });
    turma("Matemática", "22");
    turma("Matemática", "21");
    digitar("Começa em", "2027-08-02");
    digitar("Termina em", "2027-12-13");
    const enviadas = await materiasEnviadas();
    expect(enviadas.map((m) => m.class_code)).toEqual([null, null, null, null, "35", null]);
    expect(enviadas[0].slots).toHaveLength(2);
    expect(enviadas[5].slots).toHaveLength(2);
  });

  it("apagar a data por um instante não perde a turma", async () => {
    await montar();
    digitar("Começa em", "");
    digitar("Começa em", "2027-03-01");
    expect((await materiasEnviadas()).map((m) => m.class_code)).toEqual(["21", "29", "29", "21", "21"]);
  });
});

describe("dias sem aula e choque", () => {
  it("a seção tem seta e abre sozinha quando o problema é dela", async () => {
    await montar();
    const resumo = screen.getByText("Dias sem aula (4)");
    const secao = resumo.closest("details")!;
    expect(secao.open).toBe(false);
    expect(resumo.querySelector("svg")?.getAttribute("class")).toMatch(/group-open:rotate-90/);
    digitar("De", "0027-03-22", within(screen.getByRole("listitem", { name: "Período 1" })));
    temTexto("Confira as datas dos dias sem aula.");
    expect(secao.open).toBe(true);
    // Consertado, continua aberta: ele ainda está mexendo ali.
    digitar("De", "2027-03-22", within(screen.getByRole("listitem", { name: "Período 1" })));
    expect(secao.open).toBe(true);
  });

  it("choque entre turmas publicadas sugere a mesma turma; com horário à mão, não", async () => {
    await montar();
    turma("Matemática", "22");
    temTexto("Computação e Matemática caem no mesmo horário. Escolha a mesma turma nas duas.");
    turma("Matemática", "Outra");
    temTexto("Computação e Matemática caem no mesmo horário.");
    expect(document.body).not.toHaveTextContent("Escolha a mesma turma");
  });
});

describe("peças usadas também pelas outras telas", () => {
  const materia: Materia = {
    id: "m1", term_id: "s1", code: null, name: "Matéria de Exemplo", short_name: "Exemplo", kind: "livre",
    class_credits: 2, work_credits: 1, class_code: "07", slots: [{ weekday: 2, start: "19:30", end: "21:10" }],
    professor: null, room: null, links: [], absence_limit: null, deliverable_id: null, result: "cursando", position: 0,
  };

  it("editar: professor, sala e links; não gravou, a janela fica com o digitado", async () => {
    const onSalvar = vi.fn().mockResolvedValue(false);
    const onFechar = vi.fn();
    render(<FormularioDaMateria aberta inicial={materia} starts_on="2027-03-01" onSalvar={onSalvar} onFechar={onFechar} />);
    digitar("Professor", "Prof. Exemplo");
    digitar("Sala", "B-12");
    clicar("Acrescentar link");
    digitar("Endereço do link 1", "javascript:alert(1)");
    temTexto("O link precisa começar com http:// ou https://.");
    expect(botao("Salvar")).toBeDisabled();
    digitar("Endereço do link 1", "https://exemplo.com/aula");
    fireEvent.click(botao("Salvar"));
    fireEvent.click(botao("Salvar"));
    await waitFor(() => expect(botao("Salvar")).toBeEnabled());
    expect(onSalvar).toHaveBeenCalledTimes(1);
    expect(onSalvar.mock.calls[0][0]).toMatchObject({
      name: "Matéria de Exemplo", class_code: "07", professor: "Prof. Exemplo", room: "B-12",
      links: [{ label: "https://exemplo.com/aula", url: "https://exemplo.com/aula" }],
    });
    expect(onFechar).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Professor")).toHaveValue("Prof. Exemplo");
    for (const [rotulo, maximo] of [["Nome", "120"], ["Nome curto", "40"], ["Código", "12"], ["Turma", "10"], ["Professor", "80"], ["Sala", "80"]]) {
      expect(screen.getByLabelText(rotulo)).toHaveAttribute("maxLength", maximo);
    }
  });

  it("toque fora fecha só enquanto nada foi digitado", async () => {
    const onFechar = vi.fn();
    render(<FormularioDaMateria aberta starts_on="2027-03-01" onSalvar={vi.fn()} onFechar={onFechar} />);
    // O Radix só passa a ouvir o toque fora no tique seguinte.
    const tocarFora = async () => {
      await act(() => new Promise((ok) => setTimeout(ok, 0)));
      fireEvent.pointerDown(document.body);
    };
    fireEvent.click(screen.getByRole("dialog"));
    fireEvent.click(screen.getByText("Tipo"));
    await tocarFora();
    expect(onFechar).toHaveBeenCalledTimes(1);
    digitar("Nome", "Exemplo");
    await tocarFora();
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("código com turma publicada oferece as turmas e traz o horário", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const onFechar = vi.fn();
    render(<FormularioDaMateria aberta starts_on="2027-03-01" onSalvar={onSalvar} onFechar={onFechar} />);
    expect(screen.queryByLabelText("Professor")).toBeNull();
    digitar("Nome", "Fundamentos de Contabilidade");
    digitar("Nome curto", "Contabilidade");
    digitar("Código", "eac0111");
    fireEvent.click(grupo("Turmas publicadas").getByRole("button", { name: "30" }));
    clicar("Acrescentar");
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(onSalvar.mock.calls[0][0]).toMatchObject({ class_code: "30", slots: [{ weekday: 3, start: "19:30" }, { weekday: 3, start: "21:20" }] });
  });

  it("a grade pinta o choque e mostra hoje e as notas", () => {
    const aula = (curto: string, start: string, end: string) => ({ courseId: curto, curto, start, end });
    render(
      <GradeDaSemana
        colunas={[
          { rotulo: "Segunda", hoje: true, aulas: [aula("Uma", "19:30", "21:10"), aula("Outra", "20:00", "21:00")], notas: ["Entrega de Exemplo"] },
          { rotulo: "Terça", aulas: [aula("Terceira", "19:30", "21:10")] },
        ]}
      />,
    );
    expect(screen.getByText("Uma").closest("td")?.className).toMatch(/destructive/);
    expect(screen.getByText("Outra").closest("td")?.className).toMatch(/destructive/);
    expect(screen.getByText("Terceira").closest("td")?.className).not.toMatch(/destructive/);
    expect(screen.getByRole("columnheader", { name: /Segunda/ })).toHaveAttribute("aria-current", "date");
    expect(screen.getByText("Entrega de Exemplo")).toBeInTheDocument();
  });

  it("dias sem aula: acrescentar, preencher e tirar", () => {
    const onMudar = vi.fn();
    const { rerender } = render(<DiasSemAula dias={[]} onMudar={onMudar} />);
    clicar("Acrescentar dia sem aula");
    expect(onMudar).toHaveBeenLastCalledWith([{ from: "", to: "", reason: "" }]);
    rerender(<DiasSemAula dias={[{ from: "", to: "", reason: "" }]} onMudar={onMudar} />);
    digitar("De", "2027-04-21");
    expect(onMudar).toHaveBeenLastCalledWith([{ from: "2027-04-21", to: "2027-04-21", reason: "" }]);
    clicar("Tirar o período 1");
    expect(onMudar).toHaveBeenLastCalledWith([]);
  });
});
