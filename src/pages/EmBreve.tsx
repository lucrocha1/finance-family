import { useLocation } from "react-router-dom";

import { findNavItem } from "@/components/layout/navigation";

// Tela das partes do Flow que ainda não existem: diz o que vai ter ali e em que fase do roteiro.
// O conteúdo vem do mapa (src/components/layout/navigation.ts).
const EmBrevePage = () => {
  const { pathname } = useLocation();
  const match = findNavItem(pathname);
  const item = match?.item;
  const Icon = item?.icon;

  return (
    <div className="flex min-h-[calc(100vh-10rem)] items-center justify-center">
      <section className="glass-card w-full max-w-lg rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/[0.06]">
              <Icon className="h-5 w-5 text-foreground" strokeWidth={1.6} aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            {match?.space && <p className="text-xs text-muted-foreground">{match.space.label}</p>}
            <h2 className="truncate text-2xl font-semibold text-foreground">{item?.label ?? "Em breve"}</h2>
          </div>
          {item && (
            <span className="ml-auto shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-foreground">
              Em breve
            </span>
          )}
        </div>

        {item?.planned && item.planned.length > 0 && (
          <div className="mt-6">
            <p className="text-sm font-medium text-foreground">O que vai ter aqui</p>
            <ul className="mt-3 space-y-2">
              {item.planned.map((line) => (
                <li key={line} className="flex gap-2.5 text-sm text-muted-foreground">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden="true" />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        )}

        {item?.phase && <p className="mt-6 text-xs text-faint">Fase {item.phase} do roteiro</p>}
      </section>
    </div>
  );
};

export default EmBrevePage;
