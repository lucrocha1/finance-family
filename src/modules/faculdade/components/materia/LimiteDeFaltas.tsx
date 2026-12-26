import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { lerLimite } from "../../lib/tela";

type Props = { limite: number | null; daConta: number | null; onSalvar(limite: number | null): Promise<boolean> };

// "Mudar o limite": o que ele escreve vale no lugar da conta; vazio volta para ela.
export const LimiteDeFaltas = ({ limite, daConta, onSalvar }: Props) => {
  const [texto, setTexto] = useState<string | null>(null); // nulo: fechado
  const { enviando, enviar } = useEnvioUnico();

  if (texto === null) {
    return (
      <Button type="button" variant="ghost" className="h-11 rounded-full" onClick={() => setTexto(limite === null ? "" : String(limite))}>
        Mudar o limite
      </Button>
    );
  }

  const lido = lerLimite(texto);
  const salvar = async () => {
    if ("problema" in lido) return;
    if (await enviar(() => onSalvar(lido.limite))) setTexto(null);
  };
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        void salvar();
      }}
    >
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Limite de faltas
        <Input inputMode="numeric" placeholder={daConta === null ? undefined : String(daConta)} value={texto} onChange={(e) => setTexto(e.target.value)} className="h-11 text-sm text-foreground" />
      </label>
      {"problema" in lido && <p className="text-xs text-destructive">{lido.problema}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={() => setTexto(null)}>
          Cancelar
        </Button>
        <Button type="submit" className="h-11" disabled={"problema" in lido || enviando}>
          Salvar
        </Button>
      </div>
    </form>
  );
};
