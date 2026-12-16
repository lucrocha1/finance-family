import { supabase } from "@/integrations/supabase/client";

const DEFAULT_LOOK_AHEAD_DAYS = 90;
const TARGET_BUFFER_DAYS = 30; // buffer aplicado em cima de targetEndIso

type RecurrenceType = "weekly" | "monthly" | "yearly";

type Parent = {
  id: string;
  user_id: string | null;
  type: string;
  description: string;
  amount: number;
  date: string;
  notes: string | null;
  category_id: string | null;
  account_id: string | null;
  card_id: string | null;
  recurrence_type: RecurrenceType;
  recurrence_end_date: string | null;
  recurrence_day: number | null;
};

const toIso = (d: Date) => {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

const addInterval = (iso: string, type: RecurrenceType, anchorDay: number | null): string => {
  const [y, m, day] = iso.split("-").map(Number); // m é 1-based
  if (type === "weekly") {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + 7);
    return toIso(d);
  }
  if (type === "monthly") {
    // Aritmética por ano/mês (NÃO setMonth): senão dias 29-31 estouram o mês e
    // pulam meses inteiros (Jan/31 -> setMonth -> Fev/31 -> overflow p/ Mar,
    // deixando Fevereiro sem ocorrência — F5). anchorDay preserva o dia original.
    const targetIndex = m; // próximo mês, 0-based
    const year = y + Math.floor(targetIndex / 12);
    const month = ((targetIndex % 12) + 12) % 12; // 0..11
    const lastDay = new Date(year, month + 1, 0).getDate();
    const dd = Math.min(anchorDay ?? day, lastDay);
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  }
  if (type === "yearly") {
    // Clamp pro caso 29/02 em ano não-bissexto.
    const year = y + 1;
    const lastDay = new Date(year, m, 0).getDate(); // último dia do mês m (1-based)
    const dd = Math.min(anchorDay ?? day, lastDay);
    return `${year}-${String(m).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
  }
  return iso;
};

// Calcula horizon efetivo: max(today + 90d, targetEndIso + 30d). Se
// targetEndIso não vier, usa só o default. Sempre como ISO date.
const computeHorizonIso = (targetEndIso?: string | null): string => {
  const horizonDefault = new Date();
  horizonDefault.setDate(horizonDefault.getDate() + DEFAULT_LOOK_AHEAD_DAYS);
  if (!targetEndIso) return toIso(horizonDefault);
  const targetWithBuffer = new Date(`${targetEndIso}T00:00:00`);
  targetWithBuffer.setDate(targetWithBuffer.getDate() + TARGET_BUFFER_DAYS);
  return toIso(horizonDefault > targetWithBuffer ? horizonDefault : targetWithBuffer);
};

// Gera instâncias futuras das transações recorrentes do usuário. Por
// padrão estende até hoje+90 dias; quando o usuário navega pra um mês
// distante, passe `targetEndIso` (ex: fim do mês visualizado) e o
// gerador estende até max(default, targetEndIso + 30 dias).
//
// Idempotente: usa max(date) por parent, então rodar várias vezes só
// insere o que falta. Pais que eram "vinculados" a outro membro seguem o
// mesmo caminho dos outros (como na edge function generate-recurrences).
export const generateRecurrencesForUser = async (
  authUserId: string,
  targetEndIso?: string | null,
): Promise<{ created: number }> => {
  const today = toIso(new Date());
  const horizonIso = computeHorizonIso(targetEndIso);

  const { data: parents, error: parentsErr } = await supabase
    .from("transactions")
    .select(
      "id, user_id, type, description, amount, date, notes, category_id, account_id, card_id, recurrence_type, recurrence_end_date, recurrence_day",
    )
    // RLS (user_id = auth.uid()) já restringe aos pais do próprio usuário.
    .eq("is_recurring", true)
    .is("recurrence_parent_id", null)
    .or(`recurrence_end_date.is.null,recurrence_end_date.gte.${today}`);

  if (parentsErr || !parents) return { created: 0 };

  let created = 0;

  for (const parent of parents as Parent[]) {
    if (!parent.recurrence_type) continue;

    const { data: latestRows } = await supabase
      .from("transactions")
      .select("date")
      .or(`id.eq.${parent.id},recurrence_parent_id.eq.${parent.id}`)
      .order("date", { ascending: false })
      .limit(1);

    const latestDate = latestRows?.[0]?.date ?? parent.date;
    const cap = parent.recurrence_end_date && parent.recurrence_end_date < horizonIso ? parent.recurrence_end_date : horizonIso;

    let nextDate = addInterval(latestDate, parent.recurrence_type, parent.recurrence_day);
    const toInsert: Record<string, unknown>[] = [];
    while (nextDate <= cap) {
      // Não faz backfill retroativo: se o parent começa no passado (ex.: assinatura
      // cadastrada com data de início antiga) e ainda não tem ocorrências, o gerador
      // avançaria criando várias ocorrências passadas como "pending" — que apareceriam
      // como atrasadas falsas. Só materializamos de hoje em diante; as passadas são
      // puladas (o parent original, criado pelo usuário, permanece intacto).
      if (nextDate >= today) {
        toInsert.push({
          user_id: authUserId,
          type: parent.type,
          description: parent.description,
          amount: parent.amount,
          date: nextDate,
          notes: parent.notes,
          category_id: parent.category_id,
          account_id: parent.account_id,
          card_id: parent.card_id,
          status: "pending",
          is_recurring: false,
          recurrence_parent_id: parent.id,
        });
      }
      nextDate = addInterval(nextDate, parent.recurrence_type, parent.recurrence_day);
    }

    if (toInsert.length > 0) {
      // upsert com ignoreDuplicates (ON CONFLICT DO NOTHING) em vez de insert:
      // se duas gerações concorrentes montam lotes sobrepostos, as linhas em
      // conflito são ignoradas em vez de abortar o lote INTEIRO e perder as
      // ocorrências novas (F7). Constraint única: (recurrence_parent_id, date).
      const { error: insertErr } = await supabase
        .from("transactions")
        .upsert(toInsert, { onConflict: "recurrence_parent_id,date", ignoreDuplicates: true });
      if (!insertErr) created += toInsert.length;
    }
  }

  return { created };
};
