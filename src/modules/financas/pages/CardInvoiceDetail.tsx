import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, CalendarClock } from "lucide-react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { lerComprasDosCartoes, lerPagamentosDeFatura } from "@/modules/financas/components/cartoes/carga";
import { BeneficiosView } from "@/modules/financas/components/cartoes/BeneficiosView";
import { CartaoCabecalho } from "@/modules/financas/components/cartoes/CartaoCabecalho";
import { CartaoFormDialog } from "@/modules/financas/components/cartoes/CartaoFormDialog";
import { hojeLocalIso, normalizarCartao, type CartaoBase, type CompraLinha } from "@/modules/financas/components/cartoes/cartao";
import { CompraEditDialog } from "@/modules/financas/components/cartoes/CompraEditDialog";
import { desfazerPagamento } from "@/modules/financas/components/cartoes/desfazerPagamento";
import { FaturaCategorias } from "@/modules/financas/components/cartoes/FaturaCategorias";
import { FaturaCompras } from "@/modules/financas/components/cartoes/FaturaCompras";
import { FaturaResumo } from "@/modules/financas/components/cartoes/FaturaResumo";
import { FaturasFaixa } from "@/modules/financas/components/cartoes/FaturasFaixa";
import { PagarFaturaDialog } from "@/modules/financas/components/cartoes/PagarFaturaDialog";
import { useBeneficios } from "@/modules/financas/hooks/useBeneficios";
import { computeSpentByCard, type CardCommitment } from "@/modules/financas/lib/cardSpent";
import { acharPagamento, faturaInicial, montarFaturas, type PagamentoFatura } from "@/modules/financas/lib/faturas";

// Tela do cartão (/cards/:id): cabeçalho com o limite e as abas Faturas e Benefícios.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md ("Tela do cartão").

type CompraDaTela = CompraLinha & CardCommitment & { card_id: string };
// A fatura lê o repasse para mostrar "Repasse · Pessoa" e editar sem exigir categoria.
const COLUNAS =
  "id, card_id, description, amount, date, status, category_id, notes, repasse_id, repasse_pessoa, is_recurring, recurrence_parent_id, is_installment, categories(id, name, color)";

type Aba = "faturas" | "beneficios";

const CardInvoiceDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const aba: Aba = params.get("aba") === "beneficios" ? "beneficios" : "faturas";
  const hojeIso = hojeLocalIso();

  const [loading, setLoading] = useState(true);
  const [cartao, setCartao] = useState<CartaoBase | null>(null);
  const [categorias, setCategorias] = useState<{ id: string; name: string }[]>([]);
  const [contas, setContas] = useState<{ id: string; name: string }[]>([]);
  const [compras, setCompras] = useState<CompraDaTela[]>([]);
  const [pagamentos, setPagamentos] = useState<PagamentoFatura[]>([]);
  const [pagamentosErro, setPagamentosErro] = useState(false);
  const [comprasErro, setComprasErro] = useState(false);
  const [nomesDosCartoes, setNomesDosCartoes] = useState<string[]>([]);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [compraEditando, setCompraEditando] = useState<CompraLinha | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const ano = Number(hojeIso.slice(0, 4));
  const beneficios = useBeneficios(id, ano);

  const loadData = useCallback(async () => {
    if (!user?.id || !id) {
      setLoading(false);
      return;
    }
    // A RLS (user_id = auth.uid()) já isola o cartão, as contas e as compras do usuário.
    const [cardRes, categoriasRes, contasRes, nomesRes] = await Promise.all([
      supabase.from("cards").select("*").eq("id", id).maybeSingle(),
      supabase.from("categories").select("id, name").eq("type", "expense").order("name", { ascending: true }),
      supabase.from("accounts").select("id, name").order("name", { ascending: true }),
      supabase.from("cards").select("name"),
    ]);
    if (cardRes.error || !cardRes.data) {
      toast.error("Cartão não encontrado");
      navigate("/cards");
      return;
    }
    const atual = normalizarCartao(cardRes.data as Record<string, unknown>);
    setCartao(atual);
    setCategorias((categoriasRes.data as { id: string; name: string }[] | null) ?? []);
    setContas((contasRes.data as { id: string; name: string }[] | null) ?? []);
    setNomesDosCartoes(((nomesRes.data as { name: string }[] | null) ?? []).map((c) => c.name));

    const [comprasRes, pagamentosRes] = await Promise.all([lerComprasDosCartoes<CompraDaTela>([atual.id], COLUNAS, hojeIso), lerPagamentosDeFatura()]);
    if (comprasRes.error) toast.error("Erro ao carregar as faturas");
    setComprasErro(Boolean(comprasRes.error));
    setCompras(comprasRes.data);
    setPagamentos(pagamentosRes.data);
    setPagamentosErro(Boolean(pagamentosRes.error));
    setLoading(false);
  }, [user?.id, id, navigate, hojeIso]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const temCiclo = Number(cartao?.closing_day) > 0 && Number(cartao?.due_day) > 0;
  const faturas = useMemo(
    () => (cartao && temCiclo ? montarFaturas(Number(cartao.closing_day), Number(cartao.due_day), compras, hojeIso) : []),
    [cartao, temCiclo, compras, hojeIso],
  );

  // Ao abrir, a fatura fechada não paga mais antiga; sem nenhuma, a aberta. Depois, a que ele escolher.
  useEffect(() => {
    if (faturas.length === 0) return;
    if (escolhida && faturas.some((f) => f.fechamento === escolhida)) return;
    setEscolhida(faturaInicial(faturas)?.fechamento ?? faturas[faturas.length - 1].fechamento);
  }, [faturas, escolhida]);

  const fatura = faturas.find((f) => f.fechamento === escolhida) ?? null;
  const comprasDaFatura = useMemo(() => (fatura ? compras.filter((c) => c.date >= fatura.inicio && c.date <= fatura.fim) : []), [compras, fatura]);
  const limite = useMemo(
    () => (cartao ? (computeSpentByCard([cartao], compras, new Date(`${hojeIso}T00:00:00`)).get(cartao.id) ?? null) : null),
    [cartao, compras, hojeIso],
  );
  const pagoEm = cartao && fatura?.situacao === "paga" ? (acharPagamento(pagamentos, cartao.name, fatura.fechamento)?.date ?? null) : null;

  const desfazer = async () => {
    if (!cartao || !fatura) return;
    if (pagamentosErro || comprasErro) {
      // Sem a lista de pagamentos não dá para saber se o dinheiro saiu de uma conta: melhor não mexer.
      toast.error("Não foi possível conferir o pagamento desta fatura. Recarregue a página.");
      return;
    }
    setDesfazendo(true);
    const { error, ambiguo } = await desfazerPagamento({ cartao, fatura, pagamentos, nomesDosCartoes });
    setDesfazendo(false);
    if (ambiguo) {
      toast.error("Achei um pagamento deste mês com outro nome de cartão. Apague esse lançamento em Transações e desfaça aqui de novo.");
      return;
    }
    if (error) {
      toast.error("Não foi possível desfazer o pagamento");
      return;
    }
    toast.success("Pagamento desfeito: a fatura voltou a ficar pendente");
    await loadData();
  };

  if (loading) return <PageSkeleton rows={3} />;
  if (!cartao) return null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" className="h-9 rounded-full px-3 text-sm text-muted-foreground">
          <Link to="/cards">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Cartões
          </Link>
        </Button>
        <Button variant="outline" className="h-10 rounded-full px-4" onClick={() => setFormOpen(true)}>
          Editar cartão
        </Button>
      </div>

      <CartaoCabecalho cartao={cartao} limite={limite} />

      <SegmentedControl<Aba>
        aria-label="Seções do cartão"
        value={aba}
        onChange={(valor) => setParams(valor === "beneficios" ? { aba: "beneficios" } : {}, { replace: true })}
        options={[
          { value: "faturas", label: "Faturas" },
          {
            value: "beneficios",
            label: (
              <>
                Benefícios
                {!beneficios.erro && beneficios.beneficios.length > 0 && (
                  <span className="ml-1.5 tabular-nums text-muted-foreground">{beneficios.beneficios.length}</span>
                )}
              </>
            ),
          },
        ]}
      />

      {aba === "faturas" ? (
        !temCiclo ? (
          <EmptyState icon={CalendarClock} title="Defina o dia de fechamento e de vencimento" description="Sem eles não dá para montar as faturas." />
        ) : (
          <>
            <FaturasFaixa faturas={faturas} escolhida={escolhida ?? ""} onEscolher={setEscolhida} />
            {fatura && (
              <div className="flex flex-wrap items-start gap-4">
                <section aria-label="Fatura escolhida" className="glass min-w-0 flex-[999_1_520px] space-y-5 rounded-xl p-5">
                  <FaturaResumo
                    fatura={fatura}
                    hojeIso={hojeIso}
                    pagoEm={pagoEm}
                    ocupado={desfazendo}
                    dadosIncompletos={comprasErro}
                    onPagar={() => setPayOpen(true)}
                    onDesfazer={() => void desfazer()}
                  />
                  <FaturaCompras compras={comprasDaFatura} total={fatura.total} onEditar={setCompraEditando} />
                </section>
                <section aria-label="Por categoria" className="glass min-w-0 flex-[1_1_260px] rounded-xl p-5">
                  <FaturaCategorias compras={comprasDaFatura} />
                </section>
              </div>
            )}
          </>
        )
      ) : (
        <BeneficiosView
          beneficios={beneficios.beneficios}
          usos={beneficios.usos}
          erro={beneficios.erro}
          carregando={beneficios.carregando}
          totalFaturaAberta={faturas.find((f) => f.situacao === "aberta")?.total ?? 0}
          ano={ano}
          hojeIso={hojeIso}
          onSalvar={beneficios.salvar}
          onExcluir={beneficios.excluir}
          onRegistrarUso={beneficios.registrarUso}
          onExcluirUso={beneficios.excluirUso}
        />
      )}

      <CompraEditDialog
        compra={compraEditando}
        categorias={categorias}
        onOpenChange={(open) => {
          if (!open) setCompraEditando(null);
        }}
        onSalvo={() => void loadData()}
      />
      <PagarFaturaDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        cartao={{ id: cartao.id, name: cartao.name }}
        fatura={fatura}
        contas={contas}
        hojeIso={hojeIso}
        onPago={() => void loadData()}
      />
      <CartaoFormDialog open={formOpen} onOpenChange={setFormOpen} editando={cartao} onSalvo={() => void loadData()} onExcluido={() => navigate("/cards")} />
    </div>
  );
};

export default CardInvoiceDetailPage;
