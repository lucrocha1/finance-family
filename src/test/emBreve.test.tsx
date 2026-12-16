import { existsSync, readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { NAV_SPACES, SETTINGS_ITEM, emBreveItems, findNavItem } from "@/components/layout/navigation";
import EmBrevePage from "@/pages/EmBreve";

it("mostra o espaço, a tela, o que vem e a fase", () => {
  render(
    <MemoryRouter initialEntries={["/esportes/academia"]}>
      <EmBrevePage />
    </MemoryRouter>,
  );
  const academia = findNavItem("/esportes/academia")!.item;
  expect(screen.getByText("Esportes")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Academia" })).toBeInTheDocument();
  expect(screen.getByText("Em breve")).toBeInTheDocument();
  for (const line of academia.planned ?? []) expect(screen.getByText(line)).toBeInTheDocument();
  expect(screen.getByText("Fase 3 do roteiro")).toBeInTheDocument();
});

it("cada rota em breve mostra a sua própria tela", () => {
  for (const item of emBreveItems()) {
    const { unmount } = render(
      <MemoryRouter initialEntries={[item.path]}>
        <Routes>
          {emBreveItems().map((i) => (
            <Route key={i.path} path={i.path} element={<EmBrevePage />} />
          ))}
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: item.label })).toBeInTheDocument();
    expect(screen.getByText(`Fase ${item.phase} do roteiro`)).toBeInTheDocument();
    unmount();
  }
});

it("Watchlist em breve dentro de Finanças, na Fase 4", () => {
  render(
    <MemoryRouter initialEntries={["/investments/watchlist"]}>
      <EmBrevePage />
    </MemoryRouter>,
  );
  expect(screen.getByText("Finanças")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Watchlist" })).toBeInTheDocument();
  expect(screen.getByText("Fase 4 do roteiro")).toBeInTheDocument();
});

it("rotas em breve saem do mapa e as prontas continuam no App", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  expect(app).toMatch(/import EmBrevePage from "\.\/pages\/EmBreve(\.tsx)?";/);
  expect(app).toMatch(/emBreveItems\(\)\.map\(/);
  const prontas = [...NAV_SPACES.flatMap((s) => s.items), SETTINGS_ITEM].filter((i) => i.status === "pronto");
  for (const item of prontas) expect(app).toContain(`path="${item.path}"`);
});

it("PagePlaceholder saiu, e a cor de ícone vazio que outras telas usam ficou", () => {
  expect(existsSync("src/components/layout/PagePlaceholder.tsx")).toBe(false);
  const css = readFileSync("src/index.css", "utf8");
  expect(css).not.toMatch(/--placeholder-subtitle/);
  // Investimentos e Transações usam no estado vazio.
  expect(css).toMatch(/--placeholder-icon:/);
});
