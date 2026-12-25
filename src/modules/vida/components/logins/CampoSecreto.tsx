import { forwardRef, type ComponentProps } from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// A senha de um login. Não é type="password" de propósito: o navegador ofereceria guardar cada uma no
// endereço do Flow. A máscara é do CSS, e os atributos pedem às extensões para não mexer.
export const CampoSecreto = forwardRef<HTMLInputElement, Omit<ComponentProps<typeof Input>, "type"> & { mostrar: boolean }>(
  ({ mostrar, className, ...props }, ref) => (
    <Input
      ref={ref}
      type="text"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      data-1p-ignore=""
      data-lpignore="true"
      data-gramm="false"
      className={cn("font-mono", !mostrar && "[-webkit-text-security:disc]", className)}
      {...props}
    />
  ),
);
CampoSecreto.displayName = "CampoSecreto";
