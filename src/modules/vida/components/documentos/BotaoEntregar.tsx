import { useEffect, useRef, useState } from "react";
import { Share } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";
import type { ArquivosDoDocumento } from "../../hooks/useArquivosDoDocumento";
import { entregar, paraEntregar } from "../../lib/arquivos";
import type { ArquivoGuardado } from "../../lib/cofre";

const TEXTO = { parado: "Baixar ou compartilhar", preparando: "Preparando…", toque: "Compartilhar agora" };

// No celular abre a folha de compartilhar; no computador, baixa. O sistema só abre a folha dentro de um toque: se
// buscar o que faltava demorou, o botão pede outro.
export const BotaoEntregar = ({
  documento,
  arquivos,
  abertos,
  curto = false,
}: {
  /** O nome do documento, para o nome do arquivo. */
  documento: string;
  arquivos: ArquivoGuardado[];
  abertos: ArquivosDoDocumento;
  /** No celular fica só o ícone, enquanto não há o que dizer. */
  curto?: boolean;
}) => {
  const [estado, setEstado] = useState<keyof typeof TEXTO>("parado");
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => void (vivo.current = false);
  }, []);

  const tocar = async () => {
    let todos = arquivos.map((a) => abertos.bytes(a.id));
    if (todos.some((b) => !b)) {
      setEstado("preparando");
      todos = await Promise.all(arquivos.map((a) => abertos.buscar(a.id)));
      // Trancou no caminho: nada sai.
      if (!vivo.current) return;
    }
    const files = arquivos.flatMap((a, i) => {
      const bytes = todos[i];
      return bytes ? [paraEntregar(documento, a, bytes)] : [];
    });
    if (files.length < arquivos.length) {
      setEstado("parado");
      return void toast.error("Não deu para buscar todos os arquivos. Tente de novo.");
    }
    const r = await entregar(files);
    if (!vivo.current) return;
    setEstado(r === "toque" ? "toque" : "parado");
    if (r === "erro") toast.error("Não deu para compartilhar. Tente de novo.");
  };

  return (
    <Button type="button" variant="outline" size="sm" disabled={estado === "preparando"} onClick={() => void tocar()}>
      <Share />
      <span className={cn(curto && estado === "parado" && "max-sm:sr-only")}>{TEXTO[estado]}</span>
    </Button>
  );
};
