import { useEffect, useState } from "react";

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { contribute, createRecurrence, redeem } from "@/lib/invest";

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const digitsToValue = (d: string) => Number(d || "0") / 100;
const valueToDigits = (v: number) => String(Math.round(v * 100));
const todayIso = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

type Props = {
  open: boolean;
  mode: "aporte" | "resgate";
  investment: { id: string; name: string; current_value: number } | null;
  accounts: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
};

export const InvestmentMovementDialog = ({ open, mode, investment, accounts, onClose, onDone }: Props) => {
  const [accountId, setAccountId] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [marketDigits, setMarketDigits] = useState("");
  const [date, setDate] = useState(todayIso());
  const [repeat, setRepeat] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setAccountId(accounts[0]?.id ?? "");
      setAmountDigits("");
      setMarketDigits(investment ? valueToDigits(investment.current_value) : "");
      setDate(todayIso());
      setRepeat(false);
    }
  }, [open, investment, accounts]);

  const amount = digitsToValue(amountDigits);
  const market = digitsToValue(marketDigits);

  const submit = async () => {
    if (!investment) return;
    if (!accountId) {
      toast.error("Escolha a conta");
      return;
    }
    if (amount <= 0) {
      toast.error("Informe um valor maior que zero");
      return;
    }
    if (mode === "resgate" && amount > market + 0.005) {
      toast.error("Resgate maior que o valor atual da posição");
      return;
    }
    setSaving(true);
    const res =
      mode === "aporte"
        ? repeat
          ? await createRecurrence({ investmentId: investment.id, accountId, amount, day: Number(date.slice(8, 10)) })
          : await contribute({ investmentId: investment.id, accountId, amount, date })
        : await redeem({ investmentId: investment.id, accountId, amount, marketValue: market });
    setSaving(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(mode === "aporte" ? (repeat ? "Aporte recorrente criado" : "Aporte registrado") : "Resgate registrado");
    onClose();
    onDone();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md rounded-xl border bg-card text-card-foreground" style={{ backgroundColor: "#12121a", borderColor: "#1e1e2e" }}>
        <DialogHeader>
          <DialogTitle>
            {mode === "aporte" ? "Aportar" : "Resgatar"}
            {investment ? ` — ${investment.name}` : ""}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{mode === "aporte" ? "De qual conta sai o dinheiro" : "Para qual conta volta o dinheiro"}</Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger className="h-10 rounded-lg border-border bg-input">
                <SelectValue placeholder="Selecione a conta" />
              </SelectTrigger>
              <SelectContent className="border-border bg-card text-card-foreground">
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {mode === "resgate" && (
            <div className="space-y-2">
              <Label>Valor atual da posição hoje</Label>
              <Input inputMode="numeric" value={ptCurrency.format(market)} onChange={(e) => setMarketDigits(e.target.value.replace(/\D/g, ""))} />
              <p className="text-xs text-muted-foreground">
                Confirme quanto o investimento vale agora — o resgate e o ganho realizado são calculados sobre isto.
              </p>
            </div>
          )}

          <div className="space-y-2">
            <Label>{mode === "aporte" ? "Valor a aportar" : "Valor a resgatar"}</Label>
            <Input inputMode="numeric" value={ptCurrency.format(amount)} onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, ""))} />
          </div>

          {mode === "aporte" && (
            <>
              <div className="space-y-2">
                <Label>Data</Label>
                <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={repeat} />
                <p className="text-xs text-muted-foreground">
                  {repeat
                    ? "Recorrente usa o dia do mês selecionado acima."
                    : "Data futura entra como agendado — o investido só sobe quando o aporte for marcado como pago."}
                </p>
              </div>
              <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/30 p-3">
                <div>
                  <Label className="text-sm">Repetir todo mês</Label>
                  <p className="text-xs text-muted-foreground">Aporta automaticamente no dia {Number(date.slice(8, 10))} de cada mês.</p>
                </div>
                <Switch checked={repeat} onCheckedChange={setRepeat} />
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="button" disabled={saving} onClick={() => void submit()}>
            {saving ? "Salvando..." : mode === "aporte" ? "Aportar" : "Resgatar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
