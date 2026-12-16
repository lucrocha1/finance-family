import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Botão para sair do vazio: "+ Nova transação", "Limpar filtro". */
  action?: ReactNode;
  /** Seção vazia dentro de uma tela. Sem ele, é a lista principal da tela vazia. */
  compact?: boolean;
  className?: string;
};

// Lista ou seção sem nada: ícone, o que falta e o que fazer.
export const EmptyState = ({ icon: Icon, title, description, action, compact = false, className }: EmptyStateProps) => (
  <div
    className={cn(
      "flex flex-col items-center justify-center rounded-xl border border-dashed border-border text-center",
      compact ? "gap-1.5 px-4 py-6" : "min-h-[300px] gap-2 bg-secondary/20 px-6 py-12",
      className,
    )}
  >
    <Icon
      aria-hidden="true"
      strokeWidth={1.5}
      className={compact ? "mb-1 h-8 w-8 text-muted-foreground" : "mb-2 h-12 w-12 text-[hsl(var(--placeholder-icon))]"}
    />
    <p className={compact ? "text-sm text-muted-foreground" : "text-lg font-semibold text-foreground"}>{title}</p>
    {description && <p className="text-sm text-muted-foreground">{description}</p>}
    {action && <div className={compact ? "mt-2" : "mt-3"}>{action}</div>}
  </div>
);
