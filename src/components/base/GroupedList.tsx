import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

export type GroupedSection<T> = {
  id: string;
  title: string;
  items: T[];
  /** `destructive` pinta o título de vermelho (ex.: o que está vencido). */
  tone?: "default" | "destructive";
  collapsible?: boolean;
  defaultCollapsed?: boolean;
  footer?: ReactNode;
  /** Texto no lugar do número de itens (ex.: "2/5"). */
  count?: string;
  /** Texto apagado depois da contagem (ex.: o prazo). */
  hint?: ReactNode;
  /** No fim da linha do título (ex.: um botão de editar). */
  action?: ReactNode;
};

type GroupedListProps<T> = {
  sections: GroupedSection<T>[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  className?: string;
};

const titleClass = (tone: GroupedSection<unknown>["tone"]) =>
  cn("text-xs font-semibold uppercase tracking-wider", tone === "destructive" ? "text-destructive" : "text-muted-foreground");

const Section = <T,>({
  section,
  getKey,
  renderItem,
}: { section: GroupedSection<T> } & Pick<GroupedListProps<T>, "getKey" | "renderItem">) => {
  const [collapsed, setCollapsed] = useState(section.collapsible ? !!section.defaultCollapsed : false);
  const label = `${section.title} · ${section.count ?? section.items.length}`;
  const bodyId = `grouped-${section.id}`;

  return (
    <section aria-label={section.title} className="space-y-2">
      <div className="flex items-center gap-2">
        {section.collapsible ? (
          <button
            type="button"
            aria-expanded={!collapsed}
            aria-controls={bodyId}
            onClick={() => setCollapsed((c) => !c)}
            className={cn("flex items-center gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", titleClass(section.tone))}
          >
            <ChevronDown aria-hidden="true" className={cn("h-3.5 w-3.5 transition-transform", collapsed && "-rotate-90")} />
            {label}
          </button>
        ) : (
          <h3 className={titleClass(section.tone)}>{label}</h3>
        )}
        {section.hint && <span className="text-xs text-faint">{section.hint}</span>}
        {section.action && <div className="ml-auto">{section.action}</div>}
      </div>
      {!collapsed && (
        <div id={bodyId} className="space-y-2">
          {section.items.map((item) => (
            <div key={getKey(item)}>{renderItem(item)}</div>
          ))}
          {section.footer}
        </div>
      )}
    </section>
  );
};

// Lista em seções com título e contagem ("ATRASADAS · 1"). Seção vazia não aparece.
export const GroupedList = <T,>({ sections, getKey, renderItem, className }: GroupedListProps<T>) => (
  <div className={cn("space-y-5", className)}>
    {sections
      .filter((s) => s.items.length > 0)
      .map((s) => (
        <Section key={s.id} section={s} getKey={getKey} renderItem={renderItem} />
      ))}
  </div>
);
