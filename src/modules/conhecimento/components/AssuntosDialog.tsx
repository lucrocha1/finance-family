import { useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";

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
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Assunto } from "../lib/tipos";

type Props = {
  aberto: boolean;
  onFechar: () => void;
  assuntos: Assunto[];
  /** Quantas páginas (notas e conteúdos) usam cada assunto, pelo id. */
  paginasPorAssunto: Map<string, number>;
  onRenomear: (id: string, nome: string) => Promise<boolean>;
  onReordenar: (ids: string[]) => Promise<void>;
  onApagar: (id: string) => Promise<boolean>;
};

function textoDoApagar(n: number): string {
  if (n === 0) return "Nenhuma página usa este assunto.";
  if (n === 1) return "A 1 página deste assunto fica sem assunto.";
  return `As ${n} páginas deste assunto ficam sem assunto.`;
}

// Gerencia os assuntos: renomear (ao sair do campo ou Enter), subir, descer e apagar com confirmação.
export const AssuntosDialog = ({ aberto, onFechar, assuntos, paginasPorAssunto, onRenomear, onReordenar, onApagar }: Props) => {
  const [apagando, setApagando] = useState<Assunto | null>(null);

  const mover = (i: number, delta: number) => {
    const ids = assuntos.map((a) => a.id);
    const j = i + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void onReordenar(ids);
  };

  const guardarNome = (a: Assunto, valor: string, campo: HTMLInputElement) => {
    const nome = valor.trim();
    if (nome === a.name) return;
    if (nome === "") {
      campo.value = a.name;
      return;
    }
    campo.value = nome;
    void onRenomear(a.id, nome).then((ok) => {
      if (!ok) campo.value = a.name;
    });
  };

  return (
    <>
      <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Assuntos</DialogTitle>
            <DialogDescription>Renomeie, mude a ordem ou apague. Apagar um assunto não apaga as páginas.</DialogDescription>
          </DialogHeader>
          {assuntos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum assunto ainda.</p>
          ) : (
            <ul className="space-y-2">
              {assuntos.map((a, i) => (
                <li key={a.id} className="flex items-center gap-1.5">
                  <input
                    aria-label={`Nome do assunto ${a.name}`}
                    defaultValue={a.name}
                    maxLength={80}
                    onBlur={(e) => guardarNome(a, e.currentTarget.value, e.currentTarget)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                    }}
                    className="h-9 min-w-0 flex-1 rounded-lg border border-white/9 bg-white/4 px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Subir ${a.name}`} disabled={i === 0} onClick={() => mover(i, -1)}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label={`Descer ${a.name}`} disabled={i === assuntos.length - 1} onClick={() => mover(i, 1)}>
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={`Apagar ${a.name}`} onClick={() => setApagando(a)}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={apagando !== null} onOpenChange={(o) => !o && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar «{apagando?.name}»?</AlertDialogTitle>
            <AlertDialogDescription>{textoDoApagar(apagando ? (paginasPorAssunto.get(apagando.id) ?? 0) : 0)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                if (apagando) void onApagar(apagando.id);
                setApagando(null);
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
