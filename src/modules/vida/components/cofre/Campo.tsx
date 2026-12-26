import { useId, type ReactNode } from "react";

export const ROTULO = "block text-xs font-medium text-muted-foreground";
/** Nada do cofre vai para o corretor, o preenchimento ou o gerenciador de senhas do navegador. */
// eslint-disable-next-line react-refresh/only-export-components
export const SEM_NAVEGADOR = {
  autoComplete: "off",
  autoCorrect: "off",
  spellCheck: false,
  "data-1p-ignore": "",
  "data-lpignore": "true",
  "data-gramm": "false",
};

/** O rótulo, o campo e, embaixo, o problema ou a dica. `children` recebe os ids para ligar os três. */
export const Campo = ({ rotulo, erro, dica, children }: { rotulo: string; erro?: string; dica?: string; children: (id: string, texto?: string) => ReactNode }) => {
  const id = useId();
  const texto = erro || dica ? `${id}-texto` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={ROTULO}>
        {rotulo}
      </label>
      {children(id, texto)}
      {texto && (
        <p id={texto} role={erro ? "alert" : undefined} className={`text-xs ${erro ? "text-destructive" : "text-muted-foreground"}`}>
          {erro || dica}
        </p>
      )}
    </div>
  );
};
