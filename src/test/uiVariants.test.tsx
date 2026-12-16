import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

describe("componentes no padrão Flow", () => {
  it("botões são pílula; apagar usa o vermelho forte", () => {
    render(<><Button>Salvar</Button><Button variant="destructive">Apagar</Button></>);
    expect(screen.getByText("Salvar").className).toMatch(/rounded-full/);
    expect(screen.getByText("Apagar").className).toMatch(/bg-destructive-strong/);
  });
  it.each(["warning", "pending", "info", "success"] as const)("selo %s não usa amarelo, azul nem verde-esmeralda", (v) => {
    render(<Badge variant={v}>{v}</Badge>);
    expect(screen.getByText(v).className).not.toMatch(/amber|blue|emerald|dark:/);
  });
  it.each(["warning", "pending"] as const)("selo %s é amarelo (token warning)", (v) => {
    render(<Badge variant={v}>{v}</Badge>);
    expect(screen.getByText(v).className).toMatch(/text-warning/);
  });
  it("selo info é ciano (dado)", () => {
    render(<Badge variant="info">i</Badge>);
    expect(screen.getByText("i").className).toMatch(/text-data/);
  });
  it("progresso é ciano", () => {
    const { container } = render(<Progress value={40} />);
    expect(container.querySelector("[style*='translateX']")?.className).toMatch(/bg-data/);
  });
  it("aviso (sonner) usa os tokens, não o vermelho da paleta", () => {
    // O app avisa só pelo sonner; o toast do Radix saiu com a limpeza do Lovable.
    expect(readFileSync("src/components/ui/sonner.tsx", "utf8")).not.toMatch(/red-\d/);
  });
});
