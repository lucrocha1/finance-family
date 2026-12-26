import { useRef, useState } from "react";
import { TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { EstadoDoProjeto } from "../hooks/useSemestre";

type Props = { projeto: EstadoDoProjeto; onLigar(): Promise<boolean>; onRetomar(): Promise<boolean> };

const SEM_APARECER = "As provas e entregas não aparecem em Tarefas enquanto o projeto estiver";
const AVISOS = {
  apagado: {
    texto:
      "O projeto ou um entregável deste semestre foi apagado em Tarefas. Criar de novo traz de volta o projeto, os entregáveis e as provas e trabalhos que valem nota; as entregas sem nota apagadas junto não voltam.",
    botao: "Criar de novo em Tarefas",
  },
  pausado: { texto: `${SEM_APARECER} pausado.`, botao: "Retomar" },
  concluido: { texto: `${SEM_APARECER} concluído.`, botao: "Reabrir" },
};

// O que mudou em Tarefas e pede uma ação dele. Quem decide se o concluído ainda importa é a tela.
export const AvisoDeTarefas = ({ projeto, onLigar, onRetomar }: Props) => {
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  if (projeto === "ok") return null;
  const { texto, botao } = AVISOS[projeto];
  const resolver = async () => {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    try {
      await (projeto === "apagado" ? onLigar() : onRetomar());
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };
  return (
    <div role="status" className="glass-inner flex flex-wrap items-center gap-3 rounded-lg p-4">
      <TriangleAlert aria-hidden="true" className="h-5 w-5 shrink-0 text-warning" />
      <p className="min-w-52 flex-1 text-sm text-foreground">{texto}</p>
      <Button type="button" variant="outline" className="h-11" disabled={enviando} onClick={() => void resolver()}>
        {botao}
      </Button>
    </div>
  );
};
