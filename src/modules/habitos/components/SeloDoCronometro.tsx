import { Square } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { useCronometro } from "../hooks/useCronometro";
import { formatarCronometro, rodandoHaMuito, segundosDoRegistro } from "../lib/metricas";
import { METRICA_LABEL } from "../lib/tipos";

// O selo do cronômetro no menu (computador) e na barra de cima (celular): aparece de qualquer tela
// enquanto algo roda. `compacto` esconde o nome da métrica; o ponto, o tempo e o ■ ficam.
export const SeloDoCronometro = ({ compacto = false }: { compacto?: boolean }) => {
  const { rodando, agoraMs, parar } = useCronometro();
  if (!rodando) return null;

  const segundos = segundosDoRegistro(rodando, agoraMs);
  const tempo = formatarCronometro(segundos);
  const nome = METRICA_LABEL[rodando.metric];
  const esquecido = rodandoHaMuito(rodando, agoraMs);
  const destino = rodando.metric === "meditacao" ? "/habitos?vista=meditar" : "/metricas";

  return (
    <div
      className={cn(
        "flex items-center rounded-full bg-white/4",
        compacto ? "flex-row gap-1 px-2 py-1 md:flex-col md:rounded-xl md:px-1.5" : "justify-between gap-2 py-1 pl-3 pr-1",
      )}
    >
      <Link
        to={destino}
        aria-label={`${nome} ${tempo}`}
        title={esquecido ? `Rodando há ${Math.floor(segundos / 3600)}h: esqueceu ligado?` : undefined}
        className="flex min-w-0 items-center gap-1.5 text-sm text-foreground"
      >
        <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-data" />
        {!compacto && <span className="truncate">{nome}</span>}
        <span className={cn("tabular-nums text-xs", esquecido ? "text-warning" : "text-data")}>{tempo}</span>
      </Link>
      <button
        type="button"
        onClick={() => void parar()}
        aria-label="Parar o cronômetro"
        className="flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/10 hover:text-foreground"
      >
        <Square className="size-3 fill-current" aria-hidden="true" />
      </button>
    </div>
  );
};
