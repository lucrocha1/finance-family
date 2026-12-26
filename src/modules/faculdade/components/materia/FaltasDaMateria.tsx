import { useState } from "react";
import { Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { limiteDeFaltas, resumoDasFaltas } from "../../lib/faltas";
import { COR_DO_TOM, diaEMes, faltasPorDia, textoDaNoite, textoDoLimite } from "../../lib/tela";
import type { Falta, Materia, Semestre } from "../../lib/tipos";
import { BarraDeFaltas } from "../BarraDeFaltas";
import { LimiteDeFaltas } from "./LimiteDeFaltas";
import { MarcarFaltaDialog } from "./MarcarFaltaDialog";

type Props = {
  semestre: Semestre;
  materia: Materia;
  /** As desta matéria. */
  faltas: Falta[];
  hoje: string;
  onMarcar(dia: string, comecos: string[]): Promise<boolean>;
  onApagar(ids: string[]): Promise<boolean>;
  onLimite(limite: number | null): Promise<boolean>;
};

export const FaltasDaMateria = ({ semestre, materia, faltas, hoje, onMarcar, onApagar, onLimite }: Props) => {
  const [marcando, setMarcando] = useState(false);
  // Um só para a lista: apagado um dia, o botão do seguinte sobe para o mesmo lugar.
  const apagando = useEnvioUnico();
  const resumo = resumoDasFaltas(materia, faltas.length);
  const trancada = materia.result === "trancada";

  return (
    <section aria-label="Faltas" className="glass min-w-0 space-y-3 rounded-2xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">Faltas</h3>
        {resumo.limite !== null && (
          <span className="text-sm tabular-nums text-muted-foreground">
            {resumo.faltas} de {resumo.limite}
          </span>
        )}
      </div>
      <div className="space-y-1">
        <p className={cn("text-xl font-semibold", resumo.tom === "normal" ? "text-foreground" : COR_DO_TOM[resumo.tom])}>{resumo.frase}</p>
        {resumo.noites !== null && <p className="text-sm text-muted-foreground">{textoDaNoite(materia.slots)}</p>}
      </div>
      <BarraDeFaltas resumo={resumo} />

      {faltas.length > 0 && (
        <ul>
          {faltasPorDia(faltas).map(({ dia, ids, texto }) => (
            <li key={dia} className="flex min-h-11 items-center justify-between gap-2 border-t border-white/6 text-sm text-foreground">
              <span>
                <span className="tabular-nums">{diaEMes(dia)}</span>
                {texto.slice(diaEMes(dia).length)}
              </span>
              {!trancada && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  aria-label={`Apagar a falta de ${diaEMes(dia)}`}
                  disabled={apagando.enviando}
                  onClick={() => void apagando.enviar(() => onApagar(ids))}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {!trancada && (
        <Button type="button" variant="outline" className="h-11 w-full rounded-full" onClick={() => setMarcando(true)}>
          Marcar falta em outro dia
        </Button>
      )}
      <LimiteDeFaltas
        limite={materia.absence_limit}
        daConta={limiteDeFaltas({ class_credits: materia.class_credits, absence_limit: null })}
        onSalvar={onLimite}
      />
      <p className="text-xs text-muted-foreground">{textoDoLimite(materia)}</p>

      <MarcarFaltaDialog
        aberta={marcando && !trancada}
        semestre={semestre}
        materia={materia}
        faltas={faltas}
        hoje={hoje}
        onMarcar={onMarcar}
        onFechar={() => setMarcando(false)}
      />
    </section>
  );
};
