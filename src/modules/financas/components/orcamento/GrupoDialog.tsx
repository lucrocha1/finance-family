import { useEffect, useRef, useState } from "react";
import { Check, Loader2 } from "lucide-react";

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
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import type { Mes } from "@/modules/financas/lib/agenda";
import type { Categoria } from "@/modules/financas/lib/orcamento";

import { brl, mesLongo } from "./formato";

type GrupoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Nulo: "Novo grupo". */
  grupo: { id: string; name: string; teto: number | null; categorias: string[] } | null;
  categorias: Categoria[];
  grupoDe: Map<string, { id: string; name: string }>;
  comLimiteProprio: Set<string>;
  mediaDe: (categoriaId: string) => number;
  mes: Mes;
  onSalvar: (g: { nome: string; teto: number; categorias: string[] }) => Promise<boolean>;
  onExcluir: () => Promise<boolean>;
};

const cent = (v: number) => Math.round(v * 100);

// Um teto só para várias categorias somadas (vale no lugar do limite de cada uma): nome, teto e as categorias juntos.
export const GrupoDialog = ({ open, onOpenChange, grupo, categorias, grupoDe, comLimiteProprio, mediaDe, mes, onSalvar, onExcluir }: GrupoDialogProps) => {
  const [nome, setNome] = useState("");
  const [digitos, setDigitos] = useState("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [ordem, setOrdem] = useState<Categoria[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  // Ao abrir: o que o grupo tem; as marcadas em cima (a ordem não muda enquanto a janela está aberta).
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    const doGrupo = grupo?.categorias ?? [];
    setNome(grupo?.name ?? "");
    setDigitos(grupo?.teto ? digitosDoValor(grupo.teto) : "");
    setMarcadas(doGrupo);
    setOrdem([
      ...categorias.filter((c) => doGrupo.includes(c.id)),
      ...categorias.filter((c) => !doGrupo.includes(c.id)).sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    ]);
    setErro(null);
  }, [open, grupo, categorias]);

  const mesAno = `${mesLongo(mes.inicio)} de ${mes.inicio.slice(0, 4)}`;
  const media = marcadas.reduce((s, id) => s + cent(mediaDe(id)), 0) / 100;
  const alternar = (id: string) => setMarcadas((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]));

  const salvar = async () => {
    const teto = valorDe(digitos);
    if (!nome.trim()) return setErro("Dê um nome ao grupo");
    if (nome.trim().length > 60) return setErro("O nome vai até 60 letras");
    if (teto <= 0) return setErro("Informe o teto");
    if (marcadas.length === 0) return setErro("Marque pelo menos uma categoria");
    setErro(null);
    setSalvando(true);
    const ok = await onSalvar({ nome: nome.trim(), teto, categorias: ordem.map((c) => c.id).filter((id) => marcadas.includes(id)) });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const excluir = async () => {
    setSalvando(true);
    const ok = await onExcluir();
    setSalvando(false);
    if (ok) {
      setConfirmando(false);
      onOpenChange(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[560px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{grupo ? "Editar grupo" : "Novo grupo"}</DialogTitle>
            <DialogDescription>Um teto só para várias categorias somadas. Vale no lugar do limite de cada uma.</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={campoBloco}>
                <Label htmlFor="grupo-nome" className={rotulo}>
                  Nome
                </Label>
                <Input id="grupo-nome" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Lazer & Cuidados" className={campo} />
              </div>
              <CampoDinheiro id="grupo-teto" rotulo="Teto por mês" digitos={digitos} onChange={setDigitos} />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/9 bg-white/3 px-3.5 py-3">
              <p className="text-[13.5px] text-foreground">{`Média dos últimos 3 meses das marcadas: ${brl(media)}`}</p>
              {media > 0 && (
                <Button type="button" variant="outline" size="sm" className="h-[30px] rounded-full px-3 text-[12.5px]" onClick={() => setDigitos(digitosDoValor(media))}>
                  Usar a média
                </Button>
              )}
            </div>

            <div className={campoBloco}>
              <p className={rotulo}>{`Categorias do grupo · ${marcadas.length}`}</p>
              <div className="flex flex-col gap-1.5">
                {ordem.map((c) => {
                  const on = marcadas.includes(c.id);
                  const outro = grupoDe.get(c.id);
                  const emOutro = outro && outro.id !== grupo?.id ? outro : null;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => alternar(c.id)}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[13.5px] transition-colors",
                        on ? "border-white/20 bg-white/8 text-foreground" : "border-white/9 bg-white/3 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      <span className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md border", on ? "border-primary bg-primary text-primary-foreground" : "border-white/25")}>
                        {on && <Check className="h-3 w-3" aria-hidden="true" />}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        <span>{c.name}</span>
                        {emOutro && <span className="rounded-full bg-white/6 px-2 text-[11.5px] text-muted-foreground">{`em ${emOutro.name}`}</span>}
                        {!emOutro && !on && comLimiteProprio.has(c.id) && (
                          <span className="rounded-full bg-white/6 px-2 text-[11.5px] text-muted-foreground">tem limite próprio</span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{`média ${brl(mediaDe(c.id))}`}</span>
                    </button>
                  );
                })}
              </div>
              <p className={dica}>Uma categoria fica em um grupo só. Marcar uma que está em outro grupo a traz para este.</p>
            </div>

            <p className={dica}>{`O teto vale de ${mesAno} em diante, até você mudar.`}</p>

            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
            <span>
              {grupo && (
                <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmando(true)}>
                  Excluir grupo
                </Button>
              )}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={salvando}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {grupo ? "Salvar grupo" : "Criar grupo"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Excluir o grupo ${grupo?.name ?? ""}?`}</AlertDialogTitle>
            <AlertDialogDescription>As categorias voltam ao limite próprio de cada uma. Nenhuma transação é apagada.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={salvando}
              className="bg-destructive-strong text-foreground hover:bg-destructive-strong/90"
              onClick={(event) => {
                event.preventDefault();
                void excluir();
              }}
            >
              Excluir grupo
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
