import { forwardRef, useId, type ReactNode } from "react";

import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";

// A senha do cofre é a única que o navegador pode guardar (é o que deixa o iPhone preencher com o Face ID).
// O usuário escondido a separa da senha de entrar no Flow, que é do mesmo endereço. Um por formulário.
export const UsuarioDoCofre = () => {
  const { user } = useAuth();
  return (
    <input
      type="text"
      name="username"
      autoComplete="username"
      value={`cofre:${user?.email ?? ""}`}
      readOnly
      tabIndex={-1}
      aria-hidden="true"
      className="sr-only"
    />
  );
};

export const CampoDaSenhaDoCofre = forwardRef<
  HTMLInputElement,
  {
    rotulo: string;
    valor: string;
    onChange: (valor: string) => void;
    /** A senha que já existe, ou uma que está nascendo. */
    tipo: "atual" | "nova";
    autoFocus?: boolean;
    erro?: string | null;
    dica?: ReactNode;
  }
>(({ rotulo, valor, onChange, tipo, autoFocus, erro, dica }, ref) => {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
        {rotulo}
      </label>
      <Input
        ref={ref}
        id={id}
        type="password"
        autoComplete={tipo === "nova" ? "new-password" : "current-password"}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        aria-invalid={!!erro}
        aria-describedby={erro || dica ? `${id}-texto` : undefined}
      />
      {(erro || dica) && (
        <p id={`${id}-texto`} role={erro ? "alert" : undefined} className={`text-xs ${erro ? "text-destructive" : "text-muted-foreground"}`}>
          {erro || dica}
        </p>
      )}
    </div>
  );
});
CampoDaSenhaDoCofre.displayName = "CampoDaSenhaDoCofre";
