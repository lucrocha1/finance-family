import { useCallback, useEffect, useState } from "react";

import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { requireUser } from "@/lib/authGuard";
import {
  ordenarBeneficios,
  TIPOS_BENEFICIO,
  type Beneficio,
  type LinhaBeneficio,
  type TipoBeneficio,
  type UsoSalaVip,
} from "@/modules/financas/lib/beneficios";

// Os benefícios de um cartão (card_benefits) e os usos da sala VIP no ano (card_benefit_uses).
// A RLS (user_id = auth.uid()) isola tudo por usuário; o user_id entra pelo padrão auth.uid() da tabela.

export type BeneficioParaSalvar = {
  id?: string;
  tipo: TipoBeneficio;
  dados: Record<string, unknown>;
  linhas: LinhaBeneficio[];
  observacao: string | null;
};
export type UsoParaSalvar = { usado_em: string; lugar: string | null; convidados: number };

const linhasDoBanco = (value: unknown): LinhaBeneficio[] =>
  Array.isArray(value)
    ? value
        .filter((l): l is Record<string, unknown> => typeof l === "object" && l !== null)
        .map((l) => ({ nome: String(l.nome ?? ""), detalhe: String(l.detalhe ?? "") }))
        .filter((l) => l.nome.trim().length > 0)
    : [];

const doBanco = (row: Record<string, unknown>): Beneficio | null => {
  const tipo = String(row.tipo ?? "") as TipoBeneficio;
  if (!TIPOS_BENEFICIO.includes(tipo)) return null;
  return {
    id: String(row.id ?? ""),
    card_id: String(row.card_id ?? ""),
    tipo,
    dados: row.dados && typeof row.dados === "object" && !Array.isArray(row.dados) ? (row.dados as Record<string, unknown>) : {},
    linhas: linhasDoBanco(row.linhas),
    observacao: (row.observacao as string | null) ?? null,
  };
};

export const useBeneficios = (cardId: string | undefined, ano: number) => {
  const { user } = useAuth();
  const [beneficios, setBeneficios] = useState<Beneficio[]>([]);
  const [usos, setUsos] = useState<UsoSalaVip[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  const recarregar = useCallback(async () => {
    if (!cardId) return;
    const res = await supabase.from("card_benefits").select("id, card_id, tipo, dados, linhas, observacao").eq("card_id", cardId);
    if (res.error) {
      setErro(true);
      setBeneficios([]);
      setUsos([]);
      setCarregando(false);
      return;
    }
    const lista = ordenarBeneficios(
      ((res.data as Record<string, unknown>[] | null) ?? []).map(doBanco).filter((b): b is Beneficio => b !== null),
    );
    const salas = lista.filter((b) => b.tipo === "sala_vip").map((b) => b.id);
    let usosDoAno: UsoSalaVip[] = [];
    let falhou = false;
    if (salas.length > 0) {
      const usosRes = await supabase
        .from("card_benefit_uses")
        .select("id, benefit_id, usado_em, lugar, convidados")
        .in("benefit_id", salas)
        .gte("usado_em", `${ano}-01-01`)
        .lte("usado_em", `${ano}-12-31`)
        .order("usado_em", { ascending: false });
      falhou = Boolean(usosRes.error);
      usosDoAno = ((usosRes.data as UsoSalaVip[] | null) ?? []).map((u) => ({ ...u, convidados: Number(u.convidados || 0) }));
    }
    setBeneficios(lista);
    setUsos(usosDoAno);
    setErro(falhou);
    setCarregando(false);
  }, [cardId, ano]);

  useEffect(() => {
    setCarregando(true);
    void recarregar();
  }, [recarregar]);

  const salvar = async (b: BeneficioParaSalvar): Promise<boolean> => {
    if (!requireUser(user?.id) || !cardId) return false;
    const campos = { tipo: b.tipo, dados: b.dados, linhas: b.linhas, observacao: b.observacao };
    const { error } = b.id
      ? await supabase.from("card_benefits").update(campos).eq("id", b.id)
      : await supabase.from("card_benefits").insert({ ...campos, card_id: cardId });
    if (error) {
      toast.error("Não foi possível salvar o benefício");
      return false;
    }
    toast.success("Benefício salvo!");
    await recarregar();
    return true;
  };

  const excluir = async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const { error } = await supabase.from("card_benefits").delete().eq("id", id);
    if (error) {
      toast.error("Não foi possível excluir o benefício");
      return false;
    }
    toast.success("Benefício excluído");
    await recarregar();
    return true;
  };

  const registrarUso = async (benefitId: string, uso: UsoParaSalvar): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const { error } = await supabase.from("card_benefit_uses").insert({ benefit_id: benefitId, ...uso });
    if (error) {
      toast.error("Não foi possível anotar o uso");
      return false;
    }
    toast.success("Uso anotado!");
    await recarregar();
    return true;
  };

  const excluirUso = async (id: string): Promise<boolean> => {
    if (!requireUser(user?.id)) return false;
    const { error } = await supabase.from("card_benefit_uses").delete().eq("id", id);
    if (error) {
      toast.error("Não foi possível excluir o uso");
      return false;
    }
    await recarregar();
    return true;
  };

  return { beneficios, usos, carregando, erro, salvar, excluir, registrarUso, excluirUso, recarregar };
};
