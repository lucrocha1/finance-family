import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { diasEntre, proximaParcela, restante, type Divida } from "@/modules/financas/lib/dividas";

import { brl, dataCompleta, meDeve, plural } from "./formato";

export type NovoPagamento = { amount: number; date: string; accountId: string | null; installment: number | null; notes: string | null };

type PagamentoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  divida: Divida | null;
  contas: { id: string; name: string }[];
  hojeIso: string;
  onPagar: (p: NovoPagamento) => Promise<boolean>;
};

type Modo = "parcela" | "livre";

// Registrar pagamento (ou recebimento): a próxima parcela em aberto ou um valor livre, de uma conta ou "fora do app".
// O banco fecha sempre a parcela mais antiga, então só a próxima em aberto pode ser escolhida.
export const PagamentoDialog = ({ open, onOpenChange, divida, contas, hojeIso, onPagar }: PagamentoDialogProps) => {
  const [modo, setModo] = useState<Modo>("parcela");
  const [digitos, setDigitos] = useState("");
  const [data, setData] = useState(hojeIso);
  const [contaId, setContaId] = useState("");
  const [foraDoApp, setForaDoApp] = useState(false);
  const [notas, setNotas] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const prox = divida ? proximaParcela(divida) : null;
  const parcela = prox && prox.numero !== null ? prox : null;
  const saldo = divida ? restante(divida) : 0;

  // Ao abrir: a próxima parcela (ou o restante), hoje e a primeira conta.
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open || !divida) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    const p = proximaParcela(divida);
    const temParcela = p !== null && p.numero !== null;
    setModo(temParcela ? "parcela" : "livre");
    setDigitos(digitosDoValor(temParcela ? p.valor : restante(divida)));
    setData(hojeIso);
    setContaId(contas[0]?.id ?? "");
    setForaDoApp(false);
    setNotas("");
    setErro(null);
  }, [open, divida, hojeIso, contas]);

  if (!divida) return null;

  const recebe = meDeve(divida);
  const valor = valorDe(digitos);

  const escolher = (m: Modo) => {
    setModo(m);
    setDigitos(digitosDoValor(m === "parcela" && parcela ? parcela.valor : saldo));
  };

  const depois = () => {
    const sobra = Math.max(0, Math.round((saldo - valor) * 100) / 100);
    if (sobra <= 0.004) return "Depois dele: quitada";
    const n = divida.total_installments ?? 0;
    const valorParcela = divida.installment_amount ?? 0;
    if (divida.has_installments && n > 0 && valorParcela > 0) {
      const pagas = Math.min(n, Math.floor((divida.amount_paid + valor + 0.01) / valorParcela));
      return `Depois dele: restante ${brl(sobra)} · faltam ${plural(n - pagas, "parcela", "parcelas")}`;
    }
    return `Depois dele: restante ${brl(sobra)}`;
  };

  const rotuloParcela = () => {
    if (!parcela || !parcela.vence) return "";
    const dias = diasEntre(hojeIso, parcela.vence);
    const quando = dias < 0 ? `venceu ${dataCompleta(parcela.vence)}` : `vence ${dataCompleta(parcela.vence)}`;
    return `${parcela.numero} de ${divida.total_installments} · ${quando} · ${brl(parcela.valor)}`;
  };

  const registrar = async () => {
    if (valor <= 0) return setErro("Informe o valor");
    if (valor > saldo + 0.009) return setErro("Valor maior que o restante");
    if (!data) return setErro("Informe a data");
    if (data > hojeIso) return setErro("A data não pode ser depois de hoje");
    if (!foraDoApp && !contaId) return setErro("Escolha a conta");
    setErro(null);
    setSalvando(true);
    const ok = await onPagar({
      amount: valor,
      date: data,
      accountId: foraDoApp ? null : contaId,
      installment: modo === "parcela" && parcela ? parcela.numero : null,
      notes: notas.trim() || null,
    });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const titulo = recebe ? "Registrar recebimento" : "Registrar pagamento";
  const semConta = !foraDoApp && contas.length === 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{[divida.name, divida.counterpart_name].filter(Boolean).join(" · ")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {parcela && (
            <div className={campoBloco}>
              <p id="pagamento-parcela" className={rotulo}>
                Parcela
              </p>
              <div role="radiogroup" aria-labelledby="pagamento-parcela" className="flex flex-col gap-1.5">
                {(
                  [
                    ["parcela", rotuloParcela()],
                    ["livre", "Valor livre"],
                  ] as const
                ).map(([m, texto]) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={modo === m}
                    onClick={() => escolher(m)}
                    className={cn(
                      "rounded-lg border px-3.5 py-2.5 text-left text-[13.5px] transition-colors",
                      modo === m ? "border-white/20 bg-white/10 text-foreground" : "border-white/9 bg-white/3 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {texto}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CampoDinheiro id="pagamento-valor" rotulo="Valor" digitos={digitos} onChange={setDigitos} />
            <div className={campoBloco}>
              <Label htmlFor="pagamento-data" className={rotulo}>
                Data
              </Label>
              <Input id="pagamento-data" type="date" value={data} max={hojeIso} onChange={(e) => setData(e.target.value)} className={campo} />
            </div>
          </div>

          {!foraDoApp && (
            <div className={campoBloco}>
              <Label htmlFor="pagamento-conta" className={rotulo}>
                {recebe ? "Para qual conta volta o dinheiro" : "De qual conta sai o dinheiro"}
              </Label>
              {contas.length === 0 ? (
                <p className="text-sm text-destructive">Nenhuma conta cadastrada. Cadastre uma conta ou marque como fora do app.</p>
              ) : (
                <Select value={contaId} onValueChange={setContaId}>
                  <SelectTrigger id="pagamento-conta" className={campo}>
                    <SelectValue placeholder="Escolha a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          )}

          <div className="flex items-start justify-between gap-3 rounded-lg border border-white/9 bg-white/3 px-3.5 py-3">
            <div>
              <Label htmlFor="pagamento-fora" className="text-sm font-medium text-foreground">
                {recebe ? "Recebi fora do app" : "Paguei fora do app"}
              </Label>
              <p className={dica}>{parcela ? "Não mexe em conta: só marca a parcela como paga." : "Não mexe em conta: só registra o valor."}</p>
            </div>
            <Switch id="pagamento-fora" checked={foraDoApp} onCheckedChange={setForaDoApp} />
          </div>

          <div className={campoBloco}>
            <Label htmlFor="pagamento-obs" className={rotulo}>
              Observação (opcional)
            </Label>
            <Input id="pagamento-obs" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={200} placeholder="Ex.: pago com atraso, sem multa" className={campo} />
          </div>

          {!foraDoApp && (
            <p className={dica}>
              {recebe
                ? "Entra no extrato como recebimento de dívida: entra no saldo da conta, mas não conta como receita do mês."
                : "Entra no extrato como pagamento de dívida: sai do saldo da conta, mas não conta como despesa do mês."}
            </p>
          )}

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>

        <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
          <span className="text-[12.5px] text-muted-foreground">{depois()}</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void registrar()} disabled={salvando || semConta}>
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {titulo}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
