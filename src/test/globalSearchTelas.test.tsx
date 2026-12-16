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

it("CLAUDE.md cita o mapa", () => {
  expect(readFileSync("CLAUDE.md", "utf8")).toContain("src/components/layout/navigation.ts");
});
