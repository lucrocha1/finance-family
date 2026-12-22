import { useState } from "react";
import { Check } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { filtrarPorTitulo } from "../../lib/links";
import { TIPO_LABEL } from "../../lib/nomes";
import type { Pagina } from "../../lib/tipos";
import { BUSCA, CHIP, GATILHO, ITEM } from "./estilos";

type Props = {
  valor: string | null;
  paginas: Pagina[];
  onEscolher(id: string | null): void;
};

// De onde veio a frase: um livro ou um conteúdo.
export function CampoOrigem({ valor, paginas, onEscolher }: Props) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  // Um conteúdo que virou nota continua valendo como origem, mas não é mais oferecido.
  const atual = paginas.find((p) => p.id === valor) ?? null;
  const achados = filtrarPorTitulo(paginas.filter((p) => p.kind === "livro" || p.kind === "conteudo"), busca);
  const buscando = busca.trim() !== "";

  const mudarAberto = (o: boolean) => {
    setAberto(o);
    if (!o) setBusca("");
  };
  const escolher = (id: string | null) => {
    mudarAberto(false);
    if (id !== valor) onEscolher(id);
  };

  return (
    <Popover open={aberto} onOpenChange={mudarAberto}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="De onde veio" className={GATILHO}>
          {atual ? (
            <span className={CHIP}>
              <span className="truncate">{atual.title}</span>
            </span>
          ) : (
            <span className="text-faint">Vazio</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1.5">
        <input
          aria-label="Buscar livro ou conteúdo"
          placeholder="Buscar livro ou conteúdo"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (buscando && achados[0]) escolher(achados[0].id);
          }}
          className={BUSCA}
        />
        <div className="mt-1 flex max-h-60 flex-col overflow-y-auto">
          {achados.map((p) => (
            <button key={p.id} type="button" onClick={() => escolher(p.id)} className={ITEM}>
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{TIPO_LABEL[p.kind]}</span>
              {p.id === valor && <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
            </button>
          ))}
          {valor !== null && !buscando && (
            <button type="button" onClick={() => escolher(null)} className={cn(ITEM, "text-muted-foreground")}>
              Tirar a origem
            </button>
          )}
          {achados.length === 0 && (
            <p className="px-2.5 py-2 text-xs text-muted-foreground">{buscando ? "Nada encontrado." : "Nenhum livro ou conteúdo ainda."}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
