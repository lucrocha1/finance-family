import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useEnvioUnico } from "../hooks/useEnvioUnico";
import { situacaoDoDia, type Aula } from "../lib/dias";
import { resumoDasFaltas } from "../lib/faltas";
import { horarioDoDia } from "../lib/horario";
import {
  COR_DO_TOM,
  avisoDeFalta,
  botoesQueSobram,
  diaEMes,
  diaPorExtenso,
  enderecoDaTarefa,
  nomeDoDia,
  quandoHoje,
  type EntregaDaTela,
} from "../lib/tela";
import type { Falta, Materia, Semestre } from "../lib/tipos";
import { BarraDeFaltas } from "./BarraDeFaltas";

type Props = {
  semestre: Semestre;
  materias: Materia[];
  faltas: Falta[];
  entregas: EntregaDaTela[];
  hoje: string;
  onMarcar(dia: string, aulas: Aula[]): Promise<boolean>;
  onDesmarcar(ids: string[]): Promise<boolean>;
};

// O botão que aparece no lugar do tocado não pode levar o segundo toque de um toque duplo.
const PAUSA_APOS_O_TOQUE = 600; // ms

const chipHorario = "rounded-full bg-white/10 px-2.5 py-0.5 text-xs tabular-nums text-foreground";

// A noite de hoje: as aulas, o que vence e o registro de falta (sem tocar em nada, ele conta como presente).
export const HojeNaFaculdade = ({ semestre, materias, faltas, entregas, hoje, onMarcar, onDesmarcar }: Props) => {
  const situacao = situacaoDoDia(semestre, materias, hoje);
  const aulas = situacao.tipo === "aula" ? situacao.aulas : [];
  const deHoje = materias.filter((m) => aulas.some((a) => a.courseId === m.id));
  // Na ordem das aulas, não na da lista de matérias.
  deHoje.sort((a, b) => aulas.findIndex((x) => x.courseId === a.id) - aulas.findIndex((x) => x.courseId === b.id));
  const faltaDe = (a: Aula) => faltas.find((f) => f.day === hoje && f.course_id === a.courseId && f.starts_at === a.start);
  const marcadas = aulas.filter(faltaDe);
  const sobram = botoesQueSobram(aulas, marcadas);
  // Marcar e desfazer trocam os botões de lugar: até gravar, e por um instante, nenhum deles responde.
  const { enviando, enviar } = useEnvioUnico();
  const tocar = (gravar: () => Promise<boolean>) =>
    void enviar(async () => {
      const [gravou] = await Promise.all([gravar(), new Promise((pronto) => setTimeout(pronto, PAUSA_APOS_O_TOQUE))]);
      return gravou;
    });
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

      {marcadas.length > 0 && (
        <div role="status" className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-foreground">{avisoDeFalta(aulas, marcadas)}</span>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-full"
            disabled={enviando}
            onClick={() => tocar(() => onDesmarcar(marcadas.map((a) => faltaDe(a)!.id)))}
          >
            Desfazer
          </Button>
        </div>
      )}
      {sobram.length > 0 && (
        <div className={cn("space-y-2", marcadas.length === 0 && "mt-auto")}>
          <p className="text-sm text-muted-foreground">Você conta como presente. Só toque se faltar:</p>
          <div className="flex flex-wrap gap-2">
            {sobram.map((b) => (
              <Button
                key={b.rotulo}
                type="button"
                variant="outline"
                className="h-11 rounded-full"
                disabled={enviando}
                onClick={() => tocar(() => onMarcar(hoje, b.aulas))}
              >
                {b.rotulo}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
