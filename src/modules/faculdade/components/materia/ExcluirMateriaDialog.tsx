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

type Props = { aberta: boolean; nome: string; onExcluir(): Promise<boolean>; onFechar(): void };

const Corpo = ({ nome, onExcluir }: Pick<Props, "nome" | "onExcluir">) => {
  const { enviando, enviar } = useEnvioUnico();
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle className="[overflow-wrap:anywhere]">Excluir {nome}?</AlertDialogTitle>
        <AlertDialogDescription>
          Somem as faltas, as provas e as notas dela. As tarefas continuam em Tarefas e as anotações no Conhecimento, sem a matéria.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className="gap-2">
        <AlertDialogCancel className="h-11">Cancelar</AlertDialogCancel>
        <Button
          type="button"
          className="h-11 bg-destructive-strong text-white hover:bg-destructive-strong/90"
          disabled={enviando}
          onClick={() => void enviar(onExcluir)}
        >
          Excluir matéria
        </Button>
      </AlertDialogFooter>
    </>
  );
};

export const ExcluirMateriaDialog = ({ aberta, onFechar, ...props }: Props) => (
  <AlertDialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
    <AlertDialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
      <Corpo {...props} />
    </AlertDialogContent>
  </AlertDialog>
);
