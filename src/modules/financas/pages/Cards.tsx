import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Pencil, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { PageSkeleton } from "@/components/base/PageSkeleton";
import { EmptyState } from "@/components/base/EmptyState";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { CartaoFormDialog } from "@/modules/financas/components/cartoes/CartaoFormDialog";
import { computeSpentByCard, type CardSpentResult } from "@/modules/financas/lib/cardSpent";
import { cardGradient } from "@/modules/financas/lib/cardColors";
import { usageBarClass } from "@/lib/usageBar";

type CardBrand = "visa" | "mastercard" | "elo" | "amex" | "hipercard" | "outro";

type CardRow = {
  id: string;
  name: string;
  brand: CardBrand | null;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
  color: string | null;
  last4: string | null;
};

type TxExpenseRow = {
  card_id: string | null;
  amount: number;
  status: string | null;
  date: string;
  is_recurring: boolean | null;
  recurrence_parent_id: string | null;
  is_installment: boolean | null;
};

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const BRAND_OPTIONS: { value: CardBrand; label: string; icon: string }[] = [
  { value: "visa", label: "Visa", icon: "V" },
  { value: "mastercard", label: "Mastercard", icon: "MC" },
  { value: "elo", label: "Elo", icon: "E" },
  { value: "amex", label: "Amex", icon: "AX" },
  { value: "hipercard", label: "Hipercard", icon: "H" },
  { value: "outro", label: "Outro", icon: "•" },
];

const CardsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [spentMap, setSpentMap] = useState<Map<string, CardSpentResult>>(new Map());

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CardRow | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setCards([]);
      setSpentMap(new Map());
      setLoading(false);
      return;
    }

    setLoading(true);
    // RLS (user_id = auth.uid()) já isola os cartões do usuário.
    const cardsRes = await supabase.from("cards").select("*").order("name", { ascending: true });
    if (cardsRes.error) {
      toast.error("Erro ao carregar cartões");
      setLoading(false);
      return;
    }

    const normalizedCards = ((cardsRes.data as Record<string, unknown>[] | null) ?? []).map<CardRow>((row) => ({
      id: String(row.id ?? ""),
      name: String(row.name ?? "Cartão"),
      brand: (String(row.brand ?? "outro") as CardBrand) ?? "outro",
      credit_limit: Number(row.credit_limit ?? 0),
      closing_day: Number(row.closing_day ?? 1),
      due_day: Number(row.due_day ?? 1),
      color: (row.color as string | null) ?? null,
      last4: (row.last4 as string | null) ?? (row.last_digits as string | null) ?? null,
    }));

    setCards(normalizedCards);

    if (!normalizedCards.length) {
      setSpentMap(new Map());
      setLoading(false);
      return;
    }

    // Limite comprometido = despesas do ciclo aberto + ciclos futuros
    // (parcelas/recorrentes). Compras de ciclos passados que continuam
    // pending são tratadas como "em atraso" e não inflam o limite, mas
    // ficam visíveis pra reconciliação.
    const txRes = await supabase
      .from("transactions")
      .select("card_id, amount, status, date, is_recurring, recurrence_parent_id, is_installment")
      .eq("type", "expense")
      .in(
        "card_id",
        normalizedCards.map((card) => card.id),
      )
      .neq("status", "paid");

    if (txRes.error) {
      toast.error("Erro ao calcular gastos dos cartões");
      setLoading(false);
      return;
    }

    const expenses = (txRes.data as TxExpenseRow[] | null) ?? [];
    const computed = computeSpentByCard(
      normalizedCards.map((c) => ({
        id: c.id,
        credit_limit: c.credit_limit,
        closing_day: c.closing_day,
        due_day: c.due_day,
      })),
      expenses.map((tx) => ({
        card_id: tx.card_id,
        amount: tx.amount,
        status: tx.status,
        date: tx.date,
        is_recurring: tx.is_recurring,
        recurrence_parent_id: tx.recurrence_parent_id,
        is_installment: tx.is_installment,
      })),
    );

    setSpentMap(computed);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (card: CardRow) => {
    setEditing(card);
    setFormOpen(true);
  };

  const cardsWithUsage = useMemo(
    () =>
      cards.map((card) => {
        const r = spentMap.get(card.id);
        const spent = r?.spent ?? 0;
        const limit = Number(card.credit_limit ?? 0);
        const usedPct = limit > 0 ? Math.min((spent / limit) * 100, 100) : 0;
        const available = Math.max(limit - spent, 0);
        const overLimit = limit > 0 && spent > limit;
        const overAmount = Math.max(spent - limit, 0);
        return { ...card, spent, limit, usedPct, available, overLimit, overAmount };
      }),
    [cards, spentMap],
  );

  const summary = useMemo(() => {
    const totalLimit = cardsWithUsage.reduce((sum, card) => sum + card.limit, 0);
    const totalUsed = cardsWithUsage.reduce((sum, card) => sum + card.spent, 0);
    return { totalLimit, totalUsed, totalAvailable: Math.max(totalLimit - totalUsed, 0) };
  }, [cardsWithUsage]);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-end">
        <Button onClick={openCreate} className="h-10 rounded-lg font-semibold">
          <Plus className="mr-2 h-4 w-4" />
          + Novo Cartão
        </Button>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="glass-card min-w-[220px] flex-1 rounded-xl border bg-card border-border p-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">LIMITE TOTAL</p>
          <p className="mt-2 text-3xl font-bold text-foreground">{ptCurrency.format(summary.totalLimit)}</p>
        </div>
        <div className="glass-card min-w-[220px] flex-1 rounded-xl border bg-card border-border p-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">UTILIZADO</p>
          <p className="mt-2 text-3xl font-bold text-destructive">{ptCurrency.format(summary.totalUsed)}</p>
        </div>
        <div className="glass-card min-w-[220px] flex-1 rounded-xl border bg-card border-border p-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground">DISPONÍVEL</p>
          <p className="mt-2 text-3xl font-bold text-success">{ptCurrency.format(summary.totalAvailable)}</p>
        </div>
      </div>


      {loading ? (
        <PageSkeleton rows={3} />
      ) : cardsWithUsage.length === 0 ? (
        <EmptyState icon={CreditCard} title="Nenhum cartão cadastrado ainda." />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {cardsWithUsage.map((card) => {
            const brandMeta = BRAND_OPTIONS.find((option) => option.value === card.brand) ?? BRAND_OPTIONS[5];
            const progressClass = usageBarClass(card.usedPct, { normal: "bg-white/80" });

            return (
              <div
                key={card.id}
                className="group relative min-h-[200px] overflow-hidden rounded-xl border border-white/10 p-6 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-transform duration-200 hover:scale-[1.02]"
                style={{ backgroundImage: cardGradient(card.color, card.brand), aspectRatio: "1.6 / 1" }}
              >
                <div className="flex items-start justify-between">
                  <h3 className="text-base font-semibold">{card.name}</h3>
                  <span className="rounded-full border border-white/30 px-2.5 py-1 text-xs font-medium text-white/80">{brandMeta.label}</span>
                </div>

                <p className="mt-8 font-mono text-lg tracking-[2px]">•••• •••• •••• {card.last4 || "0000"}</p>

                <div className="mt-4 space-y-1 text-sm text-white/70">
                  <p>Fechamento: dia {card.closing_day || 1}</p>
                  <p>Vencimento: dia {card.due_day || 1}</p>
                </div>

                <div className="mt-4">
                  <div className="h-2 overflow-hidden rounded-full bg-white/20">
                    <div className={`h-full rounded-full ${progressClass}`} style={{ width: `${card.usedPct}%` }} />
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-white/70">
                    <span>
                      {ptCurrency.format(card.spent)} / {ptCurrency.format(card.limit)}
                    </span>
                    <span className={card.overLimit ? "font-semibold text-destructive" : ""}>
                      {card.limit > 0 ? Math.round((card.spent / card.limit) * 100) : 0}%
                    </span>
                  </div>
                  {card.overLimit && (
                    <p className="mt-1 text-xs font-semibold text-destructive">⚠ Limite estourado em {ptCurrency.format(card.overAmount)}</p>
                  )}
                </div>

                <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-within:opacity-100 max-[767px]:opacity-100">
                  <div className="pointer-events-auto flex gap-2">
                    <Button size="sm" className="h-9 px-4 text-xs font-semibold" onClick={() => navigate(`/cards/${card.id}`)}>Ver fatura</Button>
                    <Button size="sm" variant="outline" className="h-9 border-white/50 bg-transparent px-4 text-xs font-semibold text-white hover:bg-white/10" onClick={() => openEdit(card)}>
                      <Pencil className="mr-1 h-3.5 w-3.5" />
                      Editar
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CartaoFormDialog open={formOpen} onOpenChange={setFormOpen} editando={editing} onSalvo={() => void loadData()} />
    </div>
  );
};

export default CardsPage;
