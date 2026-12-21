import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { EstadoDaSugestao, PonteDaSugestao } from "./ponteDaSugestao";

type Props<I> = {
  ponte: PonteDaSugestao<I>;
  rotulo: string;
  chave: (item: I) => string;
  desenhar: (item: I) => ReactNode;
};

/** A lista de uma sugestão do editor (blocos, links), no lugar que a sugestão posicionou. */
export function ListaDaSugestao<I>({ ponte, ...resto }: Props<I>) {
  const estado = useSyncExternalStore(ponte.inscrever, ponte.ler);
  if (!estado || estado.itens.length === 0) return null;
  // Cada consulta nova começa do primeiro item.
  return createPortal(<Lista key={estado.consulta} estado={estado} ponte={ponte} {...resto} />, estado.elemento);
}

function Lista<I>({ estado, ponte, rotulo, chave, desenhar }: Props<I> & { estado: EstadoDaSugestao<I> }) {
  // Sem escolha (-1) até a pessoa usar a lista: aí Enter e Tab seguem para o texto (ver EstadoDaSugestao).
  const [ativo, setAtivo] = useState(estado.engajada ? 0 : -1);
  const atual = ativo < 0 ? -1 : Math.min(ativo, estado.itens.length - 1);
  const lista = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const total = estado.itens.length;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const desce = e.key === "ArrowDown";
        ponte.engajar();
        setAtivo((i) => (i < 0 ? (desce ? 0 : total - 1) : (Math.min(i, total - 1) + (desce ? 1 : -1) + total) % total));
        return true;
      }
      if ((e.key === "Enter" || e.key === "Tab") && atual >= 0) {
        estado.escolher(estado.itens[atual]);
        return true;
      }
      return false;
    };
    ponte.tecla = tecla;
    return () => {
      if (ponte.tecla === tecla) ponte.tecla = null;
    };
  }, [ponte, estado, atual]);

  useEffect(() => {
    lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
  }, [atual]);

  return (
    <div
      ref={lista}
      role="listbox"
      aria-label={rotulo}
      className="max-h-80 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-white/12 bg-popover p-1.5 text-[13px] shadow-card"
    >
      {estado.itens.map((item, i) => (
        <div
          key={chave(item)}
          role="option"
          aria-selected={i === atual}
          // mousedown, e não click: o editor não perde o foco nem a seleção.
          onMouseDown={(e) => {
            e.preventDefault();
            estado.escolher(item);
          }}
          // O mouse parado onde a lista apareceu não escolhe nada: passar por cima só marca na lista em uso.
          onMouseEnter={() => {
            if (estado.engajada) setAtivo(i);
          }}
          className={cn(
            "flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-foreground/85",
            i === atual && "bg-white/7 text-foreground",
          )}
        >
          {desenhar(item)}
        </div>
      ))}
    </div>
  );
}
