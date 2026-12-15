import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";

// Sem família, estar logado basta: nada de passar por /setup-family.
const auth = vi.hoisted(() => ({ state: { loading: false, user: null as null | { id: string } } }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth.state }));

import { ProtectedRoute, PublicAuthRoute } from "@/components/auth/ProtectedRoute";

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<PublicAuthRoute><p>tela de login</p></PublicAuthRoute>} />
        <Route path="/dashboard" element={<ProtectedRoute><p>conteúdo</p></ProtectedRoute>} />
        <Route path="/setup-family" element={<p>setup de família</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  auth.state = { loading: false, user: null };
});

it("logado vê a tela direto", () => {
  auth.state = { loading: false, user: { id: "u1" } };
  renderAt("/dashboard");
  expect(screen.getByText("conteúdo")).toBeInTheDocument();
});

it("sem usuário vai para o login", () => {
  renderAt("/dashboard");
  expect(screen.getByText("tela de login")).toBeInTheDocument();
});

it("logado no login vai para o Dashboard", () => {
  auth.state = { loading: false, user: { id: "u1" } };
  renderAt("/login");
  expect(screen.getByText("conteúdo")).toBeInTheDocument();
});
