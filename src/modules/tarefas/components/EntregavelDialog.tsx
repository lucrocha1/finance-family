import { useEffect, useRef, useState } from "react";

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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isoDoDia } from "../lib/datas";
import { enterQueConfirma } from "../lib/teclado";
import type { Deliverable } from "../lib/tipos";
import { CampoData } from "./CampoData";

export type DadosDoEntregavel = { name: string; due_date: string | null };

const textoDoApagar = (tarefas: number) => {
  if (tarefas === 0) return "Apagar o entregável?";
  if (tarefas === 1) return "Apagar o entregável? A 1 tarefa dele fica sem entregável.";
  return `Apagar o entregável? As ${tarefas} tarefas dele ficam sem entregável.`;
};

// Criar ou editar um entregável: nome (obrigatório) e prazo. Apagar pergunta antes.
export const EntregavelDialog = ({
  aberto,
  entregavel,
  tarefasDele,
  onSalvar,
  onApagar,
  onFechar,
}: {
  aberto: boolean;
  entregavel?: Deliverable;
  /** Quantas tarefas o entregável tem (as que ficam sem entregável ao apagar). */
  tarefasDele: number;
  /** Devolve se gravou: se não, o formulário fica aberto com o que foi digitado. */
  onSalvar: (dados: DadosDoEntregavel) => Promise<boolean>;
  onApagar?: () => void;
  onFechar: () => void;
}) => {
  const [name, setName] = useState("");
  const [prazo, setPrazo] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  // Recomeça só ao abrir: uma recarga da lista com o dialog aberto não apaga o que foi digitado.
  const inicialRef = useRef(entregavel);
  inicialRef.current = entregavel;
  useEffect(() => {
    if (!aberto) return;
    setName(inicialRef.current?.name ?? "");
    setPrazo(inicialRef.current?.due_date ?? null);
    setConfirmando(false);
  }, [aberto]);

  const podeSalvar = name.trim() !== "";
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!podeSalvar || salvando) return;
    setSalvando(true);
    try {
      await onSalvar({ name: name.trim(), due_date: prazo });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <>
      {/* Um de cada vez: com a pergunta de apagar aberta, o formulário sai de cena (e volta se cancelar). */}
      <Dialog open={aberto && !confirmando} onOpenChange={(o) => !o && onFechar()}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{entregavel ? "Editar entregável" : "Novo entregável"}</DialogTitle>
            <DialogDescription className="sr-only">Nome e prazo do entregável.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1 text-xs text-muted-foreground">
              Nome
              <Input
                value={name}
                maxLength={120}
                autoFocus
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => enterQueConfirma(e) && (e.preventDefault(), void salvar())}
                className="text-sm text-foreground"
              />
            </label>
            <div className="space-y-1 text-xs text-muted-foreground">
              <span>Prazo</span>
              <CampoData label="Prazo" valor={prazo} hoje={isoDoDia(new Date())} onChange={setPrazo} />
            </div>
          </div>
          <DialogFooter className="sm:justify-between">
            {entregavel && onApagar ? (
              <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmando(true)}>
                Apagar
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={onFechar}>
                Cancelar
              </Button>
              <Button type="button" disabled={!podeSalvar || salvando} onClick={() => void salvar()}>
                Salvar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={aberto && confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{entregavel?.name}</AlertDialogTitle>
            <AlertDialogDescription>{textoDoApagar(tarefasDele)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                setConfirmando(false);
                onApagar?.();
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
