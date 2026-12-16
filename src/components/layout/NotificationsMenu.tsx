import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { NotificationRow, NotificationSeverity } from "@/hooks/useNotifications";
import { notificationLink } from "@/lib/notificationLink";
import { cn } from "@/lib/utils";

type NotificationsMenuProps = {
  items: NotificationRow[];
  unreadCount: number;
  onRead: (id: string) => void;
  onReadAll: () => void;
  /** Lado em que a lista abre: à direita no menu lateral, embaixo na barra do celular. */
  side?: "right" | "bottom";
  className?: string;
};

const dotClass = (sev: NotificationSeverity) =>
  sev === "danger" ? "bg-destructive" : sev === "warning" ? "bg-warning" : sev === "celebrate" ? "bg-success" : "bg-info";

// O sino: os avisos mais recentes, com marcar como lido e o link de cada um.
export const NotificationsMenu = ({ items, unreadCount, onRead, onReadAll, side = "bottom", className }: NotificationsMenuProps) => {
  const navigate = useNavigate();
  const label = unreadCount > 0 ? `Notificações, ${unreadCount} não lidas` : "Notificações";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sidebar-foreground/70 transition-colors hover:bg-white/6 hover:text-foreground",
            className,
          )}
        >
          <Bell className="h-4 w-4" aria-hidden="true" />
          {unreadCount > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side={side}
        align={side === "right" ? "start" : "end"}
        className="w-96 max-w-[calc(100vw-1.5rem)] rounded-xl border-border bg-card p-2 text-card-foreground shadow-2xl"
      >
        <div className="flex items-center justify-between px-2 py-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Notificações</span>
          {unreadCount > 0 && (
            <button type="button" onClick={onReadAll} className="text-xs font-semibold text-foreground hover:underline">
              Marcar todas
            </button>
          )}
        </div>
        {items.length === 0 ? (
          <div className="px-3 py-8 text-center text-sm text-muted-foreground">Sem notificações por enquanto</div>
        ) : (
          <div className="max-h-96 space-y-1 overflow-y-auto">
            {items.slice(0, 12).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onRead(item.id);
                  const to = notificationLink(item);
                  if (to) navigate(to);
                }}
                className={cn("flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left hover:bg-secondary", item.read_at && "opacity-60")}
              >
                <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", dotClass(item.severity))} />
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm text-foreground", item.read_at ? "font-normal" : "font-semibold")}>{item.title}</p>
                  {item.body && <p className="line-clamp-2 text-xs text-muted-foreground">{item.body}</p>}
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {new Date(item.created_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
