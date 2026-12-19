import type { ReactNode } from "react";
import { Play, Square } from "lucide-react";

import { formatarCronometro, formatarDuracao, segundosDoRegistro } from "../lib/metricas";
import { METRICA_LABEL, type MetricEntry, type Metrica } from "../lib/tipos";

// Um cartão por métrica: quanto já deu hoje e o botão de ligar/parar o cronômetro.
export const CartaoMetrica = ({
  metrica,
  totalHojeSeg,
  rodando,
  agoraMs,
  onLigar,
  onParar,
  acao,
  ocupado = false,
}: {
  metrica: Metrica;
  totalHojeSeg: number;
  /** A sessão aberta desta métrica, se ela estiver rodando. */
  rodando: MetricEntry | null;
  agoraMs: number;
  onLigar: () => void;
  onParar: () => void;
  /** Substitui os botões (Meditação: o link "Meditar"). */
  acao?: ReactNode;
  /** Uma ligada/parada está em andamento: os botões ficam travados (sem toque duplo). */
  ocupado?: boolean;
}) => {
  const nome = METRICA_LABEL[metrica];
  return (
    <div className="glass-card flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <p className="text-sm text-muted-foreground">{nome}</p>
        {rodando ? (
          <p className="metric-value tabular-nums text-2xl text-data">
            {formatarCronometro(segundosDoRegistro(rodando, agoraMs))}
          </p>
        ) : (
          <p className="tabular-nums text-lg text-foreground">{formatarDuracao(totalHojeSeg)} hoje</p>
        )}
      </div>
      {acao ??
        (rodando ? (
          <button
            type="button"
            aria-label={`Parar ${nome}`}
            onClick={onParar}
            disabled={ocupado}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-60"
          >
            <Square aria-hidden="true" className="h-4 w-4 fill-current" />
          </button>
        ) : (
          <button
            type="button"
            aria-label={`Ligar ${nome}`}
            onClick={onLigar}
            disabled={ocupado}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-foreground hover:bg-white/15 disabled:opacity-60"
          >
            <Play aria-hidden="true" className="h-4 w-4 fill-current" />
          </button>
        ))}
    </div>
  );
};
