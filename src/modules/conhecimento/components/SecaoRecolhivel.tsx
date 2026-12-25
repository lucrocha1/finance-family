import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

type Props = {
  nome: string;
  total: number;
  aberta: boolean;
  onAlternar: () => void;
  /** Um sinal antes do nome, como o ponto do status. */
  marca?: ReactNode;
  children: ReactNode;
};

// Um painel com "Nome · N" que abre e fecha.
export const SecaoRecolhivel = ({ nome, total, aberta, onAlternar, marca, children }: Props) => (
  <section aria-label={nome} className="glass flex flex-col gap-3 rounded-xl px-4 pb-4 pt-3">
    <button
      type="button"
      aria-expanded={aberta}
      onClick={onAlternar}
      className="flex items-center gap-2 self-start rounded-md py-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !aberta && "-rotate-90")} />
      {marca}
      {`${nome} · ${total}`}
    </button>
    {aberta && children}
  </section>
);
