import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { valorCurto } from "@/modules/financas/components/agenda/formato";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import type { Mes } from "@/modules/financas/lib/agenda";
import type { Categoria } from "@/modules/financas/lib/orcamento";

import { brl, mesLongo } from "./formato";

type Barra = { rotulo: string; valor: number; atual: boolean };

type LimiteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nula: "Novo limite", com a escolha entre as categorias livres. */
  categoria: Categoria | null;
  livres: Categoria[];
  limiteAtual: number | null;
  mes: Mes;
  mediaDe: (categoriaId: string) => number;
  historicoDe: (categoriaId: string) => Barra[];
  onSalvar: (categoriaId: string, amount: number) => Promise<boolean>;
  onTirar: (categoriaId: string) => Promise<boolean>;
};

const Historico = ({ barras }: { barras: Barra[] }) => {
  const maior = Math.max(...barras.map((b) => b.valor), 1);
  return (
    <div className="flex h-[92px] items-end gap-3.5 px-1" aria-hidden="true">
      {barras.map((b) => (
        <div key={b.rotulo} className="flex flex-1 flex-col items-center gap-1.5">
          <span className={cn("text-[11px] tabular-nums", b.atual ? "text-foreground" : "text-muted-foreground")}>{valorCurto(b.valor)}</span>
          <span className={cn("w-full rounded-t-md rounded-b-sm", b.atual ? "barra-prevista" : "bg-data/55")} style={{ height: `${Math.max(2, (b.valor / maior) * 56)}px` }} />
          <span className="text-[11px] text-muted-foreground">{b.rotulo}</span>
        </div>
      ))}
    </div>
  );
};

// O limite de uma categoria: quanto gastar por mês, com a média dos últimos 3 meses para servir de base. Vale do mês
// visto em diante (a regra que continua); tirar grava 0 nesse mês.
export const LimiteDialog = ({ open, onOpenChange, categoria, livres, limiteAtual, mes, mediaDe, historicoDe, onSalvar, onTirar }: LimiteDialogProps) => {
  const [categoriaId, setCategoriaId] = useState("");
  const [digitos, setDigitos] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setCategoriaId(categoria?.id ?? "");
    setDigitos(limiteAtual ? digitosDoValor(limiteAtual) : "");
    setErro(null);
  }, [open, categoria, limiteAtual]);

  const mesAno = `${mesLongo(mes.inicio)} de ${mes.inicio.slice(0, 4)}`;
  const nome = categoria?.name ?? livres.find((c) => c.id === categoriaId)?.name ?? "";
  const media = categoriaId ? mediaDe(categoriaId) : 0;

  const salvar = async () => {
    if (!categoriaId) return setErro("Escolha a categoria");
    const valor = valorDe(digitos);
    if (valor <= 0) return setErro("Informe o limite");
    setErro(null);
    setSalvando(true);
    const ok = await onSalvar(categoriaId, valor);
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const tirar = async () => {
    setSalvando(true);
    const ok = await onTirar(categoriaId);
    setSalvando(false);
    if (ok) {
      setConfirmando(false);
      onOpenChange(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{categoria ? `Limite de ${categoria.name}` : "Novo limite"}</DialogTitle>
            <DialogDescription>{categoria ? `Quanto você quer gastar com ${categoria.name} por mês.` : "Escolha a categoria e quanto quer gastar com ela por mês."}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {!categoria && (
              <div className={campoBloco}>
                <Label htmlFor="limite-categoria" className={rotulo}>
                  Categoria
                </Label>
                <Select value={categoriaId} onValueChange={setCategoriaId}>
                  <SelectTrigger id="limite-categoria" aria-label="Categoria" className={campo}>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {livres.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <CampoDinheiro id="limite-valor" rotulo="Limite por mês" digitos={digitos} onChange={setDigitos} />

            {categoriaId && (
              <div className="space-y-3 rounded-lg border border-white/9 bg-white/3 px-4 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[13.5px] text-foreground">{media > 0 ? `Média dos últimos 3 meses: ${brl(media)}` : "Sem gasto nos últimos 3 meses"}</p>
                    <p className={dica}>{`o que você gastou com ${nome}, para servir de base`}</p>
                  </div>
                  {media > 0 && (
                    <Button type="button" variant="outline" size="sm" className="h-[30px] rounded-full px-3 text-[12.5px]" onClick={() => setDigitos(digitosDoValor(media))}>
                      Usar a média
                    </Button>
                  )}
                </div>
                <Historico barras={historicoDe(categoriaId)} />
              </div>
            )}

            <p className={dica}>{`Vale de ${mesAno} em diante, até você mudar. Os meses que já passaram continuam com o limite que tinham.`}</p>

            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
            <span>
              {categoria && limiteAtual !== null && (
                <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmando(true)}>
                  Tirar o limite
                </Button>
              )}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={salvando}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar limite
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Tirar o limite de ${nome}?`}</AlertDialogTitle>
            <AlertDialogDescription>{`Deixa de valer a partir de ${mesAno}; os meses anteriores ficam como estão.`}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={salvando}
              onClick={(event) => {
                event.preventDefault();
                void tirar();
              }}
            >
              Tirar o limite
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
