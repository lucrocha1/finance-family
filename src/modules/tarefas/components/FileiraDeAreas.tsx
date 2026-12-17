import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { enterQueConfirma } from "../lib/teclado";
import type { Area } from "../lib/tipos";

type Uso = { tarefas: number; projetos: number };

function textoDoUsoDaArea({ tarefas, projetos }: Uso): string {
  const partes: string[] = [];
  if (tarefas > 0) partes.push(`${tarefas} ${tarefas === 1 ? "tarefa" : "tarefas"}`);
  if (projetos > 0) partes.push(`${projetos} ${projetos === 1 ? "projeto" : "projetos"}`);
  if (partes.length === 0) return "Nenhuma tarefa ou projeto usa esta área.";
  const verbo = tarefas + projetos > 1 ? "ficam" : "fica";
  return `${partes.join(" e ")} ${verbo} sem área.`;
}

const pilula = "inline-flex min-h-11 shrink-0 items-center rounded-full px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-9 md:px-3.5";

const LinhaDeArea = ({
  area,
  primeira,
  ultima,
  onRenomear,
  onMover,
  onApagar,
}: {
  area: Area;
  primeira: boolean;
  ultima: boolean;
  onRenomear: (name: string) => Promise<void>;
  onMover: (delta: -1 | 1) => void;
  onApagar: () => void;
}) => {
  const [nome, setNome] = useState(area.name);
  const confirmar = async () => {
    const novo = nome.trim();
    if (!novo || novo === area.name) {
      setNome(area.name);
      return;
    }
    try {
      await onRenomear(novo);
    } catch {
      setNome(area.name);
    }
  };
  return (
    <li className="flex items-center gap-1">
      <Input
        aria-label={`Renomear ${area.name}`}
        value={nome}
        maxLength={40}
        onChange={(e) => setNome(e.target.value)}
        onBlur={() => void confirmar()}
        onKeyDown={(e) => {
          if (enterQueConfirma(e)) e.currentTarget.blur();
          if (e.key === "Escape") setNome(area.name);
        }}
        className="h-9"
      />
      <Button type="button" variant="ghost" size="icon" aria-label={`Subir ${area.name}`} disabled={primeira} onClick={() => onMover(-1)}>
        <ArrowUp className="h-4 w-4" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={`Descer ${area.name}`} disabled={ultima} onClick={() => onMover(1)}>
        <ArrowDown className="h-4 w-4" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label={`Apagar ${area.name}`} onClick={onApagar}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
};

export const FileiraDeAreas = ({
  areas,
  selecionada,
  onSelecionar,
  onCriar,
  onRenomear,
  onReordenar,
  onApagar,
  usoDaArea,
}: {
  areas: Area[];
  selecionada: string | null;
  onSelecionar: (id: string | null) => void;
  onCriar: (name: string) => Promise<unknown>;
  onRenomear: (id: string, name: string) => Promise<void>;
  onReordenar: (ids: string[]) => Promise<void>;
  onApagar: (id: string) => Promise<void>;
  usoDaArea: (id: string) => Uso;
}) => {
  const [nova, setNova] = useState("");
  const [apagando, setApagando] = useState<Area | null>(null);

  const criar = async () => {
    const nome = nova.trim();
    if (!nome) return;
    setNova("");
    try {
      await onCriar(nome);
    } catch {
      setNova(nome);
    }
  };

  const mover = (indice: number, delta: -1 | 1) => {
    const ids = areas.map((a) => a.id);
    const [id] = ids.splice(indice, 1);
    ids.splice(indice + delta, 0, id);
    void onReordenar(ids);
  };

  const classeDe = (ativa: boolean) =>
    cn(pilula, ativa ? "bg-white/10 text-foreground" : "bg-white/4 text-muted-foreground hover:text-foreground");

  return (
    <>
      <div role="group" aria-label="Áreas" className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1">
        <button type="button" aria-pressed={selecionada === null} onClick={() => onSelecionar(null)} className={classeDe(selecionada === null)}>
          Todas
        </button>
        {areas.map((a) => (
          <button key={a.id} type="button" aria-pressed={selecionada === a.id} onClick={() => onSelecionar(a.id)} className={classeDe(selecionada === a.id)}>
            {a.name}
          </button>
        ))}
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label="Editar áreas" className={classeDe(false)}>
              <Plus aria-hidden="true" className="h-4 w-4" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 space-y-3">
            <h3 className="text-sm font-semibold">Áreas</h3>
            {areas.length > 0 && (
              <ul className="space-y-2">
                {areas.map((a, i) => (
                  <LinhaDeArea
                    key={`${a.id}-${a.name}`}
                    area={a}
                    primeira={i === 0}
                    ultima={i === areas.length - 1}
                    onRenomear={(n) => onRenomear(a.id, n)}
                    onMover={(d) => mover(i, d)}
                    onApagar={() => setApagando(a)}
                  />
                ))}
              </ul>
            )}
            <Input
              aria-label="Nova área"
              placeholder="Nova área"
              value={nova}
              maxLength={40}
              onChange={(e) => setNova(e.target.value)}
              onKeyDown={(e) => {
                if (enterQueConfirma(e)) {
                  e.preventDefault();
                  void criar();
                }
              }}
            />
          </PopoverContent>
        </Popover>
      </div>

      <AlertDialog open={apagando !== null} onOpenChange={(o) => !o && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar a área {apagando?.name}?</AlertDialogTitle>
            <AlertDialogDescription>{apagando ? textoDoUsoDaArea(usoDaArea(apagando.id)) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                if (apagando) void onApagar(apagando.id);
                setApagando(null);
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
