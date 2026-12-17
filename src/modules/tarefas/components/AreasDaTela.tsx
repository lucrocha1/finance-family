import type { useAreas } from "../hooks/useAreas";
import type { Project, Task } from "../lib/tipos";
import { FileiraDeAreas } from "./FileiraDeAreas";

// A fileira de áreas de Tarefas e de Projetos. Apagar uma área conta o que fica sem ela: as tarefas soltas
// (as de projeto seguem a área do projeto) e os projetos. Depois de apagar, `onApagou` relê o que o banco mudou.
export const AreasDaTela = ({
  api,
  selecionada,
  onSelecionar,
  tarefas,
  projetos,
  onApagou,
}: {
  api: ReturnType<typeof useAreas>;
  selecionada: string | null;
  onSelecionar: (id: string | null) => void;
  tarefas: Task[];
  projetos: Project[];
  onApagou: () => void;
}) => (
  <FileiraDeAreas
    areas={api.areas}
    selecionada={selecionada}
    onSelecionar={onSelecionar}
    onCriar={api.criar}
    onRenomear={api.renomear}
    onReordenar={api.reordenar}
    onApagar={async (id) => {
      await api.apagar(id);
      onApagou();
    }}
    usoDaArea={(id) => ({
      tarefas: tarefas.filter((t) => !t.project_id && t.area_id === id).length,
      projetos: projetos.filter((p) => p.area_id === id).length,
    })}
  />
);
