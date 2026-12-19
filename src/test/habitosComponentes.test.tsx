import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

import { HabitoLinha } from "@/modules/habitos/components/HabitoLinha";
import { ListaDeHabitos } from "@/modules/habitos/components/ListaDeHabitos";
import { NovoHabitoInput } from "@/modules/habitos/components/NovoHabitoInput";
import { QuadroDeHabitos } from "@/modules/habitos/components/QuadroDeHabitos";
import type { Habit, HabitDay } from "@/modules/habitos/lib/tipos";

// 2026-12-18 é sexta-feira.
const HOJE = "2026-12-18";

const habito = (p: Partial<Habit> = {}): Habit => ({
  id: "h1",
  name: "Ler",
  weekdays: [1, 2, 3, 4, 5, 6, 7],
  part_of_day: "manha",
  position: 0,
  metric: null,
  link_path: null,
  archived_at: null,
  created_at: "2026-12-01T10:00:00Z",
  ...p,
});

const dia = (habit_id: string, status: HabitDay["status"]): HabitDay => ({ id: `d-${habit_id}`, habit_id, day: HOJE, status });

describe("HabitoLinha", () => {
  const linha = (h: Habit, situacao: "a_fazer" | "fazendo" | "feito", extra: Partial<Parameters<typeof HabitoLinha>[0]> = {}) =>
    render(<HabitoLinha habito={h} situacao={situacao} onAlternar={() => {}} onAbrir={() => {}} {...extra} />);

  it("o círculo é um checkbox e chama onAlternar", () => {
    const onAlternar = vi.fn();
    linha(habito(), "a_fazer", { onAlternar });
    const c = screen.getByRole("checkbox", { name: "Marcar Ler como feito" });
    expect(c).toHaveAttribute("aria-checked", "false");
    fireEvent.click(c);
    expect(onAlternar).toHaveBeenCalledOnce();
  });

  it("feito fica marcado e riscado", () => {
    linha(habito(), "feito");
    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("Ler")).toHaveClass("line-through");
  });

  it("Meditar só no hábito de meditação; Anotar só com link", () => {
    const onMeditar = vi.fn();
    const { unmount } = linha(habito(), "a_fazer");
    expect(screen.queryByRole("button", { name: "Meditar" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Anotar" })).toBeNull();
    unmount();
    linha(habito({ metric: "meditacao", link_path: "/notas" }), "a_fazer", { onMeditar });
    fireEvent.click(screen.getByRole("button", { name: "Meditar" }));
    expect(onMeditar).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Anotar" })).toBeInTheDocument();
  });
});

describe("ListaDeHabitos", () => {
  const habitos = [
    habito({ id: "a", name: "Ler" }),
    habito({ id: "b", name: "Correr" }),
    habito({ id: "c", name: "Aula", weekdays: [1, 4] }),
  ];
  const lista = (onMarcar = vi.fn()) => {
    render(<ListaDeHabitos habitos={habitos} dias={[dia("a", "feito")]} hoje={HOJE} onMarcar={onMarcar} onAbrir={() => {}} />);
    return onMarcar;
  };

  it("mostra feitos/total na parte do dia e os dias em Fora de hoje", () => {
    lista();
    expect(screen.getByText("Manhã · 1/2")).toBeInTheDocument();
    expect(screen.getByText("Fora de hoje · 1")).toBeInTheDocument();
    expect(screen.getByText("seg · qui")).toBeInTheDocument();
  });

  it("marcar chama onMarcar com feito, e desmarcar com a_fazer", () => {
    const onMarcar = lista();
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Correr como feito" }));
    expect(onMarcar).toHaveBeenCalledWith(habitos[1], "feito");
    fireEvent.click(screen.getByRole("checkbox", { name: "Marcar Ler como feito" }));
    expect(onMarcar).toHaveBeenCalledWith(habitos[0], "a_fazer");
  });
});

describe("QuadroDeHabitos", () => {
  const fakeDt = () => {
    const store: Record<string, string> = {};
    return { setData: (k: string, v: string) => void (store[k] = v), getData: (k: string) => store[k] ?? "", effectAllowed: "", dropEffect: "" };
  };
  const habitos = [habito({ id: "a", name: "Ler" }), habito({ id: "c", name: "Aula", weekdays: [1, 4] })];

  it("tem as colunas com os tons e só os hábitos de hoje", () => {
    render(<QuadroDeHabitos habitos={habitos} dias={[]} hoje={HOJE} onMarcar={() => {}} onAbrir={() => {}} />);
    expect(screen.getByRole("region", { name: "A fazer" })).toHaveAttribute("data-tone", "warning");
    expect(screen.getByRole("region", { name: "Fazendo" })).toHaveAttribute("data-tone", "data");
    expect(screen.getByRole("region", { name: "Feito" })).toHaveAttribute("data-tone", "success");
    expect(screen.getByText("Ler")).toBeInTheDocument();
    expect(screen.queryByText("Aula")).toBeNull();
    expect(screen.getByText("Manhã")).toBeInTheDocument();
  });

  it("soltar em Fazendo chama onMarcar(h, fazendo)", () => {
    const onMarcar = vi.fn();
    render(<QuadroDeHabitos habitos={habitos} dias={[]} hoje={HOJE} onMarcar={onMarcar} onAbrir={() => {}} />);
    const dataTransfer = fakeDt();
    const card = screen.getByText("Ler").closest("[draggable]")!;
    const col = screen.getByRole("region", { name: "Fazendo" });
    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.dragOver(col, { dataTransfer });
    fireEvent.drop(col, { dataTransfer });
    expect(onMarcar).toHaveBeenCalledWith(habitos[0], "fazendo");
  });
});

describe("NovoHabitoInput", () => {
  it("Enter cria com o nome sem espaços nas pontas e limpa", async () => {
    const onCriar = vi.fn().mockResolvedValue(undefined);
    render(<NovoHabitoInput onCriar={onCriar} />);
    const campo = screen.getByPlaceholderText("Novo hábito");
    fireEvent.change(campo, { target: { value: "  Alongar " } });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(onCriar).toHaveBeenCalledWith("Alongar");
    await vi.waitFor(() => expect(campo).toHaveValue(""));
  });

  it("só espaços não cria; Esc fecha", () => {
    const onCriar = vi.fn();
    const onFechar = vi.fn();
    render(<NovoHabitoInput onCriar={onCriar} onFechar={onFechar} />);
    const campo = screen.getByPlaceholderText("Novo hábito");
    fireEvent.change(campo, { target: { value: "   " } });
    fireEvent.keyDown(campo, { key: "Enter" });
    expect(onCriar).not.toHaveBeenCalled();
    fireEvent.keyDown(campo, { key: "Escape" });
    expect(onFechar).toHaveBeenCalled();
  });
});
