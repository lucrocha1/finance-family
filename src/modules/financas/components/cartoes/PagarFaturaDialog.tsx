import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { descricaoPagamento, nomeFatura, type Fatura } from "@/modules/financas/lib/faturas";

import { brl } from "./cartao";

type PagarFaturaDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cartao: { id: string; name: string };
  fatura: Fatura | null;
  contas: { id: string; name: string }[];
  hojeIso: string;
  onPago: () => void;
};

// Pagar a fatura fechada: o total pendente sai da conta escolhida (RPC pay_card_invoice, atômico) e as
// compras do ciclo ficam pagas. Pagamento parcial não existe. "Já paguei fora do app" só marca as compras
// como pagas, sem lançar pagamento nem mexer em conta (fatura antiga paga no banco e nunca marcada aqui).
export const PagarFaturaDialog = ({ open, onOpenChange, cartao, fatura, contas, hojeIso, onPago }: PagarFaturaDialogProps) => {
  const [contaId, setContaId] = useState("");
  const [data, setData] = useState(hojeIso);
  const [foraDoApp, setForaDoApp] = useState(false);
  const [salvando, setSalvando] = useState(false);

  // Ao abrir: a primeira conta, hoje e o pagamento pela conta.
  const primeiraConta = contas[0]?.id ?? "";
  useEffect(() => {
    if (!open) return;
    setContaId(primeiraConta);
    setData(hojeIso);
    setForaDoApp(false);
  }, [open, primeiraConta, hojeIso]);

  if (!fatura) return null;

  const confirmar = async () => {
    if (fatura.pendente <= 0 || fatura.idsPendentes.length === 0) {
      toast.error("Esta fatura não tem valor em aberto");
      return;
    }
    setSalvando(true);
    if (foraDoApp) {
      const { error } = await supabase.from("transactions").update({ status: "paid" }).in("id", fatura.idsPendentes);
      setSalvando(false);
      if (error) {
        toast.error("Não foi possível marcar a fatura como paga");
        return;
      }
      toast.success("Fatura marcada como paga");
    } else {
      if (!contaId) {
        setSalvando(false);
        toast.error("Escolha a conta que paga a fatura");
        return;
      }
      const { error } = await supabase.rpc("pay_card_invoice", {
        p_description: descricaoPagamento(cartao.name, fatura.fechamento),
        p_amount: fatura.pendente,
        p_date: data,
        p_account_id: contaId,
        p_pending_ids: fatura.idsPendentes,
      });
      setSalvando(false);
      if (error) {
        toast.error("Não foi possível registrar o pagamento");
        return;
      }
      toast.success("Fatura paga!");
    }
    onOpenChange(false);
    onPago();
  };

  const semConta = !foraDoApp && contas.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[460px] rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{`Pagar fatura · ${cartao.name}`}</DialogTitle>
          <DialogDescription>{`${nomeFatura(fatura)} · paga a fatura inteira e libera o limite.`}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className={campoBloco}>
            <Label className={rotulo}>Valor</Label>
            <p className="text-2xl font-light tabular-nums text-foreground">{brl(fatura.pendente)}</p>
            <p className={dica}>O que falta pagar desta fatura. Pagamento parcial não é aceito.</p>
          </div>

          <div className="flex items-start justify-between gap-3 rounded-lg border border-white/9 bg-white/3 px-3.5 py-3">
            <div>
              <Label htmlFor="pagar-fora-do-app" className="text-sm font-medium text-foreground">
                Já paguei fora do app
              </Label>
              <p className={dica}>Marca as compras como pagas sem tirar dinheiro de nenhuma conta.</p>
            </div>
            <Switch id="pagar-fora-do-app" checked={foraDoApp} onCheckedChange={setForaDoApp} />
          </div>

          {!foraDoApp && (
            <>
              <div className={campoBloco}>
                <Label className={rotulo}>Conta</Label>
                {contas.length === 0 ? (
                  <p className="text-sm text-destructive">Nenhuma conta cadastrada. Cadastre uma conta antes de pagar a fatura.</p>
                ) : (
                  <Select value={contaId} onValueChange={setContaId}>
                    <SelectTrigger className={campo} aria-label="Conta">
                      <SelectValue placeholder="Escolha" />
                    </SelectTrigger>
                    <SelectContent>
                      {contas.map((conta) => (
                        <SelectItem key={conta.id} value={conta.id}>
                          {conta.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div className={campoBloco}>
                <Label htmlFor="pagar-data" className={rotulo}>
                  Data do pagamento
                </Label>
                <Input id="pagar-data" type="date" value={data} onChange={(event) => setData(event.target.value)} className={campo} />
              </div>
            </>
          )}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void confirmar()} disabled={salvando || semConta}>
            {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {foraDoApp ? "Marcar como paga" : "Confirmar pagamento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
