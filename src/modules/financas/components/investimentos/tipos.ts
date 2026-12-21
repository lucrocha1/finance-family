import { BarChart3, Bitcoin, Home, Landmark, LineChart, Package, PiggyBank, type LucideIcon } from "lucide-react";

import type { TipoInvestimento } from "@/modules/financas/lib/carteira";

export const TIPOS: { value: TipoInvestimento; label: string; Icon: LucideIcon }[] = [
  { value: "stocks", label: "Ações", Icon: BarChart3 },
  { value: "crypto", label: "Cripto", Icon: Bitcoin },
  { value: "fixed_income", label: "Renda fixa", Icon: Landmark },
  { value: "fund", label: "Fundos", Icon: LineChart },
  { value: "savings", label: "Poupança", Icon: PiggyBank },
  { value: "real_estate", label: "Imóveis", Icon: Home },
  { value: "other", label: "Outro", Icon: Package },
];

const doTipo = (t: string) => TIPOS.find((x) => x.value === t) ?? TIPOS[TIPOS.length - 1];

export const rotuloTipo = (t: string) => doTipo(t).label;
export const iconeTipo = (t: string) => doTipo(t).Icon;
