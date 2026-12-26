import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { aulasDoDia, diasDaSemana } from "../lib/dias";
import { rotuloDaColuna, tituloDaSemana, type EntregaDaTela } from "../lib/tela";
import type { Materia, Semestre } from "../lib/tipos";
import { GradeDaSemana } from "./GradeDaSemana";

type Props = { semestre: Semestre; materias: Materia[]; entregas: EntregaDaTela[]; hoje: string };

export const SemanaDaFaculdade = ({ semestre, materias, entregas, hoje }: Props) => {
  const [semanas, setSemanas] = useState(0);
  const comSabado = materias.some((m) => m.result === "cursando" && m.slots.some((b) => b.weekday === 6));
  // Antes do começo das aulas, a de hoje viria vazia.
  const base = hoje < semestre.starts_on ? semestre.starts_on : hoje;
  const colunas = diasDaSemana(base, semanas, comSabado).map((dia) => ({
    dia,
    rotulo: rotuloDaColuna(dia),
    hoje: dia === hoje,
    aulas: aulasDoDia(semestre, materias, dia),
    notas: entregas
      .filter((e) => e.tarefa.due_date === dia)
      .map((e) => `${e.selo === "Prova" ? "Prova" : "Entregar"}: ${e.tarefa.title} · ${e.materia.short_name}`),
  }));
  const seta = (passo: number, rotulo: string, Icone: typeof ChevronLeft) => (
    <Button type="button" variant="ghost" size="icon" className="h-11 w-11" aria-label={rotulo} onClick={() => setSemanas((s) => s + passo)}>
      <Icone aria-hidden="true" />
    </Button>
  );

  return (
    <section aria-label="Semana" className="glass min-w-0 space-y-3 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[15px] font-semibold text-foreground">{tituloDaSemana(colunas.map((c) => c.dia))}</h3>
        <div className="flex shrink-0">
          {seta(-1, "Semana anterior", ChevronLeft)}
          {seta(1, "Próxima semana", ChevronRight)}
        </div>
      </div>
      {colunas.some((c) => c.aulas.length > 0) ? (
        <GradeDaSemana colunas={colunas} />
      ) : (
        // A grade vazia diria "nenhuma aula com horário", que não é o caso em férias.
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Sem aula nesta semana.</p>
          {colunas.flatMap((c) =>
            c.notas.map((nota, i) => (
              <p key={`${c.dia} ${i}`} className="break-words">
                {c.rotulo} · {nota}
              </p>
            )),
          )}
        </div>
      )}
    </section>
  );
};
