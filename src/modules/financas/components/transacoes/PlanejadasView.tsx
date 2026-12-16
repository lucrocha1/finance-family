import { useMemo, useState, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarDays, ClipboardList, Info, Pencil, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { brl, isoToDate, plural } from "@/modules/financas/components/visao-geral/format";
import { priorityLabel, type PlannedItemRow, type PlannedPriority } from "@/modules/financas/lib/plannedItems";

type KindFilter = "all" | "expense" | "income";
type Ordem = "created" | "date" | "value" | "priority";

const ordemLabel: Record<Ordem, string> = {
  created: "Mais recentes",
  date: "Por data alvo",
  value: "Por valor",
  priority: "Por prioridade",
};

// Alta vermelha, Média amarela, Baixa cinza.
const priorityDot: Record<PlannedPriority, string> = {
  high: "bg-destructive",
  medium: "bg-warning",
  low: "bg-faint",
};

const priorityWeight: Record<PlannedPriority, number> = { high: 0, medium: 1, low: 2 };

const dataBr = (iso: string) => isoToDate(iso).toLocaleDateString("pt-BR");

type PlanejadasViewProps = {
  items: PlannedItemRow[];
  onSchedule: (item: PlannedItemRow) => void;
  onEdit: (item: PlannedItemRow) => void;
  onDelete: (item: PlannedItemRow) => void;
};

const Rotulo = ({ children }: { children: ReactNode }) => (
  <p className="flex min-h-[18px] items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>
);

// Aba Planejadas: o que se quer comprar ou receber um dia, ainda sem data.
export const PlanejadasView = ({ items, onSchedule, onEdit, onDelete }: PlanejadasViewProps) => {
  const [kind, setKind] = useState<KindFilter>("all");
  const [ordem, setOrdem] = useState<Ordem>("created");

  const stats = useMemo(() => {
    const expenses = items.filter((p) => p.kind === "expense");
    const incomes = items.filter((p) => p.kind === "income");
    const totalExpense = expenses.reduce((s, p) => s + Number(p.amount || 0), 0);
    const totalIncome = incomes.reduce((s, p) => s + Number(p.amount || 0), 0);
    const byPriority: Record<PlannedPriority, number> = { high: 0, medium: 0, low: 0 };
    items.forEach((p) => {
      byPriority[p.priority] += 1;
    });
    const nextItem = items
      .filter((p) => p.target_date)
      .sort((a, b) => (a.target_date! < b.target_date! ? -1 : 1))[0] ?? null;
    return {
      totalExpense,
      totalIncome,
      balance: totalIncome - totalExpense,
      countExpense: expenses.length,
      countIncome: incomes.length,
      byPriority,
      nextItem,
      withoutDate: items.filter((p) => !p.target_date).length,
    };
  }, [items]);

  const rows = useMemo(() => {
    const filtered = kind === "all" ? items : items.filter((p) => p.kind === kind);
    return [...filtered].sort((a, b) => {
      if (ordem === "date") {
        if (!a.target_date && !b.target_date) return 0;
        if (!a.target_date) return 1;
        if (!b.target_date) return -1;
        return a.target_date < b.target_date ? -1 : 1;
      }
      if (ordem === "value") return Number(b.amount || 0) - Number(a.amount || 0);
      if (ordem === "priority") return priorityWeight[a.priority] - priorityWeight[b.priority];
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }, [items, kind, ordem]);

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 px-1 text-[12.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 h-[15px] w-[15px] shrink-0" aria-hidden="true" />
        <span>
          O que você quer comprar ou receber um dia, <b className="font-semibold text-foreground">ainda sem data</b>. Não entra na Visão
          geral, no caixa previsto, na Agenda nem nos avisos. Quando tiver data, use <b className="font-semibold text-foreground">Agendar</b>:
          vira um lançamento pendente.
        </span>
      </p>

      {items.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhuma transação planejada"
          description="Adicione algo que você quer comprar ou receber sem precisar de data agora."
        />
      ) : (
        <>
          <section aria-label="Resumo das planejadas" className="glass-card flex flex-col gap-5 rounded-xl px-6 py-5">
            <div className="grid grid-cols-2 gap-x-8 gap-y-5 lg:grid-cols-4">
              <div>
                <Rotulo>
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-destructive/15 text-destructive">
                    <ArrowDownRight className="h-[11px] w-[11px]" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                  Despesas planejadas
                </Rotulo>
                <p className="mt-2 whitespace-nowrap text-lg tabular-nums sm:text-xl text-foreground">{brl(stats.totalExpense)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{plural(stats.countExpense, "item", "itens")}</p>
              </div>
              <div>
                <Rotulo>
                  <span className="grid h-[18px] w-[18px] place-items-center rounded-full bg-success/15 text-success">
                    <ArrowUpRight className="h-[11px] w-[11px]" strokeWidth={2.4} aria-hidden="true" />
                  </span>
                  Receitas planejadas
                </Rotulo>
                <p className="mt-2 whitespace-nowrap text-lg tabular-nums sm:text-xl text-foreground">{brl(stats.totalIncome)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{plural(stats.countIncome, "item", "itens")}</p>
              </div>
              <div>
                <Rotulo>Saldo planejado</Rotulo>
                <p className={cn("mt-2 whitespace-nowrap text-lg tabular-nums sm:text-xl", stats.balance >= 0 ? "text-foreground" : "text-destructive")}>
                  {stats.balance > 0 ? "+" : ""}
                  {brl(stats.balance)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">receitas − despesas</p>
              </div>
              <div className="min-w-0">
                <Rotulo>Próximo alvo</Rotulo>
                {stats.nextItem ? (
                  <>
                    <p className="mt-2.5 truncate text-base font-medium text-foreground">{stats.nextItem.description}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span className="tabular-nums">{dataBr(stats.nextItem.target_date!)}</span> ·{" "}
                      <span className="tabular-nums text-foreground">{brl(Number(stats.nextItem.amount || 0))}</span>
                      {stats.withoutDate > 0 && ` · ${stats.withoutDate} sem data`}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-2.5 text-base font-medium text-foreground">Sem data definida</p>
                    <p className="mt-1 text-xs text-muted-foreground">{stats.withoutDate} sem alvo</p>
                  </>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <Rotulo>Por prioridade</Rotulo>
                <span className="text-xs text-muted-foreground">{items.length} no total</span>
              </div>
              <div
                role="img"
                aria-label={`Prioridade: ${stats.byPriority.high} alta, ${stats.byPriority.medium} média, ${stats.byPriority.low} baixa`}
                className="mt-2.5 flex h-2 gap-[3px]"
              >
                {(["high", "medium", "low"] as const).map((p) =>
                  stats.byPriority[p] === 0 ? null : (
                    <div key={p} className={cn("rounded-full", priorityDot[p])} style={{ flex: stats.byPriority[p] }} />
                  ),
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-[18px] gap-y-1.5 text-xs text-muted-foreground">
                {(["high", "medium", "low"] as const).map((p) => (
                  <span key={p} className="flex items-center gap-[7px]">
                    <span className={cn("h-2 w-2 rounded-full", priorityDot[p])} />
                    {priorityLabel[p]} <span className="tabular-nums text-foreground">{stats.byPriority[p]}</span>
                  </span>
                ))}
              </div>
            </div>
          </section>

          <section aria-label="Planejadas" className="glass-card rounded-xl px-5 pb-1.5 pt-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2.5">
              <SegmentedControl
                size="sm"
                aria-label="Tipo"
                value={kind}
                onChange={setKind}
                options={[
                  { value: "all", label: "Todas" },
                  { value: "expense", label: "Despesas" },
                  { value: "income", label: "Receitas" },
                ]}
              />
              <Select value={ordem} onValueChange={(v) => setOrdem(v as Ordem)}>
                <SelectTrigger
                  aria-label="Ordenar"
                  className="h-9 w-auto gap-1.5 rounded-full border-white/9 bg-white/3 pl-3.5 pr-2.5 text-[13px] text-muted-foreground focus:ring-offset-0"
                >
                  <SelectValue>
                    Ordenar <span className="font-semibold text-foreground">{ordemLabel[ordem]}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent className="border-border bg-card text-card-foreground">
                  {(Object.keys(ordemLabel) as Ordem[]).map((o) => (
                    <SelectItem key={o} value={o}>
                      {ordemLabel[o]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {rows.length === 0 ? (
              <EmptyState compact icon={ClipboardList} title={kind === "income" ? "Nenhuma receita planejada" : "Nenhuma despesa planejada"} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-white/7 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="w-[31%] px-2.5 py-2.5 font-semibold">Descrição</th>
                      <th scope="col" className="w-[13%] px-2.5 py-2.5 font-semibold">Tipo</th>
                      <th scope="col" className="w-[15%] px-2.5 py-2.5 text-right font-semibold">Valor</th>
                      <th scope="col" className="w-[13%] px-2.5 py-2.5 font-semibold">Data alvo</th>
                      <th scope="col" className="w-[12%] px-2.5 py-2.5 font-semibold">Prioridade</th>
                      <th scope="col" className="w-[16%] px-2.5 py-2.5">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((item) => {
                      const income = item.kind === "income";
                      return (
                        <tr key={item.id} className="border-b border-white/5 last:border-b-0 hover:bg-white/[0.035]">
                          <th scope="row" className="break-words px-2.5 py-2.5 text-left font-medium text-foreground">{item.description}</th>
                          <td className="px-2.5 py-2.5 text-muted-foreground">
                            <span className="flex items-center gap-1.5">
                              {income ? (
                                <ArrowUpRight className="h-[13px] w-[13px] text-success" strokeWidth={2.4} aria-hidden="true" />
                              ) : (
                                <ArrowDownRight className="h-[13px] w-[13px] text-destructive" strokeWidth={2.4} aria-hidden="true" />
                              )}
                              {income ? "Receita" : "Despesa"}
                            </span>
                          </td>
                          <td className={cn("px-2.5 py-2.5 text-right tabular-nums", income ? "text-success" : "text-destructive")}>
                            {income ? "+" : "-"}
                            {brl(Number(item.amount || 0))}
                          </td>
                          <td className={cn("px-2.5 py-2.5", item.target_date ? "tabular-nums text-muted-foreground" : "text-muted-foreground/70")}>
                            {item.target_date ? dataBr(item.target_date) : "Sem data"}
                          </td>
                          <td className="px-2.5 py-2.5 text-muted-foreground">
                            <span className="flex items-center gap-[7px]">
                              <span className={cn("h-2 w-2 rounded-full", priorityDot[item.priority])} />
                              {priorityLabel[item.priority]}
                            </span>
                          </td>
                          <td className="px-2.5 py-1.5">
                            <div className="flex items-center justify-end gap-0.5">
                              <Button
                                size="sm"
                                variant="outline"
                                aria-label={`Agendar ${item.description}`}
                                className="h-[30px] gap-1.5 px-3 text-xs"
                                onClick={() => onSchedule(item)}
                              >
                                <CalendarDays className="h-[13px] w-[13px]" aria-hidden="true" />
                                Agendar
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-pill"
                                aria-label={`Editar ${item.description}`}
                                className="h-[30px] w-[30px] text-muted-foreground hover:text-foreground"
                                onClick={() => onEdit(item)}
                              >
                                <Pencil className="h-[15px] w-[15px]" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-pill"
                                aria-label={`Excluir ${item.description}`}
                                className="h-[30px] w-[30px] text-muted-foreground hover:text-destructive"
                                onClick={() => onDelete(item)}
                              >
                                <Trash2 className="h-[15px] w-[15px]" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
