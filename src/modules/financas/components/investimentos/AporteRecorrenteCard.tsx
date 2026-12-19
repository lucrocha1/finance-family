import { useState } from "react";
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { proximoAporte, type Recorrencia } from "@/modules/financas/lib/carteira";

import { CampoDinheiro } from "./campos";
import { digitosDoValor, valorDe } from "./dinheiro";
import { brl, dataCompleta } from "./formato";

type AporteRecorrenteCardProps = {
  recorrencias: Recorrencia[];
  contas: { id: string; name: string }[];
  hojeIso: string;
  onEditar: (id: string, campos: { amount: number; day: number; account_id: string }) => Promise<boolean>;
  onParar: (id: string) => Promise<boolean>;
};

// O aporte recorrente do investimento: valor, dia, conta e o próximo, com editar e parar.
export const AporteRecorrenteCard = ({ recorrencias, contas, hojeIso, onEditar, onParar }: AporteRecorrenteCardProps) => {
  const [parando, setParando] = useState<Recorrencia | null>(null);
  const [editando, setEditando] = useState<Recorrencia | null>(null);
  const [valor, setValor] = useState("");
  const [dia, setDia] = useState("");
  const [contaId, setContaId] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const conta = (id: string) => contas.find((c) => c.id === id)?.name ?? "de origem";

  const abrirEdicao = (r: Recorrencia) => {
    setEditando(r);
    setValor(digitosDoValor(r.amount));
    setDia(String(r.day));
    setContaId(r.account_id);
    setErro(null);
  };

  const salvar = async () => {
    if (!editando) return;
    const d = Number(dia);
    if (valorDe(valor) <= 0) return setErro("Informe o valor por mês");
    if (!Number.isInteger(d) || d < 1 || d > 31) return setErro("O dia vai de 1 a 31");
    if (!contaId) return setErro("Escolha a conta");
    setSalvando(true);
    const ok = await onEditar(editando.id, { amount: valorDe(valor), day: d, account_id: contaId });
    setSalvando(false);
    if (ok) setEditando(null);
  };

  return (
    <section aria-label="Aporte recorrente" className="glass flex flex-col gap-3 rounded-xl p-5">
      <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Aporte recorrente</span>
      {recorrencias.map((r) => {
        const proximo = proximoAporte(r, hojeIso);
        return (
          <div key={r.id} className="flex flex-col gap-1.5">
            <p className="text-xl font-light tabular-nums text-foreground">
              <span>{brl(r.amount)}</span> <span className="font-sans text-[13px] text-muted-foreground">{`todo dia ${r.day}`}</span>
            </p>
            <p className="text-[12.5px] text-muted-foreground">{`sai da conta ${conta(r.account_id)} · ${proximo ? `próximo em ${dataCompleta(proximo)}` : "sem próximo"}`}</p>
            <div className="mt-1 flex gap-2">
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3" onClick={() => abrirEdicao(r)}>
                Editar
              </Button>
              <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-destructive hover:text-destructive" onClick={() => setParando(r)}>
                Parar
              </Button>
            </div>
          </div>
        );
      })}
      <p className={dica}>Parar não desfaz os aportes já feitos.</p>

      <AlertDialog open={parando !== null} onOpenChange={(open) => !open && setParando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{parando ? `Parar o aporte recorrente de ${brl(parando.amount)}?` : ""}</AlertDialogTitle>
            <AlertDialogDescription>Parar não desfaz os aportes já feitos.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!parando) return;
                const ok = await onParar(parando.id);
                if (ok) setParando(null);
              }}
            >
              Parar aporte
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={editando !== null} onOpenChange={(open) => !open && setEditando(null)}>
        <DialogContent className="max-w-[420px] rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>Aporte recorrente</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <CampoDinheiro id="recorrente-valor" rotulo="Valor por mês" digitos={valor} onChange={setValor} />
            <div className={campoBloco}>
              <Label htmlFor="recorrente-dia" className={rotulo}>
                Dia do mês
              </Label>
              <Input id="recorrente-dia" type="number" inputMode="numeric" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, "").slice(0, 2))} className={campo} />
              <p className={dica}>Dia 31 cai no último dia dos meses mais curtos.</p>
            </div>
            <div className={campoBloco}>
              <Label htmlFor="recorrente-conta" className={rotulo}>
                Conta
              </Label>
              <select id="recorrente-conta" value={contaId} onChange={(e) => setContaId(e.target.value)} className={cn(campo, "w-full border px-3")}>
                {contas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>
          <DialogFooter className="mt-2 gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void salvar()} disabled={salvando}>
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};
