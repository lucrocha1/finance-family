import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";

import { TooltipProvider } from "@/components/ui/tooltip";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { id: "u1", user_metadata: {} }, profile: { full_name: "Ana Teste" } }),
}));
vi.mock("@/hooks/useNotifications", () => ({
  useNotifications: () => ({ items: [], unreadCount: 0, markAsRead: vi.fn(), markAllAsRead: vi.fn(), reload: vi.fn() }),
}));
vi.mock("@/hooks/useEnsureNotificationsGenerated", () => ({ useEnsureNotificationsGenerated: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));
vi.mock("@/components/GlobalSearch", () => ({ GlobalSearch: () => null }));

import { AppLayout } from "@/components/layout/AppLayout";

const renderLayout = (menuExtra?: (o: { compacto: boolean }) => React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <TooltipProvider>
        <Routes>
          <Route element={<AppLayout menuExtra={menuExtra} />}>
            <Route path="/dashboard" element={<p>conteúdo</p>} />
          </Route>
        </Routes>
      </TooltipProvider>
    </MemoryRouter>,
  );

describe("AppLayout: encaixe do menu", () => {
  it("mostra o que o menuExtra devolve, com compacto falso no menu aberto", () => {
    renderLayout(({ compacto }) => <span>selo {String(compacto)}</span>);
    expect(screen.getByText("selo false")).toBeInTheDocument();
  });

  it("sem menuExtra, não mostra nada a mais", () => {
    renderLayout();
    expect(screen.queryByText(/selo/)).toBeNull();
  });
});
