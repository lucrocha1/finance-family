import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { atrasada, parcelas, previaRenegociacao, primeiraParcelaFixa, restante, somarMeses, type Divida } from "@/modules/financas/lib/dividas";

import { brl, dataCompleta, meDeve, plural } from "./formato";

export type NovaRenegociacao = { total: number; installments: number; firstDue: string; interestRate: number | null };

type RenegociarDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  divida: Divida | null;
  hojeIso: string;
  onRenegociar: (p: NovaRenegociacao) => Promise<boolean>;
};

const taxaDe = (texto: string) => {
  const limpo = texto.trim().replace(",", ".");
  return limpo === "" ? null : Number(limpo);
};

// Renegociar: a dívida de hoje fica Renegociada e nasce uma nova (empréstimo) com o novo total, as parcelas e a data
// da primeira. A prévia mostra a parcela, até quando e quanto passa (ou falta) do restante de hoje.
export const RenegociarDialog = ({ open, onOpenChange, divida, hojeIso, onRenegociar }: RenegociarDialogProps) => {
  const [digitos, setDigitos] = useState("");
  const [vezes, setVezes] = useState("1");
  const [primeira, setPrimeira] = useState(hojeIso);
  const [juros, setJuros] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Ao abrir: o restante, as parcelas que faltam (ou 1) e a primeira daqui a um mês.
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open || !divida) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    const faltam = divida.has_installments ? Math.max(1, (divida.total_installments ?? 0) - (divida.installments_paid ?? 0)) : 1;
    setDigitos(digitosDoValor(restante(divida)));
    setVezes(String(faltam));
    setPrimeira(somarMeses(hojeIso, 1));
    setJuros("");
    setErro(null);
  }, [open, divida, hojeIso]);

  if (!divida) return null;

  const saldo = restante(divida);
  const total = valorDe(digitos);
  const n = Number(vezes);
  const nValido = Number.isInteger(n) && n >= 1 && n <= 360;
  // Parcelado com a primeira num dia que o mês anterior não tem: as parcelas venceriam em outro dia.
  const avisoDia =
    nValido && n >= 2 && primeira && !primeiraParcelaFixa(primeira)
      ? `Com a primeira em ${dataCompleta(primeira)}, as parcelas venceriam no dia ${somarMeses(somarMeses(primeira, -1), 1).slice(8, 10)}. Escolha um dia até 28.`
      : null;
  const previa = total > 0 && nValido && primeira && !avisoDia ? previaRenegociacao(total, n, primeira, saldo) : null;

  const hojeTexto = () => {
    const base = `${divida.name} · hoje: restante ${brl(saldo)}`;
    if (!divida.has_installments || !divida.total_installments) return base;
    const faltam = divida.total_installments - (divida.installments_paid ?? 0);
    const emAtraso = atrasada(divida, hojeIso) ? parcelas(divida, [], hojeIso).filter((p) => p.situacao === "atrasada").length : 0;
    return `${base}, ${plural(faltam, "parcela", "parcelas")}${emAtraso > 0 ? ` (${plural(emAtraso, "atrasada", "atrasadas")})` : ""}`;
  };

  const diferenca = () => {
    if (!previa) return "";
    if (Math.abs(previa.diferenca) < 0.005) return "igual ao restante de hoje";
    return `${brl(Math.abs(previa.diferenca))} ${previa.diferenca > 0 ? "a mais" : "a menos"} que o restante de hoje`;
  };

  const renegociar = async () => {
    const taxa = taxaDe(juros);
    if (total < 0.01) return setErro("Informe o novo total");
    if (!nValido) return setErro("Parcelas: de 1 a 360");
    if (!primeira) return setErro("Informe a primeira parcela");
    if (primeira < hojeIso) return setErro("A primeira parcela não pode ser antes de hoje");
    if (avisoDia) return setErro(null);
    if (taxa !== null && (!Number.isFinite(taxa) || taxa < 0 || taxa > 999)) return setErro("Juros: de 0 a 999% ao mês");
    setErro(null);
    setSalvando(true);
    const ok = await onRenegociar({ total, installments: n, firstDue: primeira, interestRate: taxa });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Renegociar</DialogTitle>
          <DialogDescription>{hojeTexto()}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CampoDinheiro id="renegociar-total" rotulo="Novo total a pagar" digitos={digitos} onChange={setDigitos} />
            <div className={campoBloco}>
              <Label htmlFor="renegociar-parcelas" className={rotulo}>
                Parcelas
              </Label>
              <Input
                id="renegociar-parcelas"
                type="number"
                inputMode="numeric"
                min={1}
                max={360}
                value={vezes}
                onChange={(e) => setVezes(e.target.value)}
                className={`${campo} tabular-nums`}
              />
            </div>
            <div className={campoBloco}>
              <Label htmlFor="renegociar-primeira" className={rotulo}>
                Primeira parcela
              </Label>
              <Input id="renegociar-primeira" type="date" min={hojeIso} value={primeira} onChange={(e) => setPrimeira(e.target.value)} className={campo} />
            </div>
            <div className={campoBloco}>
              <Label htmlFor="renegociar-juros" className={rotulo}>
                Juros (opcional)
              </Label>
              <Input
                id="renegociar-juros"
                inputMode="decimal"
                value={juros}
                onChange={(e) => setJuros(e.target.value.replace(/[^\d.,]/g, ""))}
                placeholder="% ao mês"
                className={`${campo} tabular-nums`}
              />
            </div>
          </div>

          {avisoDia && <p className="text-sm text-destructive">{avisoDia}</p>}

          {previa && (
            <div className="rounded-lg border border-data/20 bg-data/6 px-4 py-3.5">
              <p className="text-[15px] tabular-nums text-data">{`${n} × ${brl(previa.parcela)}`}</p>
              <p className="mt-1 text-[12.5px] text-muted-foreground">
                {`${n >= 2 ? `de ${dataCompleta(primeira)} a ${dataCompleta(previa.ultima)}` : `em ${dataCompleta(primeira)}`} · ${diferenca()}`}
              </p>
            </div>
          )}

          <p className={dica}>
            {`A dívida de hoje fica como Renegociada: sai do total que ${meDeve(divida) ? "te devem" : "você deve"} e guarda o histórico dos pagamentos. Nasce uma dívida nova com estas condições, ligada a ela.`}
          </p>

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void renegociar()} disabled={salvando}>
            {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Renegociar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
