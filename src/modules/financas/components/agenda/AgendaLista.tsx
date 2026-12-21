import { GroupedList, type GroupedSection } from "@/components/base/GroupedList";
import type { Compromisso, GruposDaLista, ItemAgenda } from "@/modules/financas/lib/agenda";

import { AgendaLinha } from "./AgendaLinha";

type AgendaListaProps = {
  grupos: GruposDaLista;
  hojeIso: string;
  onAcao: (item: ItemAgenda) => void;
  onEditar: (c: Compromisso) => void;
};

// A aba Lista: Atrasados (de todos os meses) e, do mês visto, Hoje, Próximos 7 dias, Depois e os pagos (recolhidos).
// Atrasados e Hoje têm o botão à vista; nos outros grupos a linha inteira faz a ação.
export const AgendaLista = ({ grupos, hojeIso, onAcao, onEditar }: AgendaListaProps) => {
  const sections: GroupedSection<ItemAgenda & { comBotao: boolean }>[] = [
    { id: "atrasados", title: "Atrasados", tone: "destructive", items: grupos.atrasados.map((i) => ({ ...i, comBotao: true })) },
    { id: "hoje", title: "Hoje", items: grupos.hoje.map((i) => ({ ...i, comBotao: true })) },
    { id: "proximos7", title: "Próximos 7 dias", items: grupos.proximos7.map((i) => ({ ...i, comBotao: false })) },
    { id: "depois", title: "Depois", items: grupos.depois.map((i) => ({ ...i, comBotao: false })) },
    { id: "pagos", title: "Pagos e recebidos", collapsible: true, defaultCollapsed: true, items: grupos.pagos.map((i) => ({ ...i, comBotao: false })) },
  ];
  return (
    <GroupedList
      sections={sections}
      getKey={(i) => i.chave}
      renderItem={({ comBotao, ...item }) => (
        <AgendaLinha item={item} hojeIso={hojeIso} jeito="lista" comBotao={comBotao} onAcao={onAcao} onEditar={onEditar} />
      )}
    />
  );
};
