import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Conflito } from "../hooks/usePagina";

type Props = {
  conflito: Conflito | null;
  onEscolher(escolha: "nova" | "minha"): void;
};

const LIMITE_DA_PREVIA = 600;
const previa = (texto: string) =>
  texto.length > LIMITE_DA_PREVIA ? `${texto.slice(0, LIMITE_DA_PREVIA).trimEnd()}…` : texto;

function Versao({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <section aria-label={titulo} className="flex min-w-0 flex-col gap-1.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{titulo}</h3>
      <div className="glass-inner max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-lg p-3 text-xs leading-relaxed text-foreground/85">
        {texto === "" ? <span className="text-faint">(vazia)</span> : previa(texto)}
      </div>
    </section>
  );
}

// O texto mudou em outro lugar (outro aparelho, o Claude) depois que a página abriu aqui: em vez de
// gravar por cima, a pessoa escolhe (chamada 18). Só os dois textos e as duas escolhas: o resto da
// versão de fora não é atualizado enquanto o aviso está aberto, então não aparece.
export function ConflitoDialog({ conflito, onEscolher }: Props) {
  return (
    <AlertDialog open={conflito !== null}>
      <AlertDialogContent onEscapeKeyDown={(e) => e.preventDefault()} className="max-w-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Esta página mudou em outro lugar</AlertDialogTitle>
          <AlertDialogDescription>
            O texto foi gravado em outro aparelho depois que você abriu a página aqui. «Ver a versão nova» troca o seu
            texto pelo de lá; «Manter a minha» grava o seu por cima.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {conflito && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Versao titulo="A versão nova" texto={conflito.nova.content} />
            <Versao titulo="A sua" texto={conflito.minha} />
          </div>
        )}
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <Button variant="outline" onClick={() => onEscolher("nova")}>
            Ver a versão nova
          </Button>
          <Button onClick={() => onEscolher("minha")}>Manter a minha</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
