import { cn } from "@/lib/utils";
import { statusLabel, TOM_DO_STATUS } from "../lib/nomes";
import type { Status, TipoDePagina } from "../lib/tipos";

// Classes escritas por inteiro, para o Tailwind achar no código. Cor pelo significado:
// amarelo = pendente, ciano = em andamento, verde = feito.
const TOM = {
  warning: "bg-warning/15 text-warning",
  data: "bg-data/15 text-data",
  success: "bg-success/15 text-success",
} as const;

export const ChipDeStatus = ({ kind, status }: { kind: TipoDePagina; status: Status | null }) => {
  if (!status) return null;
  return (
    <span className={cn("inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs", TOM[TOM_DO_STATUS[status]])}>
      {statusLabel(kind, status)}
    </span>
  );
};
