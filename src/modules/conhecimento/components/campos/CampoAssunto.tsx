import { useRef, useState } from "react";
import { Check } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { semAcento } from "../../lib/links";
import type { Assunto } from "../../lib/tipos";
import { CHIP, GATILHO, ITEM } from "./estilos";

const MAX_ASSUNTO = 40;
const VAZIO = <span className="text-faint">Vazio</span>;

export function CampoAssunto({
  valor,
  assuntos,
  onEscolher,
  onCriar,
}: {
  valor: string | null;
  assuntos: Assunto[];
  onEscolher(id: string | null): void;
  onCriar(nome: string): Promise<Assunto | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const emVoo = useRef(false);
  const atual = assuntos.find((a) => a.id === valor) ?? null;
  const q = busca.trim();
  const achados = q === "" ? assuntos : assuntos.filter((a) => semAcento(a.name).includes(semAcento(q)));
  const exato = assuntos.find((a) => a.name.toLowerCase() === q.toLowerCase()) ?? null;
  const podeCriar = q !== "" && q.length <= MAX_ASSUNTO && exato === null;

  const mudarAberto = (o: boolean) => {
    setAberto(o);
    if (!o) setBusca("");
  };
  const escolher = (id: string | null) => {
    mudarAberto(false);
    if (id !== valor) onEscolher(id);
  };
  const criar = async () => {
    if (!podeCriar || emVoo.current) return;
    emVoo.current = true;
    setCriando(true);
    try {
      const novo = await onCriar(q);
      if (novo) escolher(novo.id);
    } finally {
      emVoo.current = false;
      setCriando(false);
    }
  };

  return (
    <Popover open={aberto} onOpenChange={mudarAberto}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Assunto" className={GATILHO}>
          {atual ? <span className={CHIP}>{atual.name}</span> : VAZIO}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        <input
          aria-label="Buscar assunto"
          placeholder="Buscar ou criar"
          maxLength={MAX_ASSUNTO}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const escolhido = exato ?? (q !== "" ? achados[0] : undefined);
            if (escolhido) escolher(escolhido.id);
            else void criar();
          }}
          className="h-8 w-full rounded-md bg-white/4 px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
        />
        <div className="mt-1 flex max-h-60 flex-col overflow-y-auto">
          {achados.map((a) => (
            <button key={a.id} type="button" onClick={() => escolher(a.id)} className={ITEM}>
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              {a.id === valor && <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
            </button>
          ))}
          {podeCriar && (
            <button type="button" disabled={criando} onClick={() => void criar()} className={ITEM}>
              Criar «{q}»
            </button>
          )}
          {valor !== null && q === "" && (
            <button type="button" onClick={() => escolher(null)} className={cn(ITEM, "text-muted-foreground")}>
              Tirar o assunto
            </button>
          )}
          {achados.length === 0 && !podeCriar && <p className="px-2.5 py-2 text-xs text-muted-foreground">Nenhum assunto ainda.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
