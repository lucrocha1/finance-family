import { useMemo, useState } from "react";
import { MoreHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { useAssuntos } from "../hooks/useAssuntos";
import type { Pagina } from "../lib/tipos";
import { AssuntosDialog } from "./AssuntosDialog";

type Props = Pick<ReturnType<typeof useAssuntos>, "assuntos" | "renomear" | "apagar" | "reordenar"> & {
  /** Todas as páginas: o aviso de apagar conta as de qualquer tipo. */
  paginas: Pagina[];
};

// O "⋯" das telas, com a gestão dos assuntos.
export const MenuDeAssuntos = ({ paginas, assuntos, renomear, apagar, reordenar }: Props) => {
  const [aberto, setAberto] = useState(false);
  const paginasPorAssunto = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of paginas) if (p.subject_id) m.set(p.subject_id, (m.get(p.subject_id) ?? 0) + 1);
    return m;
  }, [paginas]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Mais opções">
            <MoreHorizontal aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setAberto(true)}>Assuntos</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AssuntosDialog
        aberto={aberto}
        onFechar={() => setAberto(false)}
        assuntos={assuntos}
        paginasPorAssunto={paginasPorAssunto}
        onRenomear={renomear}
        onReordenar={reordenar}
        onApagar={apagar}
      />
    </>
  );
};
