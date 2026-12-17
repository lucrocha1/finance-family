import type { ReactNode } from "react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type DetailPanelProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  children: ReactNode;
  /** Fica fixo embaixo; o corpo rola. */
  footer?: ReactNode;
};

// No iPhone (PWA em tela cheia) o painel vai de ponta a ponta: o topo desce da barra de status e o pé sobe
// da barra de início, como no AppLayout (o Fechar do Sheet desce junto). No computador o env() vale 0.
const TOPO_SEGURO = "pt-[calc(1rem+env(safe-area-inset-top))]";
const PE_SEGURO = "pb-[calc(1rem+env(safe-area-inset-bottom))]";

// Painel lateral de detalhe: abre à direita, corpo rola, rodapé fixo.
export const DetailPanel = ({ open, onOpenChange, title, description, children, footer }: DetailPanelProps) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="glass-strong flex w-full flex-col gap-0 p-0 sm:max-w-md">
      <SheetHeader className={cn("shrink-0 border-b border-border px-6 pb-4 pr-12", TOPO_SEGURO)}>
        <SheetTitle>{title}</SheetTitle>
        {description ? <SheetDescription>{description}</SheetDescription> : <SheetDescription className="sr-only">Detalhes</SheetDescription>}
      </SheetHeader>
      <div className={cn("min-h-0 flex-1 overflow-y-auto px-6 pt-4", footer ? "pb-4" : PE_SEGURO)}>{children}</div>
      {footer && <div className={cn("shrink-0 border-t border-border px-6 pt-4", PE_SEGURO)}>{footer}</div>}
    </SheetContent>
  </Sheet>
);
