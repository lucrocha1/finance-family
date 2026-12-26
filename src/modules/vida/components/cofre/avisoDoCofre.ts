import { toast } from "@/components/ui/sonner";
import type { MudouOCofre } from "../../hooks/useLinhasDoCofre";

/** O aviso de quando gravar o cofre não deu certo. */
export function avisarMudanca(r: MudouOCofre) {
  if (r === "conflito") toast.error("O cofre mudou em outro aparelho. Tente de novo.");
  if (r === "erro") toast.error("Não deu para gravar. Tente de novo.");
  if (r === "incerto") toast.error("A conexão caiu antes da resposta: não dá para saber se valeu. Tente de novo.");
}
