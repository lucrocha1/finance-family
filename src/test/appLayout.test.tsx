import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

const mobile = vi.hoisted(() => ({ value: false }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", user_metadata: {} }, profile: { full_name: "Ana Teste" } }),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ items: [], unreadCount: 0, markAsRead: vi.fn(), markAllAsRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock("@/hooks/useEnsureNotificationsGenerated", () => ({ useEnsureNotificationsGenerated: vi.fn() }));
vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => mobile.value }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));
vi.mock("@/components/GlobalSearch", () => ({ GlobalSearch: () => null }));

import { AppLayout } from "@/components/layout/AppLayout";

const renderLayout = () =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <TooltipProvider>
        <Routes>
          <Route element={<AppLayout />}>
            <Route path="/dashboard" element={<p>conteúdo</p>} />
          </Route>
        </Routes>
      </TooltipProvider>
    </MemoryRouter>,
  );

describe("AppLayout no computador", () => {
  beforeEach(() => { mobile.value = false; });

  it("não tem barra de cima; o título fica só para o leitor de tela", () => {
    renderLayout();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Visão geral" })).toHaveClass("sr-only");
  });

  it("o sino e a conta ficam no menu lateral", () => {
    renderLayout();
    const menu = screen.getByRole("complementary");
    expect(within(menu).getByRole("button", { name: "Notificações" })).toBeInTheDocument();
    expect(within(menu).getByRole("button", { name: /Ana Teste/ })).toBeInTheDocument();
  });

  it("abrir a conta mostra Perfil, Configurações e Sair", () => {
    renderLayout();
    const conta = within(screen.getByRole("complementary")).getByRole("button", { name: /Ana Teste/ });
    // O jsdom não tem PointerEvent; o Radix também abre o menu pelo teclado.
    fireEvent.keyDown(conta, { key: "Enter" });
    expect(screen.getByRole("menuitem", { name: "Sair" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Perfil" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Configurações" })).toBeInTheDocument();
    // No menu aberto (e na gaveta do celular) a lista abre para cima, sem sair da tela.
    expect(screen.getByRole("menu")).toHaveAttribute("data-side", "top");
  });
});

describe("AppLayout no celular", () => {
  beforeEach(() => { mobile.value = true; });

  it("tem barra de cima com o menu, o título visível e o sino", () => {
    renderLayout();
    const barra = screen.getByRole("banner");
    expect(within(barra).getByRole("button", { name: "Abrir menu" })).toBeInTheDocument();
    const titulo = within(barra).getByRole("heading", { level: 1, name: "Visão geral" });
    expect(titulo).not.toHaveClass("sr-only");
    expect(within(barra).getByRole("button", { name: "Notificações" })).toBeInTheDocument();
  });
});
