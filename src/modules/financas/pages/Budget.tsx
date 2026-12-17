import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, FolderPlus, Layers, Pencil, Target, Trash2, Users, Wallet, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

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
import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { isInvoicePayment } from "@/modules/financas/lib/invoicePayment";
import { usageBarClass } from "@/lib/usageBar";
import { CHART_COLORS } from "@/lib/chartColors";
import { activeStickyAmount } from "@/modules/financas/lib/budgetSticky";

// Orçamento: limites por categoria e grupos de categorias com teto combinado.
// As metas ficaram na tela de Metas (src/modules/metas).

type CategoryRow = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
  type: string | null;
};

type BudgetRow = {
  id: string;
  category_id: string;
  amount: number;
  month: number;
  year: number;
  user_id: string;
};

type BudgetGroupRow = {
  id: string;
  name: string;
  color: string | null;
  icon: string | null;
};

type BudgetGroupLimitRow = {
  id: string;
  group_id: string;
  amount: number;
  month: number;
  year: number;
};

type BudgetGroupCategoryRow = {
  id: string;
  group_id: string;
  category_id: string;
  created_at: string;
};

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const toIsoDate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const startOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1);
const endOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0);
const moneyDigitsToValue = (digits: string) => Number(digits || "0") / 100;
const moneyValueToDigits = (value: number) => String(Math.round(value * 100));
const clampPercent = (value: number) => Math.max(0, Math.min(100, value));

const BudgetPage = () => {
  const { user } = useAuth();

  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [monthExpenses, setMonthExpenses] = useState<Map<string, number>>(new Map());

  const [editingBudgetCategoryId, setEditingBudgetCategoryId] = useState<string | null>(null);
  const [budgetAmountDigits, setBudgetAmountDigits] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  // Grupos de orçamento (teto combinado sobre várias categorias)
  const [budgetGroups, setBudgetGroups] = useState<BudgetGroupRow[]>([]);
  const [groupLimits, setGroupLimits] = useState<BudgetGroupLimitRow[]>([]);
  const [groupMembers, setGroupMembers] = useState<BudgetGroupCategoryRow[]>([]);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<BudgetGroupRow | null>(null);
  const [groupNameInput, setGroupNameInput] = useState("");
  const [groupLimitDigits, setGroupLimitDigits] = useState("");
  const [groupSaving, setGroupSaving] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<BudgetGroupRow | null>(null);
  const [membersDialogGroup, setMembersDialogGroup] = useState<BudgetGroupRow | null>(null);
  const [membersSaving, setMembersSaving] = useState(false);

  const [budgetToRemove, setBudgetToRemove] = useState<BudgetRow | null>(null);

  const month = selectedMonth.getMonth() + 1;
  const year = selectedMonth.getFullYear();
  const from = toIsoDate(startOfMonth(selectedMonth));
  const to = toIsoDate(endOfMonth(selectedMonth));

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      setCategories([]);
      setBudgets([]);
      setMonthExpenses(new Map());
      setBudgetGroups([]);
      setGroupLimits([]);
      setGroupMembers([]);
      return;
    }

    setLoading(true);

    // RLS already enforces user_id = auth.uid() on every financial table.
    const [categoriesRes, budgetsRes, txRes, groupsRes, groupLimitsRes, groupCatsRes] = await Promise.all([
      supabase.from("categories").select("id, name, color, icon, type").or("type.eq.expense,type.is.null").order("name", { ascending: true }),
      // Limites valem do mês em que foram setados em diante (sticky).
      // Carregamos todos até o mês selecionado e pegamos o mais recente
      // por categoria no memo budgetByCategory.
      supabase.from("budgets").select("id, category_id, amount, month, year, user_id"),
      supabase.from("transactions").select("category_id, amount, type, date, card_id, description, is_invoice_payment, repasse_id").eq("type", "expense").gte("date", from).lte("date", to),
      // Grupos de orçamento: teto sticky por grupo + junção categoria→grupo.
      supabase.from("budget_groups").select("id, name, color, icon").order("created_at", { ascending: true }),
      supabase.from("budget_group_limits").select("id, group_id, amount, month, year"),
      supabase.from("budget_group_categories").select("id, group_id, category_id, created_at"),
    ]);

    // Erros dos grupos são tolerados: os limites por categoria não dependem deles.
    if (groupsRes.error) console.warn("[Budget] budget_groups query failed:", groupsRes.error);
    if (groupLimitsRes.error) console.warn("[Budget] budget_group_limits query failed:", groupLimitsRes.error);
    if (groupCatsRes.error) console.warn("[Budget] budget_group_categories query failed:", groupCatsRes.error);

    if (categoriesRes.error || budgetsRes.error || txRes.error) {
      toast.error("Erro ao carregar o Orçamento");
      setLoading(false);
      return;
    }

    const nextCategories = (categoriesRes.data as CategoryRow[] | null) ?? [];

    const nextBudgets = ((budgetsRes.data as BudgetRow[] | null) ?? []).map((b) => ({
      ...b,
      amount: Number(b.amount ?? 0),
    }));

    const expenseMap = new Map<string, number>();

    ((txRes.data as Array<{ category_id: string | null; amount: number; card_id: string | null; description: string | null; repasse_id?: string | null }> | null) ?? []).forEach((tx) => {
      // Repasse (gasto por outra pessoa) não é gasto do Lucas, mesmo que tenha ganhado categoria.
      if (tx.repasse_id) return;
      // Pagamento de fatura não é gasto (as compras já foram lançadas) — não
      // pode inflar o orçamento nem a categoria "Sem categoria".
      if (isInvoicePayment(tx)) return;
      const value = Number(tx.amount || 0);
      const key = tx.category_id || "uncategorized";
      expenseMap.set(key, (expenseMap.get(key) ?? 0) + value);
    });

    setCategories(nextCategories);
    setBudgets(nextBudgets);
    setMonthExpenses(expenseMap);
    setBudgetGroups((groupsRes.data as BudgetGroupRow[] | null) ?? []);
    setGroupLimits(
      ((groupLimitsRes.data as BudgetGroupLimitRow[] | null) ?? []).map((l) => ({ ...l, amount: Number(l.amount ?? 0) })),
    );
    setGroupMembers((groupCatsRes.data as BudgetGroupCategoryRow[] | null) ?? []);
    setLoading(false);
  }, [user?.id, from, to]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const monthLabel = selectedMonth.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }).replace(/^(.)/, (m) => m.toUpperCase());

  const budgetByCategory = useMemo(() => {
    // Para cada categoria, pega o budget mais recente cuja (year, month)
    // seja ≤ ao mês visualizado. Limite "vaza" pros meses seguintes até
    // o usuário criar/editar um novo, replicando o comportamento de uma
    // mensalidade que se mantém mês após mês.
    const map = new Map<string, BudgetRow>();
    const cap = year * 12 + month;
    budgets.forEach((b) => {
      if (b.year * 12 + b.month > cap) return;
      const current = map.get(b.category_id);
      if (!current || (b.year * 12 + b.month) > (current.year * 12 + current.month)) {
        map.set(b.category_id, b);
      }
    });
    return map;
  }, [budgets, month, year]);

  // ————— Grupos de orçamento: memos derivados —————
  // Teto vigente por grupo (sticky, só quando > 0). Espelha budgetByCategory.
  const groupLimitByGroup = useMemo(() => {
    const byGroup = new Map<string, BudgetGroupLimitRow[]>();
    groupLimits.forEach((l) => {
      const arr = byGroup.get(l.group_id) ?? [];
      arr.push(l);
      byGroup.set(l.group_id, arr);
    });
    const map = new Map<string, number | null>();
    budgetGroups.forEach((g) => map.set(g.id, activeStickyAmount(byGroup.get(g.id) ?? [], year, month)));
    return map;
  }, [budgetGroups, groupLimits, year, month]);

  const membersByGroup = useMemo(() => {
    const map = new Map<string, BudgetGroupCategoryRow[]>();
    groupMembers.forEach((m) => {
      const arr = map.get(m.group_id) ?? [];
      arr.push(m);
      map.set(m.group_id, arr);
    });
    return map;
  }, [groupMembers]);

  const memberGroupByCategory = useMemo(() => {
    const map = new Map<string, string>();
    groupMembers.forEach((m) => map.set(m.category_id, m.group_id));
    return map;
  }, [groupMembers]);

  // Categorias cujo teto INDIVIDUAL é suprimido neste mês: membro de um grupo
  // com teto ativo, a partir do mês de entrada (created_at). Sem teto de grupo
  // ativo → NÃO suprime (fallback: o limite individual continua protegendo).
  const suppressedCategoryIds = useMemo(() => {
    const cap = year * 12 + month;
    const set = new Set<string>();
    groupMembers.forEach((m) => {
      if (groupLimitByGroup.get(m.group_id) == null) return;
      const d = new Date(m.created_at);
      const joinOrd = d.getFullYear() * 12 + (d.getMonth() + 1);
      if (cap < joinOrd) return; // antes de entrar no grupo, mantém teto individual
      set.add(m.category_id);
    });
    return set;
  }, [groupMembers, groupLimitByGroup, year, month]);

  const budgetCards = useMemo(() => {
    const rows = categories
      .filter((category) => !suppressedCategoryIds.has(category.id))
      .map((category) => {
      const spent = monthExpenses.get(category.id) ?? 0;
      const rawBudget = budgetByCategory.get(category.id);
      // Marcador amount=0 (fim de vigência de um limite herdado — F24) conta como
      // "sem limite" na exibição, mas continua bloqueando a herança porque
      // budgetByCategory já o escolheu como o registro mais recente.
      const budget = rawBudget && Number(rawBudget.amount || 0) > 0 ? rawBudget : undefined;
      const limit = budget ? Number(budget.amount) : null;
      const percent = limit && limit > 0 ? (spent / limit) * 100 : 0;
      const overAmount = limit ? Math.max(spent - limit, 0) : 0;
      return { category, spent, budget, limit, percent, overAmount };
    });

    return rows.sort((a, b) => {
      if (a.budget && !b.budget) return -1;
      if (!a.budget && b.budget) return 1;
      if (a.budget && b.budget) return b.percent - a.percent;
      return a.category.name.localeCompare(b.category.name, "pt-BR");
    });
  }, [budgetByCategory, categories, monthExpenses, suppressedCategoryIds]);

  // Cards de grupo: gasto = soma dos membros ATIVOS no mês (a partir do mês de
  // entrada), % sobre o teto do grupo. Só membros de categorias visíveis contam.
  const groupCards = useMemo(() => {
    const cap = year * 12 + month;
    const visibleIds = new Set(categories.map((c) => c.id));
    return budgetGroups
      .map((group) => {
        const limit = groupLimitByGroup.get(group.id) ?? null;
        const members = (membersByGroup.get(group.id) ?? []).filter((m) => {
          if (!visibleIds.has(m.category_id)) return false;
          const d = new Date(m.created_at);
          const joinOrd = d.getFullYear() * 12 + (d.getMonth() + 1);
          return cap >= joinOrd; // conta só a partir do mês de entrada
        });
        const memberCats = members
          .map((m) => {
            const cat = categories.find((c) => c.id === m.category_id);
            return cat ? { ...cat, spent: monthExpenses.get(cat.id) ?? 0 } : null;
          })
          .filter((c): c is CategoryRow & { spent: number } => Boolean(c))
          .sort((a, b) => b.spent - a.spent);
        const spent = memberCats.reduce((s, c) => s + c.spent, 0);
        const percent = limit && limit > 0 ? (spent / limit) * 100 : 0;
        const overAmount = limit ? Math.max(spent - limit, 0) : 0;
        return { group, limit, spent, percent, overAmount, memberCats, memberCount: memberCats.length };
      })
      .filter((gc) => gc.limit != null || gc.memberCount > 0)
      .sort((a, b) => b.percent - a.percent);
  }, [budgetGroups, groupLimitByGroup, membersByGroup, categories, monthExpenses, year, month]);

  const budgetSummary = useMemo(() => {
    // Total orçado = soma dos sticky budgets vigentes no mês visualizado
    // (não dos registros do DB inteiros). Total gasto = soma das despesas
    // SÓ nas categorias com budget definido, pra Disponível ser
    // comparável (mesmo escopo dos dois lados).
    // Só categorias VISÍVEIS entram no resumo — um budget de categoria
    // removida ou que virou "receita" não aparece como card, então somá-lo aqui
    // deixaria o resumo divergente da lista.
    const visibleIds = new Set(categories.map((c) => c.id));
    let totalBudget = 0;
    let totalSpent = 0;
    budgetByCategory.forEach((b, categoryId) => {
      if (!visibleIds.has(categoryId)) return;
      if (suppressedCategoryIds.has(categoryId)) return; // contabilizada via grupo
      if (Number(b.amount || 0) <= 0) return; // marcador de fim de vigência (F24)
      totalBudget += Number(b.amount || 0);
      totalSpent += monthExpenses.get(categoryId) ?? 0;
    });
    // Grupos com teto ativo entram pelo teto/gasto do GRUPO (os tetos individuais
    // das categorias agrupadas estão suprimidos acima → sem dupla contagem).
    groupCards.forEach((gc) => {
      if (gc.limit == null) return;
      totalBudget += gc.limit;
      totalSpent += gc.spent;
    });
    return { totalBudget, totalSpent, available: totalBudget - totalSpent };
  }, [budgetByCategory, categories, monthExpenses, suppressedCategoryIds, groupCards]);

  const budgetChartData = useMemo(() => {
    const groupBars = groupCards
      .filter((gc) => gc.limit != null && gc.limit > 0)
      .map((gc) => ({
        id: `group:${gc.group.id}`,
        category: `▣ ${gc.group.name}`,
        budget: gc.limit ?? 0,
        spent: gc.spent,
        spentFill: gc.spent > (gc.limit ?? 0) ? "hsl(var(--destructive))" : CHART_COLORS.primary,
      }));
    const catBars = budgetCards
      .filter((row) => row.budget && row.limit && row.limit > 0)
      .map((row) => ({
        id: row.category.id,
        category: row.category.name,
        budget: row.limit ?? 0,
        spent: row.spent,
        spentFill: row.spent > (row.limit ?? 0) ? "hsl(var(--destructive))" : CHART_COLORS.primary,
      }));
    return [...groupBars, ...catBars];
  }, [budgetCards, groupCards]);

  const openBudgetEditor = (categoryId: string, currentLimit: number | null) => {
    setEditingBudgetCategoryId(categoryId);
    setBudgetAmountDigits(currentLimit && currentLimit > 0 ? moneyValueToDigits(currentLimit) : "");
  };

  const cancelBudgetEditor = () => {
    setEditingBudgetCategoryId(null);
    setBudgetAmountDigits("");
  };

  const saveBudget = async (categoryId: string) => {
    if (!user?.id) return;
    const amount = moneyDigitsToValue(budgetAmountDigits);

    if (amount <= 0) {
      toast.error("Informe um valor maior que zero");
      return;
    }

    setSavingBudget(true);
    const existing = budgetByCategory.get(categoryId);
    const existingIsThisMonth = existing && existing.year === year && existing.month === month;

    const payload = {
      user_id: user.id,
      category_id: categoryId,
      amount,
      month,
      year,
    };

    // Atualiza só se o limite vigente foi setado neste mês exato. Caso
    // contrário (limite herdado de mês anterior), cria nova linha pra
    // este mês — assim os meses passados mantêm o valor original e o
    // novo passa a valer a partir do mês visualizado.
    const { error } = existingIsThisMonth
      ? await supabase.from("budgets").update({ amount }).eq("id", existing!.id)
      : await supabase.from("budgets").insert(payload);

    setSavingBudget(false);

    if (error) {
      toast.error("Não foi possível salvar o limite");
      return;
    }

    toast.success(existingIsThisMonth ? "Limite atualizado" : "Limite criado");
    cancelBudgetEditor();
    void loadData();
  };

  const removeBudget = async (budget: BudgetRow) => {
    if (!user?.id) return;
    // Se o limite vigente foi criado NESTE mês, remove a linha. Se for herdado de
    // um mês anterior (sticky), NÃO apaga a linha de origem — isso apagaria o
    // limite dos meses passados (F24). Em vez disso grava um marcador amount=0
    // pra este mês, encerrando a vigência daqui pra frente.
    const isThisMonth = budget.year === year && budget.month === month;
    const { error } = isThisMonth
      ? await supabase.from("budgets").delete().eq("id", budget.id)
      : await supabase.from("budgets").insert({
          user_id: user.id,
          category_id: budget.category_id,
          amount: 0,
          month,
          year,
        });
    if (error) {
      toast.error("Não foi possível remover o limite");
      return;
    }
    toast.success("Limite removido");
    cancelBudgetEditor();
    void loadData();
  };

  // ————— Handlers de grupos de orçamento —————
  const openNewGroup = () => {
    setEditingGroup(null);
    setGroupNameInput("");
    setGroupLimitDigits("");
    setGroupDialogOpen(true);
  };

  const openEditGroup = (group: BudgetGroupRow) => {
    setEditingGroup(group);
    setGroupNameInput(group.name);
    const current = groupLimitByGroup.get(group.id);
    setGroupLimitDigits(current && current > 0 ? moneyValueToDigits(current) : "");
    setGroupDialogOpen(true);
  };

  const saveGroup = async () => {
    if (!user?.id) return;
    const name = groupNameInput.trim();
    if (name.length < 1 || name.length > 60) {
      toast.error("Dê um nome ao grupo (até 60 caracteres)");
      return;
    }
    const amount = moneyDigitsToValue(groupLimitDigits);
    if (amount <= 0) {
      // "Teto primeiro": o grupo nasce com um teto pra proteger as categorias.
      toast.error("Defina o teto do grupo (maior que zero)");
      return;
    }

    setGroupSaving(true);
    // Rastreia o grupo criado NESTE save pra compensar (desfazer) se o teto
    // falhar depois — senão sobra um grupo órfão sem teto/membros, que o
    // groupCards filtra e fica invisível/inalcançável na UI.
    let createdGroupId: string | null = null;
    try {
      let groupId = editingGroup?.id ?? null;

      if (editingGroup) {
        const { error } = await supabase.from("budget_groups").update({ name }).eq("id", editingGroup.id);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("budget_groups")
          .insert({ user_id: user.id, name })
          .select("id")
          .single();
        if (error) throw error;
        groupId = (data as { id: string }).id;
        createdGroupId = groupId;
      }

      if (!groupId) throw new Error("grupo sem id");

      // Teto sticky: atualiza se já existe linha DESTE mês; senão cria nova
      // (preserva o histórico dos meses anteriores).
      const existing = groupLimits.find((l) => l.group_id === groupId && l.year === year && l.month === month);
      const { error: limitErr } = existing
        ? await supabase.from("budget_group_limits").update({ amount }).eq("id", existing.id)
        : await supabase.from("budget_group_limits").insert({
            group_id: groupId,
            user_id: user.id,
            amount,
            month,
            year,
          });
      if (limitErr) throw limitErr;

      toast.success(editingGroup ? "Grupo atualizado" : "Grupo criado");
      setGroupDialogOpen(false);
      void loadData();
    } catch (err) {
      // Compensa a criação parcial: apaga o grupo recém-criado se o teto falhou.
      if (createdGroupId) {
        await supabase.from("budget_groups").delete().eq("id", createdGroupId);
      }
      console.error("[Budget] saveGroup failed:", err);
      toast.error("Não foi possível salvar o grupo");
    } finally {
      setGroupSaving(false);
    }
  };

  const deleteGroup = async (group: BudgetGroupRow) => {
    // O cascade (FK on delete cascade) apaga tetos e junções do grupo. As
    // categorias voltam a valer pelo limite individual. Não apaga transações.
    const { error } = await supabase.from("budget_groups").delete().eq("id", group.id);
    if (error) {
      toast.error("Não foi possível excluir o grupo");
      return;
    }
    toast.success("Grupo excluído");
    setGroupToDelete(null);
    void loadData();
  };

  const toggleMember = async (group: BudgetGroupRow, categoryId: string, isMember: boolean) => {
    if (!user?.id) return;
    setMembersSaving(true);
    try {
      if (isMember) {
        // Remove da junção → a categoria volta a ter teto individual.
        const row = groupMembers.find((m) => m.group_id === group.id && m.category_id === categoryId);
        if (row) {
          const { error } = await supabase.from("budget_group_categories").delete().eq("id", row.id);
          if (error) throw error;
        }
      } else {
        // Upsert onConflict(user_id,category_id): mover de outro grupo é atômico
        // (a UNIQUE garante 1 grupo por categoria). Constraint NÃO-parcial → o
        // upsert do PostgREST casa o conflito. created_at explícito reseta o
        // "mês de entrada" pro grupo atual — senão, ao mover A→B, o created_at
        // antigo faria os meses passados serem atribuídos retroativamente a B.
        const { error } = await supabase
          .from("budget_group_categories")
          .upsert(
            { group_id: group.id, category_id: categoryId, user_id: user.id, created_at: new Date().toISOString() },
            { onConflict: "user_id,category_id" },
          );
        if (error) throw error;
      }
      void loadData();
    } catch (err) {
      console.error("[Budget] toggleMember failed:", err);
      toast.error("Não foi possível atualizar as categorias do grupo");
    } finally {
      setMembersSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader description="Planeje limites por categoria e por grupo de categorias." />

      <div className="mx-auto flex w-full max-w-sm items-center justify-between rounded-xl border border-border bg-card px-2 py-2">
        <Button variant="ghost" size="icon" aria-label="Mês anterior" className="h-9 w-9" onClick={() => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <p className="min-w-[190px] text-center text-base font-bold text-foreground">{monthLabel}</p>
        <Button variant="ghost" size="icon" aria-label="Próximo mês" className="h-9 w-9" onClick={() => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Orçamento Total</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-2xl font-bold text-foreground">{ptCurrency.format(budgetSummary.totalBudget)}</CardContent>
        </Card>
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Gasto (categorias com limite)</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-2xl font-bold text-foreground">{ptCurrency.format(budgetSummary.totalSpent)}</CardContent>
        </Card>
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Disponível</CardTitle>
          </CardHeader>
          <CardContent className={cn("pt-0 text-2xl font-bold", budgetSummary.available >= 0 ? "text-success" : "text-destructive")}>
            {ptCurrency.format(budgetSummary.available)}
          </CardContent>
        </Card>
      </div>

      {/* ————— Grupos de orçamento ————— */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-foreground" />
            <h2 className="text-lg font-bold text-foreground">Grupos de orçamento</h2>
          </div>
          <Button variant="outline" size="sm" onClick={openNewGroup}>
            <FolderPlus className="mr-1 h-4 w-4" /> Novo grupo
          </Button>
        </div>

        {!loading && groupCards.length === 0 ? (
          <Card className="rounded-xl border-dashed border-border bg-card">
            <CardContent className="p-5 text-sm text-muted-foreground">
              Crie um grupo pra definir <span className="font-semibold text-foreground">um teto único sobre várias categorias</span> — ex.: Roupa, Lazer e Cuidados somando no máximo R$ 1.000,00. O gasto das categorias do grupo passa a valer pelo teto do grupo.
            </CardContent>
          </Card>
        ) : (
          groupCards.map((gc) => {
            const usage = gc.limit && gc.limit > 0 ? clampPercent(gc.percent) : 0;
            const usageColor = usageBarClass(gc.percent, { warnAt: 70, overAt: 90 });
            return (
              <Card key={gc.group.id} className="rounded-xl border-border bg-card">
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-white/6">
                        <Layers className="h-4 w-4 text-foreground" />
                      </span>
                      <div>
                        <p className="font-semibold text-foreground">{gc.group.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {gc.memberCount} {gc.memberCount === 1 ? "categoria" : "categorias"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setMembersDialogGroup(gc.group)}>
                        <Users className="mr-1 h-3.5 w-3.5" /> Categorias
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEditGroup(gc.group)}>
                        <Pencil className="mr-1 h-3.5 w-3.5" /> Teto
                      </Button>
                      <Button variant="ghost" size="icon" aria-label="Excluir grupo" className="text-muted-foreground hover:text-destructive" onClick={() => setGroupToDelete(gc.group)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {gc.limit && gc.limit > 0 ? (
                    <>
                      <div className="relative h-3 w-full rounded-full bg-secondary">
                        <div className={cn("h-3 rounded-full", usageColor)} style={{ width: `${Math.min(usage, 100)}%` }} />
                        <span
                          className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-foreground/50"
                          style={{ left: "80%" }}
                          title="Alerta em 80% do teto"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-muted-foreground">
                          {ptCurrency.format(gc.spent)} de {ptCurrency.format(gc.limit)}
                        </span>
                        <span className="font-semibold text-foreground">{gc.percent.toFixed(1)}% usado</span>
                      </div>
                      {gc.overAmount > 0 ? (
                        <div className="inline-flex rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">
                          Estourou! +{ptCurrency.format(gc.overAmount)}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-warning/40 bg-warning/5 p-3 text-sm">
                      <span className="text-muted-foreground">Sem teto ativo neste mês — as categorias valem pelo limite individual.</span>
                      <Button variant="outline" size="sm" onClick={() => openEditGroup(gc.group)}>Definir teto</Button>
                    </div>
                  )}

                  {gc.memberCats.length > 0 ? (
                    <div className="space-y-1.5 rounded-lg bg-secondary/40 p-3">
                      {gc.memberCats.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <span className="h-2 w-2 rounded-full bg-muted-foreground" />
                            <span>{c.icon || "🏷️"} {c.name}</span>
                          </span>
                          <span className="font-medium text-foreground">{ptCurrency.format(c.spent)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nenhuma categoria no grupo ainda. Toque em <span className="font-medium text-foreground">Categorias</span> pra adicionar.
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-5 w-5 text-foreground" />
          <h2 className="text-lg font-bold text-foreground">Limites por categoria</h2>
        </div>
        {loading ? (
          <PageSkeleton rows={3} withHeader={false} />
        ) : budgetCards.length === 0 ? (
          <EmptyState compact icon={Target} title="Sem categorias de despesa para orçar" className="min-h-[180px]" />
        ) : (
          budgetCards.map((row) => {
            const isEditing = editingBudgetCategoryId === row.category.id;
            const usage = row.limit && row.limit > 0 ? clampPercent(row.percent) : 0;
            const usageColor = usageBarClass(row.percent, { warnAt: 70, overAt: 90 });

            return (
              <Card key={row.category.id} className="rounded-xl border-border bg-card">
                <CardContent className="space-y-3 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="h-3 w-3 rounded-full bg-muted-foreground" />
                      <span className="text-base">{row.category.icon || "🏷️"}</span>
                      <p className="font-semibold text-foreground">{row.category.name}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      {row.budget ? (
                        <>
                          <Button variant="outline" size="sm" onClick={() => openBudgetEditor(row.category.id, row.limit)}>
                            <Pencil className="mr-1 h-3.5 w-3.5" /> Editar
                          </Button>
                          <Button variant="ghost" size="icon" aria-label="Remover limite do orçamento" className="text-muted-foreground hover:text-destructive" onClick={() => setBudgetToRemove(row.budget!)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </>
                      ) : (
                        <Button variant="outline" size="sm" onClick={() => openBudgetEditor(row.category.id, null)}>
                          Definir limite
                        </Button>
                      )}
                    </div>
                  </div>

                  {row.budget && row.limit ? (
                    <>
                      <div className="relative h-3 w-full rounded-full bg-secondary">
                        <div className={cn("h-3 rounded-full", usageColor)} style={{ width: `${Math.min(usage, 100)}%` }} />
                        {/* Marcador do limite de alerta (80%): ponto em que a
                            notificação de orçamento (budget_warn) dispara. */}
                        <span
                          className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-foreground/50"
                          style={{ left: "80%" }}
                          title="Alerta em 80% do limite"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-muted-foreground">
                          {ptCurrency.format(row.spent)} de {ptCurrency.format(row.limit)}
                        </span>
                        <span className="font-semibold text-foreground">{row.percent.toFixed(1)}% usado</span>
                      </div>
                      {row.overAmount > 0 ? (
                        <div className="inline-flex rounded-full bg-destructive/15 px-3 py-1 text-xs font-semibold text-destructive">
                          Estourou! +{ptCurrency.format(row.overAmount)}
                        </div>
                      ) : null}
                    </>
                  ) : (
                    <div className="space-y-1 text-sm">
                      <p className="text-muted-foreground">Sem limite definido</p>
                      <p className="font-semibold text-foreground">Gasto real: {ptCurrency.format(row.spent)}</p>
                    </div>
                  )}

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-secondary/40 p-3">
                      <Input
                        value={ptCurrency.format(moneyDigitsToValue(budgetAmountDigits))}
                        onChange={(event) => setBudgetAmountDigits(event.target.value.replace(/\D/g, ""))}
                        className="max-w-[220px]"
                        placeholder="R$ 0,00"
                      />
                      <Button size="icon" aria-label="Salvar limite" disabled={savingBudget} onClick={() => void saveBudget(row.category.id)}>
                        <Check className="h-4 w-4" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={cancelBudgetEditor}>
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      <Card className="rounded-xl border-border bg-card">
        <CardHeader>
          <CardTitle className="text-lg font-bold text-foreground">Orçado vs Gasto</CardTitle>
        </CardHeader>
        <CardContent>
          {budgetChartData.length === 0 ? (
            <EmptyState compact icon={Target} title="Sem dados no período selecionado" className="min-h-[180px]" />
          ) : (
            <div className="h-[320px] w-full">
              <ResponsiveContainer>
                <BarChart data={budgetChartData}>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" />
                  <XAxis dataKey="category" stroke="hsl(var(--muted-foreground))" />
                  <YAxis stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => ptCurrency.format(v)} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "0.75rem",
                      color: "hsl(var(--foreground))",
                    }}
                    formatter={(value: number, key: string) => [ptCurrency.format(value), key === "budget" ? "Orçamento" : "Gasto"]}
                  />
                  <Bar dataKey="budget" fill="hsl(var(--muted-foreground))" fillOpacity={0.35} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="spent" radius={[6, 6, 0, 0]}>
                    {budgetChartData.map((entry) => (
                      <Cell key={entry.id} fill={entry.spentFill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={Boolean(budgetToRemove)} onOpenChange={(open) => !open && setBudgetToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover limite?</AlertDialogTitle>
            <AlertDialogDescription>O limite de orçamento desta categoria deixa de valer a partir deste mês.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = budgetToRemove;
                setBudgetToRemove(null);
                if (target) void removeBudget(target);
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Criar / editar grupo (nome + teto — "teto primeiro") */}
      <Dialog open={groupDialogOpen} onOpenChange={setGroupDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingGroup ? "Editar grupo" : "Novo grupo de orçamento"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="group-name">Nome do grupo</Label>
              <Input
                id="group-name"
                value={groupNameInput}
                maxLength={60}
                onChange={(event) => setGroupNameInput(event.target.value)}
                placeholder="Ex.: Essenciais, Lazer & Cuidados"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="group-limit">Teto do grupo (deste mês em diante)</Label>
              <Input
                id="group-limit"
                inputMode="numeric"
                value={ptCurrency.format(moneyDigitsToValue(groupLimitDigits))}
                onChange={(event) => setGroupLimitDigits(event.target.value.replace(/\D/g, ""))}
                placeholder="R$ 0,00"
              />
              <p className="text-xs text-muted-foreground">
                A soma dos gastos das categorias do grupo não deve passar deste valor. O limite vale pros próximos meses até você mudar.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setGroupDialogOpen(false)}>Cancelar</Button>
            <Button disabled={groupSaving} onClick={() => void saveGroup()}>
              {editingGroup ? "Salvar" : "Criar grupo"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Gerenciar categorias do grupo */}
      <Dialog open={Boolean(membersDialogGroup)} onOpenChange={(open) => { if (!open) setMembersDialogGroup(null); }}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Categorias de {membersDialogGroup?.name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Marque as categorias que somam no teto deste grupo. Uma categoria só pode estar em um grupo — marcá-la aqui a move automaticamente.
          </p>
          <div className="space-y-1.5">
            {categories.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma categoria de despesa cadastrada.</p>
            ) : (
              categories.map((cat) => {
                const ownerGroupId = memberGroupByCategory.get(cat.id);
                const isMember = ownerGroupId === membersDialogGroup?.id;
                const otherGroup = ownerGroupId && !isMember ? budgetGroups.find((g) => g.id === ownerGroupId) : null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={membersSaving || !membersDialogGroup}
                    onClick={() => membersDialogGroup && void toggleMember(membersDialogGroup, cat.id, isMember)}
                    className={cn(
                      "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-60",
                      isMember ? "border-white/30 bg-white/6" : "border-border bg-card hover:bg-secondary/50",
                    )}
                  >
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground" />
                      <span>{cat.icon || "🏷️"} {cat.name}</span>
                      {otherGroup ? (
                        <span className="rounded-full bg-warning/15 px-2 py-0.5 text-xs text-warning">em {otherGroup.name}</span>
                      ) : null}
                    </span>
                    <span className={cn("flex h-5 w-5 items-center justify-center rounded-md border", isMember ? "border-accent bg-accent text-accent-foreground" : "border-border")}>
                      {isMember ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMembersDialogGroup(null)}>Concluído</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Excluir grupo */}
      <AlertDialog open={Boolean(groupToDelete)} onOpenChange={(open) => { if (!open) setGroupToDelete(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir grupo?</AlertDialogTitle>
            <AlertDialogDescription>
              O grupo “{groupToDelete?.name}” e seu teto serão removidos. As categorias voltam a valer pelo limite individual. Nenhuma transação é apagada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => groupToDelete && void deleteGroup(groupToDelete)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default BudgetPage;
