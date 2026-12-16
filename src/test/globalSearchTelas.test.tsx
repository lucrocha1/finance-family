import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { vi } from "vitest";

// O banco responde vazio: aqui só interessa o grupo "Telas", que não depende dele.
vi.mock("@/integrations/supabase/client", () => {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.ilike = () => chain;
  chain.limit = () => Promise.resolve({ data: [] });
  return { supabase: { from: () => chain } };
});

import { GlobalSearch } from "@/components/GlobalSearch";
import { NAV_SPACES } from "@/components/layout/navigation";

const Where = () => <p data-testid="where">{useLocation().pathname}</p>;

const openAndType = (text: string) => {
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <GlobalSearch />
      <Where />
    </MemoryRouter>,
  );
  fireEvent.keyDown(window, { key: "k", ctrlKey: true });
  fireEvent.change(screen.getByPlaceholderText(/Buscar telas/), { target: { value: text } });
};

it("Ctrl+K e uma letra já mostram telas", () => {
  openAndType("a");
  expect(screen.getByText("Telas")).toBeInTheDocument();
  expect(screen.queryByText("Digite ao menos 2 caracteres")).toBeNull();
});

it("acha tela sem acento e leva até ela", async () => {
  openAndType("acad");
  const academia = screen.getByRole("button", { name: /Academia/ });
  expect(academia).toHaveTextContent("Esportes · em breve");
  fireEvent.click(academia);
  expect(screen.getByTestId("where")).toHaveTextContent("/esportes/academia");
});

it("Enter abre a primeira tela achada", () => {
  openAndType("acad");
  fireEvent.keyDown(screen.getByPlaceholderText(/Buscar telas/), { key: "Enter" });
  expect(screen.getByTestId("where")).toHaveTextContent("/esportes/academia");
});

it("Enter sem nada achado não sai do lugar", () => {
  openAndType("zzzz");
  fireEvent.keyDown(screen.getByPlaceholderText(/Buscar telas/), { key: "Enter" });
  expect(screen.getByTestId("where")).toHaveTextContent("/dashboard");
});

it("tela pronta não diz em breve", () => {
  openAndType("transacoes");
  const transacoes = screen.getByRole("button", { name: /Transações/ });
  expect(transacoes).toHaveTextContent("Finanças");
  expect(transacoes).not.toHaveTextContent("em breve");
});

it("aberto e vazio, diz o que dá para buscar", () => {
  openAndType("");
  expect(screen.getByText("Digite o nome de uma tela, transação, cartão, dívida ou meta")).toBeInTheDocument();
  expect(screen.queryByText("Digite ao menos 2 caracteres")).toBeNull();
});

it("o nome antigo acha a tela: dashboard leva à Visão geral", () => {
  // A busca abre em /dashboard; por isso o teste olha o botão, não o endereço.
  openAndType("dashboard");
  expect(screen.getByRole("button", { name: /Visão geral/ })).toHaveTextContent("Finanças");
});

it("o nome de um espaço mostra todas as telas dele", () => {
  openAndType("financas");
  const financas = NAV_SPACES.find((s) => s.label === "Finanças")!;
  // Lê os botões uma vez: getByRole com nome, por tela, recalcula o nome de todos e passa de 5 s com a máquina ocupada.
  const nomes = screen.getAllByRole("button").map((b) => b.textContent ?? "");
  for (const item of financas.items) {
    expect(nomes).toEqual(expect.arrayContaining([expect.stringContaining(item.label)]));
  }
});

it("sem tela nem dado, diz que não achou", async () => {
  openAndType("zzzz");
  expect(await screen.findByText("Nada encontrado")).toBeInTheDocument();
});

it("CLAUDE.md cita o mapa", () => {
  expect(readFileSync("CLAUDE.md", "utf8")).toContain("src/components/layout/navigation.ts");
});
