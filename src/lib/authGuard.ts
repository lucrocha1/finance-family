import { toast } from "@/components/ui/sonner";

// Antes de salvar: sem usuário logado não há a quem gravar a linha (RLS por user_id).
export const requireUser = (userId: string | null | undefined): { userId: string } | null => {
  if (!userId) {
    toast.error("Sessão não carregada. Recarregue a página e tente novamente.");
    return null;
  }
  return { userId };
};
