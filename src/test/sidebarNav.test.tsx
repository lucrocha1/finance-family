import { readFileSync } from "node:fs";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { SidebarNav } from "@/components/layout/SidebarNav";
import { TooltipProvider } from "@/components/ui/tooltip";

const renderAt = (path: string, collapsed = false) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TooltipProvider>
        <SidebarNav collapsed={collapsed} />
      </TooltipProvider>
    </MemoryRouter>,
  );

const link = (name: string) => screen.getByRole("link", { name });

it("em /transactions, Finanças vem aberta e Transações é a atual", () => {
  renderAt("/transactions");
  expect(link("Transações")).toHaveAttribute("aria-current", "page");
  expect(link("Visão geral")).not.toHaveAttribute("aria-current");
  expect(screen.queryByRole("link", { name: "Academia" })).toBeNull();
});

it("clicar num espaço abre as telas dele e fecha o outro", () => {
  renderAt("/transactions");
  fireEvent.click(screen.getByRole("button", { name: "Esportes" }));
  expect(link("Academia")).toHaveAttribute("href", "/esportes/academia");
  expect(screen.queryByRole("link", { name: "Transações" })).toBeNull();
  expect(screen.getByRole("button", { name: "Esportes" })).toHaveAttribute("aria-expanded", "true");
});

it("em /cards/abc, Cartões é a atual", () => {
  renderAt("/cards/abc");
  expect(link("Cartões")).toHaveAttribute("aria-current", "page");
});

it("em /metas/revisoes, só Revisões é a atual", () => {
  renderAt("/metas/revisoes");
  expect(link("Revisões")).toHaveAttribute("aria-current", "page");
  expect(link("Metas do ano")).not.toHaveAttribute("aria-current");
});

it("espaço de uma tela só é link direto", () => {
  renderAt("/transactions");
  expect(link("Hoje")).toHaveAttribute("href", "/hoje");
  expect(screen.queryByRole("button", { name: "Hoje" })).toBeNull();
});

it("tela em breve aparece apagada", () => {
  renderAt("/transactions");
  expect(link("Transações").className).not.toMatch(/text-faint/);
  fireEvent.click(screen.getByRole("button", { name: "Esportes" }));
  expect(link("Academia").className).toMatch(/text-faint/);
});

it("recolhido mostra só os espaços e leva à primeira tela pronta", () => {
  renderAt("/transactions", true);
  expect(link("Finanças")).toHaveAttribute("href", "/dashboard");
  expect(link("Finanças")).toHaveAttribute("aria-current", "page");
  expect(link("Esportes")).toHaveAttribute("href", "/esportes/academia");
  expect(screen.queryByText("Transações")).toBeNull();
});

it("Configurações fica no pé", () => {
  renderAt("/transactions");
  expect(link("Configurações")).toHaveAttribute("href", "/settings");
});

it("AppLayout usa o mapa", () => {
  const layout = readFileSync("src/components/layout/AppLayout.tsx", "utf8");
  expect(layout).toMatch(/import \{ SidebarNav \} from "@\/components\/layout\/SidebarNav";/);
  expect(layout).toMatch(/findNavItem\(pathname\)/);
  expect(layout).not.toMatch(/MAIN_ITEMS|EXTRA_ITEMS|BOTTOM_ITEMS/);
});
