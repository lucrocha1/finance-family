import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

// A nota de um livro, de 1 a 5. Com `onMudar`, são cinco botões e tocar na estrela marcada tira a nota;
// sem, é só a leitura (e sem nota não aparece nada).

type Props = {
  valor: number | null;
  onMudar?: (valor: number | null) => void;
  className?: string;
};

const NOTAS = [1, 2, 3, 4, 5];

const Estrela = ({ cheia, className }: { cheia: boolean; className: string }) => (
  <Star aria-hidden="true" className={cn(className, cheia ? "fill-current text-foreground" : "text-faint")} />
);

export const Estrelas = ({ valor, onMudar, className }: Props) => {
  if (!onMudar) {
    if (valor === null) return null;
    return (
      <span role="img" aria-label={`Nota ${valor} de 5`} className={cn("inline-flex items-center gap-0.5 align-middle", className)}>
        {NOTAS.map((n) => (
          <Estrela key={n} cheia={n <= valor} className="size-3" />
        ))}
      </span>
    );
  }
  return (
    <div role="group" aria-label="Nota" className={cn("inline-flex items-center", className)}>
      {NOTAS.map((n) => (
        <button
          key={n}
          type="button"
          aria-label={n === 1 ? "1 estrela" : `${n} estrelas`}
          aria-pressed={n === valor}
          onClick={() => onMudar(n === valor ? null : n)}
          className="rounded-full p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Estrela cheia={valor !== null && n <= valor} className="size-5" />
        </button>
      ))}
    </div>
  );
};
