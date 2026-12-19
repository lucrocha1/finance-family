import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarIcon, Plus, Target, X } from "lucide-react";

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
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { DEFAULT_ENTITY_COLOR } from "@/lib/entityColors";
import { cn } from "@/lib/utils";

// Metas do ano: objetivos com valor, prazo e aportes. Saiu de "Metas & Orçamento" (Finanças);
// o Orçamento ficou em src/modules/financas/pages/Budget.tsx.

type GoalStatus = "active" | "paused" | "completed";

type GoalRow = {
  id: string;
  user_id: string;
  name: string;
  emoji: string;
  color: string | null;
  target_amount: number;
  current_amount: number;
  target_date: string | null;
  description: string | null;
  status: GoalStatus;
  created_at: string;
};

type GoalContributionRow = {
  id: string;
  goal_id: string;
  user_id: string;
  amount: number;
  date: string;
  notes: string | null;
};

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const GOAL_EMOJIS = ["🎯", "🏠", "🚗", "✈️", "💰", "📚", "💻", "🎓", "💍", "🏖️", "🎮", "📱"];

const toIsoDate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const moneyDigitsToValue = (digits: string) => Number(digits || "0") / 100;
const moneyValueToDigits = (value: number) => String(Math.round(value * 100));
const clampPercent = (value: number) => Math.max(0, Math.min(100, value));
const daysUntil = (iso: string | null) => {
  if (!iso) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(`${iso}T00:00:00`);
  return Math.floor((target.getTime() - now.getTime()) / 86400000);
};

const GoalsPage = () => {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [contributions, setContributions] = useState<GoalContributionRow[]>([]);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalRow | null>(null);
  const [goalName, setGoalName] = useState("");
  const [goalEmoji, setGoalEmoji] = useState("🎯");
  const [goalTargetDigits, setGoalTargetDigits] = useState("");
  const [goalCurrentDigits, setGoalCurrentDigits] = useState("");
  const [goalDeadline, setGoalDeadline] = useState<Date | undefined>(undefined);
  const [goalDescription, setGoalDescription] = useState("");
  const [goalSaving, setGoalSaving] = useState(false);

  const [deleteGoalId, setDeleteGoalId] = useState<string | null>(null);
  const [contributionToDelete, setContributionToDelete] = useState<GoalContributionRow | null>(null);

  const [contributionModalOpen, setContributionModalOpen] = useState(false);
  const [contributionGoal, setContributionGoal] = useState<GoalRow | null>(null);
  const [contributionDigits, setContributionDigits] = useState("");
  const [contributionDate, setContributionDate] = useState<Date | undefined>(new Date());
  const [contributionNotes, setContributionNotes] = useState("");
  const [contributionSaving, setContributionSaving] = useState(false);
  // Paginação da lista de aportes por meta: mostra os N mais recentes e permite
  // expandir. Evita listas enormes quando uma meta tem muitos aportes.
  const [contribShowAll, setContribShowAll] = useState<string[]>([]);

  const [expandedGoals, setExpandedGoals] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setLoading(false);
      setGoals([]);
      setContributions([]);
      return;
    }

    setLoading(true);

    // A RLS restringe cada consulta ao próprio user_id.
    const [goalsRes, contribRes] = await Promise.all([
      supabase.from("goals").select("*").order("created_at", { ascending: false }),
      supabase.from("goal_contributions").select("*").order("date", { ascending: false }),
    ]);

    if (goalsRes.error || contribRes.error) {
      toast.error("Erro ao carregar as Metas");
      setLoading(false);
      return;
    }

    const nextGoals = ((goalsRes.data as GoalRow[] | null) ?? []).map((g) => ({
      ...g,
      target_amount: Number(g.target_amount ?? 0),
      current_amount: Number(g.current_amount ?? 0),
      emoji: g.emoji || "🎯",
      status: ((g.status as GoalStatus | null) ?? "active") as GoalStatus,
    }));

    const nextContrib = ((contribRes.data as GoalContributionRow[] | null) ?? []).map((c) => ({
      ...c,
      amount: Number(c.amount ?? 0),
    }));

    setGoals(nextGoals);
    setContributions(nextContrib);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const goalsSummary = useMemo(() => {
    // "Total guardado" soma TODAS as metas (não cai quando uma é concluída);
    // "Falta juntar" considera só as não concluídas.
    const totalCurrent = goals.reduce((sum, goal) => sum + goal.current_amount, 0);
    const totalRemaining = goals
      .filter((goal) => goal.status !== "completed")
      .reduce((sum, goal) => sum + Math.max(goal.target_amount - goal.current_amount, 0), 0);
    return { totalCurrent, totalRemaining };
  }, [goals]);

  const contributionsByGoal = useMemo(() => {
    const map = new Map<string, GoalContributionRow[]>();
    contributions.forEach((item) => {
      const list = map.get(item.goal_id) ?? [];
      list.push(item);
      map.set(item.goal_id, list);
    });
    map.forEach((list) => list.sort((a, b) => b.date.localeCompare(a.date)));
    return map;
  }, [contributions]);

  const openCreateGoal = () => {
    setEditingGoal(null);
    setGoalName("");
    setGoalEmoji("🎯");
    setGoalTargetDigits("");
    setGoalCurrentDigits("0");
    setGoalDeadline(undefined);
    setGoalDescription("");
    setGoalModalOpen(true);
  };

  const openEditGoal = (goal: GoalRow) => {
    setEditingGoal(goal);
    setGoalName(goal.name);
    setGoalEmoji(goal.emoji || "🎯");
    setGoalTargetDigits(moneyValueToDigits(goal.target_amount));
    setGoalCurrentDigits(moneyValueToDigits(goal.current_amount));
    setGoalDeadline(goal.target_date ? new Date(`${goal.target_date}T00:00:00`) : undefined);
    setGoalDescription(goal.description ?? "");
    setGoalModalOpen(true);
  };

  const saveGoal = async () => {
    if (!user?.id) return;

    const target = moneyDigitsToValue(goalTargetDigits);
    const current = moneyDigitsToValue(goalCurrentDigits);

    if (goalName.trim().length < 2) {
      toast.error("Nome da meta é obrigatório");
      return;
    }

    if (target <= 0) {
      toast.error("Valor alvo deve ser maior que zero");
      return;
    }

    if (current < 0) {
      toast.error("Valor atual inválido");
      return;
    }

    setGoalSaving(true);

    // current_amount é derivado dos aportes (trigger goals_recompute_current),
    // então não gravamos aqui. Na criação, um "valor atual" inicial vira um
    // aporte "Saldo inicial" pra o ledger bater; na edição não mexemos no valor
    // atual (evita desincronizar a barra de progresso do ledger — F23/F25).
    const basePayload = {
      name: goalName.trim(),
      emoji: goalEmoji,
      target_amount: target,
      target_date: goalDeadline ? toIsoDate(goalDeadline) : null,
      description: goalDescription.trim() || null,
      user_id: user.id,
    };

    let error: { message: string } | null = null;
    if (editingGoal) {
      const res = await supabase.from("goals").update(basePayload).eq("id", editingGoal.id);
      error = res.error;
    } else {
      const { data: created, error: insErr } = await supabase
        .from("goals")
        .insert({ ...basePayload, color: DEFAULT_ENTITY_COLOR, status: "active", current_amount: 0 })
        .select("id")
        .single();
      error = insErr;
      if (!error && created && current > 0) {
        const res = await supabase.from("goal_contributions").insert({
          goal_id: created.id,
          user_id: user.id,
          amount: current,
          date: toIsoDate(new Date()),
          notes: "Saldo inicial",
        });
        if (res.error) {
          // Compensação: sem transação entre os dois inserts, se o aporte inicial
          // falhar desfazemos a meta recém-criada — senão sobraria uma meta com
          // saldo R$0 divergente do "valor atual" que o usuário informou.
          await supabase.from("goals").delete().eq("id", created.id);
          error = res.error;
        }
      }
    }

    setGoalSaving(false);

    if (error) {
      toast.error("Não foi possível salvar a meta");
      return;
    }

    toast.success(editingGoal ? "Meta atualizada" : "Meta criada");
    setGoalModalOpen(false);
    void loadData();
  };

  const toggleGoalPause = async () => {
    if (!editingGoal) return;
    const nextStatus: GoalStatus = editingGoal.status === "paused" ? "active" : "paused";
    const { error } = await supabase.from("goals").update({ status: nextStatus }).eq("id", editingGoal.id);
    if (error) {
      toast.error("Não foi possível atualizar o status");
      return;
    }
    toast.success(nextStatus === "paused" ? "Meta pausada" : "Meta reativada");
    setGoalModalOpen(false);
    void loadData();
  };

  const confirmDeleteGoal = async () => {
    if (!deleteGoalId) return;
    const { error } = await supabase.from("goals").delete().eq("id", deleteGoalId);
    if (error) {
      toast.error("Não foi possível excluir a meta");
      return;
    }
    toast.success("Meta excluída");
    setDeleteGoalId(null);
    setGoalModalOpen(false);
    void loadData();
  };

  const openContributionModal = (goal: GoalRow) => {
    setContributionGoal(goal);
    setContributionDigits("");
    setContributionDate(new Date());
    setContributionNotes("");
    setContributionModalOpen(true);
  };

  const saveContribution = async () => {
    if (!user?.id || !contributionGoal || !contributionDate) return;
    const amount = moneyDigitsToValue(contributionDigits);

    if (amount <= 0) {
      toast.error("Valor do aporte deve ser maior que zero");
      return;
    }

    setContributionSaving(true);

    const insertPayload = {
      goal_id: contributionGoal.id,
      user_id: user.id,
      amount,
      date: toIsoDate(contributionDate),
      notes: contributionNotes.trim() || null,
    };

    const { error: insertError } = await supabase.from("goal_contributions").insert(insertPayload);

    setContributionSaving(false);

    if (insertError) {
      toast.error("Não foi possível registrar o aporte");
      return;
    }

    // current_amount e status da meta são atualizados pelo trigger
    // goals_recompute_current (soma dos aportes) — nada de read-modify-write aqui.
    const reached = contributionGoal.current_amount + amount >= contributionGoal.target_amount;
    toast.success(reached ? "🎉 Meta alcançada!" : "Aporte registrado");
    setContributionModalOpen(false);
    void loadData();
  };

  const deleteContribution = async (contribution: GoalContributionRow) => {
    const goal = goals.find((g) => g.id === contribution.goal_id);
    if (!goal) return;

    const { error: deleteError } = await supabase.from("goal_contributions").delete().eq("id", contribution.id);
    if (deleteError) {
      toast.error("Não foi possível excluir o aporte");
      return;
    }

    // current_amount e status são recalculados pelo trigger goals_recompute_current.
    toast.success("Aporte removido");
    void loadData();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        description="Objetivos com valor, prazo e aportes."
        actions={
          <Button onClick={openCreateGoal}>
            <Plus className="mr-2 h-4 w-4" /> Nova Meta
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Total em Metas</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-2xl font-bold text-foreground">{ptCurrency.format(goalsSummary.totalCurrent)}</CardContent>
        </Card>
        <Card className="glass-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Falta Juntar</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-2xl font-bold text-foreground">{ptCurrency.format(goalsSummary.totalRemaining)}</CardContent>
        </Card>
      </div>

      {loading ? (
        <PageSkeleton rows={3} withHeader={false} />
      ) : goals.length === 0 ? (
        <EmptyState compact icon={Target} title="Nenhuma meta cadastrada" className="min-h-[180px]" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {goals.map((goal) => {
            const progress = goal.target_amount > 0 ? clampPercent((goal.current_amount / goal.target_amount) * 100) : 0;
            const remaining = Math.max(goal.target_amount - goal.current_amount, 0);
            const daysLeft = daysUntil(goal.target_date);
            const warnDeadline = daysLeft !== null && daysLeft >= 0 && daysLeft < 30 && progress < 80;
            // Só projeta "precisa de X/mês" com prazo ainda em aberto
            // (daysLeft > 0). Antes, prazo vencido caía no Math.max(1, ...) e
            // exibia projeção como se faltasse 1 mês (F26).
            const monthsLeft = daysLeft !== null && daysLeft > 0 ? Math.max(1, Math.ceil(daysLeft / 30)) : null;
            const perMonth = monthsLeft ? remaining / monthsLeft : null;
            const expanded = expandedGoals.includes(goal.id);
            const goalContributions = contributionsByGoal.get(goal.id) ?? [];
            const showAllContrib = contribShowAll.includes(goal.id);
            const visibleContributions = showAllContrib ? goalContributions : goalContributions.slice(0, 6);

            return (
              <Card key={goal.id} className="rounded-xl border-border bg-card transition-all hover:border-white/20">
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="text-3xl">{goal.emoji || "🎯"}</span>
                      <div>
                        <h3 className="text-lg font-bold text-foreground">{goal.name}</h3>
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                            goal.status === "completed"
                              ? "bg-success/20 text-success"
                              : goal.status === "paused"
                                ? "bg-muted text-muted-foreground"
                                : "bg-white/6 text-foreground",
                          )}
                        >
                          {goal.status === "completed" ? "Alcançada! 🎉" : goal.status === "paused" ? "Pausada" : "Ativa"}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => openContributionModal(goal)}>
                        Fazer aporte
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openEditGoal(goal)}>
                        Editar
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="h-4 w-full rounded-full bg-secondary">
                      <div
                        className="h-4 rounded-full transition-all"
                        style={{ width: `${Math.min(progress, 100)}%`, backgroundColor: progress >= 100 ? "hsl(var(--success))" : "hsl(var(--data))" }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">
                        {ptCurrency.format(goal.current_amount)} de {ptCurrency.format(goal.target_amount)}
                      </span>
                      <span className="font-semibold text-foreground">{progress.toFixed(1)}%</span>
                    </div>
                  </div>

                  <div className="space-y-1 text-sm">
                    <p className="text-muted-foreground">Prazo: {goal.target_date ? new Date(`${goal.target_date}T00:00:00`).toLocaleDateString("pt-BR") : "Não definido"}</p>
                    {warnDeadline ? <p className="font-medium text-warning">⚠️ Prazo próximo</p> : null}
                    {perMonth !== null && remaining > 0 ? <p className="text-muted-foreground">Precisa de {ptCurrency.format(perMonth)}/mês para alcançar no prazo</p> : null}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setExpandedGoals((prev) => (prev.includes(goal.id) ? prev.filter((id) => id !== goal.id) : [...prev, goal.id]))}>
                      {expanded ? "Ocultar aportes" : "Ver aportes"}
                    </Button>
                  </div>

                  {expanded ? (
                    <div className="space-y-2 rounded-lg border border-border bg-secondary/25 p-3">
                      {goalContributions.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Sem aportes registrados</p>
                      ) : (
                        <>
                          {visibleContributions.map((item) => (
                            <div key={item.id} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2 text-sm">
                              <span className="text-muted-foreground">{new Date(`${item.date}T00:00:00`).toLocaleDateString("pt-BR")}</span>
                              <span className="font-medium text-foreground">{ptCurrency.format(item.amount)}</span>
                              <span className="truncate text-muted-foreground">{item.notes || "—"}</span>
                              <Button size="icon" variant="ghost" aria-label="Excluir aporte" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setContributionToDelete(item)}>
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                          {goalContributions.length > 6 ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="w-full text-xs text-muted-foreground"
                              onClick={() => setContribShowAll((prev) => (showAllContrib ? prev.filter((id) => id !== goal.id) : [...prev, goal.id]))}
                            >
                              {showAllContrib ? "Mostrar menos" : `Ver todos os ${goalContributions.length} aportes`}
                            </Button>
                          ) : null}
                        </>
                      )}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={goalModalOpen} onOpenChange={setGoalModalOpen}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editingGoal ? "Editar Meta" : "Nova Meta"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nome</Label>
              <Input value={goalName} onChange={(event) => setGoalName(event.target.value)} placeholder="Ex: Fundo de emergência" />
            </div>

            <div className="space-y-1.5">
              <Label>Ícone</Label>
              <div className="flex flex-wrap gap-2">
                {GOAL_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className={cn("rounded-md border border-border px-2 py-1 text-xl", goalEmoji === emoji && "border-white/30 bg-white/6")}
                    onClick={() => setGoalEmoji(emoji)}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Valor alvo</Label>
                <Input value={ptCurrency.format(moneyDigitsToValue(goalTargetDigits))} onChange={(event) => setGoalTargetDigits(event.target.value.replace(/\D/g, ""))} placeholder="R$ 0,00" />
              </div>
              {!editingGoal && (
                <div className="space-y-1.5">
                  <Label>Valor atual (inicial)</Label>
                  <Input value={ptCurrency.format(moneyDigitsToValue(goalCurrentDigits))} onChange={(event) => setGoalCurrentDigits(event.target.value.replace(/\D/g, ""))} placeholder="R$ 0,00" />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Prazo (opcional)</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !goalDeadline && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {goalDeadline ? goalDeadline.toLocaleDateString("pt-BR") : "Até quando?"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="popover-solido w-auto p-0" align="start">
                  <Calendar mode="single" selected={goalDeadline} onSelect={setGoalDeadline} initialFocus className={cn("p-3 pointer-events-auto")} />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Descrição (opcional)</Label>
              <Textarea value={goalDescription} onChange={(event) => setGoalDescription(event.target.value)} rows={3} />
            </div>
          </div>

          <DialogFooter className="flex-wrap justify-between gap-2">
            {editingGoal ? (
              <div className="flex gap-2">
                <Button variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setDeleteGoalId(editingGoal.id)}>
                  Excluir
                </Button>
                <Button variant="ghost" onClick={() => void toggleGoalPause()}>
                  {editingGoal.status === "paused" ? "Retomar" : "Pausar"}
                </Button>
              </div>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setGoalModalOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={() => void saveGoal()} disabled={goalSaving}>
                Salvar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={contributionModalOpen} onOpenChange={setContributionModalOpen}>
        <DialogContent className="sm:max-w-[380px]">
          <DialogHeader>
            <DialogTitle>Aporte — {contributionGoal?.name}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Falta {ptCurrency.format(Math.max((contributionGoal?.target_amount ?? 0) - (contributionGoal?.current_amount ?? 0), 0))}
            </p>

            <div className="space-y-1.5">
              <Label>Valor</Label>
              <Input value={ptCurrency.format(moneyDigitsToValue(contributionDigits))} onChange={(event) => setContributionDigits(event.target.value.replace(/\D/g, ""))} placeholder="R$ 0,00" />
            </div>

            <div className="space-y-1.5">
              <Label>Data</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !contributionDate && "text-muted-foreground")}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {contributionDate ? contributionDate.toLocaleDateString("pt-BR") : "Selecione a data"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="popover-solido w-auto p-0" align="start">
                  <Calendar mode="single" selected={contributionDate} onSelect={setContributionDate} initialFocus className={cn("p-3 pointer-events-auto")} />
                </PopoverContent>
              </Popover>
            </div>

            <div className="space-y-1.5">
              <Label>Notas (opcional)</Label>
              <Input value={contributionNotes} onChange={(event) => setContributionNotes(event.target.value)} maxLength={120} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setContributionModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => void saveContribution()} disabled={contributionSaving}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={Boolean(deleteGoalId)} onOpenChange={(open) => !open && setDeleteGoalId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir meta?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação remove a meta e todos os aportes associados.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => void confirmDeleteGoal()}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={Boolean(contributionToDelete)} onOpenChange={(open) => !open && setContributionToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir aporte?</AlertDialogTitle>
            <AlertDialogDescription>
              {contributionToDelete ? `Remove o aporte de ${ptCurrency.format(contributionToDelete.amount)}. O progresso da meta será recalculado.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = contributionToDelete;
                setContributionToDelete(null);
                if (target) void deleteContribution(target);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GoalsPage;
