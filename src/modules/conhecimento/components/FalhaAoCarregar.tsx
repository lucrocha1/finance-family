import { useState } from "react";
import { TriangleAlert } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { Button } from "@/components/ui/button";

// As páginas não foram lidas. No lugar do vazio da tela, que pareceria dizer que não há nada guardado.
export function FalhaAoCarregar({ onTentar }: { onTentar(): Promise<void> }) {
  const [tentando, setTentando] = useState(false);
  const tentar = async () => {
    setTentando(true);
    try {
      await onTentar();
    } finally {
      setTentando(false);
    }
  };
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Não deu para carregar"
      description="Confira a internet e tente de novo."
      action={
        <Button className="rounded-full" disabled={tentando} onClick={() => void tentar()}>
          {tentando ? "Carregando…" : "Tentar de novo"}
        </Button>
      }
    />
  );
}
