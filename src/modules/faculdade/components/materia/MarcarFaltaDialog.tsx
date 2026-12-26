import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { aulasParaMarcar, ehDiaDaMateria } from "../../lib/tela";
import type { Falta, Materia, Semestre } from "../../lib/tipos";
import { Janela } from "../Janela";

type Props = {
  aberta: boolean;
  semestre: Semestre;
  materia: Materia;
  /** As desta matéria. */
  faltas: Falta[];
  hoje: string;
  onMarcar(dia: string, comecos: string[]): Promise<boolean>;
  onFechar(): void;
};

const Corpo = ({ semestre, materia, faltas, hoje, onMarcar, onFechar }: Omit<Props, "aberta">) => {
  const [dia, setDia] = useState(hoje);
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const { enviando, enviar } = useEnvioUnico();

  const aulas = dia ? aulasParaMarcar(materia.slots, dia) : [];
  const marcada = (start: string) => faltas.some((f) => f.day === dia && f.starts_at === start);
  const novas = escolhidas.filter((start) => !marcada(start));

  const salvar = async () => {
    if (!novas.length) return;
    if (await enviar(() => onMarcar(dia, novas))) onFechar();
  };

  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Dia
        <Input
          type="date"
          value={dia}
          onChange={(e) => {
            setDia(e.target.value);
            setEscolhidas([]);
          }}
          className="h-11 text-sm text-foreground"
        />
      </label>
      {dia && !ehDiaDaMateria(semestre, materia, dia) && <p className="text-sm text-warning">Não é dia de aula desta matéria.</p>}
      {materia.slots.length === 0 && (
        <p className="text-sm text-muted-foreground">Esta matéria não tem horário. Acrescente em Editar, no menu dela.</p>
      )}
      <div role="group" aria-label="Aulas">
        {aulas.map(({ start, end }) => (
          <label key={start} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
            <input
              type="checkbox"
              checked={marcada(start) || escolhidas.includes(start)}
              disabled={marcada(start)}
              onChange={(e) => setEscolhidas(e.target.checked ? [...escolhidas, start] : escolhidas.filter((x) => x !== start))}
              className="h-[18px] w-[18px] accent-primary"
            />
            {`${start} às ${end}${marcada(start) ? " · já marcada" : ""}`}
          </label>
        ))}
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="button" className="h-11" disabled={!novas.length || enviando} onClick={() => void salvar()}>
          Marcar falta
        </Button>
      </DialogFooter>
    </div>
  );
};

export const MarcarFaltaDialog = ({ aberta, onFechar, ...props }: Props) => (
  <Janela aberta={aberta} titulo="Marcar falta" descricao="O dia e as aulas que você perdeu." onFechar={onFechar}>
    <Corpo {...props} onFechar={onFechar} />
  </Janela>
);
