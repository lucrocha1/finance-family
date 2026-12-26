import type { ReactNode } from "react";

/** No lugar do arquivo em tela cheia: ainda abrindo, ou o que deu errado. */
export const RecadoDoLeitor = ({ children }: { children: ReactNode }) => (
  <div role="status" className="flex min-h-60 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
    {children}
  </div>
);
