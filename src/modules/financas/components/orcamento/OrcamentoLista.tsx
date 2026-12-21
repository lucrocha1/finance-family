import { useState } from "react";
import { Tag } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { Categoria, ItemOrcamento, Orcamento, SemLimite } from "@/modules/financas/lib/orcamento";

import { OrcamentoLinha } from "./OrcamentoLinha";
import { SemLimiteLinha } from "./SemLimiteLinha";

type OrcamentoListaProps = {
  orcamento: Orcamento;
  onEditar: (item: ItemOrcamento) => void;
  onDefinir: (linha: SemLimite) => void;
  onDefinirCategoria: (c: Categoria) => void;
};

const Cabecalho = ({ titulo, dica }: { titulo: string; dica?: string }) => (
  <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2 pt-4 sm:px-5">
    <h3 className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{titulo}</h3>
    {dica && <span className="text-xs text-muted-foreground">{dica}</span>}
  </div>
);

const Legenda = ({ dia, dias }: { dia: number | null; dias: number }) => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-4 text-xs text-muted-foreground sm:px-5">
    <span className="inline-flex items-center gap-1.5">
      <span className="h-1.5 w-3.5 rounded-full bg-data" aria-hidden="true" />
      já gasto
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span className="barra-prevista h-1.5 w-3.5 rounded-full" aria-hidden="true" />
      previsto
    </span>
    {dia !== null && (
      <span className="inline-flex items-center gap-1.5">
        <span className="h-3 w-0.5 rounded-full bg-foreground/55" aria-hidden="true" />
        {`hoje · dia ${dia} de ${dias}`}
      </span>
    )}
  </div>
);

// A lista do mês: "Com limite" (o que precisa de atenção primeiro), "Sem limite" e, atrás de um botão, as categorias
// sem gasto no mês (para definir um limite).
export const OrcamentoLista = ({ orcamento, onEditar, onDefinir, onDefinirCategoria }: OrcamentoListaProps) => {
  const [mostrarSemGasto, setMostrarSemGasto] = useState(false);
  const { itens, semLimite, semGasto, marcaHoje, editavel } = orcamento;
  return (
    <section aria-label="Limites do mês" className="glass overflow-hidden rounded-xl pb-1">
      <Legenda dia={orcamento.diaDeHoje} dias={orcamento.diasDoMes} />
      <Cabecalho titulo={`Com limite · ${itens.length}`} dica="o que precisa de atenção primeiro" />
      {itens.length === 0 ? (
        <p className="border-t border-white/6 px-4 py-4 text-[12.5px] text-muted-foreground sm:px-5">Nenhum limite neste mês.</p>
      ) : (
        itens.map((item) => <OrcamentoLinha key={item.chave} item={item} marcaHoje={marcaHoje} editavel={editavel} onEditar={onEditar} />)
      )}

      {semLimite.length > 0 && (
        <>
          <Cabecalho titulo={`Sem limite · ${semLimite.length}`} dica="gasto do mês, para você decidir se vale um limite" />
          {semLimite.map((linha) => (
            <SemLimiteLinha key={linha.chave} linha={linha} editavel={editavel} onDefinir={onDefinir} />
          ))}
        </>
      )}

      {semGasto.length > 0 &&
        (mostrarSemGasto ? (
          semGasto.map((c) => (
            <div key={c.id} data-linha className="flex items-center gap-4 border-t border-white/6 px-4 py-3 sm:px-5">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-white/6">
                <Tag className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 truncate text-[14px] text-foreground">{c.name}</span>
              <span className="text-xs text-muted-foreground">sem gasto no mês</span>
              {editavel && (
                <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-[12.5px]" onClick={() => onDefinirCategoria(c)}>
                  Definir limite
                </Button>
              )}
            </div>
          ))
        ) : (
          <div className="border-t border-white/6 px-4 py-3 sm:px-5">
            <button type="button" onClick={() => setMostrarSemGasto(true)} className="text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              {`Mostrar as ${semGasto.length} categorias sem gasto no mês`}
            </button>
          </div>
        ))}
    </section>
  );
};
