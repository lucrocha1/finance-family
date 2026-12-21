import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { z } from "zod";

import { SegmentedControl } from "@/components/base/SegmentedControl";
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
import { toast } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { editableCounterpartType, type EditableCounterpartType } from "@/modules/financas/lib/debtCounterpart";
import { somarMeses, type Divida } from "@/modules/financas/lib/dividas";

import { brl, hojeLocalIso, PRIORIDADES } from "./formato";

type DebtType = Divida["type"];
type DebtDirection = Divida["direction"];
type InterestType = "monthly" | "yearly" | "total";
type Priority = Divida["priority"];

type DividaFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = nova dívida. */
  divida: Divida | null;
  userId: string | undefined;
  /** Renegociada ou nascida de renegociação: só nome, outra parte, prioridade e observação mudam. */
  travarValores: boolean;
  /** Sem pagamentos (o banco recusa excluir com pagamentos). */
  podeExcluir: boolean;
  /** Por que não dá para excluir (padrão: tem pagamentos). */
  motivoNaoExcluir?: string;
  /** O que excluir faz além de apagar (a dívida nascida de renegociação desfaz a renegociação). */
  avisoExcluir: string | null;
  onSalvo: () => void;
  onExcluir: () => Promise<boolean>;
};

// As regras do formulário são as de antes (pages/Debts.tsx até dezembro de 2026): mesmo esquema, mesma prévia de
// juros (Tabela Price no parcelado, pró-rata no pagamento único) e a mesma conta ao salvar.
const debtSchema = z
  .object({
    type: z.enum(["debt", "loan"]),
    direction: z.enum(["i_owe", "they_owe"]),
    name: z.string().trim().min(2, "Nome obrigatório").max(120, "Máximo 120 caracteres"),
    counterpartType: z.enum(["person", "company"]),
    counterpartName: z.string().trim().max(120).optional(),
    originalAmountCents: z.number().int().min(1, "Valor original obrigatório").max(100_000_000_000, "Valor muito alto"),
    hasInterest: z.boolean(),
    interestRate: z.number().min(0).max(999).optional(),
    interestType: z.enum(["monthly", "yearly", "total"]).optional(),
    hasInstallments: z.boolean(),
    totalInstallments: z.number().int().min(2).max(360).optional(),
    startDate: z.string().min(10, "Data de início obrigatória"),
    dueDate: z.string().optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]),
    description: z.string().trim().max(400).optional(),
  })
  .superRefine((values, ctx) => {
    if (!(values.counterpartName ?? "").trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["counterpartName"], message: "Informe o nome da outra parte" });
    }

    if (values.type === "loan" && values.hasInterest) {
      if (!values.interestType) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["interestType"], message: "Selecione o tipo de juros" });
      }
      if ((values.interestRate ?? 0) <= 0) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["interestRate"], message: "Taxa de juros inválida" });
      }
      // Empréstimo à vista com juros pró-rata (mensal/anual) precisa de vencimento futuro, senão os dias são 0 e o
      // juro fica R$ 0 sem aviso.
      if (!values.hasInstallments && values.interestType !== "total") {
        if (!values.dueDate) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dueDate"], message: "Informe o vencimento para calcular os juros" });
        } else if (values.dueDate <= values.startDate) {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dueDate"], message: "Vencimento deve ser depois do início" });
        }
      }
    }

    if (values.type === "loan" && values.hasInstallments && !values.totalInstallments) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["totalInstallments"], message: "Informe o número de parcelas" });
    }

    if (values.type === "debt" && !values.dueDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["dueDate"], message: "Data de vencimento obrigatória" });
    }
  });

export const DividaFormDialog = ({
  open,
  onOpenChange,
  divida,
  userId,
  travarValores,
  podeExcluir,
  motivoNaoExcluir = "Tem pagamentos: desfaça-os antes de excluir",
  avisoExcluir,
  onSalvo,
  onExcluir,
}: DividaFormDialogProps) => {
  const [type, setType] = useState<DebtType>("debt");
  const [direction, setDirection] = useState<DebtDirection>("i_owe");
  const [name, setName] = useState("");
  const [counterpartType, setCounterpartType] = useState<EditableCounterpartType>("person");
  const [counterpartName, setCounterpartName] = useState("");
  const [originalAmountDigits, setOriginalAmountDigits] = useState("");
  const [iofDigits, setIofDigits] = useState("");
  const [hasInterest, setHasInterest] = useState(false);
  const [interestRate, setInterestRate] = useState("1,99");
  const [interestType, setInterestType] = useState<InterestType>("monthly");
  const [hasInstallments, setHasInstallments] = useState(false);
  const [totalInstallments, setTotalInstallments] = useState("12");
  const [startDate, setStartDate] = useState(hojeLocalIso());
  const [dueDate, setDueDate] = useState(hojeLocalIso());
  const [priority, setPriority] = useState<Priority>("medium");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmarExcluir, setConfirmarExcluir] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  // Ao abrir: os valores da dívida (editar) ou os de uma nova.
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    const hoje = hojeLocalIso();
    setType(divida?.type ?? "debt");
    setDirection(divida?.direction ?? "i_owe");
    setName(divida?.name ?? "");
    setCounterpartType(editableCounterpartType(divida?.counterpart_type ?? null));
    setCounterpartName(divida?.counterpart_name ?? "");
    setOriginalAmountDigits(divida ? digitosDoValor(divida.original_amount) : "");
    setIofDigits(divida?.iof_amount ? digitosDoValor(divida.iof_amount) : "");
    setHasInterest(Boolean(divida?.has_interest));
    setInterestRate(divida?.interest_rate ? String(divida.interest_rate).replace(".", ",") : "1,99");
    setInterestType(divida?.interest_type ?? "monthly");
    setHasInstallments(Boolean(divida?.has_installments));
    setTotalInstallments(String(divida?.total_installments ?? 12));
    setStartDate(divida?.start_date || hoje);
    setDueDate(divida?.due_date ?? hoje);
    setPriority(divida?.priority ?? "medium");
    setDescription(divida?.description ?? "");
    setFormError(null);
  }, [open, divida]);

  const originalAmount = valorDe(originalAmountDigits);
  const installmentsCount = Number(totalInstallments || "0");
  const monthlyRate = Number(interestRate.replace(",", ".") || "0");
  const iofAmount = valorDe(iofDigits);

  const daysBetween = useMemo(() => {
    if (!startDate || !dueDate) return 0;
    const a = new Date(`${startDate}T00:00:00`);
    const b = new Date(`${dueDate}T00:00:00`);
    return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86_400_000));
  }, [startDate, dueDate]);

  const interestPreview = useMemo(() => {
    if (type !== "loan" || !hasInterest || monthlyRate <= 0) return 0;
    const base = originalAmount;

    // Parcelado: Tabela Price (PMT). O principal amortiza a cada parcela; o IOF é financiado (entra no principal).
    if (hasInstallments && installmentsCount >= 2) {
      // Juros "total": percentual único sobre o principal, sem Price.
      if (interestType === "total") return base * (monthlyRate / 100);
      // Taxa efetiva mensal: mensal direto; anual vira o equivalente composto mensal.
      const i = interestType === "yearly" ? Math.pow(1 + monthlyRate / 100, 1 / 12) - 1 : monthlyRate / 100;
      const principal = base + iofAmount;
      const pmt = (principal * i) / (1 - Math.pow(1 + i, -installmentsCount));
      const pmtRounded = Math.round(pmt * 100) / 100;
      // O total fecha em parcela × n (parcelas iguais).
      return pmtRounded * installmentsCount - base - iofAmount;
    }

    // Pagamento único: juros simples pró-rata pelos dias corridos.
    if (interestType === "monthly") return base * (monthlyRate / 100 / 30) * daysBetween;
    if (interestType === "yearly") return base * (monthlyRate / 100 / 365) * daysBetween;
    return base * (monthlyRate / 100);
  }, [daysBetween, hasInstallments, hasInterest, installmentsCount, interestType, iofAmount, monthlyRate, originalAmount, type]);

  const totalWithInterestPreview = originalAmount + interestPreview + iofAmount;
  const installmentAmountPreview =
    type === "loan" && hasInstallments && installmentsCount >= 2 ? Math.round((totalWithInterestPreview / installmentsCount) * 100) / 100 : 0;

  // Empréstimo parcelado: o vencimento é a próxima parcela em aberto (como o gatilho e o cronograma).
  useEffect(() => {
    if (travarValores) return;
    if (type === "loan" && hasInstallments && installmentsCount >= 2 && startDate) {
      setDueDate(somarMeses(startDate, (divida?.installments_paid ?? 0) + 1));
    }
  }, [divida, hasInstallments, installmentsCount, startDate, type, travarValores]);

  const saveDebt = async () => {
    const sessao = requireUser(userId);
    if (!sessao) return;

    if (divida && travarValores) {
      if (name.trim().length < 2) return setFormError("Nome obrigatório");
      if (!counterpartName.trim()) return setFormError("Informe o nome da outra parte");
      setSaving(true);
      setFormError(null);
      const { error } = await supabase
        .from("debts")
        .update({
          name: name.trim(),
          description: description.trim() || null,
          counterpart_name: counterpartName.trim(),
          counterpart_type: counterpartType,
          priority,
        })
        .eq("id", divida.id);
      setSaving(false);
      if (error) {
        toast.error(error.message || "Erro ao salvar dívida");
        return;
      }
      toast.success("Dívida atualizada");
      onOpenChange(false);
      onSalvo();
      return;
    }

    const parsed = debtSchema.safeParse({
      type,
      direction,
      name,
      counterpartType,
      counterpartName,
      originalAmountCents: Number(originalAmountDigits || "0"),
      hasInterest,
      interestRate: Number(interestRate.replace(",", ".") || "0"),
      interestType,
      hasInstallments,
      totalInstallments: Number(totalInstallments || "0"),
      startDate,
      dueDate,
      priority,
      description,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }

    const installmentsN = Number(parsed.data.totalInstallments || 1);
    const isInstallmentLoan = parsed.data.type === "loan" && parsed.data.hasInstallments;
    // Parcelado: parcela arredondada a centavos e total = parcela × n, coerente com o gatilho
    // (installments_paid = floor(pago / parcela)).
    const installmentAmount = isInstallmentLoan ? Math.round((totalWithInterestPreview / installmentsN) * 100) / 100 : null;
    const totalWithInterest =
      parsed.data.type !== "loan"
        ? parsed.data.originalAmountCents / 100
        : isInstallmentLoan
          ? Math.round((installmentAmount as number) * installmentsN * 100) / 100
          : totalWithInterestPreview;

    // O gatilho só recalcula quando um pagamento muda. Ao editar uma dívida com pagamentos, o novo total e a parcela
    // precisam bater com o que já foi pago.
    const paidSoFar = divida ? Number(divida.amount_paid || 0) : 0;
    const syncedInstallmentsPaid = isInstallmentLoan ? Math.min(Math.floor((paidSoFar + 0.01) / (installmentAmount as number)), installmentsN) : null;
    const syncedIsPaid = isInstallmentLoan ? (syncedInstallmentsPaid as number) >= installmentsN : paidSoFar >= totalWithInterest - 0.01;
    const syncedStatus = !divida ? "active" : divida.status === "renegotiated" ? "renegotiated" : syncedIsPaid ? "paid_off" : "active";

    const payload = {
      name: parsed.data.name,
      description: parsed.data.description?.trim() || null,
      type: parsed.data.type,
      direction: parsed.data.direction,
      counterpart_name: parsed.data.counterpartName?.trim() || null,
      counterpart_type: parsed.data.counterpartType,
      counterpart_member_id: null,
      original_amount: parsed.data.originalAmountCents / 100,
      total_with_interest: totalWithInterest,
      iof_amount: parsed.data.type === "loan" ? iofAmount : 0,
      amount_paid: divida ? divida.amount_paid : 0,
      has_interest: parsed.data.type === "loan" ? parsed.data.hasInterest : false,
      interest_rate: parsed.data.type === "loan" && parsed.data.hasInterest ? parsed.data.interestRate : null,
      interest_type: parsed.data.type === "loan" && parsed.data.hasInterest ? parsed.data.interestType : null,
      has_installments: parsed.data.type === "loan" ? parsed.data.hasInstallments : false,
      total_installments: parsed.data.type === "loan" && parsed.data.hasInstallments ? parsed.data.totalInstallments : null,
      installments_paid: isInstallmentLoan ? syncedInstallmentsPaid : null,
      installment_amount: isInstallmentLoan ? installmentAmount : null,
      start_date: parsed.data.startDate,
      due_date: parsed.data.dueDate || null,
      status: syncedStatus,
      priority: parsed.data.priority,
    };

    setSaving(true);
    setFormError(null);
    const { error } = divida
      ? await supabase.from("debts").update(payload).eq("id", divida.id)
      : await supabase.from("debts").insert({ ...payload, user_id: sessao.userId });
    setSaving(false);

    if (error) {
      toast.error(error.message || "Erro ao salvar dívida");
      return;
    }
    toast.success(divida ? "Dívida atualizada" : "Dívida criada");
    onOpenChange(false);
    onSalvo();
  };

  const excluir = async () => {
    setExcluindo(true);
    const ok = await onExcluir();
    setExcluindo(false);
    if (ok) {
      setConfirmarExcluir(false);
      onOpenChange(false);
    }
  };

  const travado = travarValores;
  const pessoa = counterpartType === "person";
  const titulo = divida ? "Editar dívida" : type === "loan" ? "Novo empréstimo" : "Nova dívida";

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[580px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{titulo}</DialogTitle>
            <DialogDescription>
              {travado
                ? "Dívida renegociada: só o nome, a outra parte, a prioridade e a observação mudam."
                : divida
                  ? "Mudar valores, juros ou parcelas recalcula o total e mantém o que já foi pago."
                  : "Para algo com juros, parcelas ou saldo que muda no tempo. As parcelas aparecem na Agenda de pagamentos."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-x-6 gap-y-4">
              <div className={campoBloco}>
                <p className={rotulo}>Tipo</p>
                <SegmentedControl
                  size="sm"
                  aria-label="Tipo"
                  value={type}
                  onChange={setType}
                  disabled={travado}
                  options={[
                    { value: "debt", label: "Dívida simples" },
                    { value: "loan", label: "Empréstimo (com juros)" },
                  ]}
                />
              </div>
              <div className={campoBloco}>
                <p className={rotulo}>Direção</p>
                <SegmentedControl
                  size="sm"
                  aria-label="Direção"
                  value={direction}
                  onChange={setDirection}
                  disabled={travado}
                  options={[
                    { value: "i_owe", label: "Eu devo" },
                    { value: "they_owe", label: "Me devem" },
                  ]}
                />
              </div>
            </div>

            <div className={campoBloco}>
              <Label htmlFor="divida-nome" className={rotulo}>
                Nome
              </Label>
              <Input
                id="divida-nome"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Empréstimo do carro, Dívida com o João"
                maxLength={120}
                className={campo}
              />
            </div>

            <div className={campoBloco}>
              <p className={rotulo}>Quem é a outra parte</p>
              <SegmentedControl
                size="sm"
                aria-label="Quem é a outra parte"
                value={counterpartType}
                onChange={setCounterpartType}
                options={[
                  { value: "person", label: "Pessoa" },
                  { value: "company", label: "Empresa ou banco" },
                ]}
              />
              <Label htmlFor="divida-outra-parte" className="sr-only">
                {pessoa ? "Nome da pessoa" : "Nome da empresa ou banco"}
              </Label>
              <Input
                id="divida-outra-parte"
                value={counterpartName}
                onChange={(e) => setCounterpartName(e.target.value)}
                placeholder={pessoa ? "Nome da pessoa" : "Nome da empresa ou banco"}
                maxLength={120}
                className={campo}
              />
            </div>

            <CampoDinheiro id="divida-valor" rotulo="Valor original" digitos={originalAmountDigits} onChange={setOriginalAmountDigits} disabled={travado} />

            {type === "loan" && (
              <>
                <div className={campoBloco}>
                  <p className={rotulo}>Juros</p>
                  <SegmentedControl
                    size="sm"
                    aria-label="Juros"
                    value={hasInterest ? "sim" : "nao"}
                    onChange={(v) => setHasInterest(v === "sim")}
                    disabled={travado}
                    options={[
                      { value: "sim", label: "Tem juros" },
                      { value: "nao", label: "Sem juros" },
                    ]}
                  />
                </div>

                {hasInterest && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className={campoBloco}>
                      <Label htmlFor="divida-taxa" className={rotulo}>
                        Taxa de juros (%)
                      </Label>
                      <Input
                        id="divida-taxa"
                        inputMode="decimal"
                        value={interestRate}
                        onChange={(e) => setInterestRate(e.target.value.replace(/[^\d.,]/g, ""))}
                        placeholder="1,99"
                        disabled={travado}
                        className={`${campo} tabular-nums`}
                      />
                    </div>
                    <div className={campoBloco}>
                      <p className={rotulo}>Taxa</p>
                      <SegmentedControl
                        size="sm"
                        aria-label="Tipo da taxa"
                        value={interestType}
                        onChange={setInterestType}
                        disabled={travado}
                        options={[
                          { value: "monthly", label: "Ao mês" },
                          { value: "yearly", label: "Ao ano" },
                          { value: "total", label: "Total" },
                        ]}
                      />
                    </div>
                  </div>
                )}

                <CampoDinheiro id="divida-iof" rotulo="IOF (opcional)" digitos={iofDigits} onChange={setIofDigits} placeholder="R$ 0,00" disabled={travado} />

                {(hasInterest || iofAmount > 0) && (
                  <div className="space-y-1 rounded-lg border border-white/9 bg-white/3 px-3.5 py-3 text-[13px] text-muted-foreground">
                    <p>
                      Principal: <span className="tabular-nums text-foreground">{brl(originalAmount)}</span>
                    </p>
                    {hasInterest && interestPreview > 0 && (
                      <p>
                        Juros: <span className="tabular-nums text-foreground">{brl(interestPreview)}</span>
                        {!hasInstallments && <span className="text-xs">{` (${daysBetween} dia${daysBetween === 1 ? "" : "s"})`}</span>}
                      </p>
                    )}
                    {iofAmount > 0 && (
                      <p>
                        IOF: <span className="tabular-nums text-foreground">{brl(iofAmount)}</span>
                      </p>
                    )}
                    <p className="border-t border-white/9 pt-1 text-foreground">
                      Total: <span className="tabular-nums font-medium">{brl(totalWithInterestPreview)}</span>
                    </p>
                  </div>
                )}

                <div className={campoBloco}>
                  <p className={rotulo}>Parcelas</p>
                  <SegmentedControl
                    size="sm"
                    aria-label="Parcelas"
                    value={hasInstallments ? "parcelado" : "avista"}
                    onChange={(v) => setHasInstallments(v === "parcelado")}
                    disabled={travado}
                    options={[
                      { value: "parcelado", label: "Parcelado" },
                      { value: "avista", label: "À vista" },
                    ]}
                  />
                </div>

                {hasInstallments && (
                  <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                    <div className={campoBloco}>
                      <Label htmlFor="divida-parcelas" className={rotulo}>
                        Número de parcelas
                      </Label>
                      <Input
                        id="divida-parcelas"
                        type="number"
                        min={2}
                        max={360}
                        value={totalInstallments}
                        onChange={(e) => setTotalInstallments(e.target.value)}
                        disabled={travado}
                        className={`${campo} tabular-nums`}
                      />
                    </div>
                    <p className="pb-2.5 text-[13px] text-muted-foreground">
                      {`${Math.max(2, installmentsCount || 2)}x de `}
                      <span className="tabular-nums text-foreground">{brl(installmentAmountPreview || 0)}</span>
                    </p>
                  </div>
                )}
              </>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={campoBloco}>
                <Label htmlFor="divida-inicio" className={rotulo}>
                  Início
                </Label>
                <Input id="divida-inicio" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={travado} className={campo} />
              </div>
              <div className={campoBloco}>
                <Label htmlFor="divida-vencimento" className={rotulo}>
                  Vencimento
                </Label>
                <Input id="divida-vencimento" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} disabled={travado} className={campo} />
              </div>
            </div>

            <div className={campoBloco}>
              <p className={rotulo}>Prioridade</p>
              <SegmentedControl
                size="sm"
                aria-label="Prioridade"
                value={priority}
                onChange={setPriority}
                options={(["low", "medium", "high", "urgent"] as const).map((p) => ({ value: p, label: PRIORIDADES[p] }))}
              />
            </div>

            <div className={campoBloco}>
              <Label htmlFor="divida-observacao" className={rotulo}>
                Observação
              </Label>
              <Textarea
                id="divida-observacao"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={2}
                maxLength={400}
                className="rounded-lg border-white/9 bg-white/4 text-[13.5px]"
              />
            </div>

            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>

          <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
            <div className="flex flex-col items-start gap-1">
              {divida && (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                    disabled={!podeExcluir}
                    onClick={() => setConfirmarExcluir(true)}
                  >
                    Excluir
                  </Button>
                  {!podeExcluir && <p className={dica}>{motivoNaoExcluir}</p>}
                </>
              )}
            </div>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void saveDebt()} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmarExcluir} onOpenChange={setConfirmarExcluir}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Excluir ${divida?.name ?? "a dívida"}?`}</AlertDialogTitle>
            <AlertDialogDescription>{avisoExcluir ?? "A dívida sai da lista. Não dá para desfazer."}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={excluindo}
              onClick={(event) => {
                event.preventDefault();
                void excluir();
              }}
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
            >
              Excluir dívida
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
