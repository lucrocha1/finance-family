import { cn } from "@/lib/utils";

import { brl } from "./formato";

export type LinhaDeBarra = { rotulo: string; valor: number; classeBarra: string; apagada?: boolean; /** No lugar do valor em reais (uma taxa). */ textoValor?: string };

// Linhas de comparação: rótulo, barra proporcional ao maior valor e o valor. No celular, a barra vai embaixo.
export const Barras = ({ linhas, rotulo }: { linhas: LinhaDeBarra[]; rotulo: string }) => {
  const maior = Math.max(...linhas.map((l) => l.valor), 0);
  return (
    <ul aria-label={rotulo} className="flex flex-col gap-3">
      {linhas.map((l) => (
        <li
          key={l.rotulo}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-1.5 text-[13.5px] sm:grid-cols-[minmax(0,230px)_minmax(0,1fr)_120px]"
        >
          <span className={cn(l.apagada ? "text-muted-foreground" : "text-foreground")}>{l.rotulo}</span>
          <span className="col-span-2 row-start-2 h-2.5 rounded-full bg-white/6 sm:col-span-1 sm:col-start-2 sm:row-start-1" aria-hidden="true">
            <span className={cn("block h-2.5 rounded-full", l.classeBarra)} style={{ width: `${maior > 0 ? (l.valor / maior) * 100 : 0}%` }} />
          </span>
          <span className={cn("text-right tabular-nums", l.apagada ? "text-muted-foreground" : "text-foreground")}>{l.textoValor ?? brl(l.valor)}</span>
        </li>
      ))}
    </ul>
  );
};
