import { useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { hojeLocalIso } from "@/modules/financas/components/cartoes/cartao";
import { MaioresGastos } from "@/modules/financas/components/relatorios/MaioresGastos";
import { OQueMudou } from "@/modules/financas/components/relatorios/OQueMudou";
import { ParaOndeFoi } from "@/modules/financas/components/relatorios/ParaOndeFoi";
import { RelatoriosResumo } from "@/modules/financas/components/relatorios/RelatoriosResumo";
import { SobrouPorMes } from "@/modules/financas/components/relatorios/SobrouPorMes";
import { useRelatorios } from "@/modules/financas/hooks/useRelatorios";
import { montarRelatorio, type Periodo } from "@/modules/financas/lib/relatorios";

// Relatórios: como o dinheiro andou ao longo dos meses (o que sobrou, o que mudou, para onde foi e os maiores gastos).
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-relatorios-design.md.
const ReportsPage = () => {
  const { user } = useAuth();
  const celular = useIsMobile();
  const hojeIso = hojeLocalIso();
  const ano = Number(hojeIso.slice(0, 4));
  const [periodo, setPeriodo] = useState<Periodo>("12meses");
  const { carregando, atualizando, erro, dados, periodoDosDados, recarregar } = useRelatorios(user?.id, periodo, hojeIso);

  // As contas usam o período dos dados carregados: ao trocar de período, os números não misturam dois períodos.
  const periodoDasContas = periodoDosDados ?? periodo;
  const relatorio = useMemo(() => montarRelatorio(dados, periodoDasContas, hojeIso), [dados, periodoDasContas, hojeIso]);

  const seletor = (
    <SegmentedControl
      aria-label="Período"
      value={periodo}
      onChange={setPeriodo}
      options={[
        { value: "12meses", label: celular ? "12 meses" : "Últimos 12 meses" },
        { value: "ano", label: String(ano) },
        { value: "anoAnterior", label: String(ano - 1) },
      ]}
    />
  );

  return (
    <div className="space-y-4">
      <PageHeader description="Como o seu dinheiro andou ao longo dos meses: o que sobrou, o que mudou e para onde foi." actions={seletor} />

      {carregando ? (
        <PageSkeleton rows={3} />
      ) : erro ? (
        <EmptyState
          icon={BarChart3}
          title="Não foi possível carregar os relatórios"
          description="Verifique a conexão e tente de novo."
          action={
            <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={() => void recarregar()}>
              Tentar de novo
            </Button>
          }
        />
      ) : relatorio.vazio ? (
        <EmptyState icon={BarChart3} title="Nada aconteceu neste período" description="Quando houver receitas ou despesas pagas no período, elas aparecem aqui." />
      ) : (
        <div data-relatorio className={cn("space-y-4 transition-opacity", atualizando && "opacity-60")}>
          <RelatoriosResumo resumo={relatorio.resumo} />
          <SobrouPorMes meses={relatorio.meses} />
          <div className="flex flex-wrap items-start gap-4">
            <OQueMudou mudou={relatorio.mudou} />
            <ParaOndeFoi paraOnde={relatorio.paraOnde} />
          </div>
          <MaioresGastos maiores={relatorio.maiores} />
        </div>
      )}

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Entrou e saiu contam só o que já aconteceu: o pago e a compra no cartão na data dela. Não entram pagamento de fatura (as compras já contam),
        transferências e aportes, pagamento de dívida e repasses.
      </p>
    </div>
  );
};

export default ReportsPage;
