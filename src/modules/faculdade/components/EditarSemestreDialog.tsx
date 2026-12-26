import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { problemaDoSemestre } from "../lib/montar";
import { LIMITES } from "../lib/tela";
import type { Semestre } from "../lib/tipos";
import { DiasSemAula } from "./DiasSemAula";

type Dados = Pick<Semestre, "name" | "starts_on" | "ends_on" | "days_off">;
type Props = { aberta: boolean; semestre: Semestre; onSalvar(d: Dados): Promise<boolean>; onFechar(): void };

const campo = "h-11 text-sm text-foreground";

// Só existe com a janela aberta: uma releitura no meio não apaga o que foi digitado.
const Corpo = ({ semestre, onSalvar, onFechar, mexeu }: Omit<Props, "aberta"> & { mexeu: () => void }) => {
  const [dados, setDados] = useState<Dados>(() => ({
    name: semestre.name,
    starts_on: semestre.starts_on,
    ends_on: semestre.ends_on,
    days_off: semestre.days_off,
  }));
  const mudar = (campos: Partial<Dados>) => setDados((d) => ({ ...d, ...campos }));
  const erro = problemaDoSemestre(dados);

  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const salvar = async () => {
    if (erro || enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    try {
      if (await onSalvar({ ...dados, name: dados.name.trim() })) onFechar();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-3" onChange={mexeu} onClick={(e) => (e.target as Element).closest("button") && mexeu()}>
      <label className="block space-y-1 text-xs text-muted-foreground">
        Nome do semestre
        <Input value={dados.name} maxLength={LIMITES.semestre} onChange={(e) => mudar({ name: e.target.value })} className={campo} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-xs text-muted-foreground">
          Começa em
          <Input type="date" value={dados.starts_on} onChange={(e) => mudar({ starts_on: e.target.value })} className={campo} />
        </label>
        <label className="block space-y-1 text-xs text-muted-foreground">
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
        <Button type="button" className="h-11" disabled={!!erro || enviando} onClick={() => void salvar()}>
          Salvar
        </Button>
      </DialogFooter>
    </div>
  );
};

export const EditarSemestreDialog = ({ aberta, onFechar, ...props }: Props) => {
  // Um toque fora não fecha a janela com algo digitado.
  const mexido = useRef(false);
  if (!aberta) mexido.current = false;
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent
        onInteractOutside={(e) => mexido.current && e.preventDefault()}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg [&>*]:min-w-0 [&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
      >
        <DialogHeader>
          <DialogTitle>Editar semestre</DialogTitle>
          <DialogDescription className="sr-only">Nome, começo, fim e dias sem aula.</DialogDescription>
        </DialogHeader>
        <Corpo {...props} onFechar={onFechar} mexeu={() => (mexido.current = true)} />
      </DialogContent>
    </Dialog>
  );
};
