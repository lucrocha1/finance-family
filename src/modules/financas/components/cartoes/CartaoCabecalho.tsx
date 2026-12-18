import { PageHeader } from "@/components/base/PageHeader";
import type { CardSpentResult } from "@/modules/financas/lib/cardSpent";

import { rotuloBandeira, type CartaoBase } from "./cartao";
import { LimiteBarra } from "./LimiteBarra";
import { MiniCartao } from "./MiniCartao";

// Cabeçalho da tela do cartão: o cartão pequeno, o nome, bandeira, final e dias, e o limite de hoje.
export const CartaoCabecalho = ({ cartao, limite }: { cartao: CartaoBase; limite: CardSpentResult | null }) => (
  <section aria-label="Cartão" className="glass flex flex-wrap items-center gap-x-6 gap-y-4 rounded-xl p-4 sm:p-5">
    <MiniCartao cartao={cartao} tamanho="sm" />
    <div className="min-w-0 flex-[1_1_220px]">
      <PageHeader
        title={cartao.name}
        description={`${rotuloBandeira(cartao.brand)} •••• ${cartao.last4 || "0000"} · fecha dia ${cartao.closing_day || "?"} · vence dia ${cartao.due_day || "?"}`}
      />
    </div>
    {limite && limite.limit > 0 && (
      <div className="min-w-0 flex-[1_1_300px]">
        <div className="mb-1.5 flex justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Limite</span>
          <span className="text-[12.5px] text-muted-foreground">{`${Math.round(limite.ratio)}% usado`}</span>
        </div>
        <LimiteBarra resultado={limite} compacto />
      </div>
    )}
  </section>
);
