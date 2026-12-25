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
import { cn } from "@/lib/utils";

// No iPhone (app em tela cheia) o topo desce da barra de status e o pé sobe da barra de início; o fechar
// (o último botão do DialogContent) desce junto.
const CHEIA_NO_CELULAR =
  "max-sm:h-dvh max-sm:max-h-dvh max-sm:max-w-none max-sm:content-start max-sm:rounded-none max-sm:border-0 max-sm:px-4 max-sm:pt-[calc(1.5rem+env(safe-area-inset-top))] max-sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-sm:[&>button:last-child]:top-[calc(1rem+env(safe-area-inset-top))]";

// A moldura das janelas de Logins. Cada janela é montada só quando abre: fechou, o que foi digitado some.
export const Janela = ({
  titulo,
  descricao,
  onFechar,
  escondida = false,
  cheia = false,
  children,
}: {
  titulo: string;
  descricao: string;
  onFechar: () => void;
  /** Sai de cena enquanto uma pergunta está na frente, sem desmontar quem a usa. */
  escondida?: boolean;
  /** No celular ocupa a tela inteira. */
  cheia?: boolean;
  children: ReactNode;
}) => (
  <Dialog open={!escondida} onOpenChange={(o) => !o && onFechar()}>
    <DialogContent
      // Sem um campo com autoFocus, o foco vai para a janela: no primeiro botão (Copiar o código) um Enter
      // sem querer já faria alguma coisa, e num campo o iPhone subiria o teclado.
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).focus();
      }}
      className={cn("max-h-[90dvh] max-w-[620px] overflow-y-auto rounded-2xl p-6 outline-hidden", cheia && CHEIA_NO_CELULAR)}
    >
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
