import { Layers, Pencil, Tag } from "lucide-react";

import { usageBarClass } from "@/lib/usageBar";
import { cn } from "@/lib/utils";
import type { ItemOrcamento } from "@/modules/financas/lib/orcamento";

import { brl, porcento } from "./formato";

type OrcamentoLinhaProps = {
  item: ItemOrcamento;
  /** Fração do mês até hoje (0–1), só no mês atual. */
  marcaHoje: number | null;
  editavel: boolean;
  onEditar: (item: ItemOrcamento) => void;
};

const COR_PREVISTO = { ok: "barra-prevista", atencao: "barra-prevista-atencao", estourou: "" } as const;

const pctDe = (valor: number, limite: number) => (limite > 0 ? Math.max(0, Math.min(100, (valor / limite) * 100)) : 0);

/** A barra: o já gasto cheio, o previsto riscado e a marca de hoje. Estourou: a barra inteira vermelha. */
export const BarraOrcamento = ({ item, marcaHoje }: { item: ItemOrcamento; marcaHoje: number | null }) => {
  const estourou = item.situacao === "estourou";
  const gasto = estourou ? 100 : pctDe(item.gasto, item.limite);
  const previsto = estourou ? 0 : Math.min(pctDe(item.previsto, item.limite), 100 - gasto);
  return (
    <div className="relative flex h-2 rounded-full bg-white/7" aria-hidden="true">
      {gasto > 0 && <span data-parte="gasto" className={cn("h-2 rounded-l-full", previsto === 0 && "rounded-r-full", usageBarClass(item.pct * 100, { warnAt: 80, overAt: 100, soAcima: true }))} style={{ width: `${gasto}%` }} />}
      {previsto > 0 && (
        <span data-parte="previsto" className={cn("h-2 rounded-r-full", gasto === 0 && "rounded-l-full", COR_PREVISTO[item.situacao])} style={{ width: `${previsto}%` }} />
      )}
      {marcaHoje !== null && (
        <span data-parte="hoje" className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground/55" style={{ left: `${marcaHoje * 100}%` }} />
      )}
    </div>
  );
};

const Direita = ({ item, editavel }: { item: ItemOrcamento; editavel: boolean }) => {
  if (item.situacao === "estourou")
    return (
      <>
        <span className="text-[13.5px] tabular-nums text-destructive">{`estourou ${brl(-item.sobra)}`}</span>
        <span className="text-xs text-muted-foreground">{`${porcento(item.pct)} do limite`}</span>
      </>
    );
  if (item.sobra === 0)
    return (
      <>
        <span className="text-[13.5px] tabular-nums text-warning">no limite</span>
        <span className="text-xs text-muted-foreground">nada sobrando</span>
      </>
    );
  return (
    <>
      <span className="text-[13.5px] tabular-nums text-foreground">{`${editavel ? "sobra" : "sobrou"} ${brl(item.sobra)}`}</span>
      <span className="text-xs text-muted-foreground">{item.porDia !== null ? `${brl(item.porDia)} por dia` : `${porcento(item.pct)} do limite`}</span>
    </>
  );
};

// Uma linha da lista "Com limite": a categoria (ou o grupo), quanto já saiu, a barra e o que sobra.
export const OrcamentoLinha = ({ item, marcaHoje, editavel, onEditar }: OrcamentoLinhaProps) => {
  const grupo = item.tipo === "grupo";
  const Icone = grupo ? Layers : Tag;
  const deQuanto = `${brl(item.gasto)} de ${brl(item.limite)}`;
  const detalhe = grupo ? `grupo · ${deQuanto}` : item.previsto > 0 ? `${deQuanto} · ${brl(item.previsto)} previsto` : deQuanto;
  return (
    <div
      data-linha
      className={cn(
        "relative flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/6 px-4 py-3.5 text-foreground sm:px-5",
        editavel && "transition-colors hover:bg-white/3",
      )}
    >
      <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-white/6">
        <Icone className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
        {editavel ? (
          // A linha inteira abre o limite (no celular, tocar na linha): o botão do nome se estica sobre ela.
          <button
            type="button"
            aria-label={grupo ? `Editar o grupo ${item.nome}` : `Editar o limite de ${item.nome}`}
            onClick={() => onEditar(item)}
            className="block max-w-full truncate text-left text-[14.5px] font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
          >
            {item.nome}
          </button>
        ) : (
          <span className="truncate text-[14.5px] font-medium">{item.nome}</span>
        )}
        <span className="text-[12.5px] text-muted-foreground">{detalhe}</span>
      </div>
      <div className="flex min-w-[180px] flex-[2_1_260px] flex-col gap-1.5">
        <BarraOrcamento item={item} marcaHoje={marcaHoje} />
        {grupo && item.membros.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.membros.map((m) => (
              <span key={m.id} data-membro className="inline-flex h-6 items-center gap-1.5 rounded-full bg-white/5 px-2.5 text-xs text-muted-foreground">
                <span>{m.nome}</span>
                <span className="tabular-nums">{brl(m.total)}</span>
              </span>
            ))}
          </div>
        )}
      </div>
      <div className="flex flex-[0_0_150px] flex-col items-end gap-0.5 text-right">
        <Direita item={item} editavel={editavel} />
      </div>
      {editavel && (
        <span className="grid h-8 w-8 shrink-0 place-items-center text-faint" aria-hidden="true">
          <Pencil className="h-3.5 w-3.5" />
        </span>
      )}
    </div>
  );
};
