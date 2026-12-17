import type { ReactNode } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";

type DetailPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  children: ReactNode;
  /** Fica fixo embaixo; o corpo rola. */
  footer?: ReactNode;
};

// Painel lateral de detalhe: abre à direita, corpo rola, rodapé fixo.
export const DetailPanel = ({ open, onOpenChange, title, description, children, footer }: DetailPanelProps) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="glass-strong flex w-full flex-col gap-0 p-0 sm:max-w-md">
      <SheetHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
        <SheetTitle>{title}</SheetTitle>
        {description ? <SheetDescription>{description}</SheetDescription> : <SheetDescription className="sr-only">Detalhes</SheetDescription>}
      </SheetHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">{children}</div>
      {footer && <div className="shrink-0 border-t border-border px-6 py-4">{footer}</div>}
    </SheetContent>
  </Sheet>
);
