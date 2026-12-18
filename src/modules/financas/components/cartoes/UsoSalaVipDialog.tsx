import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { campo, campoBloco, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { usoSchema } from "@/modules/financas/lib/beneficios";

type UsoSalaVipDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hojeIso: string;
  onSalvar: (uso: { usado_em: string; lugar: string | null; convidados: number }) => Promise<boolean>;
};

// "Usei um acesso": data (hoje), lugar (opcional) e quantos convidados foram junto.
export const UsoSalaVipDialog = ({ open, onOpenChange, hojeIso, onSalvar }: UsoSalaVipDialogProps) => {
  const [data, setData] = useState(hojeIso);
  const [lugar, setLugar] = useState("");
  const [convidados, setConvidados] = useState("0");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setData(hojeIso);
    setLugar("");
    setConvidados("0");
    setErro(null);
  }, [open, hojeIso]);

  const salvar = async () => {
    const parsed = usoSchema.safeParse({ usado_em: data, lugar: lugar.trim() || null, convidados: Number(convidados || "0") });
    if (!parsed.success) {
      setErro(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setSalvando(true);
    const ok = await onSalvar({ usado_em: parsed.data.usado_em, lugar: parsed.data.lugar || null, convidados: parsed.data.convidados });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[420px] rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Usei um acesso</DialogTitle>
          <DialogDescription>Anota o uso da sala VIP para contar os acessos do ano.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className={campoBloco}>
            <Label htmlFor="uso-data" className={rotulo}>
              Data
            </Label>
            <Input id="uso-data" type="date" value={data} onChange={(event) => setData(event.target.value)} className={campo} />
          </div>
          <div className={campoBloco}>
            <Label htmlFor="uso-lugar" className={rotulo}>
              Lugar
            </Label>
            <Input id="uso-lugar" value={lugar} onChange={(event) => setLugar(event.target.value)} placeholder="Ex.: Guarulhos" maxLength={60} className={campo} />
          </div>
          <div className={campoBloco}>
            <Label htmlFor="uso-convidados" className={rotulo}>
              Convidados
            </Label>
            <Input
              id="uso-convidados"
              value={convidados}
              onChange={(event) => setConvidados(event.target.value.replace(/\D/g, "").slice(0, 2))}
              inputMode="numeric"
              className={campo}
            />
          </div>
          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>
        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void salvar()} disabled={salvando}>
            {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Salvar uso
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
