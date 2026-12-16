import { useNavigate } from "react-router-dom";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

type AccountMenuProps = {
  collapsed: boolean;
  /** Chamado ao escolher um item (no celular, fecha a gaveta). */
  onNavigate?: () => void;
};

const nameFromMetadata = (metadata: Record<string, unknown> | undefined) => {
  if (typeof metadata?.full_name === "string") return metadata.full_name;
  if (typeof metadata?.name === "string") return metadata.name;
  return "";
};

// A conta, no pé do menu lateral: avatar com as iniciais e o nome; Perfil, Configurações e Sair.
export const AccountMenu = ({ collapsed, onNavigate }: AccountMenuProps) => {
  const { profile, user } = useAuth();
  const navigate = useNavigate();

  const displayName = profile?.full_name?.trim() || nameFromMetadata(user?.user_metadata).trim() || "Usuário";
  const initials =
    displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";

  const go = (path: string) => {
    onNavigate?.();
    navigate(path);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/login", { replace: true });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={collapsed ? `Conta: ${displayName}` : undefined}
          className={cn(
            "mx-2 flex items-center gap-3 rounded-full px-2 py-1.5 text-left text-[13px] text-sidebar-foreground/80 transition-colors hover:bg-white/6 hover:text-foreground",
            collapsed ? "justify-center" : "w-[calc(100%-1rem)]",
          )}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
            {initials}
          </span>
          {!collapsed && <span className="truncate">{displayName}</span>}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={collapsed ? "right" : "top"} align={collapsed ? "end" : "start"} className="w-56 rounded-xl border-border bg-card text-card-foreground shadow-2xl">
        <DropdownMenuItem onClick={() => go("/settings")}>Perfil</DropdownMenuItem>
        <DropdownMenuItem onClick={() => go("/settings")}>Configurações</DropdownMenuItem>
        <DropdownMenuSeparator className="bg-border" />
        <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
