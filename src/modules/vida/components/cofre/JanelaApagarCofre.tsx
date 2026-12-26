import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { Janela } from "./Janela";

const PALAVRA = "APAGAR";
const oQueSePerde = (n: number) => (n === 0 ? "Isto apaga o cofre." : `Isto apaga o cofre e ${n} ${n === 1 ? "login" : "logins"}.`);

export const JanelaApagarCofre = ({
  onFechar,
  quantos,
  apagarCofre,
}: {
  onFechar: () => void;
  quantos: number;
  apagarCofre: () => Promise<boolean>;
}) => {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const pode = texto.trim() === PALAVRA && !ocupado;

  const apagar = async (e: FormEvent) => {
    e.preventDefault();
    if (!pode) return;
    setOcupado(true);
    const foi = await apagarCofre();
    setOcupado(false);
    if (!foi) return void toast.error("Não deu para apagar. Tente de novo.");
    toast.success("Cofre apagado.");
    onFechar();
  };

  return (
    <Janela titulo="Apagar o cofre e recomeçar" descricao="Para quando a senha e o código se perderam, ou alguém pode ter os dois." onFechar={onFechar}>
      <form onSubmit={(e) => void apagar(e)} className="space-y-4">
        <p className="text-sm">
          {oQueSePerde(quantos)} <span className="text-destructive">Não tem volta.</span>
        </p>
        <div className="space-y-1.5">
          <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
            Para confirmar, digite {PALAVRA}
          </label>
          <Input id={id} value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" autoCapitalize="characters" autoFocus />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={!pode} className="bg-destructive-strong text-white hover:bg-destructive-strong/90">
            Apagar o cofre
          </Button>
        </div>
      </form>
    </Janela>
  );
};
