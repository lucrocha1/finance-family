import { useCallback, useEffect, useMemo, useState } from "react";
import { CreditCard, Plus } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { lerComprasDosCartoes, lerPagamentosDeFatura } from "@/modules/financas/components/cartoes/carga";
import { CartaoFormDialog } from "@/modules/financas/components/cartoes/CartaoFormDialog";
import { CartaoLinha } from "@/modules/financas/components/cartoes/CartaoLinha";
import { CartoesResumo } from "@/modules/financas/components/cartoes/CartoesResumo";
import { hojeLocalIso, normalizarCartao, type CartaoBase } from "@/modules/financas/components/cartoes/cartao";
import { PagarFaturaDialog } from "@/modules/financas/components/cartoes/PagarFaturaDialog";
import { computeSpentByCard, type CardCommitment } from "@/modules/financas/lib/cardSpent";
import { acharPagamento, diasEntre, montarFaturas, type Fatura, type PagamentoFatura } from "@/modules/financas/lib/faturas";

// Lista de Cartões: resumo e uma linha por cartão com a fatura fechada, a aberta e o limite.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md ("Lista de Cartões").

type CompraRow = CardCommitment & { id: string; card_id: string; amount: number };
const COLUNAS = "id, card_id, amount, status, date, is_recurring, recurrence_parent_id, is_installment";

const CardsPage = () => {
  const { user } = useAuth();
  const hojeIso = hojeLocalIso();

  const [loading, setLoading] = useState(true);
  const [cartoes, setCartoes] = useState<CartaoBase[]>([]);
  const [compras, setCompras] = useState<CompraRow[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoFatura[]>([]);
  const [contas, setContas] = useState<{ id: string; name: string }[]>([]);
  const [comprasErro, setComprasErro] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editando, setEditando] = useState<CartaoBase | null>(null);
  const [pagar, setPagar] = useState<{ cartao: CartaoBase; fatura: Fatura } | null>(null);

  const loadData = useCallback(async () => {
    if (!user?.id) {
      setCartoes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    // A RLS (user_id = auth.uid()) já isola os cartões, as contas e as compras do usuário.
    const [cardsRes, contasRes] = await Promise.all([
      supabase.from("cards").select("*").order("name", { ascending: true }),
      supabase.from("accounts").select("id, name").order("name", { ascending: true }),
    ]);
    if (cardsRes.error) {
      toast.error("Erro ao carregar cartões");
      setLoading(false);
      return;
    }
    const lista = ((cardsRes.data as Record<string, unknown>[] | null) ?? []).map(normalizarCartao);
    setCartoes(lista);
    setContas((contasRes.data as { id: string; name: string }[] | null) ?? []);

    const [comprasRes, pagamentosRes] = await Promise.all([
      lerComprasDosCartoes<CompraRow>(
        lista.map((c) => c.id),
        COLUNAS,
        hojeIso,
      ),
      lerPagamentosDeFatura(),
    ]);
    if (comprasRes.error) toast.error("Erro ao carregar as faturas dos cartões");
    setComprasErro(Boolean(comprasRes.error));
    setCompras(comprasRes.data);
    setPagamentos(pagamentosRes.data);
    setLoading(false);
  }, [user?.id, hojeIso]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const linhas = useMemo(() => {
    const limites = computeSpentByCard(cartoes, compras, new Date(`${hojeIso}T00:00:00`));
    return cartoes.map((cartao) => {
      const limite = limites.get(cartao.id)!;
      const temCiclo = Number(cartao.closing_day) > 0 && Number(cartao.due_day) > 0;
      const faturas = temCiclo
        ? montarFaturas(
            Number(cartao.closing_day),
            Number(cartao.due_day),
            compras.filter((c) => c.card_id === cartao.id),
            hojeIso,
          )
        : [];
      const fechadas = faturas.filter((f) => f.situacao === "a_pagar" || f.situacao === "vencida" || f.situacao === "paga");
      const fechada = fechadas.at(-1) ?? null;
      const outras = fechadas.slice(0, -1).filter((f) => f.situacao !== "paga");
      return {
        cartao,
        limite,
        aberta: faturas.find((f) => f.situacao === "aberta") ?? null,
        fechada,
        maisVencidas: { quantidade: outras.length, valor: outras.reduce((sum, f) => sum + f.pendente, 0) },
        pagoEm: fechada?.situacao === "paga" ? (acharPagamento(pagamentos, cartao.name, fechada.fechamento)?.date ?? null) : null,
      };
    });
  }, [cartoes, compras, pagamentos, hojeIso]);

  const resumo = useMemo(() => {
    const limiteTotal = linhas.reduce((sum, l) => sum + l.limite.limit, 0);
    const usado = linhas.reduce((sum, l) => sum + l.limite.spent, 0);
    const naoPagas = linhas.flatMap((l) => l.limite.unpaidInvoices);
    const aVencer = naoPagas.filter((f) => f.situacao === "a_pagar").map((f) => diasEntre(hojeIso, f.vencimento));
    return {
      limiteTotal,
      usado,
      disponivel: Math.max(limiteTotal - usado, 0),
      aPagar: naoPagas.reduce((sum, f) => sum + f.pendente, 0),
      vencidas: naoPagas.filter((f) => f.situacao === "vencida").length,
      proximoVencimentoEmDias: aVencer.length ? Math.min(...aVencer) : null,
    };
  }, [linhas, hojeIso]);

  const novoCartao = () => {
    setEditando(null);
    setFormOpen(true);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        description="Faturas e limite de cada cartão."
        actions={
          <Button onClick={novoCartao} className="h-10 rounded-full px-4 font-medium">
            <Plus className="mr-1.5 h-4 w-4" />
            Novo cartão
          </Button>
        }
      />

      {loading ? (
        <PageSkeleton rows={3} />
      ) : linhas.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title="Nenhum cartão cadastrado ainda."
          action={
            <Button onClick={novoCartao} className="rounded-full">
              Novo cartão
            </Button>
          }
        />
      ) : (
        <>
          <CartoesResumo cartoes={linhas.length} {...resumo} />
          {linhas.map((linha) => (
            <CartaoLinha
              key={linha.cartao.id}
              cartao={linha.cartao}
              limite={linha.limite}
              aberta={linha.aberta}
              fechada={linha.fechada}
              maisVencidas={linha.maisVencidas}
              pagoEm={linha.pagoEm}
              hojeIso={hojeIso}
              dadosIncompletos={comprasErro}
              onPagar={(fatura) => setPagar({ cartao: linha.cartao, fatura })}
              onEditar={() => {
                setEditando(linha.cartao);
                setFormOpen(true);
              }}
            />
          ))}
          <p className="px-1 text-xs leading-relaxed text-faint">
            O limite usado soma tudo o que ainda não foi pago: fatura fechada, fatura aberta e parcelas futuras. Assinaturas dos próximos meses não
            contam. Compra feita no dia do fechamento já entra na fatura seguinte.
          </p>
        </>
      )}

      <CartaoFormDialog open={formOpen} onOpenChange={setFormOpen} editando={editando} onSalvo={() => void loadData()} />
      <PagarFaturaDialog
        open={pagar != null}
        onOpenChange={(open) => {
          if (!open) setPagar(null);
        }}
        cartao={{ id: pagar?.cartao.id ?? "", name: pagar?.cartao.name ?? "" }}
        fatura={pagar?.fatura ?? null}
        contas={contas}
        hojeIso={hojeIso}
        onPago={() => void loadData()}
      />
    </div>
  );
};

export default CardsPage;
