import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { NAV_SPACES, SETTINGS_ITEM, findNavItem, spaceEntryPath, type NavItem, type NavSpace } from "./navigation";

type SidebarNavProps = {
  collapsed: boolean;
  /** Chamado ao clicar numa tela (no celular, fecha a gaveta). */
  onNavigate?: () => void;
};

const rowBase = "mx-2 flex items-center gap-3 rounded-full px-3 py-2 text-[13px] transition-colors duration-200";
const activeRow = "bg-primary font-medium text-primary-foreground";
const readyRow = "text-sidebar-foreground/80 hover:bg-white/[0.06] hover:text-foreground";
// Telas que ainda não existem: texto apagado, para separar o que já funciona do que vem.
const soonRow = "text-faint hover:bg-white/[0.06] hover:text-foreground";

const hasReadyItem = (space: NavSpace) => space.items.some((item) => item.status === "pronto");

// Menu lateral por espaços, a partir do mapa (navigation.ts).
// Aberto: um espaço de cada vez mostra as suas telas. Recolhido: só o ícone de cada espaço.
export const SidebarNav = ({ collapsed, onNavigate }: SidebarNavProps) => {
  const { pathname, key: navigationKey } = useLocation();
  const current = findNavItem(pathname);
  const currentSpaceId = current?.space?.id ?? null;
  const [openSpaceId, setOpenSpaceId] = useState<string | null>(currentSpaceId);

  // A cada navegação, o espaço da tela atual fica aberto. Vale também para ir de novo à
  // mesma tela (pelo Ctrl+K, por exemplo): o endereço não muda, mas a chave da navegação muda.
  useEffect(() => {
    setOpenSpaceId(currentSpaceId);
  }, [navigationKey, currentSpaceId]);

  const isCurrent = (item: NavItem) => current?.item.path === item.path;

  const itemLink = (item: NavItem, label: string, indented: boolean) => {
    const active = isCurrent(item);
    return (
      <Link
        key={item.path}
        to={item.path}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          rowBase,
          indented && "ml-6 py-1.5",
          active ? activeRow : item.status === "pronto" ? readyRow : soonRow,
        )}
      >
        <item.icon strokeWidth={1.6} className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </Link>
    );
  };

  const collapsedLink = (key: string, label: string, to: string, Icon: NavItem["icon"], active: boolean, ready: boolean) => (
    <Tooltip key={key}>
      <TooltipTrigger asChild>
        <Link
          to={to}
          onClick={onNavigate}
          aria-label={label}
          // "page" só quando o link leva à própria tela atual; senão é o espaço atual ("true").
          aria-current={active ? (to === current?.item.path ? "page" : "true") : undefined}
          className={cn(rowBase, "justify-center", active ? activeRow : ready ? readyRow : soonRow)}
        >
          <Icon strokeWidth={1.6} className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </TooltipTrigger>
      <TooltipContent side="right" className="border-border bg-card text-card-foreground">
        {label}
      </TooltipContent>
    </Tooltip>
  );

  const spaceRow = (space: NavSpace) => {
    if (collapsed) {
      return collapsedLink(space.id, space.label, spaceEntryPath(space), space.icon, currentSpaceId === space.id, hasReadyItem(space));
    }

    if (space.items.length === 1) return itemLink(space.items[0], space.label, false);

    const open = openSpaceId === space.id;
    const containsCurrent = currentSpaceId === space.id;
    return (
      <div key={space.id}>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpenSpaceId(open ? null : space.id)}
          className={cn(
            rowBase,
            "w-[calc(100%-1rem)] text-left",
            containsCurrent ? "font-medium text-foreground hover:bg-white/[0.06]" : hasReadyItem(space) ? readyRow : soonRow,
          )}
        >
          <space.icon strokeWidth={1.6} className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate">{space.label}</span>
          <ChevronDown
            className={cn("h-3.5 w-3.5 shrink-0 transition-transform duration-200", open && "rotate-180")}
            aria-hidden="true"
          />
        </button>
        {open && <div className="mt-0.5 space-y-0.5">{space.items.map((item) => itemLink(item, item.label, true))}</div>}
      </div>
    );
  };

  const settingsActive = isCurrent(SETTINGS_ITEM);

  return (
    <>
      <div className="space-y-1">{NAV_SPACES.map(spaceRow)}</div>

      <div className="mx-3 my-3 h-px bg-white/[0.06]" />

      <div className="mt-auto space-y-1">
        {collapsed
          ? collapsedLink(SETTINGS_ITEM.path, SETTINGS_ITEM.label, SETTINGS_ITEM.path, SETTINGS_ITEM.icon, settingsActive, true)
          : itemLink(SETTINGS_ITEM, SETTINGS_ITEM.label, false)}
      </div>
    </>
  );
};
