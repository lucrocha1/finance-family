import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type PageHeaderProps = {
  /** Só em tela de detalhe (o nome da dívida, por exemplo): o título da tela já está no cabeçalho do app (h1). */
  title?: string;
  description?: ReactNode;
  /** Botões da tela, à direita. */
  actions?: ReactNode;
  /** O que vem logo abaixo: abas, filtros. */
  children?: ReactNode;
  className?: string;
};

// Topo de uma tela: descrição, ações e, embaixo, abas ou filtros.
export const PageHeader = ({ title, description, actions, children, className }: PageHeaderProps) => (
  <header className={cn("flex flex-col gap-4", className)}>
    {(title || description || actions) && (
      <div className="flex flex-wrap items-start justify-between gap-3">
        {(title || description) && (
          <div className="min-w-0 space-y-1">
            {title && <h2 className="truncate text-xl font-semibold text-foreground">{title}</h2>}
            {description && <p className="text-sm text-muted-foreground">{description}</p>}
          </div>
        )}
        {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    )}
    {children}
  </header>
);
