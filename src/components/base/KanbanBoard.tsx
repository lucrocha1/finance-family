import { useRef, useState, type DragEvent, type ReactNode } from "react";

import { cn } from "@/lib/utils";

export type KanbanColumn<T> = {
  id: string;
  title: string;
  hint?: ReactNode;
  items: T[];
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
        return (
          <section
            key={col.id}
            aria-label={col.title}
            onDragOver={(e) => onDragOver(e, col.id)}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverId((c) => (c === col.id ? null : c));
            }}
            onDrop={(e) => onDrop(e, col.id)}
            className={cn("glass-inner flex min-h-[160px] flex-col gap-2 rounded-xl p-3 transition-colors", isTarget && "bg-white/10 ring-1 ring-border")}
          >
            <header className="flex items-baseline justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{col.title}</h3>
              <span className="tabular-nums text-xs text-faint">{col.items.length}</span>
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
