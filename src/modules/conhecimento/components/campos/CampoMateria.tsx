import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { caminhoDoNo } from "../../lib/nomes";
import type { MateriaResumo } from "../../lib/tipos";
import { CHIP, GATILHO, GATILHO_DO_SELECT, OPCAO } from "./estilos";

const SEM = "sem";

export function CampoMateria({
  valor,
  materias,
  onEscolher,
}: {
  valor: string | null;
  materias: MateriaResumo[];
  onEscolher(id: string | null): void;
}) {
  const atual = materias.find((m) => m.id === valor) ?? null;
  return (
    // Uma linha só, para o rótulo ficar ao lado do chip: no celular o caminho até a matéria é só a seta.
    <div className="flex min-w-0 max-w-full items-center gap-1">
      <Select value={atual?.id ?? ""} onValueChange={(v) => onEscolher(v === SEM ? null : v)}>
        <SelectTrigger aria-label="Matéria" className={cn(GATILHO_DO_SELECT, "h-11 min-w-0 md:h-7")}>
          <SelectValue placeholder="Vazio">{atual ? <span className={CHIP}>{atual.short_name}</span> : null}</SelectValue>
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM} className={OPCAO}>
            Sem matéria
          </SelectItem>
          {materias.map((m) => (
            <SelectItem key={m.id} value={m.id} className={OPCAO}>
              {m.short_name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {atual && (
        <Link
          to={caminhoDoNo({ id: atual.id, kind: "materia" })}
          className={cn(GATILHO, "h-11 w-11 shrink-0 justify-center text-muted-foreground md:h-7 md:w-auto")}
        >
          <span className="sr-only md:not-sr-only">Abrir a matéria</span>
          <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" />
        </Link>
      )}
    </div>
  );
}
