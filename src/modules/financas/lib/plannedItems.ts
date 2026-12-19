import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import type { TipoInvestimento } from "@/modules/financas/lib/carteira";
import { contribute, createInvestment, deleteInvestment } from "@/modules/financas/lib/invest";

const pad = (n: number) => String(n).padStart(2, "0");
const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export type PlannedKind = "investment" | "expense" | "income";
export type PlannedPriority = "low" | "medium" | "high";

export type PlannedItemRow = {
  id: string;
  user_id: string;
  kind: PlannedKind;
  description: string;
  amount: number;
  category_id: string | null;
  account_id: string | null;
  notes: string | null;
  target_date: string | null;
  priority: PlannedPriority;
  created_at: string;
};

export const priorityLabel: Record<PlannedPriority, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
};

// Convert a planned expense/income into a real pending transaction.
// Returns the new transaction id on success.
export const schedulePlannedTransaction = async (
  item: PlannedItemRow,
  date: string,
  options: { userId: string | null | undefined; accountIdOverride?: string | null },
): Promise<{ ok: true; transactionId: string } | { ok: false; message: string }> => {
  if (item.kind === "investment") {
    return { ok: false, message: "Use schedulePlannedInvestment para itens de investimento" };
  }
  const ctx = requireUser(options.userId);
  if (!ctx) return { ok: false, message: "Sessão não carregada" };

  const accountId = options.accountIdOverride ?? item.account_id ?? null;

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: ctx.userId,
      type: item.kind,
      description: item.description,
      amount: item.amount,
      date,
      status: "pending",
      category_id: item.category_id,
      account_id: accountId,
      notes: item.notes,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) return { ok: false, message: error?.message ?? "Falha ao criar transação" };

  const del = await supabase.from("planned_items").delete().eq("id", item.id);
  if (del.error) return { ok: false, message: del.error.message };

  void supabase.from("notifications").insert({
    user_id: ctx.userId,
    kind: "planned_scheduled",
    severity: "celebrate",
    title: `Planejado virou pendente — ${item.description}`,
    body: `${item.kind === "income" ? "Receita" : "Despesa"} agendada para ${new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR")}.`,
    link_to: "/transactions",
    metadata: { transaction_id: String(data.id), planned_item_id: item.id },
    dedup_key: `planned_scheduled:${item.id}`,
  });

  return { ok: true, transactionId: String(data.id) };
};

// Agendar um investimento planejado: cria o investimento vazio (invest_create, sem abertura) e um aporte da conta
// na data (invest_contribute: data futura fica agendada até ser confirmada; hoje ou antes já sai da conta). Só
// depois tira o planejado. Antes gravava direto em `investments` com `current_value`, que é coluna gerada.
export const schedulePlannedInvestment = async (
  item: PlannedItemRow,
  date: string,
  options: { userId: string | null | undefined; investmentType?: string; accountId: string },
): Promise<{ ok: true; investmentId: string } | { ok: false; message: string }> => {
  if (item.kind !== "investment") {
    return { ok: false, message: "Use schedulePlannedTransaction para itens de transação" };
  }
  const ctx = requireUser(options.userId);
  if (!ctx) return { ok: false, message: "Sessão não carregada" };
  if (!options.accountId) return { ok: false, message: "Escolha a conta" };

  const tipos: TipoInvestimento[] = ["stocks", "crypto", "fixed_income", "fund", "savings", "real_estate", "other"];
  const tipo = tipos.includes(options.investmentType as TipoInvestimento) ? (options.investmentType as TipoInvestimento) : "other";
  const criado = await createInvestment({
    name: item.description,
    type: tipo,
    institution: null,
    targetValue: null,
    targetDate: null,
    notes: item.notes,
    aplicado: 0,
    valeHoje: null,
    data: hojeIso(),
    hoje: hojeIso(),
  });
  if (criado.error || !criado.id) return { ok: false, message: criado.error ?? "Falha ao criar investimento" };
  const aporte = await contribute({ investmentId: criado.id, accountId: options.accountId, amount: Number(item.amount || 0), date });
  if (aporte.error) {
    await deleteInvestment(criado.id);
    return { ok: false, message: aporte.error };
  }
  const data = { id: criado.id };

  const del = await supabase.from("planned_items").delete().eq("id", item.id);
  if (del.error) return { ok: false, message: del.error.message };

  void supabase.from("notifications").insert({
    user_id: ctx.userId,
    kind: "planned_scheduled",
    severity: "celebrate",
    title: `Investimento agendado — ${item.description}`,
    body: `Aporte de ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(item.amount)} para ${new Date(`${date}T00:00:00`).toLocaleDateString("pt-BR")}.`,
    link_to: "/investments",
    metadata: { investment_id: String(data.id), planned_item_id: item.id },
    dedup_key: `planned_scheduled:${item.id}`,
  });

  return { ok: true, investmentId: String(data.id) };
};
