import { useMemo, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { ChevronLeft, ChevronRight, Menu } from "lucide-react";

import { FlowMark, FlowWordmark } from "@/components/brand/FlowLogo";
import { Button } from "@/components/ui/button";
import { GlobalSearch } from "@/components/GlobalSearch";
import { AccountMenu } from "@/components/layout/AccountMenu";
import { NotificationsMenu } from "@/components/layout/NotificationsMenu";
import { findNavItem } from "@/components/layout/navigation";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { useAuth } from "@/contexts/AuthContext";
import { useEnsureNotificationsGenerated } from "@/hooks/useEnsureNotificationsGenerated";
import { useNotifications } from "@/hooks/useNotifications";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

// Casca do app. No computador não há barra de cima: o sino fica no topo do menu lateral e a
// conta no pé dele; o título da tela é um h1 só para o leitor de tela. No celular a barra de
// cima continua, com o botão do menu, o título e o sino.
type AppLayoutProps = {
  // Encaixe de um módulo no menu (ex.: o selo do cronômetro): linha própria abaixo do logo no
  // computador; no celular, na barra de cima, antes do sino.
  menuExtra?: (o: { compacto: boolean }) => ReactNode;
};

export const AppLayout = ({ menuExtra }: AppLayoutProps = {}) => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isMobile = useIsMobile();

  const { items: notifications, unreadCount, markAsRead, markAllAsRead, reload: reloadNotifications } = useNotifications(user?.id);
  useEnsureNotificationsGenerated(user?.id, reloadNotifications);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const isCollapsed = !isMobile && collapsed;

  // Barra flutuante: 12px da borda da tela; o conteúdo começa 12px depois dela.
  const sidebarWidth = isCollapsed ? 72 : 240;

  const pageTitle = useMemo(() => findNavItem(pathname)?.item.label ?? "Flow", [pathname]);

  const bell = (side: "right" | "bottom") => (
    <NotificationsMenu
      items={notifications}
      unreadCount={unreadCount}
      onRead={(id) => void markAsRead(id)}
      onReadAll={() => void markAllAsRead()}
      side={side}
    />
  );

  return (
    <div className="min-h-screen">
      <GlobalSearch />
      {isMobile && mobileOpen && (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-30 bg-[hsl(var(--overlay)/0.5)]"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}

      <aside
        className={cn(
          "glass fixed bottom-3 left-3 top-3 z-40 flex flex-col overflow-hidden rounded-xl text-sidebar-foreground transition-all duration-300",
          isMobile ? (mobileOpen ? "translate-x-0" : "-translate-x-[calc(100%+12px)]") : "translate-x-0",
        )}
        style={{ width: isMobile ? "260px" : `${sidebarWidth}px` }}
      >
        <div
          className={cn("relative flex shrink-0 items-center gap-1 px-4", isCollapsed && "flex-col justify-center px-0 pb-3")}
          style={
            isCollapsed
              ? { paddingTop: "calc(0.75rem + env(safe-area-inset-top))" }
              : { paddingTop: "env(safe-area-inset-top)", height: "calc(4rem + env(safe-area-inset-top))" }
          }
        >
          {isCollapsed ? <FlowMark className="h-6 w-auto shrink-0 text-foreground" /> : <FlowWordmark className="h-7 w-auto shrink-0 text-foreground" />}
          {!isMobile && (
            <div className={cn("flex items-center gap-1", isCollapsed ? "mt-1 flex-col" : "ml-auto -mr-1")}>
              {bell("right")}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setCollapsed((prev) => !prev)}
                className="h-8 w-8 rounded-full text-sidebar-foreground/70 hover:bg-white/6 hover:text-foreground"
                aria-label={isCollapsed ? "Expandir sidebar" : "Recolher sidebar"}
              >
                {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </Button>
            </div>
          )}
        </div>

        {!isMobile && menuExtra && (
          <div className={cn("shrink-0 pb-2", isCollapsed ? "flex justify-center px-0" : "px-3")}>{menuExtra({ compacto: isCollapsed })}</div>
        )}

        <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-1">
          <SidebarNav collapsed={isCollapsed} onNavigate={() => setMobileOpen(false)} />
        </nav>

        <div className="shrink-0 pb-3 pt-1" style={{ paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}>
          <AccountMenu collapsed={isCollapsed} onNavigate={() => setMobileOpen(false)} />
        </div>
      </aside>

      <div className="transition-all duration-300" style={{ marginLeft: isMobile ? "0px" : `${sidebarWidth + 24}px` }}>
        {isMobile ? (
          <header
            className="sticky top-0 z-20 flex h-16 items-center justify-between gap-2 bg-background/60 px-3 backdrop-blur-md"
            style={{ paddingTop: "env(safe-area-inset-top)", height: "calc(4rem + env(safe-area-inset-top))" }}
          >
            <div className="flex min-w-0 items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0 text-muted-foreground hover:bg-secondary"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <h1 className="truncate text-lg font-medium text-foreground">{pageTitle}</h1>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {menuExtra?.({ compacto: true })}
              {bell("bottom")}
            </div>
          </header>
        ) : (
          <h1 className="sr-only">{pageTitle}</h1>
        )}

        <main
          className="overflow-y-auto px-4 py-6 sm:px-6"
          style={{ height: isMobile ? "calc(100vh - 4rem - env(safe-area-inset-top))" : "100vh" }}
        >
          <div className="mx-auto w-full max-w-[1400px]">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
