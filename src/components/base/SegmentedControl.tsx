import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SegmentedOption<T extends string> = { value: T; label: ReactNode };

// O tipo vem do `value` (o estado da tela); as opções e o onChange só o conferem.
type SegmentedControlProps<T extends string> = {
  value: T;
  onChange: (value: NoInfer<T>) => void;
  options: SegmentedOption<NoInfer<T>>[];
  /** "sm" dentro de um painel; "md" (padrão) no topo da tela. */
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
  /** Mostra a aba ativa sem deixar trocar (o tipo de uma transação na edição). */
  disabled?: boolean;
};

// Abas em pílula do design system: trilho branco 4%, aba ativa branco 10%.
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  size = "md",
  className,
  "aria-label": ariaLabel,
  disabled = false,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={ariaLabel} className={cn("inline-flex w-fit shrink-0 rounded-full bg-white/4 p-1", className)}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              "whitespace-nowrap rounded-full font-medium transition-colors",
              size === "sm" ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm",
              active ? "bg-white/10 text-foreground" : "text-muted-foreground enabled:hover:text-foreground",
              "disabled:cursor-not-allowed disabled:opacity-60",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
