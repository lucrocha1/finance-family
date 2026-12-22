import { useMemo, useState } from "react";

import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePreferencia } from "@/hooks/usePreferencia";
import { AVistaOuParcelado } from "@/modules/financas/components/ferramentas/AVistaOuParcelado";
import { FaixaTaxa } from "@/modules/financas/components/ferramentas/FaixaTaxa";
import { hojeLocalIso, numeroTaxa } from "@/modules/financas/components/ferramentas/formato";
import { QuantoVaiRender } from "@/modules/financas/components/ferramentas/QuantoVaiRender";
import { QuitarOuInvestir } from "@/modules/financas/components/ferramentas/QuitarOuInvestir";
import { useFerramentas } from "@/modules/financas/hooks/useFerramentas";
import { lerTaxa } from "@/modules/financas/lib/ferramentas";
import { aporteMedio, rendimentoCarteira } from "@/modules/financas/lib/ferramentasCarteira";

// Ferramentas: três contas para decidir antes de gastar, com a mesma taxa ("Seu dinheiro rende").
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md.

const ABAS = ["avista", "quitar", "render"] as const;
type Aba = (typeof ABAS)[number];

const NOMES: Record<Aba, { longo: string; curto: string }> = {
  avista: { longo: "À vista ou parcelado", curto: "À vista?" },
  quitar: { longo: "Quitar ou investir", curto: "Quitar?" },
  render: { longo: "Quanto vai render", curto: "Render" },
};
const TAXA_INICIAL = "10";

const ToolsPage = () => {
  const { user } = useAuth();
  const celular = useIsMobile();
  const hojeIso = hojeLocalIso();
  const { carregando, erro, dividas, investimentos, movimentos, pontos, fotos, recarregar } = useFerramentas(user?.id);

  const [abaGuardada, guardarAba] = usePreferencia<string>("flow.ferramentas.aba", "avista");
  const aba: Aba = ABAS.find((a) => a === abaGuardada) ?? "avista";

  const [taxaGuardada, guardarTaxa] = usePreferencia<string>("flow.ferramentas.taxa", TAXA_INICIAL);
  const [textoTaxa, setTextoTaxa] = useState(() => numeroTaxa(lerTaxa(taxaGuardada) ?? Number(TAXA_INICIAL)));
  const anoPct = lerTaxa(textoTaxa);
  const mudarTaxa = (texto: string) => {
    setTextoTaxa(texto);
    const n = lerTaxa(texto);
    if (n !== null) guardarTaxa(String(n));
  };

  const sugestao = useMemo(
    () => (pontos && fotos ? rendimentoCarteira(investimentos, movimentos, pontos, fotos, hojeIso) : null),
    [investimentos, movimentos, pontos, fotos, hojeIso],
  );
  const valorCarteira = useMemo(() => investimentos.reduce((soma, i) => soma + Math.round(i.current_value * 100), 0) / 100, [investimentos]);
  const media = useMemo(() => aporteMedio(movimentos, hojeIso), [movimentos, hojeIso]);

  if (carregando) return <PageSkeleton />;

  // Quando a leitura volta depois de um erro, as contas que partem dos dados recomeçam com eles.
  const leitura = erro ? "erro" : "ok";

  return (
    <div className="space-y-4">
      <PageHeader description="Contas para decidir antes de gastar, partindo dos seus números.">
        <SegmentedControl
          aria-label="Conta"
          value={aba}
          onChange={guardarAba}
          options={ABAS.map((a) => ({ value: a, label: celular ? NOMES[a].curto : NOMES[a].longo }))}
        />
      </PageHeader>

      <FaixaTaxa texto={textoTaxa} onTexto={mudarTaxa} sugestao={sugestao} />

      {erro && (
        <div role="alert" className="glass flex flex-wrap items-center justify-between gap-3 rounded-xl px-4.5 py-3">
          <p className="text-sm text-muted-foreground">Não deu para ler seus investimentos e dívidas. As contas funcionam com o que você digitar.</p>
          <Button variant="outline" className="h-10 rounded-full px-4" onClick={() => void recarregar()}>
            Tentar de novo
          </Button>
        </div>
      )}

      {/* As três ficam montadas: trocar de aba não apaga o que foi digitado. */}
      <div hidden={aba !== "avista"}>
        <AVistaOuParcelado anoPct={anoPct} />
      </div>
      <div hidden={aba !== "quitar"}>
        <QuitarOuInvestir key={leitura} anoPct={anoPct} dividas={dividas} hojeIso={hojeIso} semLeitura={erro} />
      </div>
      <div hidden={aba !== "render"}>
        <QuantoVaiRender key={leitura} anoPct={anoPct} valorCarteira={valorCarteira} aporteMedio={media} hojeIso={hojeIso} />
      </div>
    </div>
  );
};

export default ToolsPage;
