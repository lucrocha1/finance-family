import { useEffect, useState } from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { z } from "zod";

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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import { campo, campoBloco, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { CARD_COLORS, cardDefaultColor, cardOwnColor } from "@/modules/financas/lib/cardColors";

import { BANDEIRAS, ptCurrency, type CardBrand, type CartaoBase } from "./cartao";

const formSchema = z.object({
  name: z.string().trim().min(2, "Nome obrigatório").max(80, "Máximo de 80 caracteres"),
  last4: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{4}$/.test(value), "Últimos 4 dígitos devem ter 4 números"),
  brand: z.enum(["visa", "mastercard", "elo", "amex", "hipercard", "outro"]),
  creditLimitCents: z.number().int().min(1, "Limite obrigatório"),
  closingDay: z.number().int().min(1, "Dia inválido").max(31, "Dia inválido"),
  dueDay: z.number().int().min(1, "Dia inválido").max(31, "Dia inválido"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

type CartaoFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = novo cartão. */
  editando: CartaoBase | null;
  onSalvo: () => void;
  /** Depois de excluir (a tela do cartão volta para a lista); sem ele, chama onSalvo. */
  onExcluido?: () => void;
};

// Novo cartão e editar cartão (nome, final, bandeira, limite, fechamento, vencimento e cor). O cartão
// mantém a cor escolhida (decisão do Lucas, 15/12). Excluir desvincula as compras antes.
export const CartaoFormDialog = ({ open, onOpenChange, editando, onSalvo, onExcluido }: CartaoFormDialogProps) => {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [last4, setLast4] = useState("");
  const [brand, setBrand] = useState<CardBrand>("visa");
  const [creditLimitDigits, setCreditLimitDigits] = useState("");
  const [closingDay, setClosingDay] = useState("15");
  const [dueDay, setDueDay] = useState("22");
  const [color, setColor] = useState(cardDefaultColor("visa"));
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (editando) {
      setName(editando.name ?? "");
      setLast4((editando.last4 ?? "").replace(/\D/g, "").slice(0, 4));
      setBrand(((editando.brand ?? "outro") as CardBrand) || "outro");
      setCreditLimitDigits(String(Math.round(Number(editando.credit_limit || 0) * 100)));
      setClosingDay(String(editando.closing_day || 1));
      setDueDay(String(editando.due_day || 1));
      setColor(cardOwnColor(editando.color) ?? cardDefaultColor(editando.brand));
    } else {
      setName("");
      setLast4("");
      setBrand("visa");
      setCreditLimitDigits("");
      setClosingDay("15");
      setDueDay("22");
      setColor(cardDefaultColor("visa"));
    }
  }, [open, editando]);

  const creditLimitCents = Number(creditLimitDigits || "0");
  const canSave =
    name.trim().length >= 2 &&
    creditLimitCents > 0 &&
    Number(closingDay) >= 1 &&
    Number(closingDay) <= 31 &&
    Number(dueDay) >= 1 &&
    Number(dueDay) <= 31;

  const saveCard = async () => {
    const ctx = requireUser(user?.id);
    if (!ctx) return;

    const parsed = formSchema.safeParse({
      name,
      last4,
      brand,
      creditLimitCents,
      closingDay: Number(closingDay),
      dueDay: Number(dueDay),
      color,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }

    setSaving(true);
    setFormError(null);
    const payloadBase = {
      name: parsed.data.name,
      brand: parsed.data.brand,
      credit_limit: parsed.data.creditLimitCents / 100,
      closing_day: parsed.data.closingDay,
      due_day: parsed.data.dueDay,
      color: parsed.data.color,
    };
    const payloadWithLast4 = { ...payloadBase, last4: parsed.data.last4 || null };
    const payloadWithLastDigits = { ...payloadBase, last_digits: parsed.data.last4 || null };

    // Bancos antigos guardam o final em last_digits: tenta last4 e, se a coluna não existe, last_digits.
    let result;
    if (editando) {
      result = await supabase.from("cards").update(payloadWithLast4).eq("id", editando.id);
      if (result.error && result.error.message.toLowerCase().includes("last4")) {
        result = await supabase.from("cards").update(payloadWithLastDigits).eq("id", editando.id);
      }
    } else {
      result = await supabase.from("cards").insert({ ...payloadWithLast4, user_id: ctx.userId });
      if (result.error && result.error.message.toLowerCase().includes("last4")) {
        result = await supabase.from("cards").insert({ ...payloadWithLastDigits, user_id: ctx.userId });
      }
    }
    setSaving(false);

    if (result.error) {
      toast.error("Não foi possível salvar o cartão");
      return;
    }
    onOpenChange(false);
    toast.success(editando ? "Cartão atualizado!" : "Cartão criado!");
    onSalvo();
  };

  const deleteCard = async () => {
    if (!editando) return;
    setDeleting(true);
    // Desvincula as compras do cartão antes de excluí-lo: sem isso a FK bloquearia a exclusão (ou deixaria
    // compras órfãs). Elas viram despesas avulsas (card_id e account_id nulos não mexem em saldo).
    await supabase.from("transactions").update({ card_id: null }).eq("card_id", editando.id);
    const { error } = await supabase.from("cards").delete().eq("id", editando.id);
    setDeleting(false);
    if (error) {
      toast.error("Não foi possível excluir o cartão");
      return;
    }
    setDeleteOpen(false);
    onOpenChange(false);
    toast.success("Cartão excluído!");
    (onExcluido ?? onSalvo)();
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[480px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar cartão" : "Novo cartão"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className={campoBloco}>
              <Label htmlFor="cartao-nome" className={rotulo}>
                Nome do cartão
              </Label>
              <Input id="cartao-nome" value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Nubank, Itaú Platinum" className={campo} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className={campoBloco}>
                <Label htmlFor="cartao-final" className={rotulo}>
                  Últimos 4 dígitos
                </Label>
                <Input
                  id="cartao-final"
                  value={last4}
                  onChange={(event) => setLast4(event.target.value.replace(/\D/g, "").slice(0, 4))}
                  placeholder="0000"
                  maxLength={4}
                  inputMode="numeric"
                  className={campo}
                />
              </div>
              <div className={campoBloco}>
                <Label className={rotulo}>Bandeira</Label>
                <Select
                  value={brand}
                  onValueChange={(value) => {
                    const nextBrand = value as CardBrand;
                    setBrand(nextBrand);
                    if (!editando) setColor(cardDefaultColor(nextBrand));
                  }}
                >
                  <SelectTrigger className={campo} aria-label="Bandeira">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BANDEIRAS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className={campoBloco}>
              <Label htmlFor="cartao-limite" className={rotulo}>
                Limite de crédito
              </Label>
              <Input
                id="cartao-limite"
                value={ptCurrency.format(creditLimitCents / 100)}
                onChange={(event) => setCreditLimitDigits(event.target.value.replace(/\D/g, ""))}
                placeholder="R$ 0,00"
                inputMode="numeric"
                className={campo}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className={campoBloco}>
                <Label htmlFor="cartao-fechamento" className={rotulo}>
                  Dia de fechamento
                </Label>
                <Input
                  id="cartao-fechamento"
                  value={closingDay}
                  onChange={(event) => setClosingDay(event.target.value.replace(/\D/g, "").slice(0, 2))}
                  placeholder="Ex.: 15"
                  inputMode="numeric"
                  className={campo}
                />
              </div>
              <div className={campoBloco}>
                <Label htmlFor="cartao-vencimento" className={rotulo}>
                  Dia de vencimento
                </Label>
                <Input
                  id="cartao-vencimento"
                  value={dueDay}
                  onChange={(event) => setDueDay(event.target.value.replace(/\D/g, "").slice(0, 2))}
                  placeholder="Ex.: 22"
                  inputMode="numeric"
                  className={campo}
                />
              </div>
            </div>

            <div className={campoBloco}>
              <Label className={rotulo}>Cor do cartão</Label>
              <div className="flex flex-wrap gap-2">
                {CARD_COLORS.map((option) => {
                  const active = option.toLowerCase() === color.toLowerCase();
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setColor(option)}
                      className="relative h-8 w-8 rounded-full border border-white/30 transition-transform hover:scale-105"
                      style={{ backgroundColor: option }}
                      aria-label={`Cor ${option}`}
                      aria-pressed={active}
                    >
                      {active ? <Check className="absolute left-1/2 top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 text-white" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>

            {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
          </div>

          <DialogFooter className="mt-2 flex items-center justify-between gap-2 sm:justify-between">
            {editando ? (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void saveCard()} disabled={!canSave || saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editando ? "Salvar alterações" : "Salvar"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir o cartão?</AlertDialogTitle>
            <AlertDialogDescription>As compras deste cartão ficam sem cartão, e os benefícios anotados saem junto.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={(event) => {
                event.preventDefault();
                if (!deleting) void deleteCard();
              }}
            >
              {deleting ? "Excluindo..." : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
