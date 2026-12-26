import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { caminhoDoNo } from "../../lib/nomes";
import type { MateriaResumo } from "../../lib/tipos";
import { CHIP, GATILHO, GATILHO_DO_SELECT } from "./estilos";

const SEM = "sem";
// No celular a opção tem o tamanho de um toque.
const OPCAO = "min-h-11 md:min-h-0";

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
    <>
      <Select value={atual?.id ?? ""} onValueChange={(v) => onEscolher(v === SEM ? null : v)}>
        <SelectTrigger aria-label="Matéria" className={cn(GATILHO_DO_SELECT, "h-11 md:h-7")}>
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
        <Link to={caminhoDoNo({ id: atual.id, kind: "materia" })} className={cn(GATILHO, "h-11 text-muted-foreground md:h-7")}>
          Abrir a matéria
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      )}
    </>
  );
}
