import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CartaoMetrica } from "@/modules/habitos/components/CartaoMetrica";
import { GraficoDaSemana } from "@/modules/habitos/components/GraficoDaSemana";
import { SessaoDialog } from "@/modules/habitos/components/SessaoDialog";
import { SessoesDoDia } from "@/modules/habitos/components/SessoesDoDia";
import type { MetricEntry } from "@/modules/habitos/lib/tipos";

// O jsdom não tem ResizeObserver, que o ResponsiveContainer do Recharts usa.
class ResizeObserverDeTeste {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal("ResizeObserver", ResizeObserverDeTeste);

beforeEach(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

const local = (d: number, h: number, min: number, mes = 11) => new Date(2026, mes, d, h, min);
const AGORA = local(18, 15, 0).getTime();

const registro = (p: Partial<MetricEntry> & { id: string }): MetricEntry => ({
  metric: "trabalho",
  day: "2026-12-18",
  started_at: null,
  ended_at: null,
  planned_minutes: null,
  value: null,
  created_at: local(18, 8, 0).toISOString(),
  ...p,
});

const sessao = (id: string, de: Date, ate: Date | null, extra: Partial<MetricEntry> = {}) =>
  registro({ id, started_at: de.toISOString(), ended_at: ate ? ate.toISOString() : null, ...extra });

// Monta e deixa o Radix terminar o que agenda ao abrir (foco, presença) dentro do act.
const montar = async (ui: React.ReactElement) => {
  render(ui);
  await act(async () => {});
};
const agir = (fn: () => void) => act(async () => fn());

describe("CartaoMetrica", () => {
  it("mostra o total de hoje e o ▶ liga", async () => {
    const onLigar = vi.fn();
    render(
      <CartaoMetrica metrica="trabalho" totalHojeSeg={8100} rodando={null} agoraMs={AGORA} onLigar={onLigar} onParar={vi.fn()} />,
    );
    expect(screen.getByText("2h15 hoje")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ligar Trabalho" }));
    expect(onLigar).toHaveBeenCalledTimes(1);
  });

  it("rodando mostra o tempo corrido e o ■ para", async () => {
    const onParar = vi.fn();
    const r = sessao("a", local(18, 14, 0), null);
    render(
      <CartaoMetrica metrica="trabalho" totalHojeSeg={0} rodando={r} agoraMs={AGORA} onLigar={vi.fn()} onParar={onParar} />,
    );
    expect(screen.getByText("1:00:00")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ligar Trabalho" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Parar Trabalho" }));
    expect(onParar).toHaveBeenCalledTimes(1);
  });

  it("a ação substitui os botões", () => {
    render(
      <CartaoMetrica
        metrica="meditacao"
        totalHojeSeg={600}
        rodando={null}
        agoraMs={AGORA}
        onLigar={vi.fn()}
        onParar={vi.fn()}
        acao={<a href="/habitos/meditar">Meditar</a>}
      />,
    );
    expect(screen.getByRole("link", { name: "Meditar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Ligar|Parar/ })).toBeNull();
  });
});

describe("GraficoDaSemana", () => {
  const dias = Array.from({ length: 7 }, (_, i) => ({
    dia: `2026-12-${String(14 + i).padStart(2, "0")}`,
    trabalho: 3600 * i,
    estudo: 0,
    meditacao: 600,
  }));

  it("rotula os dias de segunda a domingo e marca o escolhido", () => {
    render(<GraficoDaSemana dias={dias} diaEscolhido="2026-12-16" onEscolherDia={vi.fn()} />);
    const botoes = screen.getAllByRole("button");
    expect(botoes).toHaveLength(7);
    expect(botoes[0]).toHaveTextContent(/seg/);
    expect(botoes[6]).toHaveTextContent(/dom/);
    expect(botoes[2]).toHaveAttribute("aria-pressed", "true");
    expect(botoes[0]).toHaveAttribute("aria-pressed", "false");
  });

  it("tem legenda com as três métricas", () => {
    render(<GraficoDaSemana dias={dias} diaEscolhido="2026-12-16" onEscolherDia={vi.fn()} />);
    const legenda = screen.getByRole("list", { name: "Legenda" });
    expect(legenda).toHaveTextContent("Trabalho");
    expect(legenda).toHaveTextContent("Estudo");
    expect(legenda).toHaveTextContent("Meditação");
  });

  it("tocar no rótulo escolhe o dia", async () => {
    const onEscolherDia = vi.fn();
    render(<GraficoDaSemana dias={dias} diaEscolhido="2026-12-16" onEscolherDia={onEscolherDia} />);
    fireEvent.click(screen.getByRole("button", { name: /qui/ }));
    expect(onEscolherDia).toHaveBeenCalledWith("2026-12-17");
  });
});

describe("SessoesDoDia", () => {
  const fechada = sessao("f", local(18, 9, 0), local(18, 12, 10));
  const recente = sessao("r", local(18, 14, 2), local(18, 14, 32), { metric: "estudo" });
  const aberta = sessao("o", local(18, 14, 40), null);
  const mao = registro({ id: "m", metric: "meditacao", value: 15 });

  it("mostra horário e duração da sessão fechada", () => {
    render(
      <SessoesDoDia dia="2026-12-18" registros={[fechada]} agoraMs={AGORA} onEditar={vi.fn()} onApagar={vi.fn()} onAdicionar={vi.fn()} />,
    );
    expect(screen.getByText("09:00 – 12:10")).toBeInTheDocument();
    expect(screen.getByText("3h10")).toBeInTheDocument();
  });

  it("ordena do início mais recente e deixa o lançado à mão por último; aberto diz rodando", () => {
    render(
      <SessoesDoDia
        dia="2026-12-18"
        registros={[mao, fechada, recente, aberta]}
        agoraMs={AGORA}
        onEditar={vi.fn()}
        onApagar={vi.fn()}
        onAdicionar={vi.fn()}
      />,
    );
    const linhas = screen.getAllByRole("listitem");
    expect(linhas).toHaveLength(4);
    expect(linhas[0]).toHaveTextContent("rodando");
    expect(linhas[0]).toHaveTextContent("20 min");
    expect(linhas[1]).toHaveTextContent("14:02 – 14:32");
    expect(linhas[2]).toHaveTextContent("09:00 – 12:10");
    expect(linhas[3]).toHaveTextContent("lançado à mão");
    expect(linhas[3]).toHaveTextContent("15 min");
  });

  it("vazio mostra Nada neste dia", () => {
    render(
      <SessoesDoDia dia="2026-12-18" registros={[]} agoraMs={AGORA} onEditar={vi.fn()} onApagar={vi.fn()} onAdicionar={vi.fn()} />,
    );
    expect(screen.getByText("Nada neste dia")).toBeInTheDocument();
  });

  it("editar e adicionar chamam os callbacks", async () => {
    const onEditar = vi.fn();
    const onAdicionar = vi.fn();
    render(
      <SessoesDoDia dia="2026-12-18" registros={[fechada]} agoraMs={AGORA} onEditar={onEditar} onApagar={vi.fn()} onAdicionar={onAdicionar} />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Editar/ }));
    expect(onEditar).toHaveBeenCalledWith(fechada);
    fireEvent.click(screen.getByRole("button", { name: /Lançar/ }));
    expect(onAdicionar).toHaveBeenCalledTimes(1);
  });

  it("apagar pede confirmação antes", async () => {
    const onApagar = vi.fn();
    render(
      <SessoesDoDia dia="2026-12-18" registros={[fechada]} agoraMs={AGORA} onEditar={vi.fn()} onApagar={onApagar} onAdicionar={vi.fn()} />,
    );
    await agir(() => fireEvent.click(screen.getByRole("button", { name: /Apagar/ })));
    expect(onApagar).not.toHaveBeenCalled();
    const dialogo = await screen.findByRole("alertdialog");
    await agir(() => fireEvent.click(within(dialogo).getByRole("button", { name: "Apagar" })));
    expect(onApagar).toHaveBeenCalledWith("f");
  });
});

describe("SessaoDialog", () => {
  const aberto = { aberto: true, onFechar: vi.fn(), agoraMs: AGORA };
  const mudarHora = (rotulo: string, valor: string) =>
    fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

  it("edita início e fim da sessão fechada", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    expect(screen.getByLabelText("Início")).toHaveValue("09:00");
    expect(screen.getByLabelText("Fim")).toHaveValue("12:10");
    mudarHora("Início", "09:30");
    mudarHora("Fim", "11:00");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({
      started_at: local(18, 9, 30).toISOString(),
      ended_at: local(18, 11, 0).toISOString(),
    });
  });

  it("fim antes do início passa para o dia seguinte e é recusado se cair no futuro", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    mudarHora("Fim", "08:00");
    expect(screen.getByText("Não dá para marcar no futuro.")).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("recusa horário no futuro", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    mudarHora("Fim", "16:00");
    expect(screen.getByText("Não dá para marcar no futuro.")).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("sessão que cruzou a meia-noite continua válida", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = registro({
      id: "n",
      day: "2026-12-17",
      started_at: local(17, 23, 0).toISOString(),
      ended_at: local(18, 1, 0).toISOString(),
    });
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-17" outras={[]} onSalvar={onSalvar} />);
    expect(screen.getByLabelText("Início")).toHaveValue("23:00");
    expect(screen.getByLabelText("Fim")).toHaveValue("01:00");
    expect(screen.queryByText("O fim tem que ser depois do início.")).toBeNull();
    mudarHora("Fim", "02:00");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({ ended_at: local(18, 2, 0).toISOString() });
  });

  it("cronômetro esquecido de um dia para o outro se corrige no dia do início", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("e", local(17, 9, 0), local(18, 8, 0), { day: "2026-12-17" });
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-17" outras={[]} onSalvar={onSalvar} />);
    mudarHora("Fim", "18:00");
    expect(screen.queryByText("Não dá para marcar no futuro.")).toBeNull();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({ ended_at: local(17, 18, 0).toISOString() });
  });

  it("sessão rodando edita só o início", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("o", local(18, 14, 0), null);
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    expect(screen.queryByLabelText("Fim")).toBeNull();
    mudarHora("Início", "13:30");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({ started_at: local(18, 13, 30).toISOString() });
  });

  it("avisa a sobreposição mas deixa salvar", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 10, 0));
    const outra = sessao("x", local(18, 10, 30), local(18, 11, 30), { metric: "estudo" });
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[outra]} onSalvar={onSalvar} />);
    expect(screen.queryByText("Esta sessão encosta em outra.")).toBeNull();
    mudarHora("Fim", "11:00");
    expect(screen.getByText("Esta sessão encosta em outra.")).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledTimes(1);
  });

  it("registro lançado à mão edita a duração em value", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = registro({ id: "m", value: 75 });
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    expect(screen.getByLabelText("Horas")).toHaveValue(1);
    expect(screen.getByLabelText("Minutos")).toHaveValue(15);
    fireEvent.change(screen.getByLabelText("Minutos"), { target: { value: "30" } });
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({ value: 90 });
  });

  it("fica aberto quando salvar devolve false", async () => {
    const onFechar = vi.fn();
    const onSalvar = vi.fn().mockResolvedValue(false);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(
      <SessaoDialog aberto onFechar={onFechar} agoraMs={AGORA} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />,
    );
    mudarHora("Fim", "12:30");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    await waitFor(() => expect(onSalvar).toHaveBeenCalled());
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("fecha quando salvar devolve true", async () => {
    const onFechar = vi.fn();
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(
      <SessaoDialog aberto onFechar={onFechar} agoraMs={AGORA} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />,
    );
    mudarHora("Fim", "12:30");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    await waitFor(() => expect(onFechar).toHaveBeenCalled());
    expect(onSalvar).toHaveBeenCalledTimes(1);
  });

  it("salvar sem mudar nada fecha sem chamar onSalvar", async () => {
    const onFechar = vi.fn();
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", local(18, 9, 0), local(18, 12, 10));
    await montar(
      <SessaoDialog aberto onFechar={onFechar} agoraMs={AGORA} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />,
    );
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("lançar 2h de estudo salva value 120", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    await montar(<SessaoDialog {...aberto} modo="lancar" dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    const salvar = screen.getByRole("button", { name: "Salvar" });
    expect(salvar).toBeDisabled();
    await agir(() => fireEvent.click(screen.getByRole("combobox", { name: "Métrica" })));
    const estudo = await screen.findByRole("option", { name: "Estudo" });
    await agir(() => fireEvent.click(estudo));
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: "2" } });
    expect(salvar).toBeEnabled();
    await agir(() => fireEvent.click(salvar));
    expect(onSalvar).toHaveBeenCalledWith({ metric: "estudo", day: "2026-12-18", value: 120 });
  });

  it("lançar recusa dia no futuro", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    await montar(<SessaoDialog {...aberto} modo="lancar" dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    fireEvent.change(screen.getByLabelText("Dia"), { target: { value: "2026-12-19" } });
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: "1" } });
    expect(screen.getByText("Não dá para lançar num dia futuro.")).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });
  it("lançar recusa dia vazio", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    await montar(<SessaoDialog {...aberto} modo="lancar" dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    fireEvent.change(screen.getByLabelText("Dia"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: "1" } });
    expect(screen.getByText("Escolha o dia.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it.each([
    ["0", "0", "A duração tem que ser maior que zero."],
    ["-1", "30", "Use números inteiros, sem sinal."],
    ["0", "1.5", "Use números inteiros, sem sinal."],
    ["1", "75", "Os minutos vão de 0 a 59."],
  ])("lançar recusa duração %sh %smin", async (h, m, msg) => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    await montar(<SessaoDialog {...aberto} modo="lancar" dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: h } });
    fireEvent.change(screen.getByLabelText("Minutos"), { target: { value: m } });
    expect(screen.getByText(msg)).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("salvar sem mexer não regrava os horários", async () => {
    const onFechar = vi.fn();
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", new Date(2026, 11, 18, 9, 0, 30), new Date(2026, 11, 18, 12, 10, 45));
    await montar(
      <SessaoDialog aberto onFechar={onFechar} agoraMs={AGORA} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />,
    );
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
    expect(onFechar).toHaveBeenCalled();
  });

  it("muda só o fim e mantém o início original", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("f", new Date(2026, 11, 18, 9, 0, 30), new Date(2026, 11, 18, 12, 10, 45));
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    mudarHora("Fim", "12:30");
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).toHaveBeenCalledWith({ ended_at: local(18, 12, 30).toISOString() });
  });

  it("sessão rodando recusa início no futuro", async () => {
    const onSalvar = vi.fn().mockResolvedValue(true);
    const r = sessao("o", local(18, 14, 0), null);
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[]} onSalvar={onSalvar} />);
    mudarHora("Início", "16:00");
    expect(screen.getByText("Não dá para marcar no futuro.")).toBeInTheDocument();
    await agir(() => fireEvent.click(screen.getByRole("button", { name: "Salvar" })));
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("o aviso de sobreposição é um status", async () => {
    const r = sessao("f", local(18, 9, 0), local(18, 10, 0));
    const outra = sessao("x", local(18, 9, 30), local(18, 11, 30), { metric: "estudo" });
    await montar(<SessaoDialog {...aberto} modo="editar" registro={r} dia="2026-12-18" outras={[outra]} onSalvar={vi.fn()} />);
    expect(screen.getByRole("status")).toHaveTextContent("Esta sessão encosta em outra.");
  });
});
