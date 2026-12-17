import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

// A tarefa aberta no painel mora no endereço (?tarefa=<id>), para dar para mandar o link.
// Abrir entra no histórico (Voltar fecha o painel); fechar só tira o parâmetro e mantém os outros.
export function useTarefaNaRota() {
  const [params, setParams] = useSearchParams();
  const aberta = params.get("tarefa");

  const abrir = useCallback(
    (id: string) =>
      setParams((atual) => {
        const novo = new URLSearchParams(atual);
        novo.set("tarefa", id);
        return novo;
      }),
    [setParams],
  );

  const fechar = useCallback(
    () =>
      setParams(
        (atual) => {
          const novo = new URLSearchParams(atual);
          novo.delete("tarefa");
          return novo;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { aberta, abrir, fechar };
}
