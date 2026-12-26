import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { Janela } from "./Janela";

const PALAVRA = "APAGAR";
/** O que vai junto com o cofre. Nulo: não deu para contar. */
export type QuantosNoCofre = { logins: number | null; documentos: number | null };

const oQueSePerde = ({ logins, documentos }: QuantosNoCofre) => {
  const partes = ["o cofre"];
  if (logins !== 0) partes.push(logins === null ? "os logins" : `${logins} ${logins === 1 ? "login" : "logins"}`);
  if (documentos === 1) partes.push("1 documento com os arquivos dele");
  else if (documentos !== 0) partes.push(`${documentos ?? "os"} documentos com os arquivos deles`);
  const ultima = partes.length > 1 ? ` e ${partes.pop()}` : "";
  return `Isto apaga ${partes.join(", ")}${ultima}.`;
};

export const JanelaApagarCofre = ({
  onFechar,
  quantos,
  apagarCofre,
}: {
  onFechar: () => void;
  quantos: QuantosNoCofre;
  apagarCofre: UseCofreDaTela["apagarCofre"];
}) => {
  const id = useId();
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const pode = texto.trim() === PALAVRA && !ocupado;

  const apagar = async (e: FormEvent) => {
    e.preventDefault();
    if (!pode) return;
    setOcupado(true);
    const r = await apagarCofre();
    setOcupado(false);
    if (r === "erro") return void toast.error("Não deu para apagar. Tente de novo.");
    if (r === "incerto") return void toast.error("Não deu para saber se o cofre foi apagado. Confira quando a conexão voltar.");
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
