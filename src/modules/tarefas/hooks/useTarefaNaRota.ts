import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

// Marca no histórico: este passo foi aberto de dentro do app (clicando numa tarefa), não por um link.
const MARCA = "tarefaAbertaNoApp";

// A tarefa aberta no painel mora no endereço (?tarefa=<id>), para dar para mandar o link.
// Abrir de dentro do app entra no histórico com a marca; fechar volta esse passo (Voltar não cai numa
// cópia da tela). Aberta por um link, fechar só tira o parâmetro e mantém os outros.
export function useTarefaNaRota() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const aberta = params.get("tarefa");
  const doApp = (location.state as Record<string, unknown> | null)?.[MARCA] === true;
  // Um segundo fechar antes de o Voltar chegar não pode voltar dois passos. Chegou noutro passo (ou de
  // novo neste, pelo Avançar do navegador): fechar volta a valer.
  const voltouDe = useRef<string | null>(null);
  useEffect(() => {
    voltouDe.current = null;
  }, [location.key]);

  const abrir = useCallback(
    (id: string) =>
      setParams(
        (atual) => {
          const novo = new URLSearchParams(atual);
          novo.set("tarefa", id);
          return novo;
        },
        // Trocar de tarefa com o painel aberto não cria outro passo: fica o do primeiro abrir.
        aberta ? { replace: true, state: location.state } : { state: { [MARCA]: true } },
      ),
    [setParams, aberta, location.state],
  );

  // Tira o parâmetro sem mexer no histórico (link para tarefa que não existe, por exemplo).
  const tirar = useCallback(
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

  const fechar = useCallback(() => {
    if (!doApp) return tirar();
    if (voltouDe.current === location.key) return;
    voltouDe.current = location.key;
    navigate(-1);
  }, [doApp, tirar, location.key, navigate]);

  return { aberta, abrir, fechar, tirar };
}
