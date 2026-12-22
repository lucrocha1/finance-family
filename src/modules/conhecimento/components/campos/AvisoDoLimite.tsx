import { cn } from "@/lib/utils";
import { MAX_FRASE } from "../../lib/limites";

/** Faltando isto, a conta aparece. */
const PERTO = 200;
const maximo = MAX_FRASE.toLocaleString("pt-BR");

// Quanto falta para o limite da frase. Conta como o campo: é ele que para de aceitar, e o que se cola acima do
// limite é cortado sem avisar. Só o limite é lido em voz alta; a conta mudaria a cada letra.
export function AvisoDoLimite({ texto }: { texto: string }) {
  const cheio = texto.length >= MAX_FRASE;
  const perto = !cheio && texto.length > MAX_FRASE - PERTO;
  return (
    <div className="text-xs">
      <p role="status" className={cn("text-warning", cheio && "mt-1.5")}>
        {cheio ? `Limite de ${maximo} caracteres: o que passar disso não entra.` : null}
      </p>
      {perto && (
        <p className="mt-1.5 text-muted-foreground">
          {texto.length.toLocaleString("pt-BR")} de {maximo} caracteres
        </p>
      )}
    </div>
  );
}
