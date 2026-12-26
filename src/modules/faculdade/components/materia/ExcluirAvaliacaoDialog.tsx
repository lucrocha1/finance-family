import { useState } from "react";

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
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import type { Avaliacao } from "../../lib/tipos";

type Props = {
  /** A que vai sair; sem ela, a janela fica fechada. */
  avaliacao: Avaliacao | undefined;
  onExcluir(comTarefa: boolean): Promise<boolean>;
  onFechar(): void;
};

// Só existe com a janela aberta: a opção volta desligada a cada abertura.
const Corpo = ({ avaliacao, onExcluir, onFechar }: Props & { avaliacao: Avaliacao }) => {
  const [comTarefa, setComTarefa] = useState(false);
  const { enviando, enviar } = useEnvioUnico();
  const excluir = async () => {
    if (await enviar(() => onExcluir(comTarefa))) onFechar();
  };
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="[overflow-wrap:anywhere]">Excluir {avaliacao.name}?</AlertDialogTitle>
        <AlertDialogDescription>O peso e a nota desta avaliação se perdem.</AlertDialogDescription>
      </AlertDialogHeader>
      {avaliacao.task_id && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
          <input type="checkbox" checked={comTarefa} onChange={(e) => setComTarefa(e.target.checked)} className="h-[18px] w-[18px] accent-primary" />
          Apagar também a tarefa em Tarefas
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
          Excluir avaliação
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const ExcluirAvaliacaoDialog = (props: Props) => (
  <AlertDialog open={!!props.avaliacao} onOpenChange={(o) => !o && props.onFechar()}>
    <AlertDialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      {props.avaliacao && <Corpo {...props} avaliacao={props.avaliacao} />}
    </AlertDialogContent>
  </AlertDialog>
);
