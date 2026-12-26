import { Link } from "react-router-dom";

import { cn } from "@/lib/utils";
import { useTelaMenorQue } from "../hooks/useTelaMenorQue";
import { resumoDasFaltas } from "../lib/faltas";
import { mediaAteAgora, precisaTirar, type OQueFalta } from "../lib/medias";
import { COR_DO_TOM, contar, diaEMes, diasDaMateria, notaComVirgula, type EntregaDaTela } from "../lib/tela";
import type { Avaliacao, Falta, Materia } from "../lib/tipos";
import { BarraDeFaltas } from "./BarraDeFaltas";

type Props = { materias: Materia[]; faltas: Falta[]; avaliacoes: Avaliacao[]; entregas: EntregaDaTela[]; hoje: string };

const Precisa = ({ o }: { o: OQueFalta }) => {
  if (o.tipo === "passou") return <span className="text-success">Já passou por nota</span>;
  if (o.tipo === "recuperacao") return <span className="text-destructive">Só com a recuperação</span>;
  if (o.tipo === "fechou") {
    return <span className={o.passa ? "text-success" : "text-destructive"}>Fechou em {notaComVirgula(o.media)}</span>;
  }
  return <span className={cn("tabular-nums", o.nota > 5 && "text-warning")}>{notaComVirgula(o.nota)}</span>;
};

const COLUNAS = ["Faltas", "Nota até agora", "Precisa tirar", "Próxima data"];

// Com o menu aberto, abaixo disto os títulos das colunas encavalam.
const LARGURA_DA_TABELA = 1024; // px

// Uma linha por matéria (em tela estreita, um cartão); as trancadas vão para o fim, apagadas.
export const TabelaDeMaterias = ({ materias, faltas, avaliacoes, entregas, hoje }: Props) => {
  const estreita = useTelaMenorQue(LARGURA_DA_TABELA);
  const trancada = (m: Materia) => m.result === "trancada";
  const linhas = [...materias]
    .sort((a, b) => Number(trancada(a)) - Number(trancada(b)))
    .map((m) => {
      const dela = avaliacoes.filter((a) => a.course_id === m.id);
      const resumo = resumoDasFaltas(m, faltas.filter((f) => f.course_id === m.id).length);
      const media = mediaAteAgora(dela);
      const proxima = entregas.find((e) => e.materia.id === m.id && e.tarefa.due_date >= hoje);
      const creditos = contar(m.class_credits + m.work_credits, "crédito", "créditos");
      return {
        materia: m,
        sobre: [m.code, diasDaMateria(m.slots), creditos].filter(Boolean).join(" · "),
        celulas: [
          <div className="space-y-1.5">
            <BarraDeFaltas resumo={resumo} />
            <p className={cn("text-xs", COR_DO_TOM[resumo.tom])}>{resumo.curto}</p>
          </div>,
          <span className={cn("tabular-nums", media === null ? "text-muted-foreground" : media < 5 && "text-warning")}>
            {media === null ? "—" : notaComVirgula(media)}
          </span>,
          trancada(m) ? <span>—</span> : <Precisa o={precisaTirar(dela)} />,
          proxima ? (
            <span>
              <span className="tabular-nums">{diaEMes(proxima.tarefa.due_date)}</span>{" "}
              <span className="text-xs text-muted-foreground">{proxima.selo}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
        ],
      };
    });

  const selo = <span className="ml-2 rounded-full bg-white/8 px-2 py-0.5 text-xs font-normal text-muted-foreground">Trancada</span>;

  return (
    <section aria-label="Matérias" className="glass min-w-0 rounded-2xl p-3">
      <h3 className="px-2 py-2 text-[15px] font-semibold text-foreground">Matérias</h3>
      {linhas.length === 0 ? (
        <p className="px-2 pb-2 text-sm text-muted-foreground">Nenhuma matéria neste semestre.</p>
      ) : estreita ? (
        <ul className="space-y-2">
          {linhas.map(({ materia, sobre, celulas }) => (
            <li key={materia.id}>
              <Link
                to={`/fea/materias/${materia.id}`}
                className={cn("glass-inner block space-y-3 rounded-lg p-3 text-sm text-foreground", trancada(materia) && "opacity-60")}
              >
                <div className="break-words">
                  <span className="font-medium">{materia.name}</span>
                  {trancada(materia) && selo}
                  <p className="text-xs text-muted-foreground">{sobre}</p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {celulas.map((celula, i) => (
                    <div key={COLUNAS[i]} className={cn(i === 0 && "col-span-2")}>
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{COLUNAS[i]}</p>
                      {celula}
                    </div>
                  ))}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr>
              {["Matéria", ...COLUNAS].map((c, i) => (
                <th
                  key={c}
                  scope="col"
                  className={cn(
                    "border-b border-white/8 px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                    i === 0 && "w-[32%]",
                    i === 1 && "w-[25%]",
                  )}
                >
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ materia, sobre, celulas }) => (
              <tr key={materia.id} className={cn("border-b border-white/6 last:border-0", trancada(materia) && "opacity-60")}>
                <th scope="row" className="break-words px-2 py-2 text-left font-normal">
                  {/* O alvo do toque é o bloco todo, com as duas linhas juntas. */}
                  <div className="relative flex min-h-11 flex-col justify-center">
                    <div>
                      <Link to={`/fea/materias/${materia.id}`} className="font-medium text-foreground after:absolute after:inset-0">
                        {materia.name}
                      </Link>
                      {trancada(materia) && selo}
                    </div>
                    <p className="text-xs text-muted-foreground">{sobre}</p>
                  </div>
                </th>
                {celulas.map((celula, i) => (
                  <td key={COLUNAS[i]} className="break-words px-2 py-2 text-foreground">
                    {celula}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};
