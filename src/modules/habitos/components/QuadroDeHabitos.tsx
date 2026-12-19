import { KanbanBoard, type KanbanTone } from "@/components/base/KanbanBoard";
import { agruparDeHoje, situacaoDoDia } from "../lib/habitos";
import { SITUACAO_LABEL, type Habit, type HabitDay, type SituacaoDoDia } from "../lib/tipos";
import { HabitoCartao } from "./HabitoCartao";

const COLUNAS = ["a_fazer", "fazendo", "feito"] as const satisfies readonly SituacaoDoDia[];
const TOM_DA_COLUNA: Record<(typeof COLUNAS)[number], KanbanTone> = { a_fazer: "warning", fazendo: "data", feito: "success" };

export const QuadroDeHabitos = ({
  habitos,
  dias,
  hoje,
  onMarcar,
  onAbrir,
}: {
  habitos: Habit[];
  dias: HabitDay[];
  hoje: string;
  onMarcar: (h: Habit, situacao: SituacaoDoDia) => void;
  onAbrir: (h: Habit) => void;
}) => {
  const deHoje = agruparDeHoje(habitos, dias, hoje)
    .filter((g) => g.id !== "fora")
    .flatMap((g) => g.habitos);
  const colunas = COLUNAS.map((situacao) => ({
    id: situacao,
    title: SITUACAO_LABEL[situacao],
    tone: TOM_DA_COLUNA[situacao],
    items: deHoje.filter((h) => situacaoDoDia(h.id, dias, hoje) === situacao),
  }));

  return (
    <KanbanBoard
      aria-label="Quadro de hábitos"
      columns={colunas}
      getKey={(h) => h.id}
      onMove={(key, coluna) => {
        const h = deHoje.find((x) => x.id === key);
        if (h) onMarcar(h, coluna as SituacaoDoDia);
      }}
      renderCard={(h) => <HabitoCartao habito={h} situacao={situacaoDoDia(h.id, dias, hoje)} onAbrir={() => onAbrir(h)} />}
    />
  );
};
