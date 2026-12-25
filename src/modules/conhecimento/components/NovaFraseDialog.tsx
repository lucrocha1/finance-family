import { useRef, type RefObject } from "react";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/components/ui/sonner";
import type { DadosDaFrase } from "../lib/frases";
import type { Pagina } from "../lib/tipos";
import { FormularioDaFrase } from "./FormularioDaFrase";

type Props = {
  aberto: boolean;
  /** O botão que abre a janela: o foco volta para ele. */
  botao: RefObject<HTMLButtonElement>;
  paginas: Pagina[];
  onGuardar(d: DadosDaFrase): Promise<boolean>;
  onFechar(): void;
};

// A janela "Nova frase": o formulário sem origem escolhida. Guardar não a fecha (chamada 8), e como ela tampa a
// lista, um aviso diz que a frase entrou.
export function NovaFraseDialog({ aberto, botao, paginas, onGuardar, onFechar }: Props) {
  const guardando = useRef(false);
  // Fechar no meio da gravação levaria o que foi digitado, se ela falhasse.
  const fechar = () => {
    if (!guardando.current) onFechar();
  };
  const guardar = async (d: DadosDaFrase) => {
    guardando.current = true;
    try {
      const ok = await onGuardar(d);
      if (ok) toast.success("Frase guardada.");
      return ok;
    } finally {
      guardando.current = false;
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
      <DialogContent
        className="max-h-[90dvh] max-w-xl overflow-y-auto [&>*]:min-w-0"
        // Um toque fora sem querer levaria a frase: a janela só fecha no X, no Esc e no Cancelar.
        onInteractOutside={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          botao.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Nova frase</DialogTitle>
          <DialogDescription>Vira uma página própria. Dá para citar em qualquer outra.</DialogDescription>
        </DialogHeader>
        <FormularioDaFrase origem={null} fixa={false} emJanela paginas={paginas} onGuardar={guardar} onFechar={fechar} />
      </DialogContent>
    </Dialog>
  );
}
