import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import { textoDosDias } from "../lib/dias";
import { agruparDeHoje, situacaoDoDia } from "../lib/habitos";
import type { Habit, HabitDay, SituacaoDoDia } from "../lib/tipos";
import { HabitoLinha } from "./HabitoLinha";

export const ListaDeHabitos = ({
  habitos,
  dias,
  hoje,
  infoDe,
  onMarcar,
  onAbrir,
  onMeditar,
  onAnotar,
}: {
  habitos: Habit[];
  dias: HabitDay[];
  hoje: string;
  /** Texto curto embaixo do nome nos hábitos de hoje. */
  infoDe?: (h: Habit) => string | null;
  onMarcar: (h: Habit, situacao: SituacaoDoDia) => void;
  onAbrir: (h: Habit) => void;
  onMeditar?: (h: Habit) => void;
  onAnotar?: (h: Habit) => void;
}) => {
  const secoes: GroupedSection<Habit>[] = agruparDeHoje(habitos, dias, hoje).map((g) => ({
    id: g.id,
    title: g.titulo,
    items: g.habitos,
    count: g.id === "fora" ? undefined : `${g.feitos}/${g.habitos.length}`,
  }));
  const infoDaLinha = (h: Habit, fora: boolean) => (fora ? textoDosDias(h.weekdays) : (infoDe?.(h) ?? null));
  const foraIds = new Set(secoes.find((s) => s.id === "fora")?.items.map((h) => h.id));

  return (
    <GroupedList
      sections={secoes}
      getKey={(h) => h.id}
      renderItem={(h) => {
        const situacao = situacaoDoDia(h.id, dias, hoje);
        return (
          <HabitoLinha
            habito={h}
            situacao={situacao}
            info={infoDaLinha(h, foraIds.has(h.id))}
            onAlternar={() => onMarcar(h, situacao === "feito" ? "a_fazer" : "feito")}
            onAbrir={() => onAbrir(h)}
            onMeditar={onMeditar && (() => onMeditar(h))}
            onAnotar={onAnotar && (() => onAnotar(h))}
          />
        );
      }}
    />
  );
};
