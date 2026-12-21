import { useMemo, useState } from "react";
import { Handshake, Plus } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { DividaFormDialog } from "@/modules/financas/components/dividas/DividaFormDialog";
import { DividaLinha } from "@/modules/financas/components/dividas/DividaLinha";
import { DividasResumo } from "@/modules/financas/components/dividas/DividasResumo";
import { brl, hojeLocalIso } from "@/modules/financas/components/dividas/formato";
import { PagamentoDialog, type NovoPagamento } from "@/modules/financas/components/dividas/PagamentoDialog";
import { campo } from "@/modules/financas/components/transacoes/formulario";
import { useDividas } from "@/modules/financas/hooks/useDividas";
import { agrupar, resumoDividas, type Divida, type Ordem } from "@/modules/financas/lib/dividas";
import { pagarDivida } from "@/modules/financas/lib/dividasBanco";

type Aba = "todas" | "devo" | "devem";

// Os grupos ficam dentro de um painel só: título com respiro e as linhas coladas, separadas pela borda.
const listaEmPainel =
  "space-y-0 [&>section]:space-y-0 [&>section>div:first-child]:px-5 [&>section>div:first-child]:pb-2 [&>section>div:first-child]:pt-4 [&>section>div:last-child]:space-y-0";

// Dívidas & Empréstimos: resumo, a aba por direção, o "Ordenar" e a lista em grupos (Atrasadas, Próximos 30 dias,
// Depois e, recolhido, Quitadas e renegociadas). Desenho: docs/superpowers/specs/2026-12-21-flow-financas-dividas-design.md.
const DebtsPage = () => {
  const { user } = useAuth();
  const { carregando, erro, dividas, contas, recarregar } = useDividas(user?.id);
  const hojeIso = hojeLocalIso();

  const [aba, setAba] = useState<Aba>("todas");
  const [ordem, setOrdem] = useState<Ordem>("vencimento");
  const [pagando, setPagando] = useState<Divida | null>(null);
  const [novaAberta, setNovaAberta] = useState(false);

  const resumo = useMemo(() => resumoDividas(dividas, hojeIso), [dividas, hojeIso]);
  const grupos = useMemo(() => {
    const daAba = aba === "todas" ? dividas : dividas.filter((d) => d.direction === (aba === "devo" ? "i_owe" : "they_owe"));
    return agrupar(daAba, hojeIso, ordem);
  }, [aba, dividas, hojeIso, ordem]);

  const secoes: GroupedSection<Divida>[] = [
    { id: "atrasadas", title: "Atrasadas", items: grupos.atrasadas, tone: "destructive" },
    { id: "proximos", title: "Próximos 30 dias", items: grupos.proximos },
    { id: "depois", title: "Depois", items: grupos.depois },
    { id: "encerradas", title: "Quitadas e renegociadas", items: grupos.encerradas, collapsible: true, defaultCollapsed: true },
  ];
  const nadaNaAba = secoes.every((s) => s.items.length === 0);

  const pagar = async (p: NovoPagamento): Promise<boolean> => {
    if (!pagando) return false;
    const r = await pagarDivida({ debtId: pagando.id, ...p });
    if (r.error) {
      toast.error(`Não foi possível registrar: ${r.error}`);
      return false;
    }
    toast.success(`${pagando.direction === "they_owe" ? "Recebimento" : "Pagamento"} de ${brl(p.amount)} registrado`);
    await recarregar();
    return true;
  };

  const novaDivida = (
    <Button type="button" className="h-10 rounded-full px-4" onClick={() => setNovaAberta(true)}>
      <Plus className="mr-1.5 h-4 w-4" />
      Nova dívida
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeader description="O que você deve e o que te devem, parcela por parcela." actions={novaDivida} />

      {carregando ? (
        <PageSkeleton rows={3} />
      ) : erro ? (
        <EmptyState icon={Handshake} title="Não foi possível carregar as dívidas" description="Recarregue a página para tentar de novo." />
      ) : dividas.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title="Nenhuma dívida ou empréstimo"
          description="Cadastre o que você deve ou o que te devem para acompanhar parcela por parcela."
          action={novaDivida}
        />
      ) : (
        <>
          <DividasResumo resumo={resumo} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <SegmentedControl
              value={aba}
              onChange={setAba}
              aria-label="Ver"
              options={[
                { value: "todas", label: "Todas" },
                { value: "devo", label: "Eu devo" },
                { value: "devem", label: "Me devem" },
              ]}
            />
            <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
              <label htmlFor="dividas-ordem">Ordenar</label>
              <select id="dividas-ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className={cn(campo, "h-9 rounded-full border px-3")}>
                <option value="vencimento">Vencimento mais próximo</option>
                <option value="restante">Maior restante</option>
                <option value="prioridade">Prioridade</option>
              </select>
            </div>
          </div>

          <section aria-label="Dívidas" className="glass overflow-hidden rounded-xl pb-1.5">
            {nadaNaAba ? (
              <EmptyState compact icon={Handshake} title={aba === "devem" ? "Ninguém te deve nada." : "Nenhuma dívida sua."} className="m-4" />
            ) : (
              <GroupedList
                className={listaEmPainel}
                sections={secoes}
                getKey={(d) => d.id}
                renderItem={(d) => <DividaLinha divida={d} hojeIso={hojeIso} onPagar={setPagando} />}
              />
            )}
          </section>

          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            O pagamento sai da conta escolhida (ou é marcado como pago fora do app) e aparece no extrato como pagamento de dívida, fora das despesas do
            mês.
          </p>
        </>
      )}

      <PagamentoDialog
        open={pagando !== null}
        onOpenChange={(open) => !open && setPagando(null)}
        divida={pagando}
        contas={contas}
        hojeIso={hojeIso}
        onPagar={pagar}
      />
      <DividaFormDialog
        open={novaAberta}
        onOpenChange={setNovaAberta}
        divida={null}
        userId={user?.id}
        travarValores={false}
        podeExcluir={false}
        avisoExcluir={null}
        onSalvo={() => void recarregar()}
        onExcluir={async () => false}
      />
    </div>
  );
};

export default DebtsPage;
