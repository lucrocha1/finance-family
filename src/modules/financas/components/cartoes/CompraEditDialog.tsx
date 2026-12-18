import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";

import { ptCurrency, type CompraLinha } from "./cartao";

// Repasse não tem categoria (fica fora do resultado do mês): a categoria só é exigida fora dele.
const formSchema = (semCategoria: boolean) =>
  z.object({
    description: z.string().trim().min(2, "Descrição obrigatória").max(120, "Máximo de 120 caracteres"),
    amountCents: z.number().int().min(1, "Valor obrigatório"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
    categoryId: semCategoria ? z.string() : z.string().min(1, "Categoria obrigatória"),
    status: z.enum(["paid", "pending"]),
    notes: z.string().trim().max(600, "Máximo de 600 caracteres").optional(),
  });

type CompraEditDialogProps = {
  /** A compra em edição; null = fechado. */
  compra: CompraLinha | null;
  categorias: { id: string; name: string }[];
  onOpenChange: (open: boolean) => void;
  onSalvo: () => void;
};

// Editar uma compra da fatura: descrição, valor, data, categoria e observações. A situação não muda por
// aqui: compra de cartão só fica paga pelo "Pagar fatura".
export const CompraEditDialog = ({ compra, categorias, onOpenChange, onSalvo }: CompraEditDialogProps) => {
  const editing = compra;
  const [description, setDescription] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [date, setDate] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    setDescription(editing.description ?? "");
    setAmountDigits(String(Math.round(Number(editing.amount || 0) * 100)));
    setDate(editing.date);
    setCategoryId(editing.category_id ?? "");
    setNotes(editing.notes ?? "");
    setFormError(null);
  }, [editing]);

  const status: "paid" | "pending" = editing?.status === "paid" ? "paid" : "pending";
  const amountCents = Number(amountDigits || "0");

  const saveEdit = async () => {
    if (!editing) return;
    const parsed = formSchema(Boolean(editing.repasse_id)).safeParse({ description, amountCents, date, categoryId, status, notes });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from("transactions")
      .update({
        description: parsed.data.description,
        amount: parsed.data.amountCents / 100,
        date: parsed.data.date,
        category_id: editing.repasse_id ? null : parsed.data.categoryId,
        // status NÃO é gravado aqui: compras de cartão só são quitadas pelo "Pagar fatura" (RPC
        // pay_card_invoice). Marcar 'paid' avulso sumiria a dívida do limite sem debitar a conta.
        notes: parsed.data.notes?.trim() || null,
      })
      .eq("id", editing.id);
    setSaving(false);
    if (error) {
      toast.error("Não foi possível salvar a compra");
      return;
    }
    toast.success("Compra atualizada!");
    onOpenChange(false);
    onSalvo();
  };

  return (
    <Dialog open={editing != null} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[480px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Editar compra</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className={campoBloco}>
            <Label htmlFor="compra-descricao" className={rotulo}>
              Descrição
            </Label>
            <Input id="compra-descricao" value={description} onChange={(event) => setDescription(event.target.value)} className={campo} />
          </div>
          <div className={campoBloco}>
            <Label htmlFor="compra-valor" className={rotulo}>
              Valor
            </Label>
            <Input
              id="compra-valor"
              value={ptCurrency.format(amountCents / 100)}
              onChange={(event) => setAmountDigits(event.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              className={campo}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className={campoBloco}>
              <Label htmlFor="compra-data" className={rotulo}>
                Data
              </Label>
              <Input id="compra-data" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={campo} />
            </div>
            <div className={campoBloco}>
              <Label className={rotulo}>Situação</Label>
              <div className={cn(campo, "flex items-center border px-3")}>
                <span className={cn("text-sm font-semibold", status === "paid" ? "text-success" : "text-warning")}>{status === "paid" ? "Paga" : "Pendente"}</span>
              </div>
              <p className={dica}>Fica paga ao pagar a fatura.</p>
            </div>
          </div>
          {editing?.repasse_id ? (
            <div className={campoBloco}>
              <Label className={rotulo}>Categoria</Label>
              <p className="text-sm text-muted-foreground">{`Repasse · ${editing.repasse_pessoa ?? ""}. Fica fora do resultado do mês.`}</p>
            </div>
          ) : (
            <div className={campoBloco}>
              <Label className={rotulo}>Categoria</Label>
              <Select value={categoryId || ""} onValueChange={setCategoryId}>
                <SelectTrigger className={campo} aria-label="Categoria">
                  <SelectValue placeholder="Escolha" />
                </SelectTrigger>
                <SelectContent>
                  {categorias.map((categoria) => (
                    <SelectItem key={categoria.id} value={categoria.id}>
                      {categoria.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className={campoBloco}>
            <Label htmlFor="compra-notas" className={rotulo}>
              Observações
            </Label>
            <Input id="compra-notas" value={notes} onChange={(event) => setNotes(event.target.value)} className={campo} />
          </div>
          {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void saveEdit()} disabled={saving}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Salvar alterações
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
