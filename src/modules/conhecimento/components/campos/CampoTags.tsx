import { useState } from "react";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";
import { CHIP } from "./estilos";

const MAX_TAGS = 30;

/** Tag como o banco aceita: minúscula, sem # e sem espaço (vira hífen); / aninha. */
function normalizarTag(texto: string): string {
  return texto.toLowerCase().replace(/#/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
}

export function CampoTags({ tags, onGravar }: { tags: string[]; onGravar(tags: string[]): Promise<boolean> }) {
  const [rascunho, setRascunho] = useState("");

  const adicionar = () => {
    const tag = normalizarTag(rascunho);
    setRascunho("");
    if (tag === "" || tags.includes(tag) || tags.length >= MAX_TAGS) return;
    void onGravar([...tags, tag]);
  };

  return (
    <>
      {tags.map((t) => (
        <span key={t} className={cn(CHIP, "gap-1 pr-1")}>
          <span className="truncate">{t}</span>
          <button
            type="button"
            aria-label={`Tirar a tag ${t}`}
            onClick={() => void onGravar(tags.filter((x) => x !== t))}
            className="flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </span>
      ))}
      {tags.length < MAX_TAGS && (
        <input
          aria-label="Nova tag"
          value={rascunho}
          maxLength={60}
          placeholder={tags.length === 0 ? "Vazio" : "Adicionar"}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              adicionar();
            }
          }}
          onBlur={adicionar}
          className="h-7 min-w-24 flex-1 rounded-md bg-transparent px-1.5 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:bg-white/4"
        />
      )}
    </>
  );
}
