import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { proximoVencimento, ROTULO_RECORRENCIA, type Compromisso } from "@/modules/financas/lib/agenda";

import { dataCompleta } from "./formato";

export type NovoPagamentoCompromisso = { amount: number; date: string; accountId: string | null; categoryId: string | null; notes: string | null };

type PagarCompromissoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compromisso: Compromisso | null;
  contas: { id: string; name: string }[];
  categorias: { id: string; name: string; type: string | null }[];
  hojeIso: string;
  onPagar: (p: NovoPagamentoCompromisso) => Promise<boolean>;
};

const subtitulo = (c: Compromisso, hojeIso: string) => {
  const repete = c.recurrence === "once" ? null : ROTULO_RECORRENCIA[c.recurrence];
  const vence =
    c.due_date === hojeIso ? `vence hoje, ${dataCompleta(c.due_date)}` : `${c.due_date < hojeIso ? "venceu" : "vence"} ${dataCompleta(c.due_date)}`;
  return [c.description, repete, vence].filter(Boolean).join(" · ");
};

// Pagar (ou receber) um compromisso: sai de uma conta e vira uma transação paga, ou só marca ("fora do app").
// Quem grava é a função schedule_pay, que também cria o próximo quando o compromisso repete.
export const PagarCompromissoDialog = ({ open, onOpenChange, compromisso, contas, categorias, hojeIso, onPagar }: PagarCompromissoDialogProps) => {
  const [digitos, setDigitos] = useState("");
  const [data, setData] = useState(hojeIso);
  const [contaId, setContaId] = useState("");
  const [categoriaId, setCategoriaId] = useState("");
  const [foraDoApp, setForaDoApp] = useState(false);
  const [notas, setNotas] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const recebe = compromisso?.type === "receivable";
  const doTipo = categorias.filter((c) => c.type === (recebe ? "income" : "expense"));

  // Ao abrir: o valor previsto, hoje, a primeira conta e a categoria do compromisso.
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open || !compromisso) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setDigitos(digitosDoValor(compromisso.amount));
    setData(hojeIso);
    setContaId(contas[0]?.id ?? "");
    const tipo = compromisso.type === "receivable" ? "income" : "expense";
    setCategoriaId(categorias.some((c) => c.id === compromisso.category_id && c.type === tipo) ? (compromisso.category_id ?? "") : "");
    setForaDoApp(false);
    setNotas("");
    setErro(null);
  }, [open, compromisso, hojeIso, contas, categorias]);

  if (!compromisso) return null;

  const valor = valorDe(digitos);
  const proximo = proximoVencimento(compromisso);
  const nomeCategoria = doTipo.find((c) => c.id === categoriaId)?.name ?? null;
  const titulo = recebe ? "Receber compromisso" : "Pagar compromisso";
  const botao = recebe ? "Registrar recebimento" : "Registrar pagamento";
  const semConta = !foraDoApp && contas.length === 0;

  const registrar = async () => {
    if (valor <= 0) return setErro("Informe o valor");
    if (!data) return setErro("Informe a data");
    if (data > hojeIso) return setErro("A data não pode ser depois de hoje");
    if (!foraDoApp && !contaId) return setErro("Escolha a conta");
    if (!foraDoApp && !categoriaId) return setErro("Escolha a categoria");
    setErro(null);
    setSalvando(true);
    const ok = await onPagar({
      amount: valor,
      date: data,
      accountId: foraDoApp ? null : contaId,
      categoryId: foraDoApp ? null : categoriaId,
      notes: foraDoApp ? null : notas.trim() || null,
    });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const naCategoria = nomeCategoria ? `, na categoria ${nomeCategoria}` : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription>{subtitulo(compromisso, hojeIso)}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CampoDinheiro id="pagar-compromisso-valor" rotulo="Valor" digitos={digitos} onChange={setDigitos} />
            <div className={campoBloco}>
              <Label htmlFor="pagar-compromisso-data" className={rotulo}>
                Data do pagamento
              </Label>
              <Input id="pagar-compromisso-data" type="date" value={data} max={hojeIso} onChange={(e) => setData(e.target.value)} className={campo} />
            </div>
          </div>

          {!foraDoApp && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={campoBloco}>
                <Label htmlFor="pagar-compromisso-conta" className={rotulo}>
                  {recebe ? "Para qual conta entra o dinheiro" : "De qual conta sai o dinheiro"}
                </Label>
                {contas.length === 0 ? (
                  <p className="text-sm text-destructive">Nenhuma conta cadastrada. Cadastre uma conta ou marque como fora do app.</p>
                ) : (
                  <Select value={contaId} onValueChange={setContaId}>
                    <SelectTrigger id="pagar-compromisso-conta" className={campo}>
                      <SelectValue placeholder="Selecione" />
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
              <div className={campoBloco}>
                <Label htmlFor="pagar-compromisso-categoria" className={rotulo}>
                  Categoria
                </Label>
                <Select value={categoriaId} onValueChange={setCategoriaId}>
                  <SelectTrigger id="pagar-compromisso-categoria" className={campo}>
                    <SelectValue placeholder="Selecione" />
                  </SelectTrigger>
                  <SelectContent>
                    {doTipo.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="flex items-start justify-between gap-3 rounded-lg border border-white/9 bg-white/3 px-3.5 py-3">
            <div>
              <Label htmlFor="pagar-compromisso-fora" className="text-sm font-medium text-foreground">
                {recebe ? "Recebi fora do app" : "Paguei fora do app"}
              </Label>
              <p className={dica}>{`Não mexe em conta: só marca o compromisso como ${recebe ? "recebido" : "pago"}.`}</p>
            </div>
            <Switch id="pagar-compromisso-fora" checked={foraDoApp} onCheckedChange={setForaDoApp} />
          </div>

          {!foraDoApp && (
            <>
              <div className={campoBloco}>
                <Label htmlFor="pagar-compromisso-obs" className={rotulo}>
                  Observação (opcional)
                </Label>
                <Input id="pagar-compromisso-obs" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={200} className={campo} />
              </div>
              <p className={dica}>
                {recebe
                  ? `Vira uma transação recebida em Transações${naCategoria}: entra no saldo da conta e nas receitas do mês.`
                  : `Vira uma transação paga em Transações${naCategoria}: sai do saldo da conta e entra nas despesas do mês.`}
              </p>
            </>
          )}

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>

        <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
          <span className="text-[12.5px] text-muted-foreground">{proximo ? `Próximo: ${dataCompleta(proximo)}` : ""}</span>
          <div className="flex gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void registrar()} disabled={salvando || semConta}>
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {botao}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
