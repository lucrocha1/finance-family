import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PainelHabito } from "@/modules/habitos/components/PainelHabito";
import type { Habit, HabitDay } from "@/modules/habitos/lib/tipos";

// 2026-12-18 é sexta; a grade vai de 2026-11-23 a 2026-12-20.
const habito: Habit = {
  id: "h1", name: "Ler a Bíblia", weekdays: [1, 2, 3, 4, 5], part_of_day: "manha", position: 0,
  metric: null, link_path: null, archived_at: null, created_at: "2026-11-01T10:00:00",
};
const dias: HabitDay[] = [{ id: "d1", habit_id: "h1", day: "2026-12-15", status: "feito" }];

function montar(h: Partial<Habit> = {}, extra: Record<string, unknown> = {}) {
  const props = {
    habito: { ...habito, ...h } as Habit | null,
    dias, hoje: "2026-12-18",
    onChange: vi.fn().mockResolvedValue(true),
    onMarcar: vi.fn(), onArquivar: vi.fn(), onDesarquivar: vi.fn(), onApagar: vi.fn(), onFechar: vi.fn(),
    contarFeitos: vi.fn().mockResolvedValue(12),
    ...extra,
  };
  render(<PainelHabito {...(props as React.ComponentProps<typeof PainelHabito>)} />);
  return props;
}

describe("PainelHabito", () => {
  it("nome vazio volta o anterior sem salvar; novo nome grava aparado; igual não grava", () => {
    const p = montar();
    const campo = screen.getByLabelText("Nome") as HTMLInputElement;
    expect(campo).toHaveAttribute("maxLength", "80");
    fireEvent.change(campo, { target: { value: "   " } });
    fireEvent.blur(campo);
    expect(campo.value).toBe("Ler a Bíblia");
    fireEvent.change(campo, { target: { value: "Ler a Bíblia" } });
    fireEvent.blur(campo);
    expect(p.onChange).not.toHaveBeenCalled();
    fireEvent.change(campo, { target: { value: "  Ler Salmos " } });
    fireEvent.blur(campo);
    expect(p.onChange).toHaveBeenCalledTimes(1);
    expect(p.onChange).toHaveBeenCalledWith({ name: "Ler Salmos" });
  });

  it("trocar a parte do dia chama onChange", () => {
    const p = montar();
    fireEvent.click(screen.getByRole("button", { name: "Tarde" }));
    expect(p.onChange).toHaveBeenCalledWith({ part_of_day: "tarde" });
  });

  it("alternar um dia grava os dias normalizados", () => {
    const p = montar();
    fireEvent.click(screen.getByRole("button", { name: "sáb" }));
    expect(p.onChange).toHaveBeenCalledWith({ weekdays: [1, 2, 3, 4, 5, 6] });
    fireEvent.click(screen.getByRole("button", { name: "ter" }));
    expect(p.onChange).toHaveBeenLastCalledWith({ weekdays: [1, 3, 4, 5] });
  });

  it("não desmarca o último dia", () => {
    const p = montar({ weekdays: [3] });
    expect(screen.getByRole("button", { name: "qua" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "qua" }));
    expect(p.onChange).not.toHaveBeenCalled();
  });

  it("Todo dia grava os sete dias", () => {
    const p = montar();
    fireEvent.click(screen.getByRole("button", { name: "Todo dia" }));
    expect(p.onChange).toHaveBeenCalledWith({ weekdays: [1, 2, 3, 4, 5, 6, 7] });
  });

  it("Liga com: Meditação e Nenhuma; se o hook recusa, continua o anterior", async () => {
    const p = montar({}, { onChange: vi.fn().mockResolvedValue(false) });
    fireEvent.click(screen.getByRole("button", { name: "Meditação" }));
    expect(p.onChange).toHaveBeenCalledWith({ metric: "meditacao" });
    await waitFor(() => expect(screen.getByRole("button", { name: "Nenhuma" })).toHaveAttribute("aria-pressed", "true"));
    expect(screen.getByRole("button", { name: "Meditação" })).toHaveAttribute("aria-pressed", "false");
  });

  it("Liga com Nenhuma grava metric null", () => {
    const p = montar({ metric: "meditacao" });
    fireEvent.click(screen.getByRole("button", { name: "Nenhuma" }));
    expect(p.onChange).toHaveBeenCalledWith({ metric: null });
  });

  it("Anotar abre mostra a tela escolhida do mapa", () => {
    montar({ link_path: "/aprendizado/biblia" });
    expect(screen.getByRole("combobox", { name: "Anotar abre" })).toBeInTheDocument();
    montar();
    expect(screen.getAllByText("Nenhuma tela").length).toBeGreaterThan(0);
  });

  it("a grade: dia faltou alterna para feito, feito volta a fazer, fora não é botão", () => {
    const p = montar();
    fireEvent.click(screen.getByRole("button", { name: "14/12 não feito" }));
    expect(p.onMarcar).toHaveBeenCalledWith("2026-12-14", "feito");
    const feito = screen.getByRole("button", { name: "15/12 feito" });
    expect(feito).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(feito);
    expect(p.onMarcar).toHaveBeenLastCalledWith("2026-12-15", "a_fazer");
    expect(screen.queryByRole("button", { name: /^19\/12/ })).toBeNull();
    expect(screen.getByText("1 de 20 nas últimas 4 semanas")).toBeInTheDocument();
  });

  it("Arquivar e Desarquivar seguem archived_at", () => {
    const a = montar();
    fireEvent.click(screen.getByRole("button", { name: "Arquivar" }));
    expect(a.onArquivar).toHaveBeenCalledTimes(1);
  });

  it("hábito arquivado mostra Desarquivar", () => {
    const p = montar({ archived_at: "2026-12-10T10:00:00" });
    expect(screen.queryByRole("button", { name: "Arquivar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Desarquivar" }));
    expect(p.onDesarquivar).toHaveBeenCalledTimes(1);
  });

  it("Apagar confirma com o número de dias feitos e só então apaga", async () => {
    const p = montar();
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    const dialogo = await screen.findByRole("alertdialog");
    expect(within(dialogo).getByText("Apagar o hábito e os 12 dias feitos dele? Não dá para desfazer.")).toBeInTheDocument();
    expect(p.onApagar).not.toHaveBeenCalled();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Apagar" }));
    expect(p.onApagar).toHaveBeenCalledTimes(1);
  });

  it("Apagar sem conseguir contar usa o texto sem número", async () => {
    montar({}, { contarFeitos: vi.fn().mockResolvedValue(null) });
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText("Apagar o hábito e os dias feitos dele? Não dá para desfazer.")).toBeInTheDocument();
  });

  it("Apagar com 1 e com 0 dias feitos", async () => {
    const um = montar({}, { contarFeitos: vi.fn().mockResolvedValue(1) });
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText("Apagar o hábito e o 1 dia feito dele? Não dá para desfazer.")).toBeInTheDocument();
    expect(um.onApagar).not.toHaveBeenCalled();
  });

  it("Apagar com 0 dias feitos", async () => {
    montar({}, { contarFeitos: vi.fn().mockResolvedValue(0) });
    fireEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(await screen.findByText("Apagar o hábito? Não dá para desfazer.")).toBeInTheDocument();
  });
});
