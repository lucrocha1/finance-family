import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";
import type { Aula } from "../lib/dias";
import { choques } from "../lib/horario";

type Coluna = { rotulo: string; hoje?: boolean; aulas: Aula[]; notas?: string[] };

// Numa coluna é tudo o mesmo dia: cada aula vira uma "matéria" de um bloco só para a conta de choque.
const emChoque = (aulas: Aula[]) =>
  new Set(
    choques(aulas.map((a, i) => ({ short_name: String(i), slots: [{ weekday: 1 as const, start: a.start, end: a.end }] })))
      .flat()
      .map((i) => aulas[Number(i)]),
  );

// A semana em tabela: uma coluna por dia e uma linha por horário de começo. Só ela rola para o lado no celular.
export const GradeDaSemana = ({ colunas }: { colunas: Coluna[] }) => {
  const horas = [...new Set(colunas.flatMap((c) => c.aulas.map((a) => a.start)))].sort();
  const choque = colunas.map((c) => emChoque(c.aulas));
  const quadro = useRef<HTMLDivElement>(null);
  const deHoje = colunas.find((c) => c.hoje)?.rotulo;
  // No celular o dia de hoje pode ficar fora da vista. Só o quadro rola: a página fica onde está. A coluna das horas
  // tem um vão de cada lado: sem descontar os dois, a segunda-feira abriria rolada.
  useEffect(() => {
    const dia = quadro.current?.querySelector<HTMLElement>('[aria-current="date"]');
    const horas = quadro.current?.querySelector<HTMLElement>("thead td");
    if (deHoje && dia && horas) quadro.current!.scrollLeft = dia.offsetLeft - horas.offsetWidth - 2 * horas.offsetLeft;
  }, [deHoje]);
  return (
    <div ref={quadro} className="min-w-0 overflow-x-auto">
      <table className="w-full table-fixed border-separate border-spacing-1.5 text-sm" style={{ minWidth: `${3.5 + colunas.length * 7.55}rem` }}>
        <thead>
          <tr>
            <td className="w-11" />
            {colunas.map((c) => (
              <th
                key={c.rotulo}
                scope="col"
                aria-current={c.hoje ? "date" : undefined}
                className={cn("text-left text-xs font-medium", c.hoje ? "text-foreground" : "text-muted-foreground")}
              >
                {c.rotulo}
                {c.hoje && <span className="ml-1 rounded-full bg-white/10 px-1.5 py-0.5">hoje</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {horas.map((hora) => (
            <tr key={hora}>
              <th scope="row" className="pt-3 text-left align-top text-xs font-normal tabular-nums text-muted-foreground">
                {hora}
              </th>
              {colunas.map((c, i) => {
                const aulas = c.aulas.filter((a) => a.start === hora);
                const bate = aulas.some((a) => choque[i].has(a));
                return (
                  <td
                    key={c.rotulo}
                    className={cn(
                      "h-20 rounded-lg border px-1.5 py-3 align-top text-[13px] font-medium leading-snug",
                      bate
                        ? "border-destructive/50 bg-destructive/10 text-destructive"
                        : cn(
                            c.hoje ? "border-white/25" : "border-white/8",
                            aulas.length ? cn("text-foreground", c.hoje ? "bg-white/10" : "bg-white/5") : "text-muted-foreground",
                          ),
                    )}
                  >
                    {/* Quebra só no espaço; a palavra maior que a coluna termina em reticências. */}
                    <div className="overflow-hidden text-ellipsis">
                      {aulas.length === 0 && "Livre"}
                      {aulas.map((a, j) => (
                        <span key={`${a.courseId} ${j}`}>
                          {j > 0 && " e "}
                          <span title={a.curto}>{a.curto}</span>
                        </span>
                      ))}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
          {colunas.some((c) => c.notas?.length) && (
            <tr>
              <td />
              {colunas.map((c) => (
                <td key={c.rotulo} className="align-top text-xs text-muted-foreground">
                  {c.notas?.map((nota, j) => (
                    <p key={j} className="break-words">
                      {nota}
                    </p>
                  ))}
                </td>
              ))}
            </tr>
          )}
        </tbody>
      </table>
      {horas.length === 0 && <p className="px-1.5 py-3 text-sm text-muted-foreground">Nenhuma aula com horário ainda.</p>}
    </div>
  );
};
