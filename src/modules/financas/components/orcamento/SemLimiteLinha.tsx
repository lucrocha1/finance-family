import { CircleHelp, Layers, Tag } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import type { SemLimite } from "@/modules/financas/lib/orcamento";

import { brl, plural } from "./formato";

type SemLimiteLinhaProps = { linha: SemLimite; editavel: boolean; onDefinir: (linha: SemLimite) => void };

const detalhe = (l: SemLimite) => {
  if (l.tipo === "grupo") return "grupo sem teto neste mês";
  if (l.tipo === "sem_categoria") return `${plural(l.lancamentos, "lançamento", "lançamentos")} sem categoria não entram em nenhum limite`;
  return l.media > 0 ? `média de 3 meses ${brl(l.media)}` : "sem gasto nos 3 meses antes";
};

const ICONE = { categoria: Tag, grupo: Layers, sem_categoria: CircleHelp } as const;

// Uma linha de "Sem limite": o que foi gasto no mês sem limite (para decidir se vale um), o grupo sem teto e o que
// ficou sem categoria.
export const SemLimiteLinha = ({ linha, editavel, onDefinir }: SemLimiteLinhaProps) => {
  const Icone = ICONE[linha.tipo];
  return (
    <div data-linha className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/6 px-4 py-3.5 text-foreground sm:px-5">
      <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-full bg-white/6">
        <Icone className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
        <span className="truncate text-[14.5px] font-medium">{linha.nome}</span>
        <span className="text-[12.5px] text-muted-foreground">{detalhe(linha)}</span>
      </div>
      <div className="flex flex-[0_0_150px] flex-col items-end gap-0.5 text-right">
        <span className="text-[13.5px] tabular-nums">{brl(linha.total)}</span>
        <span className="text-xs text-muted-foreground">no mês</span>
      </div>
      {linha.tipo === "sem_categoria" ? (
        <Link to="/transactions" className="inline-flex h-8 items-center rounded-full border border-white/9 bg-white/4 px-3 text-[12.5px] text-foreground hover:bg-white/8">
          Ver em Transações
        </Link>
      ) : (
        editavel && (
          <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-[12.5px]" onClick={() => onDefinir(linha)}>
            {linha.tipo === "grupo" ? "Definir teto" : "Definir limite"}
          </Button>
        )
      )}
    </div>
  );
};
