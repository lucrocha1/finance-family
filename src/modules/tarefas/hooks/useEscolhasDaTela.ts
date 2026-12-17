import { useIsMobile } from "@/hooks/use-mobile";
import type { Area } from "../lib/tipos";
import { usePreferencia } from "./usePreferencia";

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
