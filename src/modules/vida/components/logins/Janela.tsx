import type { ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

// A moldura das janelas de Logins. Cada janela é montada só quando abre: fechou, o que foi digitado some.
export const Janela = ({
  titulo,
  descricao,
  onFechar,
  escondida = false,
  children,
}: {
  titulo: string;
  descricao: string;
  onFechar: () => void;
  /** Sai de cena enquanto uma pergunta está na frente, sem desmontar quem a usa. */
  escondida?: boolean;
  children: ReactNode;
}) => (
  <Dialog open={!escondida} onOpenChange={(o) => !o && onFechar()}>
    <DialogContent className="max-h-[90dvh] max-w-[620px] overflow-y-auto rounded-2xl p-6">
      <DialogHeader className="pr-6 text-left">
        <DialogTitle>{titulo}</DialogTitle>
        <DialogDescription>{descricao}</DialogDescription>
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

/** A pergunta antes de perder alguma coisa. */
export const Pergunta = ({
  titulo,
  texto,
  acao,
  grave = false,
  onVoltar,
  onConfirmar,
}: {
  titulo: string;
  texto: string;
  acao: string;
  /** Ação que apaga: botão vermelho. */
  grave?: boolean;
  onVoltar: () => void;
  onConfirmar: () => void;
}) => (
  <AlertDialog open onOpenChange={(o) => !o && onVoltar()}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{titulo}</AlertDialogTitle>
        <AlertDialogDescription>{texto}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Voltar</AlertDialogCancel>
        <AlertDialogAction
          className={grave ? "bg-destructive-strong text-white hover:bg-destructive-strong/90" : undefined}
          onClick={onConfirmar}
        >
          {acao}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
