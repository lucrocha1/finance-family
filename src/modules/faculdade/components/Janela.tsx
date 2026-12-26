import { useRef, type ReactNode } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Props = {
  aberta: boolean;
  titulo: string;
  /** Só para o leitor de tela. */
  descricao: string;
  onFechar(): void;
  /** Montado só com a janela aberta: cada abertura recomeça. */
  children: ReactNode;
};

// A casca das janelas da FEA.
export const Janela = ({ aberta, titulo, descricao, onFechar, children }: Props) => {
  // Um toque fora não fecha a janela com algo digitado; fechar é pelo X, Cancelar ou Esc.
  const mexido = useRef(false);
  if (!aberta) mexido.current = false;
  const mexeu = () => (mexido.current = true);
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent
        onInteractOutside={(e) => mexido.current && e.preventDefault()}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md [&>*]:min-w-0 [&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
      >
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription className="sr-only">{descricao}</DialogDescription>
        </DialogHeader>
        {/* Digitar ou tocar num botão conta como mexer; tocar no vazio não. */}
        <div onChange={mexeu} onClick={(e) => (e.target as Element).closest("button, label") && mexeu()}>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
};
