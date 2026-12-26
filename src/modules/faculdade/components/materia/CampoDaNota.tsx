import { useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { lerNota, notaComVirgula } from "../../lib/tela";

type Props = { nome: string; nota: number | null; onLancar(nota: number | null): Promise<boolean> };

// Grava ao sair do campo ou no Enter. O que não gravou (torto ou recusado) continua escrito.
export const CampoDaNota = ({ nome, nota, onLancar }: Props) => {
  const [texto, setTexto] = useState<string | null>(null); // nulo: mostra a nota gravada
  const [problema, setProblema] = useState<string | null>(null);
  const aCaminho = useRef<string | null>(null);

  const confirmar = async () => {
    if (texto === null || texto === aCaminho.current) return;
    const lido = lerNota(texto);
    if ("problema" in lido) return setProblema(lido.problema);
    // Com um envio a caminho, a nota da tela ainda pode voltar atrás.
    if (lido.nota === nota && aCaminho.current === null) return setTexto(null);
    const enviado = texto;
    aCaminho.current = enviado;
    const salvou = await onLancar(lido.nota);
    if (aCaminho.current === enviado) aCaminho.current = null;
    if (salvou) setTexto((t) => (t === enviado ? null : t));
    else setProblema("Não salvou.");
  };

  return (
    <div className="space-y-1">
      <Input
        aria-label={`Nota de ${nome}`}
        aria-invalid={!!problema}
        inputMode="decimal"
        placeholder="—"
        value={texto ?? (nota === null ? "" : notaComVirgula(nota))}
        onChange={(e) => {
          setTexto(e.target.value);
          setProblema(null);
        }}
        onBlur={() => void confirmar()}
        onKeyDown={(e) => e.key === "Enter" && void confirmar()}
        className="h-11 w-20 text-sm tabular-nums text-foreground"
      />
      {problema && <p className="text-xs text-destructive">{problema}</p>}
    </div>
  );
};
