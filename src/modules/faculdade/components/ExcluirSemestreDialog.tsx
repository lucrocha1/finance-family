import { useRef, useState } from "react";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Semestre } from "../lib/tipos";

type Props = {
  aberta: boolean;
  semestre: Semestre;
  /** Quantas tarefas o projeto do semestre tem em Tarefas. */
  tarefas: number;
  onExcluir(comProjeto: boolean): Promise<boolean>;
  onFechar(): void;
};

const textoDoProjeto = (tarefas: number) => {
  if (tarefas === 0) return "Apagar também o projeto em Tarefas (sem tarefas)";
  if (tarefas === 1) return "Apagar também o projeto em Tarefas e a 1 tarefa dele";
  return `Apagar também o projeto em Tarefas e as ${tarefas} tarefas dele`;
};

// Só existe com a janela aberta: a opção volta desligada a cada abertura.
const Corpo = ({ semestre, tarefas, onExcluir, onFechar }: Omit<Props, "aberta">) => {
  const [comProjeto, setComProjeto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const excluir = async () => {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    try {
      if (await onExcluir(comProjeto)) onFechar();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Excluir o {semestre.name}?</AlertDialogTitle>
        <AlertDialogDescription>
          Somem as matérias, as faltas, as provas e as notas deste semestre. As anotações continuam no Conhecimento, sem a matéria.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {semestre.project_id && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
          <input type="checkbox" checked={comProjeto} onChange={(e) => setComProjeto(e.target.checked)} className="h-[18px] w-[18px] accent-primary" />
          {textoDoProjeto(tarefas)}
        </label>
      )}
      <AlertDialogFooter className="gap-2">
        <AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
        <Button
          type="button"
          className="h-11 bg-destructive-strong text-white hover:bg-destructive-strong/90"
          disabled={enviando}
          onClick={() => void excluir()}
        >
          Excluir semestre
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const ExcluirSemestreDialog = ({ aberta, onFechar, ...props }: Props) => (
  <AlertDialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
    <AlertDialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <Corpo {...props} onFechar={onFechar} />
    </AlertDialogContent>
  </AlertDialog>
);
