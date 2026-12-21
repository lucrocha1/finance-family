import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { GrupoDialog } from "@/modules/financas/components/orcamento/GrupoDialog";
import { LimiteDialog } from "@/modules/financas/components/orcamento/LimiteDialog";
import { mesDe } from "@/modules/financas/lib/agenda";
import { historico, mediaDe3Meses } from "@/modules/financas/lib/orcamento";

import { HOJE, dados } from "./orcamentoFixture";

// As janelas do Orçamento: o limite de uma categoria e o grupo de categorias.
const dez = mesDe(HOJE);
const d = dados();
const medias = mediaDe3Meses(d, dez);
const mediaDe = (id: string) => medias.get(id) ?? 0;
const historicoDe = (id: string) => historico(d, dez, HOJE, id);
const mercado = { id: "mercado", name: "Mercado" };

// O jsdom não tem estes dois, que a lista do Radix usa.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.scrollIntoView ??= () => {};
});

describe("LimiteDialog", () => {
  const abrir = (over: Partial<Parameters<typeof LimiteDialog>[0]> = {}) => {
    const onSalvar = vi.fn(async () => true);
    const onTirar = vi.fn(async () => true);
    render(
      <LimiteDialog
        open
        onOpenChange={vi.fn()}
        categoria={mercado}
        livres={[]}
        limiteAtual={1200}
        mes={dez}
        mediaDe={mediaDe}
        historicoDe={historicoDe}
        onSalvar={onSalvar}
        onTirar={onTirar}
        {...over}
      />,
    );
    return { onSalvar, onTirar };
  };

  it("editar: o valor, a média e as barras; usar a média e salvar", async () => {
    const { onSalvar } = abrir();
    expect(screen.getByRole("heading", { name: "Limite de Mercado" })).toBeInTheDocument();
    expect(screen.getByLabelText("Limite por mês")).toHaveValue("R$\u00a01.200,00");
    expect(screen.getByText("Média dos últimos 3 meses: R$ 1.148,20")).toBeInTheDocument();
    for (const r of ["set", "out", "nov", "dez até hoje"]) expect(screen.getByText(r)).toBeInTheDocument();
    expect(screen.getByText("Vale de dezembro de 2026 em diante, até você mudar. Os meses que já passaram continuam com o limite que tinham.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Usar a média" }));
    expect(screen.getByLabelText("Limite por mês")).toHaveValue("R$\u00a01.148,20");
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalledWith("mercado", 1148.2));
  });

  it("valor zero não salva", () => {
    const { onSalvar } = abrir({ limiteAtual: null });
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    expect(screen.getByText("Informe o limite")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Tirar o limite" })).toBeNull();
  });

  it("tirar o limite pede confirmação", async () => {
    const { onTirar } = abrir();
    fireEvent.click(screen.getByRole("button", { name: "Tirar o limite" }));
    const confirmar = await screen.findByRole("alertdialog");
    expect(within(confirmar).getByText("Tirar o limite de Mercado?")).toBeInTheDocument();
    expect(within(confirmar).getByText("Deixa de valer a partir de dezembro de 2026; os meses anteriores ficam como estão.")).toBeInTheDocument();
    fireEvent.click(within(confirmar).getByRole("button", { name: "Tirar o limite" }));
    await waitFor(() => expect(onTirar).toHaveBeenCalledWith("mercado"));
  });

  it("novo: escolher a categoria entre as livres", async () => {
    const { onSalvar } = abrir({ categoria: null, limiteAtual: null, livres: [{ id: "farmacia", name: "Farmácia" }, { id: "presentes", name: "Presentes" }] });
    expect(screen.getByRole("heading", { name: "Novo limite" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Limite por mês"), { target: { value: "R$ 80,00" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    expect(screen.getByText("Escolha a categoria")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("combobox", { name: "Categoria" }));
    fireEvent.click(await screen.findByRole("option", { name: "Farmácia" }));
    expect(screen.getByText("Média dos últimos 3 meses: R$ 71,20")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Salvar limite" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalledWith("farmacia", 80));
  }, 15000);
});

describe("GrupoDialog", () => {
  const categorias = [
    { id: "lazer", name: "Lazer" },
    { id: "roupas", name: "Roupas" },
    { id: "cuidados", name: "Cuidados pessoais" },
    { id: "presentes", name: "Presentes" },
    { id: "restaurantes", name: "Restaurantes" },
    { id: "viagens", name: "Viagens" },
  ];
  const mediasGrupo: Record<string, number> = { lazer: 402.1, roupas: 380, cuidados: 186.3, presentes: 48 };
  const abrir = (grupo: Parameters<typeof GrupoDialog>[0]["grupo"]) => {
    const onSalvar = vi.fn(async () => true);
    const onExcluir = vi.fn(async () => true);
    render(
      <GrupoDialog
        open
        onOpenChange={vi.fn()}
        grupo={grupo}
        categorias={categorias}
        grupoDe={new Map([["lazer", { id: "g1", name: "Lazer & Cuidados" }], ["roupas", { id: "g1", name: "Lazer & Cuidados" }], ["cuidados", { id: "g1", name: "Lazer & Cuidados" }], ["viagens", { id: "g2", name: "Férias" }]])}
        comLimiteProprio={new Set(["restaurantes"])}
        mediaDe={(id) => mediasGrupo[id] ?? 0}
        mes={dez}
        onSalvar={onSalvar}
        onExcluir={onExcluir}
      />,
    );
    return { onSalvar, onExcluir };
  };
  const g1 = { id: "g1", name: "Lazer & Cuidados", teto: 1000, categorias: ["lazer", "roupas", "cuidados"] };
  const marcadas = () => screen.getAllByRole("button", { pressed: true }).map((b) => b.textContent);

  it("editar: o que já está, a média das marcadas, os selos e salvar", async () => {
    const { onSalvar } = abrir(g1);
    expect(screen.getByRole("heading", { name: "Editar grupo" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nome")).toHaveValue("Lazer & Cuidados");
    expect(screen.getByLabelText("Teto por mês")).toHaveValue("R$\u00a01.000,00");
    expect(screen.getByText("Média dos últimos 3 meses das marcadas: R$ 968,40")).toBeInTheDocument();
    expect(marcadas().map((t) => t?.split("média")[0])).toEqual(["Lazer", "Roupas", "Cuidados pessoais"]);
    expect(screen.getByText("em Férias")).toBeInTheDocument();
    expect(screen.getByText("tem limite próprio")).toBeInTheDocument();
    expect(screen.getByText("O teto vale de dezembro de 2026 em diante, até você mudar.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Presentes/ }));
    expect(screen.getByText("Média dos últimos 3 meses das marcadas: R$ 1.016,40")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Presentes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar grupo" }));
    await waitFor(() => expect(onSalvar).toHaveBeenCalledWith({ nome: "Lazer & Cuidados", teto: 1000, categorias: ["lazer", "roupas", "cuidados"] }));
  });

  it("validações", () => {
    const { onSalvar } = abrir(g1);
    for (const nome of ["Lazer", "Roupas", "Cuidados pessoais"]) fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${nome}`) }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar grupo" }));
    expect(screen.getByText("Marque pelo menos uma categoria")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "  " } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar grupo" }));
    expect(screen.getByText("Dê um nome ao grupo")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
  });

  it("novo: teto obrigatório e o botão Criar grupo", () => {
    const { onSalvar } = abrir(null);
    expect(screen.getByRole("heading", { name: "Novo grupo" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Casa" } });
    fireEvent.click(screen.getByRole("button", { name: /^Presentes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Criar grupo" }));
    expect(screen.getByText("Informe o teto")).toBeInTheDocument();
    expect(onSalvar).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Excluir grupo" })).toBeNull();
  });

  it("excluir pede confirmação", async () => {
    const { onExcluir } = abrir(g1);
    fireEvent.click(screen.getByRole("button", { name: "Excluir grupo" }));
    const confirmar = await screen.findByRole("alertdialog");
    expect(within(confirmar).getByText("As categorias voltam ao limite próprio de cada uma. Nenhuma transação é apagada.")).toBeInTheDocument();
    fireEvent.click(within(confirmar).getByRole("button", { name: "Excluir grupo" }));
    await waitFor(() => expect(onExcluir).toHaveBeenCalled());
  });
});
