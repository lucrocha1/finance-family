import { toast } from "@/components/ui/sonner";
import type { Gravou } from "../../hooks/useLogins";

/** O aviso de quando mudar o cofre não deu certo. Devolve se a janela deve fechar (o que ela tinha já não vale). */
export function avisarMudanca(r: Gravou): boolean {
  if (r === "conflito") toast.error("O cofre mudou em outro aparelho. Tente de novo.");
  if (r === "erro") toast.error("Não deu para gravar. Tente de novo.");
  return r !== "erro";
}
