import { ChevronRight, Repeat } from "lucide-react";
import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { desatualizado, type Investimento, type Recorrencia, type ResumoInvestimento } from "@/modules/financas/lib/carteira";

import { brl, brlCurto, corDoSinal, diaMes, sinalBrl, sinalPct } from "./formato";
import { iconeTipo, rotuloTipo } from "./tipos";

type InvestimentoLinhaProps = {
  investimento: Investimento;
  resumo: ResumoInvestimento;
  /** Dias sem conferir o valor (desde o último ponto; sem ponto, desde o começo). */
  dias: number | null;
  ultimoPontoEm: string | null;
  recorrencia: Recorrencia | null;
  href: string;
};

// Uma linha da lista: o investimento, o valor, o rendimento e há quanto tempo o valor foi conferido.
export const InvestimentoLinha = ({ investimento, resumo, dias, ultimoPontoEm, recorrencia, href }: InvestimentoLinhaProps) => {
  const Icone = iconeTipo(investimento.type);
  const atrasado = desatualizado(dias);
  const atualizacao = ultimoPontoEm === null ? "sem valor conferido" : atrasado ? `há ${dias} dias` : `atualizado ${diaMes(ultimoPontoEm)}`;
  const subtitulo = [rotuloTipo(investimento.type), investimento.institution].filter(Boolean).join(" · ");
  const rendimento = resumo.pct === null ? sinalBrl(resumo.rendimento) : `${sinalBrl(resumo.rendimento)} · ${sinalPct(resumo.pct)}`;

  return (
    <Link
      to={href}
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-white/6 px-4 py-3.5 text-foreground transition-colors hover:bg-white/3 sm:px-5"
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/6 text-foreground">
        <Icone className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
        <span className="truncate text-[14.5px] font-medium">{investimento.name}</span>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground">
          <span>{subtitulo}</span>
          {recorrencia && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/6 px-2 py-0.5 text-[11.5px] text-foreground">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              {`${brlCurto(recorrencia.amount)} todo dia ${recorrencia.day}`}
            </span>
          )}
        </span>
      </span>
      <span className="flex flex-[0_1_160px] flex-col items-end gap-0.5">
        <span className="tabular-nums text-[15px]">{brl(resumo.valor)}</span>
        <span className={cn("tabular-nums text-xs", corDoSinal(resumo.rendimento))}>{rendimento}</span>
      </span>
      <span className="flex-[0_0_120px] text-right text-[12.5px]">
        <span className={atrasado ? "text-warning" : "text-muted-foreground"}>{atualizacao}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
    </Link>
  );
};
