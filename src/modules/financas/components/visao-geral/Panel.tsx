import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

type PanelProps = {
  title: string;
  /** Selo ao lado do título ("DFC", "DRE"). */
  badge?: string;
  /** À direita do título: link ou abas. */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
};

// Moldura dos blocos da Visão geral: painel de vidro com título (h2) e, se houver, selo e ação.
export const Panel = ({ title, badge, aside, className, children }: PanelProps) => {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className={cn("glass-card flex min-w-0 flex-col rounded-xl p-5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="text-sm font-semibold text-foreground">
            {title}
          </h2>
          {badge && (
            <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground">
              {badge}
            </span>
          )}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
};
