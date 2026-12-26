import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import MateriaPage from "@/modules/faculdade/pages/Materia";
import type { Bloco, DiaDaSemana } from "@/modules/faculdade/lib/tipos";
import { banco } from "./faculdadeBancoFalso";

// A página de uma matéria, com o banco em memória. Hoje é quarta, 14/04/2027 (dia de Contabilidade). Dados inventados.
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
    materia("contab", "Contabilidade", noite(3), { position: 1, class_code: "29", code: "EAC0111" }),
  ];
  banco.semear("deliverables", ...cursos.map((c) => ({ id: c.deliverable_id, project_id: "p1", name: c.short_name })));
  banco.semear("college_courses", ...cursos);
}

const tarefa = (id: string, title: string, due_date: string | null, extra: object = {}) =>
  banco.semear("tasks", { id, title, due_date, project_id: "p1", deliverable_id: "d-contab", ...extra });
const avaliacao = (id: string, extra: object = {}) =>
  banco.semear("college_assessments", { id, course_id: "contab", name: id, kind: "prova", weight: 40, ...extra });
const falta = (day: string, ...horas: string[]) =>
  banco.semear("college_absences", ...horas.map((starts_at) => ({ course_id: "contab", day, starts_at })));
const pagina = (id: string, title: string, extra: object = {}) =>
  banco.semear("notes", { id, kind: "nota", title, college_course_id: "contab", ...extra });
const mudarMateria = (campos: Record<string, unknown>) => banco.mudar("college_courses", "contab", campos);
const contab = () => banco.achar("college_courses", "contab")!;
const faltas = () => banco.linhas.college_absences.map((f) => `${f.day} ${f.starts_at}`).sort();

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
const Onde = () => {
  const { pathname, search, state } = useLocation();
  return <p data-testid="onde">{`${pathname}${search} ${JSON.stringify(state)}`}</p>;
};
const montar = (id = "contab") =>
  render(
    <MemoryRouter initialEntries={[`/fea/materias/${id}`]} future={rotas}>
      <Routes>
        <Route path="/fea/materias/:id" element={<MateriaPage />} />
        <Route path="*" element={<Onde />} />
      </Routes>
    </MemoryRouter>,
  );
const abrir = async () => {
  const tela = montar();
  await screen.findByRole("region", { name: "Notas" });
  return tela;
};
const regiao = (nome: string) => within(screen.getByRole("region", { name: nome }));
const notas = () => regiao("Notas");
const faltasR = () => regiao("Faltas");
const anotacoes = () => regiao("Anotações");
const entregas = () => regiao("Provas e entregas");
const sobre = () => regiao("Sobre a matéria");
const clicar = (nome: string | RegExp, onde: Pick<typeof screen, "getByRole"> = screen) =>
  fireEvent.click(onde.getByRole("button", { name: nome }));
const janela = () => within(screen.getByRole("dialog"));
const alerta = () => within(screen.getByRole("alertdialog"));
const campo = (rotulo: string) => screen.getByLabelText(rotulo);
const escrever = (rotulo: string, valor: string) => fireEvent.change(campo(rotulo), { target: { value: valor } });
const menu = async (botao: string, item: string) => {
  fireEvent.keyDown(screen.getByRole("button", { name: botao }), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: item }));
};
const linhaDe = (nome: string) => within(notas().getByRole("button", { name: nome }).closest("tr")!);
const semPressa = () => act(() => new Promise<void>((ok) => setTimeout(ok, 20)));

describe("abrir", () => {
  it("matéria que não existe", async () => {
    montar("outra");
    expect(await screen.findByText("Matéria não encontrada")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver o semestre" })).toHaveAttribute("href", "/fea");
  });

  it("erro de leitura deixa tentar de novo", async () => {
    banco.falhar["college_courses.select"] = "XX000";
    montar();
    const botao = await screen.findByRole("button", { name: "Tentar de novo" });
    expect(screen.queryByText("Matéria não encontrada")).toBeNull();
    delete banco.falhar["college_courses.select"];
    fireEvent.click(botao);
    expect(await screen.findByRole("region", { name: "Notas" })).toBeInTheDocument();
  });

  it("o topo diz o que é a matéria", async () => {
    await abrir();
    expect(screen.getByRole("heading", { name: "Contabilidade de Exemplo" })).toBeInTheDocument();
    expect(screen.getByText("EAC0111 · turma 29 · quarta, 19:30 às 23:00 · 4 créditos-aula · obrigatória")).toBeInTheDocument();
    expect(screen.getByText("Cursando")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "1º semestre de 2027" })).toHaveAttribute("href", "/fea?semestre=s1");
  });

  it("matéria excluída em outro aparelho fecha a janela aberta", async () => {
    await abrir();
    clicar("Marcar falta em outro dia", faltasR());
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    banco.apagar("college_courses", "contab");
    act(() => void window.dispatchEvent(new Event("focus")));
    agora("2027-04-15");
    act(() => void window.dispatchEvent(new Event("focus")));
    expect(await screen.findByText("Matéria não encontrada")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("notas", () => {
  const tres = (grade: number | null = 6.5) => {
    avaliacao("P1", { grade, due_date: "2027-04-07" });
    avaliacao("P2", { due_date: "2027-06-16" });
    avaliacao("Listas", { kind: "trabalho", weight: 20 });
  };

  it("precisa tirar e o 'e se', sem gravar nada", async () => {
    tres();
    await abrir();
    expect(notas().getByText("Passa com 5,0 e 70% de presença")).toBeInTheDocument();
    expect(notas().getByText("Precisa tirar, na média")).toBeInTheDocument();
    expect(notas().getByText("4,0")).toBeInTheDocument();
    expect(screen.queryByLabelText("Simular a nota de P1")).toBeNull();
    escrever("Simular a nota de P2", "5");
    escrever("Simular a nota de Listas", "8");
    expect(notas().getByText("6,2")).toBeInTheDocument();
    expect(notas().getByText("passa")).toBeInTheDocument();
    escrever("Simular a nota de Listas", "0");
    expect(notas().getByText("4,6")).toBeInTheDocument();
    expect(notas().getByText("não passa: a média é 5,0")).toBeInTheDocument();
    escrever("Simular a nota de P2", "11");
    expect(notas().getByText("A nota vai de 0 a 10.")).toBeInTheDocument();
    expect(notas().queryByText("4,6")).toBeNull();
    fireEvent.blur(campo("Simular a nota de P2"));
    expect(banco.enviados).toEqual([]);
  });

  it("peso por cadastrar", async () => {
    avaliacao("P1");
    avaliacao("P2");
    await abrir();
    expect(notas().getByText("Faltam 20% para cadastrar")).toBeInTheDocument();
  });

  it("com tudo lançado, mostra em quanto fechou", async () => {
    avaliacao("P1", { weight: 100, grade: 7 });
    await abrir();
    expect(notas().getByText("Fechou em")).toBeInTheDocument();
    expect(notas().queryByText("Precisa tirar, na média")).toBeNull();
    expect(notas().queryByText("Com essas notas, fecha em")).toBeNull();
  });

  it("lança a nota com vírgula, uma vez só, e apaga com o campo vazio", async () => {
    tres(null);
    await abrir();
    escrever("Nota de P2", "7,5");
    fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" });
    fireEvent.blur(campo("Nota de P2"));
    await waitFor(() => expect(banco.achar("college_assessments", "P2")!.grade).toBe(7.5));
    await semPressa();
    expect(banco.enviadosPara("college_assessments.update")).toHaveLength(1);
    expect(campo("Nota de P2")).toHaveValue("7,5");
    escrever("Nota de P2", "");
    fireEvent.blur(campo("Nota de P2"));
    await waitFor(() => expect(banco.achar("college_assessments", "P2")!.grade).toBeNull());
  });

  it("voltar ao campo que ainda está gravando não grava de novo", async () => {
    tres(null);
    await abrir();
    escrever("Nota de P2", "7");
    fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" });
    escrever("Nota de Listas", "8");
    fireEvent.blur(campo("Nota de Listas"));
    fireEvent.blur(campo("Nota de P2"));
    await waitFor(() => expect(banco.achar("college_assessments", "Listas")!.grade).toBe(8));
    await semPressa();
    expect(banco.enviadosPara("college_assessments.update")).toHaveLength(2);
  });

  it.each([
    ["11", "A nota vai de 0 a 10."],
    ["abc", "A nota vai de 0 a 10."],
    ["7,55", "A nota tem no máximo uma casa."],
  ])("'%s' não grava, diz o porquê e continua no campo", async (texto, frase) => {
    tres();
    await abrir();
    escrever("Nota de P2", texto);
    fireEvent.blur(campo("Nota de P2"));
    expect(notas().getByText(frase)).toBeInTheDocument();
    expect(campo("Nota de P2")).toHaveValue(texto);
    expect(campo("Nota de P2")).toHaveAttribute("aria-invalid", "true");
    expect(banco.enviados).toEqual([]);
  });

  it("a nota que não gravou continua digitada", async () => {
    banco.falhar["college_assessments.update"] = "XX000";
    tres();
    await abrir();
    escrever("Nota de P2", "9");
    fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" });
    // Sair do campo com o envio a caminho não pode trocar o digitado pela nota que vai voltar atrás.
    fireEvent.blur(campo("Nota de P2"));
    await waitFor(() => expect(banco.enviadosPara("college_assessments.update")).toHaveLength(1));
    await semPressa();
    expect(campo("Nota de P2")).toHaveValue("9");
  });

  it("o mesmo valor escrito de outro jeito no meio do envio também não some", async () => {
    banco.falhar["college_assessments.update"] = "XX000";
    tres();
    await abrir();
    escrever("Nota de P2", "9");
    fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" });
    escrever("Nota de P2", "9,0");
    fireEvent.blur(campo("Nota de P2"));
    await waitFor(() => expect(banco.enviadosPara("college_assessments.update")).toHaveLength(1));
    await semPressa();
    expect(campo("Nota de P2")).toHaveValue("9,0");
  });

  const semAviso = () => {
    expect(notas().queryByText("Não salvou.")).toBeNull();
    expect(campo("Nota de P2")).toHaveAttribute("aria-invalid", "false");
  };

  it.each([
    ["sair do campo", () => fireEvent.blur(campo("Nota de P2"))],
    ["Enter", () => fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" })],
  ])("o aviso de que não salvou sai quando a nova tentativa salva (%s)", async (_como, tentar) => {
    banco.falhar["college_assessments.update"] = "XX000";
    tres(null);
    await abrir();
    escrever("Nota de P2", "7");
    fireEvent.blur(campo("Nota de P2"));
    expect(await notas().findByText("Não salvou.")).toBeInTheDocument();
    delete banco.falhar["college_assessments.update"];
    tentar();
    await waitFor(() => expect(banco.achar("college_assessments", "P2")!.grade).toBe(7));
    await semPressa();
    semAviso();
    expect(campo("Nota de P2")).toHaveValue("7,0");
  });

  it("a falha de um envio que já foi trocado por outro não vira aviso", async () => {
    banco.falhar["college_assessments.update"] = "XX000";
    let soltar = () => {};
    const resposta = new Promise<void>((ok) => (soltar = ok));
    let segurados = 0;
    banco.segurar = (alvo) => (alvo === "college_assessments.update" && segurados++ === 0 ? resposta : undefined);
    tres(null);
    await abrir();
    escrever("Nota de P2", "7");
    fireEvent.keyDown(campo("Nota de P2"), { key: "Enter" });
    await waitFor(() => expect(segurados).toBe(1));
    delete banco.falhar["college_assessments.update"];
    escrever("Nota de P2", "8");
    fireEvent.blur(campo("Nota de P2"));
    await act(async () => soltar());
    await waitFor(() => expect(banco.achar("college_assessments", "P2")!.grade).toBe(8));
    await semPressa();
    semAviso();
    expect(campo("Nota de P2")).toHaveValue("8,0");
  });

  it("acima do limite de faltas reprova mesmo com nota boa; no limite, não", async () => {
    avaliacao("P1", { weight: 100, grade: 10 });
    mudarMateria({ absence_limit: 2 });
    falta("2027-03-10", "19:30", "21:20");
    const tela = await abrir();
    const frase = "Reprova por falta, mesmo com essa nota.";
    expect(notas().queryByText(frase)).toBeNull();
    tela.unmount();
    falta("2027-03-17", "19:30");
    await abrir();
    expect(notas().getByText(frase)).toBeInTheDocument();
  });

  it("acima do limite e sem avaliação, a frase não fala em nota", async () => {
    mudarMateria({ absence_limit: 0 });
    falta("2027-03-10", "19:30");
    await abrir();
    expect(notas().getByText("Reprova por falta.")).toBeInTheDocument();
    expect(notas().queryByText("Reprova por falta, mesmo com essa nota.")).toBeNull();
  });

  it("tocar na avaliação edita, com a matéria travada", async () => {
    tarefa("t1", "P1", "2027-04-07");
    avaliacao("P1", { task_id: "t1", due_date: "2027-04-07" });
    await abrir();
    expect(linhaDe("P1").getByText("07/04")).toBeInTheDocument();
    clicar("P1", notas());
    expect(janela().getByLabelText("Matéria")).toBeDisabled();
    expect(janela().getByLabelText("Peso (%)")).toHaveValue("40");
  });

  it("tarefa cancelada mostra 'cancelada' e volta a valer", async () => {
    tarefa("t1", "P1", "2027-04-07", { status: "cancelado" });
    avaliacao("P1", { task_id: "t1", due_date: "2027-04-07" });
    await abrir();
    expect(linhaDe("P1").getByText("cancelada")).toBeInTheDocument();
    clicar("Voltar a valer", notas());
    await waitFor(() => expect(banco.achar("tasks", "t1")!.status).toBe("a_fazer"));
    await waitFor(() => expect(notas().queryByText("cancelada")).toBeNull());
  });

  it("a que perdeu a tarefa mostra 'sem tarefa'; com nota ou sem data, não", async () => {
    avaliacao("P1", { due_date: "2027-04-28" });
    avaliacao("P2", { due_date: "2027-03-10", grade: 7, weight: 30 });
    avaliacao("P3", { weight: 20 });
    await abrir();
    expect(linhaDe("P1").getByText("sem tarefa")).toBeInTheDocument();
    expect(linhaDe("P2").queryByText("sem tarefa")).toBeNull();
    expect(linhaDe("P3").queryByText("sem tarefa")).toBeNull();
  });

  it("matéria trancada não mostra 'sem tarefa'", async () => {
    mudarMateria({ result: "trancada" });
    avaliacao("P1", { due_date: "2027-04-28" });
    await abrir();
    expect(notas().queryByText("sem tarefa")).toBeNull();
  });

  it("matéria trancada: 'Voltar a valer' desligado diz por quê", async () => {
    mudarMateria({ result: "trancada" });
    tarefa("t1", "P1", "2027-04-28", { status: "cancelado" });
    avaliacao("P1", { task_id: "t1", due_date: "2027-04-28" });
    await abrir();
    expect(notas().getByRole("button", { name: "Voltar a valer" })).toBeDisabled();
    expect(notas().getByText("Destranque a matéria para fazer voltar a valer.")).toBeInTheDocument();
  });

  describe("sair da tela com a nota digitada", () => {
    const nota = () => banco.achar("college_assessments", "P1")?.grade;
    const gravacoes = () => banco.enviadosPara("college_assessments.update");
    const digitarESair = async (texto: string, antes?: () => void) => {
      avaliacao("P1", { grade: 6 });
      const tela = await abrir();
      escrever("Nota de P1", texto);
      antes?.();
      tela.unmount();
      await semPressa();
    };

    it("grava a que é válida e diferente", async () => {
      await digitarESair("8,5");
      expect(nota()).toBe(8.5);
      expect(gravacoes()).toHaveLength(1);
    });

    it.each(["11", "abc", "6,0"])("'%s' não grava", async (texto) => {
      await digitarESair(texto);
      expect(gravacoes()).toHaveLength(0);
    });

    it("o campo vazio não apaga a nota: apagar é sair do campo", async () => {
      await digitarESair("");
      expect(gravacoes()).toHaveLength(0);
      expect(nota()).toBe(6);
    });

    it("a que já está a caminho não vai de novo", async () => {
      await digitarESair("9", () => fireEvent.blur(campo("Nota de P1")));
      expect(gravacoes()).toHaveLength(1);
    });

    it("no StrictMode, montar não grava nada e sair grava uma vez", async () => {
      avaliacao("P1", { grade: 6 });
      const tela = render(
        <StrictMode>
          <MemoryRouter initialEntries={["/fea/materias/contab"]} future={rotas}>
            <Routes>
              <Route path="/fea/materias/:id" element={<MateriaPage />} />
            </Routes>
          </MemoryRouter>
        </StrictMode>,
      );
      await screen.findByRole("region", { name: "Notas" });
      expect(gravacoes()).toHaveLength(0);
      escrever("Nota de P1", "7");
      tela.unmount();
      await semPressa();
      expect(gravacoes()).toHaveLength(1);
    });
  });

  it("'sem data' não sai na fonte mono; a data, sim", async () => {
    avaliacao("P1", { due_date: "2027-04-28" });
    avaliacao("P2", { weight: 30 });
    await abrir();
    expect(linhaDe("P1").getByText("28/04")).toHaveClass("tabular-nums");
    expect(linhaDe("P2").getByText("sem data")).not.toHaveClass("tabular-nums");
  });

  it("projeto concluído: nem prova nova nem voltar a valer, e diz por quê", async () => {
    banco.mudar("projects", "p1", { status: "concluido" });
    tarefa("t1", "P1", "2027-04-07", { status: "cancelado" });
    avaliacao("P1", { task_id: "t1" });
    await abrir();
    expect(screen.getByRole("button", { name: "Nova prova ou entrega" })).toBeDisabled();
    expect(notas().getByRole("button", { name: "Voltar a valer" })).toBeDisabled();
    expect(screen.getByText("Para criar ou fazer voltar a valer, reabra o projeto em Tarefas.")).toBeInTheDocument();
  });

  it("tarefa movida para outro projeto continua em Notas e sai das entregas", async () => {
    banco.semear("projects", { id: "p2", name: "Outro" });
    tarefa("t1", "P1", "2027-05-05", { project_id: "p2", deliverable_id: null });
    avaliacao("P1", { task_id: "t1", grade: 8 });
    await abrir();
    expect(linhaDe("P1").getByText("05/05")).toBeInTheDocument();
    expect(entregas().queryByText("P1")).toBeNull();
  });

  it.each([
    [false, 1],
    [true, 0],
  ])("excluir pergunta da tarefa (apagar junto: %s)", async (junto, sobram) => {
    tarefa("t1", "P1", "2027-04-07");
    avaliacao("P1", { task_id: "t1" });
    await abrir();
    clicar("Excluir P1", notas());
    const caixa = alerta().getByRole("checkbox", { name: "Apagar também a tarefa em Tarefas" });
    expect(caixa).not.toBeChecked();
    if (junto) fireEvent.click(caixa);
    clicar("Excluir avaliação", alerta());
    clicar("Excluir avaliação", alerta());
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(banco.linhas.college_assessments).toHaveLength(0);
    expect(banco.linhas.tasks).toHaveLength(sobram);
    expect(banco.enviadosPara("rpc.college_delete_assessment")).toHaveLength(1);
  });
});

describe("gravação que falha não fecha a janela nem perde o que foi escolhido", () => {
  it("excluir avaliação", async () => {
    banco.falhar["rpc.college_delete_assessment"] = "XX000";
    tarefa("t1", "P1", "2027-04-07");
    avaliacao("P1", { task_id: "t1" });
    await abrir();
    clicar("Excluir P1", notas());
    fireEvent.click(alerta().getByRole("checkbox"));
    clicar("Excluir avaliação", alerta());
    await waitFor(() => expect(banco.enviadosPara("rpc.college_delete_assessment")).toHaveLength(1));
    await semPressa();
    expect(alerta().getByRole("checkbox")).toBeChecked();
    expect(alerta().getByRole("button", { name: "Excluir avaliação" })).toBeEnabled();
  });

  it("desligar 'Vale nota?'", async () => {
    banco.falhar["rpc.college_delete_assessment"] = "XX000";
    tarefa("t1", "P1", "2027-04-07");
    avaliacao("P1", { task_id: "t1" });
    await abrir();
    clicar("P1", notas());
    fireEvent.change(janela().getByLabelText("Nome"), { target: { value: "Prova 1" } });
    fireEvent.click(janela().getByRole("switch"));
    clicar("Salvar", janela());
    await waitFor(() => expect(banco.enviadosPara("rpc.college_delete_assessment")).toHaveLength(1));
    await semPressa();
    expect(janela().getByLabelText("Nome")).toHaveValue("Prova 1");
    expect(janela().getByRole("switch")).not.toBeChecked();
  });

  it("trazer um livro de outra matéria", async () => {
    banco.falhar["notes.update"] = "XX000";
    banco.semear("notes", { id: "l1", kind: "livro", title: "Manual", college_course_id: "micro" });
    await abrir();
    fireEvent.click(await sobre().findByRole("button", { name: "Escolher em Livros" }));
    clicar(/Manual/, janela());
    clicar("Trazer para cá", janela());
    // A confirmação não vira lista enquanto grava.
    expect(janela().getByText("Este livro está em Microeconomia. Trazer para cá?")).toBeInTheDocument();
    await waitFor(() => expect(banco.enviadosPara("notes.update")).toHaveLength(1));
    await semPressa();
    expect(janela().getByRole("button", { name: "Trazer para cá" })).toBeEnabled();
  });
});

describe("no celular", () => {
  const largura = window.innerWidth;
  const medir = (px: number) => Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: px });
  beforeEach(() => void medir(390));
  afterEach(() => void medir(largura));

  it("o digitado e o aviso continuam quando a tabela vira cartões", async () => {
    medir(1024);
    const ouvintes = new Set<() => void>();
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      ...original(query),
      addEventListener: (_tipo: string, ouvir: () => void) => void ouvintes.add(ouvir),
      removeEventListener: (_tipo: string, ouvir: () => void) => void ouvintes.delete(ouvir),
    })) as typeof window.matchMedia;
    try {
      avaliacao("P1");
      avaliacao("P2");
      await abrir();
      expect(notas().getByRole("table")).toBeInTheDocument();
      escrever("Nota de P1", "7,5");
      escrever("Nota de P2", "11");
      fireEvent.blur(campo("Nota de P2"));
      medir(390);
      act(() => ouvintes.forEach((ouvir) => ouvir()));
      expect(notas().queryByRole("table")).toBeNull();
      expect(campo("Nota de P1")).toHaveValue("7,5");
      expect(campo("Nota de P2")).toHaveValue("11");
      expect(notas().getByText("A nota vai de 0 a 10.")).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });

  it("as notas viram cartões, sem tabela", async () => {
    avaliacao("P1", { grade: 6.5 });
    await abrir();
    await waitFor(() => expect(notas().queryByRole("table")).toBeNull());
    expect(notas().getByRole("button", { name: "P1" })).toBeInTheDocument();
    expect(campo("Nota de P1")).toHaveValue("6,5");
  });
});

describe("faltas", () => {
  it("agrupa por dia e apagar o dia tira as duas", async () => {
    falta("2027-03-31", "19:30", "21:20");
    falta("2027-03-10", "21:20");
    await abrir();
    const dias = () => faltasR().getAllByRole("listitem").map((li) => li.textContent);
    expect(dias()).toEqual(["31/03 · noite toda · 2 aulas", "10/03 · 1 aula às 21:20"]);
    // A fonte mono é só do número.
    expect(faltasR().getByText("31/03")).toHaveClass("tabular-nums");
    expect(faltasR().getByText("3 de 9")).toBeInTheDocument();
    expect(faltasR().getByText("Cada quarta tem 2 aulas, então uma noite gasta 2 faltas.")).toBeInTheDocument();
    expect(faltasR().getByText("Limite: 30% de 30 aulas. Se o professor contar diferente, você muda o total.")).toBeInTheDocument();
    clicar("Apagar a falta de 31/03", faltasR());
    await waitFor(() => expect(faltas()).toEqual(["2027-03-10 21:20:00"]));
  });

  it("o segundo toque, já no dia que subiu para o lugar, não apaga outra falta", async () => {
    falta("2027-03-31", "19:30");
    falta("2027-03-10", "21:20");
    await abrir();
    clicar("Apagar a falta de 31/03", faltasR());
    clicar("Apagar a falta de 10/03", faltasR());
    await semPressa();
    expect(faltas()).toEqual(["2027-03-10 21:20:00"]);
    expect(banco.enviadosPara("college_absences.delete")).toHaveLength(1);
  });

  it("em dia da matéria oferece os horários dele, e a marcada não conta de novo", async () => {
    falta("2027-04-14", "19:30");
    await abrir();
    clicar("Marcar falta em outro dia", faltasR());
    expect(campo("Dia")).toHaveValue("2027-04-14");
    expect(janela().queryByText("Não é dia de aula desta matéria.")).toBeNull();
    const marcada = janela().getByRole("checkbox", { name: "19:30 às 21:10 · já marcada" });
    expect(marcada).toBeChecked();
    expect(marcada).toBeDisabled();
    const salvar = janela().getByRole("button", { name: "Marcar falta" });
    expect(salvar).toBeDisabled();
    fireEvent.click(janela().getByRole("checkbox", { name: "21:20 às 23:00" }));
    fireEvent.click(salvar);
    fireEvent.click(salvar);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(banco.enviadosPara("college_absences.upsert")).toHaveLength(1);
    expect(banco.enviadosPara("college_absences.upsert")[0].corpo).toEqual([{ course_id: "contab", day: "2027-04-14", starts_at: "21:20" }]);
  });

  it.each(["2027-04-15", "2027-03-24"])("fora do horário (%s) avisa e deixa marcar", async (dia) => {
    await abrir();
    clicar("Marcar falta em outro dia", faltasR());
    escrever("Dia", dia);
    expect(janela().getByText("Não é dia de aula desta matéria.")).toBeInTheDocument();
    fireEvent.click(janela().getByRole("checkbox", { name: "19:30 às 21:10" }));
    clicar("Marcar falta", janela());
    await waitFor(() => expect(faltas()).toEqual([`${dia} 19:30:00`]));
  });

  it("a falta que não gravou deixa a janela como estava", async () => {
    banco.falhar["college_absences.upsert"] = "XX000";
    await abrir();
    clicar("Marcar falta em outro dia", faltasR());
    fireEvent.click(janela().getByRole("checkbox", { name: "19:30 às 21:10" }));
    clicar("Marcar falta", janela());
    await waitFor(() => expect(banco.enviadosPara("college_absences.upsert")).toHaveLength(1));
    await semPressa();
    expect(janela().getByRole("button", { name: "Marcar falta" })).toBeEnabled();
    expect(janela().getByRole("checkbox", { name: "19:30 às 21:10" })).toBeChecked();
  });

  it("mudar o limite grava absence_limit, e vazio volta para a conta", async () => {
    await abrir();
    clicar("Mudar o limite", faltasR());
    escrever("Limite de faltas", "1,5");
    clicar("Salvar", faltasR());
    expect(faltasR().getByText("O limite é um número inteiro, de 0 para cima.")).toBeInTheDocument();
    expect(campo("Limite de faltas")).toHaveValue("1,5");
    expect(banco.enviados).toEqual([]);
    escrever("Limite de faltas", "12");
    clicar("Salvar", faltasR());
    await waitFor(() => expect(contab().absence_limit).toBe(12));
    expect(await faltasR().findByText("0 de 12")).toBeInTheDocument();
    clicar("Mudar o limite", faltasR());
    expect(campo("Limite de faltas")).toHaveValue("12");
    escrever("Limite de faltas", "");
    clicar("Salvar", faltasR());
    await waitFor(() => expect(contab().absence_limit).toBeNull());
    expect(await faltasR().findByText("0 de 9")).toBeInTheDocument();
  });
});

describe("anotações", () => {
  const onde = () => screen.findByTestId("onde");

  it("em dia de aula cria a página de hoje e vai para o título, uma vez só", async () => {
    await abrir();
    const botao = await anotacoes().findByRole("button", { name: "Anotar a aula de hoje" });
    expect(anotacoes().getByText("Nenhuma anotação ainda.")).toBeInTheDocument();
    fireEvent.click(botao);
    fireEvent.click(botao);
    const texto = (await onde()).textContent;
    expect(banco.linhas.notes).toHaveLength(1);
    const [nova] = banco.linhas.notes;
    expect(nova).toMatchObject({ title: "Contabilidade 14/04/2027", college_course_id: "contab", class_day: "2027-04-14" });
    expect(texto).toBe(`/conhecimento/notas/${nova.id} {"focoNoTitulo":true}`);
  });

  it.each([
    ["nota", "notas"],
    ["conteudo", "aprendizado"],
  ])("a página de hoje que já existe (%s) só é aberta", async (kind, tela) => {
    pagina("n1", "Balanço", { kind, class_day: "2027-04-14" });
    await abrir();
    fireEvent.click(await anotacoes().findByRole("button", { name: "Anotar a aula de hoje" }));
    expect((await onde()).textContent).toBe(`/conhecimento/${tela}/n1 null`);
    expect(banco.linhas.notes).toHaveLength(1);
  });

  it("fora do dia de aula o botão é 'Nova anotação', sem dia", async () => {
    agora("2027-04-15");
    await abrir();
    fireEvent.click(await anotacoes().findByRole("button", { name: "Nova anotação" }));
    await onde();
    expect(banco.linhas.notes[0]).toMatchObject({ title: "Contabilidade 15/04/2027", class_day: null });
  });

  it("cada linha leva à página, da mais recente para trás, com o que ela liga", async () => {
    pagina("n1", "Balanço", { class_day: "2027-03-03" });
    pagina("n2", "Resultado", { class_day: "2027-04-07", kind: "conteudo" });
    banco.semear("notes", { id: "x", kind: "nota", title: "Competência" });
    banco.semear("note_links", { from_note_id: "n2", to_title: "competência" });
    await abrir();
    await anotacoes().findByText("Balanço");
    const [primeira, segunda] = anotacoes().getAllByRole("link");
    expect(primeira).toHaveAttribute("href", "/conhecimento/aprendizado/n2");
    expect(primeira).toHaveTextContent("07/04");
    expect(primeira).toHaveTextContent("Liga a Competência");
    expect(segunda).toHaveAttribute("href", "/conhecimento/notas/n1");
  });

  it("se a leitura delas falha, só a seção mostra o erro", async () => {
    banco.falhar["notes.select"] = "XX000";
    await abrir();
    const botao = await anotacoes().findByRole("button", { name: "Tentar de novo" });
    expect(faltasR().getByText("0 de 9")).toBeInTheDocument();
    pagina("n1", "Balanço");
    delete banco.falhar["notes.select"];
    fireEvent.click(botao);
    expect(await anotacoes().findByText("Balanço")).toBeInTheDocument();
  });
});

describe("provas e entregas", () => {
  const caixa = (titulo: string) => entregas().getByRole("checkbox", { name: `Marcar "${titulo}" como feita` });

  it("abertas primeiro, sem as canceladas, e marcar conclui", async () => {
    tarefa("t1", "Lista 1", "2027-03-10", { status: "feito" });
    tarefa("t2", "Lista 2", "2027-04-20");
    tarefa("t3", "Lista 3", null);
    tarefa("t4", "Lista 4", "2027-04-14");
    tarefa("t5", "Lista 5", "2027-04-01", { status: "cancelado" });
    await abrir();
    expect(entregas().getAllByRole("link").map((l) => l.textContent)).toEqual(["Ver em Tarefas", "Lista 4", "Lista 2", "Lista 3", "Lista 1"]);
    expect(entregas().getByRole("link", { name: "Ver em Tarefas" })).toHaveAttribute("href", "/tarefas/projetos/p1");
    fireEvent.click(caixa("Lista 4"));
    await waitFor(() => expect(banco.achar("tasks", "t4")!.status).toBe("feito"));
  });

  it("o segundo toque, já na que subiu para o lugar, não conclui outra", async () => {
    tarefa("t2", "Lista 2", "2027-04-20");
    tarefa("t4", "Lista 4", "2027-04-14");
    await abrir();
    fireEvent.click(caixa("Lista 4"));
    fireEvent.click(caixa("Lista 2"));
    await semPressa();
    expect(banco.achar("tasks", "t2")!.status).toBe("a_fazer");
    expect(banco.enviadosPara("tasks.update")).toHaveLength(1);
  });

  it("com o banco rápido, o segundo toque logo depois ainda não conclui outra; passado o tempo, a caixa volta", async () => {
    tarefa("t2", "Lista 2", "2027-04-20");
    tarefa("t4", "Lista 4", "2027-04-14");
    await abrir();
    fireEvent.click(caixa("Lista 4"));
    await waitFor(() => expect(banco.achar("tasks", "t4")!.status).toBe("feito"));
    await act(() => new Promise<void>((ok) => setTimeout(ok, 90)));
    expect(caixa("Lista 2")).toBeDisabled();
    fireEvent.click(caixa("Lista 2"));
    await waitFor(() => expect(caixa("Lista 2")).toBeEnabled());
    expect(banco.enviadosPara("tasks.update")).toHaveLength(1);
    expect(banco.achar("tasks", "t2")!.status).toBe("a_fazer");
  });

  it("'Vale nota' abre a janela com o nome, a data e a tarefa", async () => {
    tarefa("t2", "Lista 2", "2027-04-20");
    await abrir();
    await menu('Opções de "Lista 2"', "Vale nota");
    expect(janela().getByLabelText("Nome")).toHaveValue("Lista 2");
    expect(janela().getByLabelText("Data")).toHaveValue("2027-04-20");
    expect(janela().getByRole("switch")).toBeChecked();
    fireEvent.change(janela().getByLabelText("Peso (%)"), { target: { value: "20" } });
    clicar("Salvar", janela());
    await waitFor(() => expect(banco.linhas.college_assessments).toHaveLength(1));
    expect(banco.linhas.college_assessments[0].task_id).toBe("t2");
    expect(banco.linhas.tasks).toHaveLength(1);
  });

  it("a que já vale nota só oferece editar", async () => {
    tarefa("t1", "P1", "2027-05-05");
    avaliacao("P1", { task_id: "t1" });
    await abrir();
    fireEvent.keyDown(entregas().getByRole("button", { name: 'Opções de "P1"' }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: "Editar" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Vale nota" })).toBeNull();
  });

  it("nova prova já vem com a matéria", async () => {
    await abrir();
    clicar("Nova prova ou entrega");
    expect(janela().getByLabelText("Matéria")).toHaveValue("contab");
  });
});

describe("sobre a matéria", () => {
  it("só desenha link http e https, em outra aba", async () => {
    mudarMateria({ professor: "Prof. Exemplo", room: "B-1" });
    banco.linhas.college_courses = banco.linhas.college_courses.map((c) =>
      c.id === "contab"
        ? { ...c, links: [{ label: "Disciplina", url: "https://exemplo.br" }, { label: "Cilada", url: "javascript:alert(1)" }] }
        : c,
    );
    await abrir();
    expect(sobre().getByText("Prof. Exemplo")).toBeInTheDocument();
    expect(sobre().getByText("B-1")).toBeInTheDocument();
    const link = sobre().getByRole("link", { name: "Disciplina" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(sobre().queryByRole("link", { name: "Cilada" })).toBeNull();
  });

  it("link javascript: não é salvo", async () => {
    await abrir();
    await menu("Opções da matéria", "Editar");
    clicar("Acrescentar link", janela());
    fireEvent.change(janela().getByLabelText("Endereço do link 1"), { target: { value: "javascript:alert(1)" } });
    expect(janela().getByText("O link precisa começar com http:// ou https://.")).toBeInTheDocument();
    expect(janela().getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(janela().getByLabelText("Endereço do link 1"), { target: { value: "https://exemplo.br" } });
    clicar("Salvar", janela());
    await waitFor(() => expect(contab().links).toEqual([{ label: "https://exemplo.br", url: "https://exemplo.br" }]));
  });

  it("livro de outra matéria pede confirmação; tirar só desliga", async () => {
    banco.semear("notes", { id: "l1", kind: "livro", title: "Manual", author: "Autor Exemplo", college_course_id: "micro" });
    banco.semear("notes", { id: "l2", kind: "livro", title: "Apostila" });
    await abrir();
    fireEvent.click(await sobre().findByRole("button", { name: "Escolher em Livros" }));
    fireEvent.change(janela().getByLabelText("Buscar livro"), { target: { value: "manu" } });
    expect(janela().queryByRole("button", { name: /Apostila/ })).toBeNull();
    clicar(/Manual/, janela());
    expect(janela().getByText("Este livro está em Microeconomia. Trazer para cá?")).toBeInTheDocument();
    expect(banco.enviados).toEqual([]);
    clicar("Trazer para cá", janela());
    await waitFor(() => expect(banco.achar("notes", "l1")!.college_course_id).toBe("contab"));
    expect(await sobre().findByRole("link", { name: "Manual" })).toHaveAttribute("href", "/conhecimento/livros/l1");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    clicar('Tirar o livro "Manual"', sobre());
    await waitFor(() => expect(banco.achar("notes", "l1")!.college_course_id).toBeNull());
    expect(banco.enviadosPara("notes.delete")).toEqual([]);
  });

  it("livro sem matéria entra direto", async () => {
    banco.semear("notes", { id: "l2", kind: "livro", title: "Apostila" });
    await abrir();
    fireEvent.click(await sobre().findByRole("button", { name: "Escolher em Livros" }));
    clicar(/Apostila/, janela());
    await waitFor(() => expect(banco.achar("notes", "l2")!.college_course_id).toBe("contab"));
  });
});

describe("trancar e excluir", () => {
  it("trancar tira os botões de falta e de prova nova; destrancar devolve", async () => {
    falta("2027-03-31", "19:30");
    await abrir();
    await menu("Opções da matéria", "Trancar");
    await waitFor(() => expect(contab().result).toBe("trancada"));
    expect(screen.getByText("Trancada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nova prova ou entrega" })).toBeNull();
    expect(faltasR().queryByRole("button", { name: "Marcar falta em outro dia" })).toBeNull();
    expect(faltasR().queryByRole("button", { name: "Apagar a falta de 31/03" })).toBeNull();
    await menu("Opções da matéria", "Destrancar");
    await waitFor(() => expect(contab().result).toBe("cursando"));
    expect(await screen.findByRole("button", { name: "Nova prova ou entrega" })).toBeEnabled();
  });

  const FRASE_DO_CONCLUIDO = "Para criar ou fazer voltar a valer, reabra o projeto em Tarefas.";
  const abrirMenuDaMateria = () => fireEvent.keyDown(screen.getByRole("button", { name: "Opções da matéria" }), { key: "Enter" });

  it("projeto concluído: destrancar fica desligado, com a frase", async () => {
    banco.mudar("projects", "p1", { status: "concluido" });
    mudarMateria({ result: "trancada" });
    await abrir();
    expect(screen.getByText(FRASE_DO_CONCLUIDO)).toBeInTheDocument();
    abrirMenuDaMateria();
    const item = await screen.findByRole("menuitem", { name: "Destrancar" });
    expect(item).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(item);
    await semPressa();
    expect(banco.enviados).toEqual([]);
  });

  it("projeto concluído: trancar continua ligado", async () => {
    banco.mudar("projects", "p1", { status: "concluido" });
    await abrir();
    abrirMenuDaMateria();
    expect(await screen.findByRole("menuitem", { name: "Trancar" })).not.toHaveAttribute("aria-disabled");
  });

  it("trancada: sem 'Vale nota' e com 'Voltar a valer' desligado", async () => {
    mudarMateria({ result: "trancada" });
    tarefa("t1", "P1", "2027-04-07", { status: "cancelado" });
    avaliacao("P1", { task_id: "t1" });
    tarefa("t2", "Lista 2", "2027-04-20");
    await abrir();
    expect(notas().getByRole("button", { name: "Voltar a valer" })).toBeDisabled();
    fireEvent.keyDown(entregas().getByRole("button", { name: 'Opções de "Lista 2"' }), { key: "Enter" });
    expect(await screen.findByRole("menuitem", { name: "Editar" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Vale nota" })).toBeNull();
  });

  it("sair da página antes de a exclusão terminar não puxa de volta", async () => {
    let soltar = () => {};
    const resposta = new Promise<void>((ok) => (soltar = ok));
    banco.segurar = (alvo) => (alvo === "college_courses.delete" ? resposta : undefined);
    render(
      <MemoryRouter initialEntries={["/fea/materias/contab"]} future={rotas}>
        <Link to="/outra">sair</Link>
        <Routes>
          <Route path="/fea/materias/:id" element={<MateriaPage />} />
          <Route path="*" element={<Onde />} />
        </Routes>
      </MemoryRouter>,
    );
    await screen.findByRole("region", { name: "Notas" });
    await menu("Opções da matéria", "Excluir");
    clicar("Excluir matéria", alerta());
    fireEvent.click(screen.getByText("sair"));
    expect(screen.getByTestId("onde")).toHaveTextContent("/outra");
    await act(async () => soltar());
    await waitFor(() => expect(banco.linhas.college_courses).toHaveLength(1));
    await semPressa();
    expect(screen.getByTestId("onde")).toHaveTextContent("/outra");
  });

  it("excluir volta para o semestre da matéria", async () => {
    await abrir();
    await menu("Opções da matéria", "Excluir");
    fireEvent.click(alerta().getByRole("button", { name: "Excluir matéria" }));
    expect(await screen.findByTestId("onde")).toHaveTextContent("/fea?semestre=s1");
  });

  it("excluir diz o que some e o que fica, conta uma vez e volta para o semestre", async () => {
    pagina("n1", "Balanço");
    await abrir();
    await menu("Opções da matéria", "Excluir");
    expect(
      alerta().getByText(
        "Somem as faltas, as provas e as notas dela. As tarefas continuam em Tarefas e as anotações no Conhecimento, sem a matéria.",
      ),
    ).toBeInTheDocument();
    const botao = alerta().getByRole("button", { name: "Excluir matéria" });
    expect(botao.className).toContain("bg-destructive-strong");
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect((await screen.findByTestId("onde")).textContent).toBe("/fea?semestre=s1 null");
    expect(banco.enviadosPara("college_courses.delete")).toHaveLength(1);
    expect(banco.linhas.notes).toHaveLength(1);
  });

  it("excluir que falha mantém a janela e a página", async () => {
    banco.falhar["college_courses.delete"] = "XX000";
    await abrir();
    await menu("Opções da matéria", "Excluir");
    clicar("Excluir matéria", alerta());
    await waitFor(() => expect(banco.enviadosPara("college_courses.delete")).toHaveLength(1));
    await semPressa();
    expect(alerta().getByRole("button", { name: "Excluir matéria" })).toBeEnabled();
    expect(screen.queryByTestId("onde")).toBeNull();
  });
});
