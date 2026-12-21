import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/sonner";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { hojeLocalIso } from "@/modules/financas/components/investimentos/formato";
import { campo, campoBloco, caixaEdicao, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { contribute, createRecurrence, redeem } from "@/modules/financas/lib/invest";

type Props = {
  open: boolean;
  mode: "aporte" | "resgate";
  investment: { id: string; name: string; current_value: number } | null;
  accounts: { id: string; name: string }[];
  onClose: () => void;
  onDone: () => void;
};

// Aportar (tira da conta e põe no investimento; data futura fica agendada; pode repetir todo mês) e Resgatar
// (volta para a conta; o valor de hoje que ele confirma vira um ponto do gráfico).
export const InvestmentMovementDialog = ({ open, mode, investment, accounts, onClose, onDone }: Props) => {
  const [accountId, setAccountId] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [marketDigits, setMarketDigits] = useState("");
  const [date, setDate] = useState(hojeLocalIso());
  const [repeat, setRepeat] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setAccountId(accounts[0]?.id ?? "");
      setAmountDigits("");
      setMarketDigits(investment ? digitosDoValor(investment.current_value) : "");
      setDate(hojeLocalIso());
      setRepeat(false);
    }
  }, [open, investment, accounts]);

  const amount = valorDe(amountDigits);
  const market = valorDe(marketDigits);
  const dia = Number(date.slice(8, 10));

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
      toast.error("Resgate maior que o valor de hoje");
      return;
    }
    setSaving(true);
    const res =
      mode === "aporte"
        ? repeat
          ? await createRecurrence({ investmentId: investment.id, accountId, amount, day: dia })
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
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-[460px] rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{`${mode === "aporte" ? "Aportar" : "Resgatar"}${investment ? ` — ${investment.name}` : ""}`}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className={campoBloco}>
            <Label htmlFor="mov-conta" className={rotulo}>
              {mode === "aporte" ? "De qual conta sai o dinheiro" : "Para qual conta volta o dinheiro"}
            </Label>
            <Select value={accountId} onValueChange={setAccountId}>
              <SelectTrigger id="mov-conta" className={campo}>
                <SelectValue placeholder="Escolha a conta" />
              </SelectTrigger>
              <SelectContent>
                {accounts.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {mode === "resgate" && (
            <div className="space-y-1.5">
              <CampoDinheiro id="mov-mercado" rotulo="Quanto vale hoje" digitos={marketDigits} onChange={setMarketDigits} />
              <p className={dica}>Confira no app do banco ou da corretora: o ganho do resgate é calculado sobre este valor, e ele vira um ponto do gráfico.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <CampoDinheiro id="mov-valor" rotulo={mode === "aporte" ? "Valor a aportar" : "Valor a resgatar"} digitos={amountDigits} onChange={setAmountDigits} />
            {mode === "resgate" && (
              <Button type="button" variant="ghost" className="h-8 rounded-full px-3 text-xs text-muted-foreground" onClick={() => setAmountDigits(marketDigits)}>
                Resgatar tudo
              </Button>
            )}
          </div>

          {mode === "aporte" && (
            <>
              <div className={campoBloco}>
                <Label htmlFor="mov-data" className={rotulo}>
                  Data
                </Label>
                <Input id="mov-data" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={repeat} className={campo} />
                <p className={dica}>
                  {repeat ? "O recorrente usa o dia do mês desta data." : "Data futura fica agendada: o investido só sobe quando você confirmar o aporte."}
                </p>
              </div>
              <div className={`${caixaEdicao} flex items-center justify-between gap-3`}>
                <div>
                  <Label htmlFor="mov-repetir" className="text-sm text-foreground">
                    Repetir todo mês
                  </Label>
                  <p className={dica}>{`Aporta sozinho no dia ${dia} de cada mês, ao abrir o app.`}</p>
                </div>
                <Switch id="mov-repetir" checked={repeat} onCheckedChange={setRepeat} />
              </div>
            </>
          )}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="button" disabled={saving} onClick={() => void submit()}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {mode === "aporte" ? "Aportar" : "Resgatar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
