// O que o Orçamento grava (sem migration: as tabelas e colunas de antes). Limite e teto seguem a regra que continua
// (lib/budgetSticky.ts): gravar no mês visto atualiza o registro desse mês ou cria um; tirar grava 0 (apagar o registro
// do mês traria de volta um limite mais antigo). A tela só grava do mês atual em diante.
import { supabase } from "@/integrations/supabase/client";
import type { Mes } from "@/modules/financas/lib/agenda";
import type { Membro } from "@/modules/financas/lib/orcamento";

type Resultado = { error?: string };

const mensagem = (error: unknown) =>
  error && typeof error === "object" && "message" in error ? String((error as { message: unknown }).message) : "Erro no banco";

const anoMes = (mes: Mes) => ({ year: Number(mes.inicio.slice(0, 4)), month: Number(mes.inicio.slice(5, 7)) });

const gravarNoMes = async (
  tabela: "budgets" | "budget_group_limits",
  registroDoMes: string | null,
  amount: number,
  novo: Record<string, unknown>,
): Promise<Resultado> => {
  const { error } = registroDoMes
    ? await supabase.from(tabela).update({ amount }).eq("id", registroDoMes)
    : await supabase.from(tabela).insert({ ...novo, amount });
  return error ? { error: mensagem(error) } : {};
};

export const salvarLimite = (p: { userId: string; categoryId: string; amount: number; mes: Mes; registroDoMes: string | null }) =>
  gravarNoMes("budgets", p.registroDoMes, p.amount, { user_id: p.userId, category_id: p.categoryId, ...anoMes(p.mes) });

export const tirarLimite = (p: { userId: string; categoryId: string; mes: Mes; registroDoMes: string | null }) =>
  gravarNoMes("budgets", p.registroDoMes, 0, { user_id: p.userId, category_id: p.categoryId, ...anoMes(p.mes) });

/**
 * Nome → teto → categorias, em passos. Grupo novo cujo teto falha é apagado (não sobra grupo sem teto). Categoria
 * que falha devolve `parcial`: o resto ficou salvo e salvar de novo completa. Quem já estava no grupo não é regravado
 * (o `created_at` é o mês de entrada).
 */
export async function salvarGrupo(p: {
  userId: string;
  grupoId: string | null;
  nome: string;
  teto: number;
  mes: Mes;
  tetoDoMes: string | null;
  categorias: string[];
  membrosAtuais: Membro[];
}): Promise<{ error?: string; parcial?: boolean }> {
  let grupoId = p.grupoId;
  if (grupoId) {
    const { error } = await supabase.from("budget_groups").update({ name: p.nome }).eq("id", grupoId);
    if (error) return { error: mensagem(error) };
  } else {
    const { data, error } = await supabase.from("budget_groups").insert({ user_id: p.userId, name: p.nome }).select("id").single();
    if (error || !data) return { error: mensagem(error) };
    grupoId = String((data as { id: string }).id);
  }

  const teto = await gravarNoMes("budget_group_limits", p.tetoDoMes, p.teto, { group_id: grupoId, user_id: p.userId, ...anoMes(p.mes) });
  if (teto.error) {
    if (!p.grupoId) await supabase.from("budget_groups").delete().eq("id", grupoId);
    return teto;
  }

  const atuais = new Set(p.membrosAtuais.map((m) => m.category_id));
  const marcadas = new Set(p.categorias);
  for (const categoria of p.categorias) {
    if (atuais.has(categoria)) continue;
    const { error } = await supabase
      .from("budget_group_categories")
      .upsert({ group_id: grupoId, category_id: categoria, user_id: p.userId, created_at: new Date().toISOString() }, { onConflict: "user_id,category_id" });
    if (error) return { error: mensagem(error), parcial: true };
  }
  for (const m of p.membrosAtuais) {
    if (marcadas.has(m.category_id)) continue;
    const { error } = await supabase.from("budget_group_categories").delete().eq("id", m.id);
    if (error) return { error: mensagem(error), parcial: true };
  }
  return {};
}

/** Apaga o grupo; os tetos e as categorias dele vão junto (on delete cascade). Nenhuma transação é apagada. */
export async function excluirGrupo(grupoId: string): Promise<Resultado> {
  const { error } = await supabase.from("budget_groups").delete().eq("id", grupoId);
  return error ? { error: mensagem(error) } : {};
}
