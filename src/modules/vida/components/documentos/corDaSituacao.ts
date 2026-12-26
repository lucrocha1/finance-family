import type { Situacao } from "../../lib/documentos";

/** A cor do vencimento, na lista e no painel. */
export const COR_DA_SITUACAO: Record<Situacao, string> = {
  vencido: "text-destructive",
  breve: "text-warning",
  emDia: "",
  naoVence: "",
};
