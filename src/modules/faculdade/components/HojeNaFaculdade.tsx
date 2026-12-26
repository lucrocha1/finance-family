import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { botoesDeFalta, situacaoDoDia, type Aula } from "../lib/dias";
import { resumoDasFaltas } from "../lib/faltas";
import { horarioDoDia } from "../lib/horario";
import { COR_DO_TOM, contar, diaEMes, diaPorExtenso, enderecoDaTarefa, nomeDoDia, quandoHoje, type EntregaDaTela } from "../lib/tela";
import type { Falta, Materia, Semestre } from "../lib/tipos";
import { BarraDeFaltas } from "./BarraDeFaltas";

type Props = {
  semestre: Semestre;
  materias: Materia[];
  faltas: Falta[];
  entregas: EntregaDaTela[];
  hoje: string;
  onMarcar(dia: string, aulas: Aula[]): void;
  onDesmarcar(ids: string[]): void;
};

const chipHorario = "rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-foreground";

// A noite de hoje: as aulas, o que vence e o registro de falta (sem tocar em nada, ele conta como presente).
export const HojeNaFaculdade = ({ semestre, materias, faltas, entregas, hoje, onMarcar, onDesmarcar }: Props) => {
  const situacao = situacaoDoDia(semestre, materias, hoje);
  const aulas = situacao.tipo === "aula" ? situacao.aulas : [];
  const deHoje = materias.filter((m) => aulas.some((a) => a.courseId === m.id));
  // Na ordem das aulas, não na da lista de matérias.
  deHoje.sort((a, b) => aulas.findIndex((x) => x.courseId === a.id) - aulas.findIndex((x) => x.courseId === b.id));
  const marcadas = faltas.filter((f) => f.day === hoje && aulas.some((a) => a.courseId === f.course_id && a.start === f.starts_at));
  const vencem = entregas.filter((e) => e.tarefa.due_date === hoje);

  const linhaDaMateria = (m: Materia) => {
    const delas = aulas.filter((a) => a.courseId === m.id);
    const quando = quandoHoje(delas);
    const resumo = resumoDasFaltas(m, faltas.filter((f) => f.course_id === m.id).length);
    return (
      <li key={m.id} className="space-y-2">
        <div>
          <Link to={`/fea/materias/${m.id}`} className="inline-flex min-h-11 items-center text-xl font-semibold leading-tight text-foreground">
            {m.name}
          </Link>
          <p className="text-sm text-muted-foreground">{m.class_code ? `Turma ${m.class_code} · ${quando}` : quando}</p>
        </div>
        <div className="glass-inner space-y-2 rounded-lg p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className={cn("text-sm font-medium", COR_DO_TOM[resumo.tom])}>{resumo.frase}</span>
            {resumo.limite !== null && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {resumo.faltas} de {resumo.limite} faltas
              </span>
            )}
          </div>
          <BarraDeFaltas resumo={resumo} />
        </div>
      </li>
    );
  };

  const semAula = () => {
    if (situacao.tipo === "antes") {
      return (
        <p className="text-base text-foreground">
          As aulas começam em {diaPorExtenso(semestre.starts_on)}, {situacao.dias === 1 ? "falta 1 dia" : `faltam ${situacao.dias} dias`}
        </p>
      );
    }
    if (situacao.tipo === "depois") {
      return <p className="text-base text-foreground">As aulas terminaram em {diaPorExtenso(semestre.ends_on)}</p>;
    }
    if (situacao.tipo !== "sem-aula") return null;
    const { motivo, proxima } = situacao;
    return (
      <div className="space-y-1">
        <p className="text-base text-foreground">{motivo ? `Hoje não tem aula: ${motivo}` : "Hoje não tem aula"}</p>
        {proxima && (
          <p className="text-sm text-muted-foreground">
            Próxima aula: {nomeDoDia(proxima.dia)}, {diaEMes(proxima.dia)} · {[...new Set(proxima.aulas.map((a) => a.curto))].join(" e ")}
          </p>
        )}
      </div>
    );
  };

  return (
    <section aria-label="Aula de hoje" className="glass flex min-w-0 flex-col gap-4 rounded-2xl p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Hoje · {nomeDoDia(hoje)}, {diaEMes(hoje)}
        </h3>
        {aulas.length > 0 && <span className={chipHorario}>{horarioDoDia(aulas)}</span>}
      </div>

      {aulas.length > 0 ? <ul className="space-y-4">{deHoje.map(linhaDaMateria)}</ul> : semAula()}

      {vencem.length > 0 && (
        <ul>
          {vencem.map(({ tarefa, selo }) => (
            <li key={tarefa.id}>
              <Link to={enderecoDaTarefa(tarefa)} className="flex min-h-11 items-center text-sm text-warning [overflow-wrap:anywhere]">
                {selo === "Prova" ? "Prova hoje" : "Entregar hoje"}: {tarefa.title}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {aulas.length > 0 &&
        (marcadas.length > 0 ? (
          <div role="status" className="mt-auto flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-foreground">Falta registrada: {contar(marcadas.length, "aula", "aulas")} de hoje.</span>
            <Button type="button" variant="outline" className="h-11 rounded-full" onClick={() => onDesmarcar(marcadas.map((f) => f.id))}>
              Desfazer
            </Button>
          </div>
        ) : (
          <div className="mt-auto space-y-2">
            <p className="text-sm text-muted-foreground">Você conta como presente. Só toque se faltar:</p>
            <div className="flex flex-wrap gap-2">
              {botoesDeFalta(aulas).map((b) => (
                <Button key={b.rotulo} type="button" variant="outline" className="h-11 rounded-full" onClick={() => onMarcar(hoje, b.aulas)}>
                  {b.rotulo}
                </Button>
              ))}
            </div>
          </div>
        ))}
    </section>
  );
};
