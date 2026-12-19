import { useState } from "react";

import { useIsMobile } from "@/hooks/use-mobile";
import { PERIODOS_RAPIDOS, type Intervalo, type Periodo, type PeriodoRapido } from "../lib/periodo";
import type { Area } from "../lib/tipos";
import { usePreferencia } from "@/hooks/usePreferencia";

export type Vista = "lista" | "quadro";

export const VISTAS: { value: Vista; label: string }[] = [
  { value: "lista", label: "Lista" },
  { value: "quadro", label: "Quadro" },
];

// Lista ou Quadro, salvo no aparelho. Valor guardado que não é uma vista vira Lista; no celular não há Quadro.
export function useVistaDasTarefas() {
  const celular = useIsMobile();
  const [salva, guardar] = usePreferencia<string>("flow.tarefas.vista", "lista");
  const vista: Vista = !celular && salva === "quadro" ? "quadro" : "lista";
  const mudarVista: (v: Vista) => void = guardar;
  return { vista, mudarVista, temQuadro: !celular };
}

// A área escolhida na fileira, a mesma em Tarefas e em Projetos. Área que não existe mais vira "Todas".
export function useAreaEscolhida(areas: Area[]) {
  const [salva, guardar] = usePreferencia<string | null>("flow.tarefas.area", null);
  const areaId = salva !== null && areas.some((a) => a.id === salva) ? salva : null;
  return [areaId, guardar] as const;
}

// O período de Tarefas. Hoje, Esta semana e Este mês ficam salvos no aparelho; o personalizado vale até sair da tela.
export function usePeriodoEscolhido() {
  const [salvo, guardar] = usePreferencia<string>("flow.tarefas.periodo", "todas");
  const [personalizado, setPersonalizado] = useState<Intervalo | null>(null);
  const rapido: PeriodoRapido = PERIODOS_RAPIDOS.find((p) => p === salvo) ?? "todas";
  const periodo: Periodo = personalizado ? { tipo: "personalizado", ...personalizado } : { tipo: rapido };
  const escolher = (p: Periodo) => {
    if (p.tipo === "personalizado") {
      setPersonalizado({ de: p.de, ate: p.ate });
    } else {
      setPersonalizado(null);
      guardar(p.tipo);
    }
  };
  return [periodo, escolher] as const;
}
