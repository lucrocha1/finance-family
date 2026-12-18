import { cn } from "@/lib/utils";
import type { SituacaoFatura } from "@/modules/financas/lib/faturas";

// Cor só quando significa algo: a pagar = pendente (amarelo), vencida = negativo (vermelho), paga =
// positivo (verde); aberta e próxima ficam cinza.
const SITUACAO: Record<SituacaoFatura, { label: string; className: string }> = {
  a_pagar: { label: "A pagar", className: "bg-warning/15 text-warning" },
  vencida: { label: "Vencida", className: "bg-destructive/15 text-destructive" },
  paga: { label: "Paga", className: "bg-success/12 text-success" },
  aberta: { label: "Aberta", className: "bg-white/7 text-muted-foreground" },
  proxima: { label: "Próxima", className: "bg-white/7 text-muted-foreground" },
};

export const SituacaoChip = ({ situacao, className }: { situacao: SituacaoFatura; className?: string }) => (
  <span className={cn("inline-flex w-fit items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold", SITUACAO[situacao].className, className)}>
    {SITUACAO[situacao].label}
  </span>
);
