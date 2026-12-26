import { useState } from "react";

import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useEnvioUnico } from "../hooks/useEnvioUnico";
import { problemaDoSemestre } from "../lib/montar";
import { LIMITES } from "../lib/tela";
import type { Semestre } from "../lib/tipos";
import { DiasSemAula } from "./DiasSemAula";
import { Janela } from "./Janela";

type Dados = Pick<Semestre, "name" | "starts_on" | "ends_on" | "days_off">;
type Props = { aberta: boolean; semestre: Semestre; onSalvar(d: Dados): Promise<boolean>; onFechar(): void };

const campo = "h-11 text-sm text-foreground";

// Só existe com a janela aberta: uma releitura no meio não apaga o que foi digitado.
const Corpo = ({ semestre, onSalvar, onFechar }: Omit<Props, "aberta">) => {
  const [dados, setDados] = useState<Dados>(() => ({
    name: semestre.name,
    starts_on: semestre.starts_on,
    ends_on: semestre.ends_on,
    days_off: semestre.days_off,
  }));
  const mudar = (campos: Partial<Dados>) => setDados((d) => ({ ...d, ...campos }));
  const erro = problemaDoSemestre(dados);

  const { enviando, enviar } = useEnvioUnico();
  const salvar = () => {
    if (erro) return;
    void enviar(async () => {
      const salvou = await onSalvar({ ...dados, name: dados.name.trim() });
      if (salvou) onFechar();
      return salvou;
    });
  };

  return (
    <div className="space-y-3">
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Nome do semestre
        <Input value={dados.name} maxLength={LIMITES.semestre} onChange={(e) => mudar({ name: e.target.value })} className={campo} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Começa em
          <Input type="date" value={dados.starts_on} onChange={(e) => mudar({ starts_on: e.target.value })} className={campo} />
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Termina em
          <Input type="date" value={dados.ends_on} onChange={(e) => mudar({ ends_on: e.target.value })} className={campo} />
        </label>
      </div>
      <DiasSemAula dias={dados.days_off} onMudar={(days_off) => mudar({ days_off })} />
      {erro && (
        <p role="status" className="text-xs text-destructive">
          {erro}
        </p>
      )}
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="button" className="h-11" disabled={!!erro || enviando} onClick={salvar}>
          Salvar
        </Button>
      </DialogFooter>
    </div>
  );
};

export const EditarSemestreDialog = ({ aberta, onFechar, ...props }: Props) => (
  <Janela aberta={aberta} titulo="Editar semestre" descricao="Nome, começo, fim e dias sem aula." onFechar={onFechar} className="sm:max-w-lg">
    <Corpo {...props} onFechar={onFechar} />
  </Janela>
);
