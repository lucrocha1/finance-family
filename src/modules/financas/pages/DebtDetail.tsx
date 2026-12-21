import { useState, type ReactNode } from "react";
import { ChevronLeft, Handshake, Pencil } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { CondicoesCard } from "@/modules/financas/components/dividas/CondicoesCard";
import { DividaFormDialog } from "@/modules/financas/components/dividas/DividaFormDialog";
import { BarraPago } from "@/modules/financas/components/dividas/DividaLinha";
import { brl, dataCompleta, diaMes, hojeLocalIso, iconeDivida, meDeve, plural, quandoEm, subtitulo } from "@/modules/financas/components/dividas/formato";
import { PagamentoDialog, type NovoPagamento } from "@/modules/financas/components/dividas/PagamentoDialog";
import { PagamentosLista } from "@/modules/financas/components/dividas/PagamentosLista";
import { ParcelasLista } from "@/modules/financas/components/dividas/ParcelasLista";
import { RenegociarDialog, type NovaRenegociacao } from "@/modules/financas/components/dividas/RenegociarDialog";
import { SimularCard } from "@/modules/financas/components/dividas/SimularCard";
import { useDivida } from "@/modules/financas/hooks/useDividas";
import { atrasada, diasEntre, pctPago, proximaParcela, restante, totalDivida, type PagamentoDivida } from "@/modules/financas/lib/dividas";
import { desfazerPagamentoDivida, excluirDivida, pagarDivida, renegociarDivida } from "@/modules/financas/lib/dividasBanco";

const Numero = ({ rotulo, valor, children }: { rotulo: string; valor: ReactNode; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_200px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className="mt-2 text-[22px] font-light tabular-nums text-foreground">{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

const Aviso = ({ children, tom = "neutro", rotulo }: { children: ReactNode; tom?: "neutro" | "atraso"; rotulo: string }) => (
  <div
    role="status"
    aria-label={rotulo}
    className={cn(
      "rounded-xl border px-4 py-3 text-[13.5px]",
      tom === "atraso" ? "border-destructive/25 bg-destructive/7 text-destructive" : "border-white/9 bg-white/3 text-muted-foreground",
    )}
  >
    {children}
  </div>
);

const linkNoAviso = "font-medium text-foreground underline-offset-2 hover:underline";

// Tela de uma dívida: cabeçalho com as ações, aviso de atraso (ou da renegociação), resumo, parcelas, condições,
// simular e os pagamentos com Desfazer. Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md.
const DebtDetailPage = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { carregando, erro, divida, pagamentos, contas, origem, sucessora, recarregar } = useDivida(user?.id, id);
  const hojeIso = hojeLocalIso();
  const [pagarAberto, setPagarAberto] = useState(false);
  const [renegociarAberto, setRenegociarAberto] = useState(false);
  const [editarAberto, setEditarAberto] = useState(false);

  const voltar = (
    <Link to="/debts" className="inline-flex min-h-8 w-fit items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      Dívidas &amp; Empréstimos
    </Link>
  );

  if (carregando) return <PageSkeleton rows={3} />;
  if (erro) return <EmptyState icon={Handshake} title="Não foi possível carregar a dívida" description="Recarregue a página para tentar de novo." />;
  if (!divida)
    return (
      <EmptyState
        icon={Handshake}
        title="Dívida não encontrada"
        action={
          <Link to="/debts" className="text-sm font-medium text-foreground hover:opacity-80">
            Voltar para Dívidas &amp; Empréstimos
          </Link>
        }
      />
    );

  const recebe = meDeve(divida);
  const ativa = divida.status === "active";
  const renegociada = divida.status === "renegotiated";
  const saldo = restante(divida);
  const prox = proximaParcela(divida);
  const total = totalDivida(divida);
  const iof = divida.iof_amount ?? 0;
  const juros = Math.max(0, Math.round((total - divida.original_amount - iof) * 100) / 100);
  const parcelada = divida.has_installments && (divida.total_installments ?? 0) > 0;
  const Icone = iconeDivida(divida);
  const vence = prox?.vence ?? null;
  const dias = vence ? diasEntre(hojeIso, vence) : null;
  const emAtraso = ativa && atrasada(divida, hojeIso);

  const composicao =
    juros > 0.004 || iof > 0.004
      ? [brl(divida.original_amount), juros > 0.004 ? `juros ${brl(juros)}` : null, iof > 0.004 ? `IOF ${brl(iof)}` : null].filter(Boolean).join(" + ")
      : "sem juros";

  const executar = async (acao: Promise<{ error?: string }>, sucesso: string) => {
    const r = await acao;
    if (r.error) {
      toast.error(`Não foi possível: ${r.error}`);
      return false;
    }
    toast.success(sucesso);
    await recarregar();
    return true;
  };

  const pagar = (p: NovoPagamento) =>
    executar(pagarDivida({ debtId: divida.id, ...p }), `${recebe ? "Recebimento" : "Pagamento"} de ${brl(p.amount)} registrado`);
  const desfazer = (p: PagamentoDivida) => executar(desfazerPagamentoDivida(p.id), `${recebe ? "Recebimento" : "Pagamento"} desfeito`);

  const renegociar = async (p: NovaRenegociacao) => {
    const r = await renegociarDivida({ debtId: divida.id, ...p });
    if (r.error || !r.id) {
      toast.error(`Não foi possível renegociar: ${r.error ?? "sem resposta do banco"}`);
      return false;
    }
    toast.success("Dívida renegociada");
    navigate(`/debts/${r.id}`);
    return true;
  };

  const excluir = async () => {
    const r = await excluirDivida(divida.id);
    if (r.error) {
      toast.error(`Não foi possível excluir: ${r.error}`);
      return false;
    }
    toast.success(origem ? "Dívida excluída; a renegociação foi desfeita" : "Dívida excluída");
    navigate("/debts");
    return true;
  };

  const proximaOuVencimento = () => {
    if (!ativa) return <Numero rotulo="Situação" valor={renegociada ? "Renegociada" : "Quitada"}>{renegociada ? "o restante virou a dívida nova" : "nada a pagar"}</Numero>;
    if (prox && prox.numero !== null && vence && dias !== null)
      return (
        <Numero rotulo="Próxima parcela" valor={brl(prox.valor)}>
          {`parcela ${prox.numero} · `}
          <span className={cn(dias < 0 && "text-destructive")}>{`${dias < 0 ? "venceu" : "vence"} ${diaMes(vence)}`}</span>
        </Numero>
      );
    return (
      <Numero rotulo="Vencimento" valor={vence ? dataCompleta(vence) : "sem data"}>
        {vence && dias !== null ? <span className={cn(dias < 0 && "text-destructive")}>{dias < 0 ? `venceu ${quandoEm(dias)}` : `vence ${quandoEm(dias)}`}</span> : "sem vencimento"}
      </Numero>
    );
  };

  const renegociadaEm = sucessora ? dataCompleta(hojeLocalIso(new Date(sucessora.created_at))) : null;

  return (
    <div className="space-y-4">
      {voltar}

      <section aria-label="Dívida" className="glass flex items-start gap-3.5 rounded-xl p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/6 text-foreground">
          <Icone className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <PageHeader
          className="min-w-0 flex-1"
          title={divida.name}
          description={`${subtitulo(divida)} · ${recebe ? "te deve" : "você deve"} · desde ${dataCompleta(divida.start_date)}`}
          actions={
            <>
              {ativa && saldo > 0 && (
                <Button type="button" className="h-10 rounded-full px-4" onClick={() => setPagarAberto(true)}>
                  {recebe ? "Registrar recebimento" : "Registrar pagamento"}
                </Button>
              )}
              {ativa && saldo > 0 && (
                <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={() => setRenegociarAberto(true)}>
                  Renegociar
                </Button>
              )}
              <Button type="button" variant="outline" size="icon" className="h-10 w-10 rounded-full" aria-label="Editar dívida" onClick={() => setEditarAberto(true)}>
                <Pencil className="h-4 w-4" />
              </Button>
            </>
          }
        />
      </section>

      {emAtraso && vence && dias !== null && (
        <Aviso tom="atraso" rotulo="Atraso">
          {prox?.numero !== null && prox?.numero !== undefined
            ? `A parcela ${prox.numero} venceu em ${dataCompleta(vence)} (${quandoEm(dias)}). `
            : `Venceu em ${dataCompleta(vence)} (${quandoEm(dias)}). `}
          <button type="button" className={linkNoAviso} onClick={() => setPagarAberto(true)}>
            {recebe ? "Receber agora" : "Pagar agora"}
          </button>
        </Aviso>
      )}

      {renegociada && (
        <Aviso rotulo="Renegociação">
          {sucessora ? (
            <>
              {`Renegociada em ${renegociadaEm}: continua em `}
              <Link to={`/debts/${sucessora.id}`} className={linkNoAviso}>
                {sucessora.name}
              </Link>
              .
            </>
          ) : (
            "Renegociada: o restante virou uma dívida nova."
          )}
        </Aviso>
      )}

      {origem && (
        <Aviso rotulo="Origem">
          {"Nasceu da renegociação de "}
          <Link to={`/debts/${origem.id}`} className={linkNoAviso}>
            {origem.name}
          </Link>
          .
        </Aviso>
      )}

      <section aria-label="Resumo da dívida" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
        <div className="min-w-0 flex-[1_1_200px] px-5 py-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Restante</p>
          <p className="mt-2 text-[22px] font-light tabular-nums text-foreground">{brl(saldo)}</p>
          <div className="mt-2.5">
            <BarraPago pct={pctPago(divida)} />
          </div>
          <p className="mt-1.5 text-[12.5px] text-muted-foreground">{`${Math.round(pctPago(divida))}% ${recebe ? "recebido" : "pago"}`}</p>
        </div>
        <Numero rotulo={juros > 0.004 || iof > 0.004 ? "Total com juros" : "Total"} valor={brl(total)}>
          {composicao}
        </Numero>
        <Numero rotulo={recebe ? "Já recebido" : "Já pago"} valor={brl(divida.amount_paid)}>
          {parcelada
            ? `${divida.installments_paid ?? 0} de ${divida.total_installments} parcelas`
            : plural(pagamentos.length, recebe ? "recebimento" : "pagamento", recebe ? "recebimentos" : "pagamentos")}
        </Numero>
        {proximaOuVencimento()}
      </section>

      <div className="flex flex-wrap items-start gap-3.5">
        {parcelada && (
          <div className="min-w-0 flex-[999_1_520px]">
            <ParcelasLista divida={divida} pagamentos={pagamentos} contas={contas} hojeIso={hojeIso} onPagar={() => setPagarAberto(true)} />
          </div>
        )}
        <div className={cn("flex min-w-0 flex-[1_1_280px] gap-3.5", parcelada ? "flex-col" : "flex-wrap [&>*]:flex-[1_1_280px]")}>
          <CondicoesCard divida={divida} />
          {ativa && saldo > 0 && <SimularCard restante={saldo} padrao={prox?.numero !== null && prox ? prox.valor : 0} hojeIso={hojeIso} />}
        </div>
      </div>

      <PagamentosLista divida={divida} pagamentos={pagamentos} contas={contas} onDesfazer={desfazer} />

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Desfazer um pagamento devolve o dinheiro à conta e reabre a parcela. Excluir a dívida só vale sem pagamentos; quitada ou renegociada, ela fica no
        histórico.
      </p>

      <PagamentoDialog open={pagarAberto} onOpenChange={setPagarAberto} divida={ativa ? divida : null} contas={contas} hojeIso={hojeIso} onPagar={pagar} />
      <RenegociarDialog open={renegociarAberto} onOpenChange={setRenegociarAberto} divida={ativa ? divida : null} hojeIso={hojeIso} onRenegociar={renegociar} />
      <DividaFormDialog
        open={editarAberto}
        onOpenChange={setEditarAberto}
        divida={divida}
        userId={user?.id}
        travarValores={renegociada || divida.renegotiated_from !== null}
        podeExcluir={!renegociada && pagamentos.length === 0}
        motivoNaoExcluir={renegociada ? "Renegociada: exclua a dívida nova para desfazer a renegociação" : undefined}
        avisoExcluir={origem ? `Excluir desfaz a renegociação: ${origem.name} volta a ficar em aberto.` : null}
        onSalvo={() => void recarregar()}
        onExcluir={excluir}
      />
    </div>
  );
};

export default DebtDetailPage;
