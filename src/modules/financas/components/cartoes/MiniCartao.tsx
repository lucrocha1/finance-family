import { cn } from "@/lib/utils";
import { cardGradient } from "@/modules/financas/lib/cardColors";

import { rotuloBandeira, type CartaoBase } from "./cartao";

type MiniCartaoProps = {
  cartao: CartaoBase;
  /** "md" na lista (nome, bandeira, final e dias); "sm" no cabeçalho da tela do cartão (só o final). */
  tamanho?: "md" | "sm";
  className?: string;
};

// O cartão desenhado com o degradê da cor dele (a única cor de entidade que aparece na tela).
export const MiniCartao = ({ cartao, tamanho = "md", className }: MiniCartaoProps) => {
  const final = `•••• ${cartao.last4 || "0000"}`;
  if (tamanho === "sm") {
    return (
      <div
        aria-hidden="true"
        className={cn("flex h-[70px] w-[112px] shrink-0 flex-col justify-end rounded-lg border border-white/12 px-3 py-2 text-white", className)}
        style={{ backgroundImage: cardGradient(cartao.color, cartao.brand) }}
      >
        <span className="font-mono text-[10.5px] tracking-[1.5px]">{final}</span>
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex h-[122px] w-full shrink-0 flex-col justify-between rounded-lg border border-white/12 px-4 py-3.5 text-white shadow-[0_8px_24px_rgba(0,0,0,0.35)] sm:w-[196px]",
        className,
      )}
      style={{ backgroundImage: cardGradient(cartao.color, cartao.brand) }}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="truncate text-sm font-semibold">{cartao.name}</span>
        <span className="shrink-0 text-[10.5px] text-white/75">{rotuloBandeira(cartao.brand)}</span>
      </div>
      <div>
        <p className="font-mono text-[13px] tracking-[2px]">{final}</p>
        <p className="mt-1 text-[11px] text-white/75">{`fecha dia ${cartao.closing_day || "?"} · vence dia ${cartao.due_day || "?"}`}</p>
      </div>
    </div>
  );
};
