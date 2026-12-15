import { MARK, WORDMARK, type LogoDef } from "./flowPaths";

function Logo({ def, className }: { def: LogoDef; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${def.width} ${def.height}`}
      className={className}
      role="img"
      aria-label="Flow"
    >
      {def.paths.map((p, i) =>
        p.stroke ? (
          <path key={i} d={p.d} fill="none" stroke="currentColor" strokeWidth={p.stroke} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path key={i} d={p.d} fill="currentColor" />
        ),
      )}
    </svg>
  );
}

/** O nome "Flow" inteiro. A cor vem de `currentColor` (use `text-*`). */
export function FlowWordmark({ className }: { className?: string }) {
  return <Logo def={WORDMARK} className={className} />;
}

/** Só o F, para espaços pequenos (menu recolhido, ícone). */
export function FlowMark({ className }: { className?: string }) {
  return <Logo def={MARK} className={className} />;
}
