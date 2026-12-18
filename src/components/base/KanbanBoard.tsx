import { useRef, useState, type DragEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

// Cor da coluna, pelo significado (regras do design system): amarelo = pendente, ciano = em andamento, verde = feito.
export type KanbanTone = "neutral" | "warning" | "data" | "success";

export type KanbanColumn<T> = {
  id: string;
  title: string;
  hint?: ReactNode;
  tone?: KanbanTone;
  items: T[];
};

// Classes escritas por inteiro, para o Tailwind achar no código.
const TONE: Record<KanbanTone, { column: string; dot: string; count: string; target: string }> = {
  neutral: { column: "", dot: "bg-muted-foreground", count: "bg-white/5 text-faint", target: "bg-white/10 ring-1 ring-border" },
  warning: {
    column: "bg-warning/5 border-warning/20 border-t-2 border-t-warning/70",
    dot: "bg-warning",
    count: "bg-warning/15 text-warning",
    target: "bg-warning/10 ring-1 ring-warning/50",
  },
  data: {
    column: "bg-data/5 border-data/20 border-t-2 border-t-data/70",
    dot: "bg-data",
    count: "bg-data/15 text-data",
    target: "bg-data/10 ring-1 ring-data/50",
  },
  success: {
    column: "bg-success/5 border-success/20 border-t-2 border-t-success/70",
    dot: "bg-success",
    count: "bg-success/15 text-success",
    target: "bg-success/10 ring-1 ring-success/50",
  },
};

type KanbanBoardProps<T> = {
  columns: KanbanColumn<T>[];
  getKey: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  onMove: (key: string, toColumnId: string) => void;
  "aria-label"?: string;
};

// Quadro com arrastar nativo (HTML5). Em telas largas as colunas ficam lado a lado; nas estreitas, empilham.
export const KanbanBoard = <T,>({ columns, getKey, renderCard, onMove, "aria-label": ariaLabel }: KanbanBoardProps<T>) => {
  // O que está sendo arrastado fica também num ref: o drop funciona mesmo se getData voltar vazio.
  const draggedRef = useRef<{ key: string; from: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const reset = () => {
    draggedRef.current = null;
    setDragging(null);
    setOverId(null);
  };

  const onDragStart = (e: DragEvent, key: string, from: string) => {
    draggedRef.current = { key, from };
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", key);
    }
    setDragging(key);
  };

  const onDragOver = (e: DragEvent, columnId: string) => {
    if (!draggedRef.current) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    if (overId !== columnId) setOverId(columnId);
  };

  const onDrop = (e: DragEvent, columnId: string) => {
    e.preventDefault();
    const key = draggedRef.current?.key || e.dataTransfer?.getData("text/plain") || "";
    const from = draggedRef.current?.from;
    reset();
    if (key && from !== columnId) onMove(key, columnId);
  };

  return (
    <div role="group" aria-label={ariaLabel} className="grid grid-cols-1 gap-3 md:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
      {columns.map((col) => {
        const isTarget = overId === col.id && draggedRef.current !== null && draggedRef.current.from !== col.id;
        const tone = TONE[col.tone ?? "neutral"];
        return (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => onDragOver(e, col.id)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverId((c) => (c === col.id ? null : c));
            }}
            onDrop={(e) => onDrop(e, col.id)}
            data-tone={col.tone ?? "neutral"}
            className={cn("glass-inner flex min-h-[160px] flex-col gap-2 rounded-xl p-3 transition-colors", tone.column, isTarget && tone.target)}
          >
            <header className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <span aria-hidden="true" className={cn("size-2 rounded-full", tone.dot)} />
                {col.title}
              </h3>
              <span className={cn("rounded-full px-2 py-0.5 tabular-nums text-xs", tone.count)}>{col.items.length}</span>
            </header>
            {col.hint && <p className="text-xs text-faint">{col.hint}</p>}
            <div className="flex flex-1 flex-col gap-2">
              {col.items.map((item) => {
                const key = getKey(item);
                return (
                  <div
                    key={key}
                    draggable
                    onDragStart={(e) => onDragStart(e, key, col.id)}
                    onDragEnd={reset}
                    className={cn("cursor-grab active:cursor-grabbing", dragging === key && "opacity-50")}
                  >
                    {renderCard(item)}
                  </div>
                );
              })}
              {isTarget && (
                <p className="rounded-lg border border-dashed border-border px-3 py-2 text-center text-xs text-muted-foreground">Solte aqui</p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
};
