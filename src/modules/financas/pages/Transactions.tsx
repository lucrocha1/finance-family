import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeftRight,
  ArrowRight,
  CalendarIcon,
  CreditCard,
  Download,
  HandCoins,
  Loader2,
  Plus,
} from "lucide-react";
import { z } from "zod";

import { PageSkeleton } from "@/components/base/PageSkeleton";
import { EmptyState } from "@/components/base/EmptyState";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { TagsInput } from "@/modules/financas/components/TagsInput";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { buildCSV, downloadCSV } from "@/modules/financas/lib/csvExport";
import { requireUser } from "@/lib/authGuard";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { generateRecurrencesForUser } from "@/modules/financas/lib/generateRecurrences";
import { useEnsureRecurrencesUpTo, invalidateRecurrenceHorizon } from "@/modules/financas/hooks/useEnsureRecurrencesUpTo";
import { computeProjectedCash, type DebtForProjection } from "@/modules/financas/lib/projectedCash";
import type { PlannedItemRow } from "@/modules/financas/lib/plannedItems";
import { PlannedItemDialog } from "@/modules/financas/components/PlannedItemDialog";
import { SchedulePlannedDialog } from "@/modules/financas/components/SchedulePlannedDialog";
import { cn } from "@/lib/utils";
import { computeMonthResult } from "@/modules/financas/lib/monthResult";
import {
  asSingle,
  computedStatus,
  installmentHint,
  pagarComDe,
  patchAoMarcarPago,
  quandoDe,
  recurrenceHint,
  saldoDoFim,
  splitInstallments,
  statusGravado,
  type Quando,
  type TransactionRow,
} from "@/modules/financas/lib/transacoes";
import { caixaEdicao, campo, campoBloco, dica, rotulo, trilhoCheio } from "@/modules/financas/components/transacoes/formulario";
import { ParcelasInput } from "@/modules/financas/components/transacoes/ParcelasInput";
import { RepasseDialog, type RepasseSalvo } from "@/modules/financas/components/transacoes/RepasseDialog";
import { RepassesView } from "@/modules/financas/components/transacoes/RepassesView";
import { agruparRepasses, montarRepasse, nomesDeAmigos, type RepasseTx } from "@/modules/financas/lib/repasses";
import { PlanejadasView } from "@/modules/financas/components/transacoes/PlanejadasView";
import { TransacoesFiltros, type SituacaoFiltro } from "@/modules/financas/components/transacoes/TransacoesFiltros";
import { TransacoesResumo } from "@/modules/financas/components/transacoes/TransacoesResumo";
import { TransacoesTabela } from "@/modules/financas/components/transacoes/TransacoesTabela";

type StatusFilter = SituacaoFiltro;

type CategoryRow = { id: string; name: string; color: string | null; type: string | null; icon: string | null };
type AccountRow = { id: string; name: string; institution: string | null };
type CardRow = { id: string; name: string; brand: string | null };
type RecurrenceType = "weekly" | "monthly" | "yearly";

const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const startOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth(), 1);
const endOfMonth = (base: Date) => new Date(base.getFullYear(), base.getMonth() + 1, 0);
const formatMonthYear = (date: Date) => date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
const toISODate = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const formatDateDDMM = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
const PAGE_SIZE = 20;

// Fábrica: na EDIÇÃO de transferência o form não exibe os selects de conta
// (elas não mudam), então exigir origem/destino aqui travava qualquer edição de
// transferência. As contas só são obrigatórias na CRIAÇÃO. Linha de repasse não tem categoria
// (lib/repasses.ts): editar uma não exige.
const makeFormSchema = (isEditing: boolean, semCategoria = false) =>
  z
    .object({
      type: z.enum(["income", "expense", "transfer"]),
      description: z.string().trim().min(2).max(120),
      amountCents: z.number().int().min(1),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      status: z.enum(["paid", "pending"]),
      categoryId: z.string().nullable(),
      accountId: z.string().nullable(),
      fromAccountId: z.string().nullable(),
      toAccountId: z.string().nullable(),
      cardId: z.string().nullable(),
      isInstallment: z.boolean(),
      installments: z.number().int().min(2).max(48),
      isRecurring: z.boolean(),
      recurrenceType: z.enum(["weekly", "monthly", "yearly"]),
      notes: z.string().trim().max(600).optional(),
    })
    .superRefine((values, ctx) => {
      if (values.type !== "transfer" && !semCategoria && !values.categoryId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["categoryId"], message: "Categoria obrigatória" });
      if (values.type === "transfer" && !isEditing) {
        if (!values.fromAccountId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fromAccountId"], message: "Conta origem obrigatória" });
        if (!values.toAccountId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["toAccountId"], message: "Conta destino obrigatória" });
        if (values.fromAccountId && values.toAccountId && values.fromAccountId === values.toAccountId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["toAccountId"], message: "Contas devem ser diferentes" });
      }
      if (values.type === "expense" && !values.cardId && !values.accountId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["accountId"], message: "Conta obrigatória" });
      if (values.type === "income" && !values.accountId) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["accountId"], message: "Conta obrigatória" });
    });

const TransactionsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [selectedMonth, setSelectedMonth] = useState(() => startOfMonth(new Date()));
  const [loading, setLoading] = useState(true);
  const [transactions, setTransactions] = useState<TransactionRow[]>([]);
  const loadSeqRef = useRef(0);
  const [categories, setCategories] = useState<CategoryRow[]>([]);
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [cards, setCards] = useState<CardRow[]>([]);
  const [accountBalances, setAccountBalances] = useState<Array<{ id: string; balance: number }>>([]);
  const [cardsForCycle, setCardsForCycle] = useState<Array<{ id: string; closing_day: number | null; due_day: number | null }>>([]);
  const [cardTxsForCycle, setCardTxsForCycle] = useState<Array<{ card_id: string | null; amount: number; date: string; status: string | null }>>([]);
  const [cumulativePendingTxs, setCumulativePendingTxs] = useState<Array<{ type: string; amount: number; date: string; status: string | null; investment_id?: string | null; transfer_direction?: string | null }>>([]);
  const [cumulativeDebts, setCumulativeDebts] = useState<DebtForProjection[]>([]);
  // Pagamentos e recebimentos de dívida ficam fora do Resultado do mês (a mesma regra da Visão geral).
  const [debtPaymentTxIds, setDebtPaymentTxIds] = useState<Set<string>>(() => new Set());
  // Transação de pagamento de dívida → a dívida (a linha abre a dívida, não a edição).
  const [dividaDaTransacao, setDividaDaTransacao] = useState<Map<string, string>>(() => new Map());
  // Transação de pagamento de compromisso da Agenda → vencimento dele (a linha abre a Agenda naquele dia).
  const [compromissoDaTransacao, setCompromissoDaTransacao] = useState<Map<string, string>>(() => new Map());

  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense" | "transfer">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [cardFilter, setCardFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<TransactionRow | null>(null);
  const [editAllInstallments, setEditAllInstallments] = useState(false);
  const [editAllRecurrences, setEditAllRecurrences] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TransactionRow | null>(null);

  const [listView, setListView] = useState<"transactions" | "planned" | "repasses">("transactions");
  // Repasses de todos os meses (o gasto e as devoluções): a aba Repasses e os amigos já usados.
  const [repasseOpen, setRepasseOpen] = useState(false);
  const [repasseRows, setRepasseRows] = useState<RepasseTx[]>([]);
  const [repassesErro, setRepassesErro] = useState(false);
  const [plannedItems, setPlannedItems] = useState<PlannedItemRow[]>([]);
  const [plannedDialogOpen, setPlannedDialogOpen] = useState(false);
  const [plannedKind, setPlannedKind] = useState<"expense" | "income">("expense");
  const [plannedEditing, setPlannedEditing] = useState<PlannedItemRow | null>(null);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  const [scheduleTarget, setScheduleTarget] = useState<PlannedItemRow | null>(null);

  const [formType, setFormType] = useState<"income" | "expense" | "transfer">("expense");
  const [description, setDescription] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [date, setDate] = useState<Date>(new Date());
  const [status, setStatus] = useState<"paid" | "pending">("paid");
  const [categoryId, setCategoryId] = useState<string>("");
  const [accountId, setAccountId] = useState<string>("");
  const [fromAccountId, setFromAccountId] = useState<string>("");
  const [toAccountId, setToAccountId] = useState<string>("");
  const [cardId, setCardId] = useState<string>("none");
  const [isInstallment, setIsInstallment] = useState(false);
  const [installments, setInstallments] = useState(2);
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>("monthly");
  const [tags, setTags] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const monthStart = useMemo(() => startOfMonth(selectedMonth), [selectedMonth]);
  const monthEnd = useMemo(() => endOfMonth(selectedMonth), [selectedMonth]);

  // Garante que recorrências estejam materializadas até o mês visualizado.
  const { version: recurrenceVersion } = useEnsureRecurrencesUpTo(monthEnd);

  const loadData = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (!user?.id) {
      setTransactions([]);
      setCategories([]);
      setAccounts([]);
      setCards([]);
      setPlannedItems([]);
      setAccountBalances([]);
      setCardsForCycle([]);
      setCardTxsForCycle([]);
      setCumulativePendingTxs([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cumulativeEndIso = toISODate(monthEnd);
    // Janela cumulativa da projeção começa em min(monthStart, hoje) — NÃO em hoje.
    // Assim inclui as obrigações vencidas-e-não-pagas do mês (contas/faturas/
    // parcelas), que continuam devidas. Mesma correção já feita no Dashboard;
    // sem ela o "Saldo Projetado" ignorava as pendências e mostrava só o saldo
    // atual (+R$ 0,00 previstos), divergindo do Caixa Projetado do Dashboard.
    const cumulativeStartIso = toISODate(monthStart < today ? monthStart : today);

    // Range pra fatura de cartão: cobre o mês visualizado mesmo se distante.
    const cardRangeStart = toISODate(new Date(Math.min(
      Date.now() - 60 * 86400000,
      monthStart.getTime() - 60 * 86400000,
    )));
    const cardRangeEnd = toISODate(new Date(Math.max(
      Date.now() + 90 * 86400000,
      monthEnd.getTime() + 30 * 86400000,
    )));

    const [
      txRes, categoriesRes, accountsRes, cardsRes, plannedRes,
      balancesRes, cardsCycleRes, cardTxsRes, cumulativePendingRes, cumulativeDebtsRes, debtPaymentsRes, repassesRes, schedulePaymentsRes,
    ] = await Promise.all([
      supabase
        .from("transactions")
        .select("*, categories(*), accounts(*), cards(*)")
        .gte("date", toISODate(monthStart))
        .lte("date", toISODate(monthEnd))
        .order("date", { ascending: false }),
      supabase.from("categories").select("id, name, color, type, icon").order("name", { ascending: true }),
      supabase.from("accounts").select("id, name, institution").order("name", { ascending: true }),
      supabase.from("cards").select("id, name, brand").order("name", { ascending: true }),
      supabase.from("planned_items").select("*").in("kind", ["expense", "income"]).order("created_at", { ascending: false }),
      supabase.from("accounts").select("id, balance"),
      supabase.from("cards").select("id, closing_day, due_day"),
      supabase
        .from("transactions")
        .select("card_id, amount, date, status")
        .eq("type", "expense")
        .not("card_id", "is", null)
        .gte("date", cardRangeStart)
        .lte("date", cardRangeEnd),
      supabase
        .from("transactions")
        .select("type, amount, date, status, investment_id, transfer_direction")
        .neq("status", "paid")
        .is("card_id", null)
        .gte("date", cumulativeStartIso)
        .lte("date", cumulativeEndIso),
      supabase
        .from("debts")
        .select("status, direction, due_date, total_with_interest, original_amount, amount_paid, has_installments, installment_amount")
        .eq("status", "active")
        .not("due_date", "is", null)
        .gte("due_date", cumulativeStartIso)
        .lte("due_date", cumulativeEndIso),
      supabase.from("debt_payments").select("transaction_id, debt_id").not("transaction_id", "is", null),
      // Todos os meses: lê em páginas (o PostgREST corta em 1000 linhas sem avisar).
      fetchAllRows<RepasseTx>((from, to) =>
        supabase
          .from("transactions")
          .select("*")
          .not("repasse_id", "is", null)
          .order("date", { ascending: false })
          .order("id", { ascending: true })
          .range(from, to),
      ),
      supabase.from("scheduled_payments").select("transaction_id, due_date").not("transaction_id", "is", null),
    ]);
    setPlannedItems((plannedRes.data as PlannedItemRow[] | null) ?? []);

    if (cardsRes.error) {
      console.warn("[Transactions] cards query failed:", cardsRes.error);
    }

    // Guarda de corrida (F43): se uma navegação de mês mais recente começou
    // enquanto este fetch estava em voo, descarta este resultado — senão a
    // resposta antiga sobrescreveria os dados do mês atual (respostas fora de
    // ordem ao clicar rápido em > entre meses).
    if (seq !== loadSeqRef.current) return;

    if (txRes.error) {
      const fallback = await supabase
        .from("transactions")
        .select("*, categories(*), accounts(*), cards(*)")
        .gte("date", toISODate(monthStart))
        .lte("date", toISODate(monthEnd))
        .order("date", { ascending: false });
      if (seq !== loadSeqRef.current) return;
      setTransactions((fallback.data as TransactionRow[] | null) ?? []);
    } else {
      setTransactions((txRes.data as TransactionRow[] | null) ?? []);
    }

    setCategories((categoriesRes.data as CategoryRow[] | null) ?? []);
    setAccounts((accountsRes.data as AccountRow[] | null) ?? []);
    setCards((cardsRes.data as CardRow[] | null) ?? []);
    setAccountBalances((balancesRes.data as Array<{ id: string; balance: number }> | null) ?? []);
    setCardsForCycle((cardsCycleRes.data as Array<{ id: string; closing_day: number | null; due_day: number | null }> | null) ?? []);
    setCardTxsForCycle((cardTxsRes.data as Array<{ card_id: string | null; amount: number; date: string; status: string | null }> | null) ?? []);
    setCumulativePendingTxs((cumulativePendingRes.data as Array<{ type: string; amount: number; date: string; status: string | null; investment_id?: string | null; transfer_direction?: string | null }> | null) ?? []);
    setCumulativeDebts((cumulativeDebtsRes.data as DebtForProjection[] | null) ?? []);
    const pagamentosDeDivida = (debtPaymentsRes.data as { transaction_id: string; debt_id: string }[] | null) ?? [];
    setDebtPaymentTxIds(new Set(pagamentosDeDivida.map((row) => row.transaction_id)));
    setDividaDaTransacao(new Map(pagamentosDeDivida.map((row) => [row.transaction_id, row.debt_id])));
    // Antes da migration da Agenda a coluna transaction_id não existe: o erro só deixa o mapa vazio.
    const pagamentosDeCompromisso = schedulePaymentsRes.error ? [] : ((schedulePaymentsRes.data as { transaction_id: string; due_date: string }[] | null) ?? []);
    setCompromissoDaTransacao(new Map(pagamentosDeCompromisso.map((row) => [row.transaction_id, row.due_date])));
    if (repassesRes.error) console.warn("[Transactions] repasses query failed:", repassesRes.error);
    setRepassesErro(Boolean(repassesRes.error));
    setRepasseRows((repassesRes.data as RepasseTx[] | null) ?? []);
    setLoading(false);
  }, [user?.id, monthEnd, monthStart]);

  useEffect(() => {
    setPage(1);
  }, [typeFilter, statusFilter, categoryFilter, accountFilter, cardFilter, selectedMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData, recurrenceVersion]);

  const filteredCategories = useMemo(() => {
    if (formType === "transfer") return [];
    return categories.filter((c) => c.type === (formType === "income" ? "income" : "expense"));
  }, [categories, formType]);

  const todayIso = toISODate(new Date());
  const repasses = useMemo(() => agruparRepasses(repasseRows, todayIso), [repasseRows, todayIso]);
  const amigos = useMemo(() => nomesDeAmigos(repasses), [repasses]);
  const repassesEmAberto = useMemo(() => repasses.filter((repasse) => !repasse.quitado).length, [repasses]);

  const filtered = useMemo(
    () =>
      transactions.filter((tx) => {
        if (typeFilter !== "all" && tx.type !== typeFilter) return false;
        if (statusFilter !== "all" && computedStatus(tx, todayIso) !== statusFilter) return false;
        if (categoryFilter !== "all" && tx.category_id !== categoryFilter) return false;
        const account = tx.account_id ?? asSingle(tx.accounts)?.id ?? null;
        if (accountFilter !== "all" && account !== accountFilter) return false;
        if (cardFilter === "none" && tx.card_id) return false;
        if (cardFilter !== "all" && cardFilter !== "none" && tx.card_id !== cardFilter) return false;
        return true;
      }),
    [accountFilter, cardFilter, categoryFilter, statusFilter, todayIso, transactions, typeFilter],
  );

  const filtersActive = typeFilter !== "all" || statusFilter !== "all" || categoryFilter !== "all" || accountFilter !== "all" || cardFilter !== "all";

  // Resultado do mês com a regra da Visão geral (lib/monthResult): fora o pagamento de fatura (não é
  // gasto novo), os pagamentos de dívida e os repasses. Pago e pendente do mês, sobre a lista filtrada.
  const totals = useMemo(() => {
    const rows = filtered.map(({ id, type, amount, status, card_id, date, description, is_invoice_payment, repasse_id }) => ({
      id, type, amount, status, card_id, date, description, is_invoice_payment, repasse_id,
    }));
    return computeMonthResult(rows, { todayIso, debtPaymentTxIds }).planned;
  }, [debtPaymentTxIds, filtered, todayIso]);

  const totalBankBalance = useMemo(
    () => accountBalances.reduce((sum, a) => sum + Number(a.balance || 0), 0),
    [accountBalances],
  );

  // Saldo projetado cumulativo (mesma lógica da Dashboard).
  const projected = useMemo(
    () =>
      computeProjectedCash({
        totalBankBalance,
        cumulativePendingTxs,
        cards: cardsForCycle,
        cardTransactions: cardTxsForCycle,
        monthEnd,
        debts: cumulativeDebts,
      }),
    [totalBankBalance, cumulativePendingTxs, cumulativeDebts, cardsForCycle, cardTxsForCycle, monthEnd],
  );
  const saldo = saldoDoFim({ monthEnd, today: new Date(), projected: projected.projected, bankBalance: totalBankBalance });

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, filtered.length);
  const pageRows = filtered.slice(startIndex, endIndex);

  const amountCents = Number(amountDigits || "0");
  const amountValue = amountCents / 100;
  const amountDisplay = ptCurrency.format(amountValue);

  const resetForm = () => {
    setEditing(null);
    setEditAllInstallments(false);
    setEditAllRecurrences(false);
    setFormType("expense");
    setDescription("");
    setAmountDigits("");
    setDate(new Date());
    setStatus("paid");
    setCategoryId("");
    setAccountId("");
    setFromAccountId("");
    setToAccountId("");
    setCardId("none");
    setIsInstallment(false);
    setInstallments(2);
    setIsRecurring(false);
    setRecurrenceType("monthly");
    setTags([]);
    setNotes("");
    setFormError(null);
  };

  const openCreate = () => {
    resetForm();
    // Nova transação nasce com data = hoje, então status "paid". Antes havia uma
    // comparação toISODate(hoje) >= toISODate(hoje) sempre verdadeira (F57).
    setStatus("paid");
    setOpen(true);
  };

  const openEdit = (tx: TransactionRow) => {
    resetForm();
    setEditing(tx);
    setFormType((tx.type === "income" || tx.type === "expense" || tx.type === "transfer" ? tx.type : "expense") as "income" | "expense" | "transfer");
    setDescription(tx.description ?? "");
    setAmountDigits(String(Math.round(Number(tx.amount || 0) * 100)));
    setDate(new Date(`${tx.date}T00:00:00`));
    setStatus(tx.status === "paid" ? "paid" : "pending");
    setCategoryId(tx.category_id ?? "");
    setAccountId(tx.account_id ?? "");
    setFromAccountId(tx.type === "transfer" ? tx.account_id ?? "" : "");
    setToAccountId("");
    setCardId(tx.card_id ?? "none");
    setIsInstallment(Boolean(tx.is_installment));
    setInstallments(tx.installment_total ?? 2);
    setIsRecurring(Boolean(tx.is_recurring));
    setRecurrenceType(((tx.recurrence_type as RecurrenceType) || "monthly") as RecurrenceType);
    setTags(Array.isArray((tx as { tags?: string[] }).tags) ? (tx as { tags?: string[] }).tags ?? [] : []);
    setNotes(tx.notes ?? "");
    setOpen(true);
  };

  // Linha de repasse: a edição não mostra a Categoria e salva sem ela.
  const editandoRepasse = Boolean(editing?.repasse_id);

  const canSave = useMemo(() => {
    if (!description.trim() || amountCents <= 0) return false;
    if (formType === "transfer") return editing ? amountCents > 0 : Boolean(fromAccountId && toAccountId && fromAccountId !== toAccountId);
    const temCategoria = editandoRepasse || Boolean(categoryId);
    if (formType === "income") return Boolean(temCategoria && accountId);
    return Boolean(temCategoria && (cardId !== "none" || accountId));
  }, [accountId, amountCents, cardId, categoryId, description, editandoRepasse, editing, formType, fromAccountId, toAccountId]);

  const exportTransactionsCSV = () => {
    if (filtered.length === 0) {
      toast.error("Sem transações no período pra exportar");
      return;
    }
    const rows = filtered.map((tx) => {
      const cat = asSingle(tx.categories);
      const acc = asSingle(tx.accounts);
      const card = asSingle(tx.cards);
      return {
        date: formatDateDDMM(tx.date),
        description: tx.description ?? "",
        type: tx.type === "income" ? "Receita" : tx.type === "expense" ? "Despesa" : "Transferência",
        amount: Number(tx.amount || 0).toFixed(2).replace(".", ","),
        category: tx.repasse_id ? `Repasse · ${tx.repasse_pessoa ?? ""}` : (cat?.name ?? ""),
        account: acc?.name ?? "",
        card: card?.name ?? "",
        status: tx.status === "paid" ? "Pago" : "Pendente",
        notes: tx.notes ?? "",
      };
    });
    const csv = buildCSV(rows, [
      { key: "date", label: "Data" },
      { key: "description", label: "Descrição" },
      { key: "type", label: "Tipo" },
      { key: "amount", label: "Valor" },
      { key: "category", label: "Categoria" },
      { key: "account", label: "Conta" },
      { key: "card", label: "Cartão" },
      { key: "status", label: "Status" },
      { key: "notes", label: "Notas" },
    ]);
    downloadCSV(csv, `transacoes_${formatMonthYear(selectedMonth).replace(/\s+/g, "_")}.csv`);
    toast.success(`${rows.length} transações exportadas`);
  };

  const persist = async () => {
    const ctx = requireUser(user?.id);
    if (!ctx) return;
    const parsed = makeFormSchema(Boolean(editing), editandoRepasse).safeParse({
      type: formType,
      description,
      amountCents,
      date: toISODate(date),
      status,
      categoryId: categoryId || null,
      accountId: accountId || null,
      fromAccountId: fromAccountId || null,
      toAccountId: toAccountId || null,
      cardId: cardId === "none" ? null : cardId,
      isInstallment,
      installments,
      isRecurring,
      recurrenceType,
      notes,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }

    setSaving(true);
    setFormError(null);

    // Compra no cartão e data futura gravam pendente (a regra e o porquê em statusGravado).
    const baseStatus = statusGravado({
      type: parsed.data.type,
      cardId: parsed.data.cardId,
      date: parsed.data.date,
      status: parsed.data.status,
      todayIso: toISODate(new Date()),
    });

    const base = {
      description: parsed.data.description.trim(),
      amount: parsed.data.amountCents / 100,
      date: parsed.data.date,
      notes: parsed.data.notes?.trim() || null,
      tags,
      status: baseStatus,
      category_id: parsed.data.type === "transfer" ? null : parsed.data.categoryId,
      account_id: parsed.data.type === "transfer" ? parsed.data.fromAccountId : parsed.data.type === "expense" && parsed.data.cardId ? null : parsed.data.accountId,
      card_id: parsed.data.type === "expense" ? parsed.data.cardId : null,
      is_recurring: parsed.data.type !== "transfer" ? parsed.data.isRecurring : false,
      recurrence_type: parsed.data.type !== "transfer" && parsed.data.isRecurring ? parsed.data.recurrenceType : null,
      recurrence_day: parsed.data.type !== "transfer" && parsed.data.isRecurring && parsed.data.recurrenceType === "monthly"
        ? Number(parsed.data.date.slice(8, 10))
        : null,
      is_installment: parsed.data.type === "expense" ? parsed.data.isInstallment : false,
    };

    let errorMessage: string | null = null;

    if (editing) {
      if (editAllInstallments && editing.installment_group_id) {
        const { data: rows, error } = await supabase
          .from("transactions")
          .select("id, installment_current, installment_total")
          .eq("installment_group_id", editing.installment_group_id)
          .order("installment_current", { ascending: true });
        if (error) errorMessage = error.message;
        if (!error && rows) {
          const perInstallment = parsed.data.amountCents / 100;
          // O campo de valor mostra UMA parcela já arredondada (ex.: 33,34 de um
          // total de 100,00 em 3x). Se o usuário NÃO mexeu no valor, preserva o
          // valor de cada parcela — aplicar 33,34 a todas mudaria o total pra
          // 100,02. Se mexeu, aplica o novo valor a cada parcela (total = valor×N).
          const amountUnchanged = Math.round(Number(editing.amount || 0) * 100) === parsed.data.amountCents;
          // openEdit carrega a descrição da parcela COM o sufixo "(i/N)"; remove
          // um sufixo do campo pra re-aplicar o correto a cada parcela (senão todas
          // ficariam "(1/3)"). Status NÃO é alterado em massa: preserva o de cada
          // parcela (evita marcar parcelas futuras como pagas).
          const baseDesc = parsed.data.description.trim().replace(/\s*\(\d+\/\d+\)\s*$/, "");
          const updates = rows.map((row) =>
            supabase
              .from("transactions")
              .update({
                description: `${baseDesc} (${row.installment_current}/${row.installment_total})`,
                ...(amountUnchanged ? {} : { amount: perInstallment }),
                category_id: base.category_id,
                account_id: base.account_id,
                card_id: base.card_id,
                notes: base.notes,
                tags: base.tags,
              })
              .eq("id", row.id),
          );
          const result = await Promise.all(updates);
          const failed = result.find((r) => r.error);
          if (failed?.error) errorMessage = failed.error.message;
        }
      } else if (editing.type === "transfer" && editing.transfer_group_id) {
        // Edita as DUAS pernas do par (F14): valor/data/descrição/notas/status
        // aplicados a ambas, preservando a conta e o transfer_direction de cada
        // lado (as contas não mudam na edição — o form as omite quando editando).
        const { error } = await supabase
          .from("transactions")
          .update({
            description: base.description,
            amount: base.amount,
            date: base.date,
            notes: base.notes,
            tags: base.tags,
            status: base.status,
          })
          .eq("transfer_group_id", editing.transfer_group_id);
        if (error) errorMessage = error.message;
      } else if (editAllRecurrences && (editing.is_recurring || editing.recurrence_parent_id)) {
        // "Editar todas as ocorrências": propaga valor/descrição/categoria/conta/
        // cartão/notas/tags para a série inteira (pai + filhas). NÃO mexe em
        // date (cada ocorrência tem a sua) nem em status (pagas continuam pagas).
        const recurrenceRoot = editing.recurrence_parent_id ?? editing.id;
        const { error } = await supabase
          .from("transactions")
          .update({
            description: base.description,
            amount: base.amount,
            category_id: base.category_id,
            account_id: base.account_id,
            card_id: base.card_id,
            notes: base.notes,
            tags: base.tags,
          })
          .or(`id.eq.${recurrenceRoot},recurrence_parent_id.eq.${recurrenceRoot}`);
        if (error) errorMessage = error.message;
      } else {
        const { error } = await supabase
          .from("transactions")
          .update({
            description: base.description,
            amount: base.amount,
            date: base.date,
            category_id: base.category_id,
            account_id: base.account_id,
            card_id: base.card_id,
            notes: base.notes,
            tags: base.tags,
            status: base.status,
          })
          .eq("id", editing.id);
        if (error) errorMessage = error.message;
      }
    } else if (parsed.data.type === "transfer") {
      // Transfer cria 2 rows: 'out' debita origem, 'in' credita destino.
      // O trigger de saldo inverte sinal baseado em transfer_direction.
      // As duas pernas compartilham transfer_group_id pra serem editadas/
      // excluídas/marcadas como pagas juntas, de forma atômica (F13/F14/F16).
      const transferGroupId = crypto.randomUUID();
      const payload = [
        { ...base, type: "transfer", account_id: parsed.data.fromAccountId, transfer_direction: "out", transfer_group_id: transferGroupId, user_id: ctx.userId },
        { ...base, type: "transfer", account_id: parsed.data.toAccountId, transfer_direction: "in", transfer_group_id: transferGroupId, user_id: ctx.userId },
      ];
      const { error } = await supabase.from("transactions").insert(payload);
      if (error) errorMessage = error.message;
    } else if (parsed.data.type === "expense" && parsed.data.isInstallment) {
      const count = parsed.data.installments;
      const groupId = crypto.randomUUID();
      const isCardPurchase = Boolean(parsed.data.cardId);
      // Mesmo dia nos meses seguintes; os centavos que sobram vão para as primeiras (lib/transacoes).
      const rows = splitInstallments(parsed.data.amountCents, count, parsed.data.date).map((part, index) => {
        return {
          ...base,
          status: isCardPurchase ? "pending" : index === 0 ? base.status : "pending",
          description: `${parsed.data.description.trim()} (${index + 1}/${count})`,
          amount: part.amountCents / 100,
          date: part.date,
          installment_group_id: groupId,
          installment_current: index + 1,
          installment_total: count,
          type: "expense",
          user_id: ctx.userId,
        };
      });
      const { error } = await supabase.from("transactions").insert(rows);
      if (error) errorMessage = error.message;
    } else {
      const { error } = await supabase.from("transactions").insert({ ...base, type: parsed.data.type, user_id: ctx.userId });
      if (error) errorMessage = error.message;
    }

    if (errorMessage) {
      setFormError("Não foi possível salvar a transação");
      setSaving(false);
      return;
    }

    // Recorrência recém-criada: gera instâncias futuras imediatamente até
    // o fim do mês visualizado e invalida o cache do hook on-demand pra
    // que próximas navegações regenerem se preciso.
    if (!editing && parsed.data.type !== "transfer" && parsed.data.isRecurring && user?.id) {
      try {
        await generateRecurrencesForUser(user.id, toISODate(monthEnd));
        invalidateRecurrenceHorizon(user.id);
      } catch {
        /* swallow */
      }
    }

    await loadData();
    setSaving(false);
    setOpen(false);
    toast.success(editing ? "Transação atualizada!" : "Transação criada!");
    resetForm();
  };

  const openDelete = (tx: TransactionRow) => {
    setDeleteTarget(tx);
    setDeleteOpen(true);
  };

  // Novo repasse: o gasto e as devoluções numa inserção só (lib/repasses.ts).
  const salvarRepasse = async (input: RepasseSalvo) => {
    const ctx = requireUser(user?.id);
    if (!ctx) return false;
    const { error } = await supabase
      .from("transactions")
      .insert(montarRepasse({ ...input, userId: ctx.userId, repasseId: crypto.randomUUID(), todayIso: toISODate(new Date()) }));
    if (error) {
      toast.error("Não foi possível salvar o repasse");
      return false;
    }
    toast.success("Repasse salvo");
    await loadData();
    return true;
  };

  const executeDelete = async (mode: "one" | "remaining" | "all") => {
    if (!deleteTarget) return;
    if (deleteTarget.repasse_id && deleteTarget.type === "expense") {
      // O gasto de um repasse leva junto as devoluções (também as recebidas). Uma devolução sozinha cai no
      // caminho comum, pelo id: serve para "essa parte ela não vai pagar".
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("repasse_id", deleteTarget.repasse_id);
      if (error) {
        toast.error("Não foi possível excluir o repasse");
        return;
      }
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (editing?.id === deleteTarget.id) {
        setOpen(false);
        resetForm();
      }
      await loadData();
      toast.success("Repasse excluído");
      return;
    }
    if (deleteTarget.type === "transfer" && deleteTarget.transfer_group_id) {
      // Exclui as DUAS pernas do par (F13): senão a perna órfã continua sendo
      // somada pelo trigger de saldo e o total do banco fica errado.
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("transfer_group_id", deleteTarget.transfer_group_id);
      if (error) {
        toast.error("Não foi possível excluir a transferência");
        return;
      }
      setDeleteOpen(false);
      setDeleteTarget(null);
      if (editing?.id === deleteTarget.id) {
        setOpen(false);
        resetForm();
      }
      await loadData();
      toast.success("Transferência excluída");
      return;
    }
    const isRecurringTarget = Boolean(deleteTarget.is_recurring) || Boolean(deleteTarget.recurrence_parent_id);
    const recurrenceRootId = deleteTarget.recurrence_parent_id ?? (deleteTarget.is_recurring ? deleteTarget.id : null);

    let query = supabase.from("transactions").delete();

    if (mode === "one") {
      query = query.eq("id", deleteTarget.id);
    } else if (deleteTarget.installment_group_id) {
      if (mode === "remaining") {
        query = query.eq("installment_group_id", deleteTarget.installment_group_id).gte("installment_current", deleteTarget.installment_current ?? 1);
      } else {
        query = query.eq("installment_group_id", deleteTarget.installment_group_id);
      }
    } else if (isRecurringTarget && recurrenceRootId) {
      if (mode === "remaining") {
        query = query
          .or(`id.eq.${recurrenceRootId},recurrence_parent_id.eq.${recurrenceRootId}`)
          .gte("date", deleteTarget.date);
      } else {
        query = query.or(`id.eq.${recurrenceRootId},recurrence_parent_id.eq.${recurrenceRootId}`);
      }
    } else {
      query = query.eq("id", deleteTarget.id);
    }

    const { error } = await query;
    if (error) {
      toast.error("Não foi possível excluir a transação");
      return;
    }

    // "Excluir esta e as futuras": encerra a recorrência no pai gravando
    // recurrence_end_date logo antes da data removida. Sem isso o gerador
    // (generateRecurrencesForUser) reinsere as ocorrências apagadas na próxima
    // navegação, pois o pai continua is_recurring sem data de término.
    if (isRecurringTarget && recurrenceRootId && mode === "remaining") {
      const prevDay = toISODate(new Date(new Date(`${deleteTarget.date}T00:00:00`).getTime() - 86400000));
      await supabase.from("transactions").update({ recurrence_end_date: prevDay }).eq("id", recurrenceRootId);
      if (user?.id) invalidateRecurrenceHorizon(user.id);
    }

    setDeleteOpen(false);
    setDeleteTarget(null);
    if (editing?.id === deleteTarget.id) {
      setOpen(false);
      resetForm();
    }
    await loadData();
    toast.success("Transação excluída");
  };

  // Encerra a recorrência: o pai para de gerar novas ocorrências
  // (recurrence_end_date = hoje) e as futuras ainda não pagas são removidas.
  const endRecurrence = async (tx: TransactionRow) => {
    const recurrenceRoot = tx.recurrence_parent_id ?? (tx.is_recurring ? tx.id : null);
    if (!recurrenceRoot) return;
    const todayIso = toISODate(new Date());
    const { error: endErr } = await supabase
      .from("transactions")
      .update({ recurrence_end_date: todayIso })
      .eq("id", recurrenceRoot);
    if (endErr) {
      toast.error("Não foi possível encerrar a recorrência");
      return;
    }
    await supabase
      .from("transactions")
      .delete()
      .or(`id.eq.${recurrenceRoot},recurrence_parent_id.eq.${recurrenceRoot}`)
      .gt("date", todayIso)
      .neq("status", "paid");
    if (user?.id) invalidateRecurrenceHorizon(user.id);
    setOpen(false);
    resetForm();
    await loadData();
    toast.success("Recorrência encerrada — ocorrências futuras não serão mais geradas");
  };

  const markPaid = async (tx: TransactionRow) => {
    // Compra de cartão NÃO é quitada individualmente: marcar 'paid' aqui liberaria
    // o limite e reduziria a fatura sem debitar conta nenhuma. Só o fluxo "Pagar
    // Fatura" (em /cards/:id) deve quitá-la.
    if (tx.card_id && tx.type === "expense") {
      toast.info("Compras de cartão são quitadas ao pagar a fatura do cartão.");
      return;
    }
    // Transferência: marca as DUAS pernas como pagas juntas (F16); senão o
    // trigger aplica o efeito de saldo de um lado só e o total fica errado.
    // Se a transação é FUTURA, marcar como paga = "paguei agora (adiantado)":
    // alinha a data pro dia do pagamento (hoje), como o "Pagar Fatura" já faz.
    // Senão o trigger debitaria HOJE uma tx datada no futuro, quebrando o Saldo. A devolução de repasse
    // entra no dia em que voltou (patchAoMarcarPago).
    const patch = patchAoMarcarPago(tx, toISODate(new Date()));
    const updateQuery = supabase.from("transactions").update(patch);
    const { error } = tx.type === "transfer" && tx.transfer_group_id
      ? await updateQuery.eq("transfer_group_id", tx.transfer_group_id)
      : await updateQuery.eq("id", tx.id);
    if (error) {
      toast.error("Não foi possível atualizar o status");
      return;
    }
    await loadData();
    toast.success("Transação marcada como paga");
  };

  const openPlannedCreate = (kind: "expense" | "income") => {
    setPlannedKind(kind);
    setPlannedEditing(null);
    setPlannedDialogOpen(true);
  };
  const openPlannedEdit = (item: PlannedItemRow) => {
    setPlannedKind(item.kind === "income" ? "income" : "expense");
    setPlannedEditing(item);
    setPlannedDialogOpen(true);
  };
  const openSchedule = (item: PlannedItemRow) => {
    setScheduleTarget(item);
    setScheduleDialogOpen(true);
  };
  const deletePlanned = async (item: PlannedItemRow) => {
    const { error } = await supabase.from("planned_items").delete().eq("id", item.id);
    if (error) {
      toast.error(error.message || "Erro ao excluir");
      return;
    }
    toast.success("Planejado excluído");
    await loadData();
  };

  // Formulário: o "Quando" e o "Pagar com" saem do estado que já é gravado.
  const quando = quandoDe(formType, isRecurring, isInstallment);
  const escolherQuando = (value: Quando) => {
    setIsRecurring(value === "repeat");
    setIsInstallment(value === "installments");
  };
  const pagarCom = pagarComDe(formType, cardId);
  const escolherPagarCom = (value: "account" | "card") => {
    if (value === "account") setCardId("none");
    else if (cardId === "none" && cards[0]) setCardId(cards[0].id);
  };
  const cartaoEscolhido = cards.find((card) => card.id === cardId);
  const dataFutura = toISODate(date) > todayIso;
  const situacaoLabel =
    formType === "income"
      ? { paid: "Recebido", pending: "A receber", feito: "recebida" }
      : formType === "transfer"
        ? { paid: "Feita", pending: "Pendente", feito: "feita" }
        : { paid: "Pago", pending: "A pagar", feito: "paga" };
  const showTransfer = accounts.length >= 2 || editing?.type === "transfer";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SegmentedControl
          aria-label="Lista"
          value={listView}
          onChange={setListView}
          options={[
            { value: "transactions", label: "Transações" },
            {
              value: "planned",
              label: (
                <>
                  Planejadas
                  {plannedItems.length > 0 && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{plannedItems.length}</span>}
                </>
              ),
            },
            {
              value: "repasses",
              label: (
                <>
                  Repasses
                  {repassesEmAberto > 0 && <span className="ml-1.5 text-xs tabular-nums text-muted-foreground">{repassesEmAberto}</span>}
                </>
              ),
            },
          ]}
        />

        {listView === "transactions" ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={exportTransactionsCSV}>
              <Download />
              Exportar CSV
            </Button>
            <Button variant="outline" onClick={() => setRepasseOpen(true)}>
              <HandCoins />
              Repasse
            </Button>
            <Button onClick={openCreate}>
              <Plus />
              Nova transação
            </Button>
          </div>
        ) : listView === "repasses" ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setRepasseOpen(true)}>
              <Plus />
              Novo repasse
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => openPlannedCreate("expense")}>
              <Plus />
              Despesa planejada
            </Button>
            <Button variant="outline" onClick={() => openPlannedCreate("income")}>
              <Plus />
              Receita planejada
            </Button>
          </div>
        )}
      </div>

      {listView === "planned" && (
        <PlanejadasView
          items={plannedItems}
          onSchedule={openSchedule}
          onEdit={openPlannedEdit}
          onDelete={(item) => void deletePlanned(item)}
        />
      )}

      {listView === "repasses" &&
        (loading && repasseRows.length === 0 ? (
          <PageSkeleton rows={4} withHeader={false} />
        ) : (
          <RepassesView
            repasses={repasses}
            todayIso={todayIso}
            erro={repassesErro}
            onNovo={() => setRepasseOpen(true)}
            onReceber={(tx) => void markPaid(tx)}
            onEditar={(repasse) => repasse.gasto && openEdit(repasse.gasto)}
            onExcluir={(repasse) => repasse.gasto && openDelete(repasse.gasto)}
          />
        ))}

      {listView === "transactions" && (
        <>
          <TransacoesFiltros
            monthLabel={capitalize(formatMonthYear(selectedMonth))}
            onMonth={(delta) => setSelectedMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1))}
            type={typeFilter}
            onType={setTypeFilter}
            status={statusFilter}
            onStatus={setStatusFilter}
            category={categoryFilter}
            onCategory={setCategoryFilter}
            account={accountFilter}
            onAccount={setAccountFilter}
            card={cardFilter}
            onCard={setCardFilter}
            categories={categories}
            accounts={accounts}
            cards={cards}
          />

          <TransacoesResumo
            income={totals.income}
            expense={totals.expense}
            result={totals.result}
            saldo={saldo}
            bankBalance={totalBankBalance}
            filtered={filtersActive}
          />

          <section aria-label="Transações do mês" className="glass-card rounded-xl px-3.5 pt-3.5">
            {loading ? (
              <div className="pb-3.5">
                <PageSkeleton rows={6} withHeader={false} />
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={ArrowLeftRight}
                title="Nenhuma transação encontrada"
                description={filtersActive ? "Nada com esses filtros neste mês" : "Adicione sua primeira transação"}
                action={<Button onClick={openCreate}><Plus />Nova transação</Button>}
                className="rounded-none border-0 bg-transparent pb-8"
              />
            ) : (
              <TransacoesTabela
                rows={pageRows}
                todayIso={todayIso}
                total={filtered.length}
                startIndex={startIndex}
                endIndex={endIndex}
                page={currentPage}
                pageCount={pageCount}
                onPage={setPage}
                onOpen={(tx) => {
                  const divida = dividaDaTransacao.get(tx.id);
                  const vencimento = compromissoDaTransacao.get(tx.id);
                  if (tx.investment_id) navigate(`/investments/${tx.investment_id}`);
                  else if (divida) navigate(`/debts/${divida}`);
                  else if (vencimento) navigate(`/schedule?dia=${vencimento}`);
                  else openEdit(tx);
                }}
                dividaDaTransacao={dividaDaTransacao}
                compromissoDaTransacao={compromissoDaTransacao}
                onEdit={openEdit}
                onPay={(tx) => void markPaid(tx)}
                onDelete={openDelete}
              />
            )}
          </section>
        </>
      )}

      <RepasseDialog
        open={repasseOpen}
        onOpenChange={setRepasseOpen}
        accounts={accounts}
        cards={cards}
        amigos={amigos}
        todayIso={todayIso}
        onSave={salvarRepasse}
      />

      <PlannedItemDialog
        open={plannedDialogOpen}
        kind={plannedKind}
        editing={plannedEditing}
        onClose={() => setPlannedDialogOpen(false)}
        onSaved={() => void loadData()}
      />

      <SchedulePlannedDialog
        open={scheduleDialogOpen}
        item={scheduleTarget}
        onClose={() => setScheduleDialogOpen(false)}
        onScheduled={() => void loadData()}
      />

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader><DialogTitle className="text-lg font-semibold text-foreground">{editing ? "Editar transação" : "Nova transação"}</DialogTitle></DialogHeader>
          <div className="min-w-0 space-y-4.5">
            <SegmentedControl
              aria-label="Tipo"
              disabled={Boolean(editing)}
              className={trilhoCheio}
              value={formType}
              onChange={setFormType}
              options={[
                { value: "expense", label: <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm"><span className="hidden h-[7px] w-[7px] rounded-full bg-destructive sm:block" />Despesa</span> },
                { value: "income", label: <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm"><span className="hidden h-[7px] w-[7px] rounded-full bg-success sm:block" />Receita</span> },
                ...(showTransfer
                  ? [{ value: "transfer" as const, label: <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm"><span className="hidden h-[7px] w-[7px] rounded-full bg-muted-foreground sm:block" />Transferência</span> }]
                  : []),
              ]}
            />

            {editing?.is_installment && editing.installment_current && editing.installment_total && (
              <div className={caixaEdicao}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-foreground">Parcela {editing.installment_current} de {editing.installment_total}</p>
                    <Label htmlFor="tx-editar-parcelas" className="text-xs font-normal text-muted-foreground">Editar todas as parcelas?</Label>
                  </div>
                  <Switch id="tx-editar-parcelas" checked={editAllInstallments} onCheckedChange={setEditAllInstallments} />
                </div>
              </div>
            )}

            {editing && (editing.is_recurring || editing.recurrence_parent_id) && !editing.installment_group_id && (
              <div className={cn(caixaEdicao, "space-y-3")}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <Label htmlFor="tx-editar-serie" className="text-sm font-normal text-foreground">Editar todas as ocorrências?</Label>
                    <p className="text-xs text-muted-foreground">Aplica valor/descrição/categoria/conta a toda a série (mantém as datas)</p>
                  </div>
                  <Switch id="tx-editar-serie" checked={editAllRecurrences} onCheckedChange={setEditAllRecurrences} />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={() => editing && void endRecurrence(editing)}
                >
                  Encerrar recorrência (parar futuras)
                </Button>
              </div>
            )}

            {editing && formType === "transfer" && (
              <p className={cn(caixaEdicao, "text-xs text-muted-foreground")}>Transferência entre contas — a edição de valor, data, descrição e status é aplicada às duas pernas. Para trocar as contas de origem/destino, exclua e recrie a transferência.</p>
            )}

            <div className={campoBloco}>
              <Label htmlFor="tx-valor" className={rotulo}>Valor</Label>
              <div className="flex h-[60px] items-center gap-2.5 rounded-lg border border-white/9 bg-white/4 px-4 focus-within:border-white/30">
                <span className="text-[15px] font-medium text-muted-foreground">R$</span>
                <input
                  id="tx-valor"
                  inputMode="numeric"
                  value={amountDisplay.replace("R$", "").trim()}
                  onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, "").slice(0, 12))}
                  className="min-w-0 flex-1 bg-transparent text-[28px] font-light tracking-tight text-foreground tabular-nums outline-none"
                />
              </div>
              {editandoRepasse && editing?.type === "expense" && (
                <p className={dica}>Mudar o valor aqui não muda as devoluções. Ajuste cada uma na lista.</p>
              )}
              {!editing && quando === "installments" && amountCents > 0 && (
                <p className={dica}>{installmentHint(amountCents, installments, toISODate(date))}</p>
              )}
            </div>

            <div className={campoBloco}>
              <Label htmlFor="tx-descricao" className={rotulo}>Descrição</Label>
              <Input id="tx-descricao" value={description} onChange={(e) => setDescription(e.target.value.slice(0, 120))} placeholder="Ex.: Mercado, Salário, Aluguel" className={campo} />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {editandoRepasse && (
                <div className={cn(campoBloco, "min-w-0")}>
                  <p className={rotulo}>Categoria</p>
                  <p className="flex min-h-[42px] items-center gap-2 text-[12.5px] leading-snug text-muted-foreground">
                    <HandCoins className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{`Repasse · ${editing?.repasse_pessoa ?? ""}. Fica fora do resultado do mês.`}</span>
                  </p>
                </div>
              )}
              {formType !== "transfer" && !editandoRepasse && (
                <div className={cn(campoBloco, "min-w-0")}>
                  <Label htmlFor="tx-categoria" className={rotulo}>Categoria</Label>
                  {filteredCategories.length ? (
                    <Select value={categoryId} onValueChange={setCategoryId}>
                      <SelectTrigger id="tx-categoria" className={campo}><SelectValue placeholder="Selecione" /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        {filteredCategories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-muted-foreground" />{category.icon ? `${category.icon} ` : ""}{category.name}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className="flex h-[42px] items-center text-sm text-muted-foreground">Nenhuma categoria</p>
                  )}
                </div>
              )}
              <div className={cn(campoBloco, "min-w-0")}>
                <Label htmlFor="tx-data" className={rotulo}>Data</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button id="tx-data" type="button" variant="outline" className={cn(campo, "w-full justify-start gap-2 px-3.5 font-normal")}>
                      <CalendarIcon className="h-4 w-4 text-muted-foreground" />
                      <span className="tabular-nums">{date.toLocaleDateString("pt-BR")}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="popover-solido w-auto border-border p-0">
                    <Calendar mode="single" selected={date} onSelect={(value) => { if (value) { setDate(value); if (toISODate(value) > toISODate(new Date())) setStatus("pending"); } }} initialFocus className="p-3 pointer-events-auto" />
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {formType === "transfer" && !editing && (
              <div className="grid grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)] items-end gap-2.5">
                <div className={cn(campoBloco, "min-w-0")}>
                  <Label htmlFor="tx-origem" className={rotulo}>De</Label>
                  <Select value={fromAccountId} onValueChange={setFromAccountId}>
                    <SelectTrigger id="tx-origem" className={campo}><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <ArrowRight className="mb-[13px] h-4 w-4 justify-self-center text-muted-foreground" aria-hidden="true" />
                <div className={cn(campoBloco, "min-w-0")}>
                  <Label htmlFor="tx-destino" className={rotulo}>Para</Label>
                  <Select value={toAccountId} onValueChange={setToAccountId}>
                    <SelectTrigger id="tx-destino" className={campo}><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            )}

            {formType === "expense" && (
              <div className={campoBloco}>
                <p className={rotulo}>Pagar com</p>
                {cards.length > 0 && (
                  <SegmentedControl
                    aria-label="Pagar com"
                    className={trilhoCheio}
                    value={pagarCom}
                    onChange={escolherPagarCom}
                    options={[
                      { value: "account", label: "Conta" },
                      { value: "card", label: "Cartão" },
                    ]}
                  />
                )}
                {pagarCom === "card" ? (
                  <Select value={cardId} onValueChange={setCardId}>
                    <SelectTrigger aria-label="Cartão" className={campo}><SelectValue /></SelectTrigger>
                    <SelectContent className="border-border bg-card text-card-foreground">{cards.map((card) => <SelectItem key={card.id} value={card.id}>{card.name}</SelectItem>)}</SelectContent>
                  </Select>
                ) : (
                  <Select value={accountId} onValueChange={setAccountId}>
                    <SelectTrigger aria-label="Conta" className={campo}><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
                    <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
                  </Select>
                )}
                {cards.length === 0 && (
                  <p className={dica}>
                    Nenhum cartão cadastrado.{" "}
                    <button type="button" onClick={() => { setOpen(false); window.location.href = "/cards"; }} className="font-semibold text-foreground underline-offset-2 hover:underline">Cadastrar agora</button>
                  </p>
                )}
              </div>
            )}

            {formType === "income" && (
              <div className={campoBloco}>
                <Label htmlFor="tx-conta" className={rotulo}>Conta</Label>
                <Select value={accountId} onValueChange={setAccountId}>
                  <SelectTrigger id="tx-conta" className={campo}><SelectValue placeholder="Selecione" /></SelectTrigger>
                  <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            )}

            <div className={campoBloco}>
              <p className={rotulo}>Situação</p>
              {pagarCom === "card" ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-dashed border-white/14 px-3.5 py-[11px] text-[12.5px] text-muted-foreground">
                  <CreditCard className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span><b className="font-semibold text-foreground">Na fatura.</b> Compra no cartão é paga junto com a fatura do {cartaoEscolhido?.name ?? "cartão"}.</span>
                </div>
              ) : (
                <>
                  <SegmentedControl
                    aria-label="Situação"
                    disabled={dataFutura}
                    className={trilhoCheio}
                    value={dataFutura ? "pending" : status}
                    onChange={setStatus}
                    options={[
                      { value: "paid", label: situacaoLabel.paid },
                      { value: "pending", label: situacaoLabel.pending },
                    ]}
                  />
                  {dataFutura && <p className={dica}>Com data futura, entra como pendente e vira {situacaoLabel.feito} quando você marcar.</p>}
                </>
              )}
            </div>

            {formType !== "transfer" && !editing && (
              <div className={campoBloco}>
                <p className={rotulo}>Quando</p>
                <SegmentedControl
                  aria-label="Quando"
                  className={trilhoCheio}
                  value={quando}
                  onChange={escolherQuando}
                  options={[
                    { value: "once", label: "Uma vez" },
                    { value: "repeat", label: "Repete" },
                    ...(formType === "expense" ? [{ value: "installments" as const, label: "Parcelado" }] : []),
                  ]}
                />
                {quando === "repeat" && (
                  <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3">
                    <Select value={recurrenceType} onValueChange={(value) => setRecurrenceType(value as RecurrenceType)}>
                      <SelectTrigger aria-label="Frequência" className={campo}><SelectValue /></SelectTrigger>
                      <SelectContent className="border-border bg-card text-card-foreground">
                        <SelectItem value="monthly">Mensal</SelectItem>
                        <SelectItem value="weekly">Semanal</SelectItem>
                        <SelectItem value="yearly">Anual</SelectItem>
                      </SelectContent>
                    </Select>
                    <p className={dica}>{recurrenceHint(recurrenceType, toISODate(date))}</p>
                  </div>
                )}
                {quando === "installments" && (
                  <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-3">
                    <ParcelasInput value={installments} onChange={setInstallments} />
                    <p className={dica}>De 2 a 48. Cada parcela cai no mesmo dia dos meses seguintes.</p>
                  </div>
                )}
              </div>
            )}

            <div className={campoBloco}>
              <Label className={rotulo}>Tags</Label>
              <TagsInput value={tags} onChange={setTags} placeholder="ex: trabalho, viagem, presente" />
            </div>
            <div className={campoBloco}>
              <Label htmlFor="tx-notas" className={rotulo}>Notas</Label>
              <Textarea id="tx-notas" value={notes} onChange={(e) => setNotes(e.target.value.slice(0, 600))} rows={3} placeholder="Opcional" className="resize-y rounded-lg border-white/9 bg-white/4 text-[13.5px] text-foreground" />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}

            <div className="flex items-center justify-between gap-2 pt-1">
              {editing ? <Button variant="destructive" className="h-10 px-[18px]" onClick={() => openDelete(editing)}>Excluir</Button> : <span />}
              <div className="flex items-center gap-2">
                <Button variant="outline" className="h-10 px-[18px] text-muted-foreground" onClick={() => { setOpen(false); resetForm(); }}>Cancelar</Button>
                <Button className="h-10 px-[18px] font-semibold" onClick={persist} disabled={!canSave || saving}>{saving ? <><Loader2 className="h-4 w-4 animate-spin" />Salvando...</> : editing ? "Salvar alterações" : "Salvar"}</Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md rounded-xl border-border bg-card">
          <DialogHeader><DialogTitle className="text-lg font-bold text-foreground">Excluir transação</DialogTitle></DialogHeader>
          {deleteTarget?.repasse_id ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                {deleteTarget.type === "expense"
                  ? `Exclui o repasse inteiro: o gasto e todas as devoluções de ${deleteTarget.repasse_pessoa ?? ""}, também as já recebidas.`
                  : "Exclui só esta devolução. O gasto e as outras devoluções continuam."}
              </p>
              <div className="flex justify-end gap-2">
                <Button variant="outline" className="border-border bg-secondary" onClick={() => setDeleteOpen(false)}>Cancelar</Button>
                <Button variant="destructive" onClick={() => void executeDelete("one")}>{deleteTarget.type === "expense" ? "Excluir repasse" : "Excluir devolução"}</Button>
              </div>
            </div>
          ) : deleteTarget?.installment_group_id ? (
            <div className="space-y-3"><p className="text-sm text-muted-foreground">Escolha como excluir esta transação parcelada:</p><Button variant="outline" className="w-full justify-start border-border bg-secondary" onClick={() => void executeDelete("one")}>Excluir só esta parcela</Button><Button variant="outline" className="w-full justify-start border-border bg-secondary" onClick={() => void executeDelete("remaining")}>Excluir todas as parcelas restantes</Button><Button variant="destructive" className="w-full justify-start" onClick={() => void executeDelete("all")}>Excluir todas as parcelas</Button><Button variant="ghost" className="w-full" onClick={() => setDeleteOpen(false)}>Cancelar</Button></div>
          ) : (deleteTarget?.is_recurring || deleteTarget?.recurrence_parent_id) ? (
            <div className="space-y-3"><p className="text-sm text-muted-foreground">Escolha como excluir esta transação recorrente:</p><Button variant="outline" className="w-full justify-start border-border bg-secondary" onClick={() => void executeDelete("one")}>Excluir só esta ocorrência</Button><Button variant="outline" className="w-full justify-start border-border bg-secondary" onClick={() => void executeDelete("remaining")}>Excluir esta e as futuras</Button><Button variant="destructive" className="w-full justify-start" onClick={() => void executeDelete("all")}>Excluir todas as ocorrências</Button><Button variant="ghost" className="w-full" onClick={() => setDeleteOpen(false)}>Cancelar</Button></div>
          ) : (
            <div className="space-y-4"><p className="text-sm text-muted-foreground">Tem certeza que deseja excluir esta transação?</p><div className="flex justify-end gap-2"><Button variant="outline" className="border-border bg-secondary" onClick={() => setDeleteOpen(false)}>Cancelar</Button><Button variant="destructive" onClick={() => void executeDelete("one")}>Excluir</Button></div></div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TransactionsPage;