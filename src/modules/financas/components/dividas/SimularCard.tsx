import { useState } from "react";

import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { simular } from "@/modules/financas/lib/dividas";

type SimularCardProps = {
  restante: number;
  /** Valor que já vem no campo (a parcela); 0 deixa vazio. */
  padrao: number;
  hojeIso: string;
};

// Simular: quanto tempo leva para quitar pagando um valor por mês (conta simples, sem recalcular juros).
export const SimularCard = ({ restante, padrao, hojeIso }: SimularCardProps) => {
  const [digitos, setDigitos] = useState(padrao > 0 ? digitosDoValor(padrao) : "");
  const resultado = simular(restante, valorDe(digitos), hojeIso);

  return (
    <section aria-label="Simular" className="glass flex flex-col gap-2 rounded-xl px-5 py-4">
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">Simular</h2>
      <CampoDinheiro id="simular-por-mes" rotulo="Pagando por mês" digitos={digitos} onChange={setDigitos} placeholder="R$ 0,00" />
      <p role="status" className="text-[13.5px] text-foreground">
        {resultado ? (
          <>
            {"quita em "}
            <span className="tabular-nums text-data">{resultado.meses === 1 ? "1 mês" : `${resultado.meses} meses`}</span>
            {`, em ${resultado.ate}`}
          </>
        ) : restante > 0 ? (
          "Digite quanto dá para pagar por mês."
        ) : (
          "Nada a quitar."
        )}
      </p>
      <p className="text-xs text-muted-foreground">Conta simples: o restante dividido pelo valor do mês, sem recalcular juros.</p>
    </section>
  );
};
