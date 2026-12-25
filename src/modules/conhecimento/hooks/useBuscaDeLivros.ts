import { useCallback, useEffect, useRef, useState } from "react";

import { buscarLivros, type LivroAchado } from "../lib/openLibrary";

const MINIMO_DE_LETRAS = 3;
const ESPERA_MS = 400;
const LIMITE_MS = 10_000;

type Resposta = { q: string; estado: "pronto" | "erro"; livros: LivroAchado[] };

/** Busca enquanto a pessoa digita. Só vale a resposta do que está escrito agora. */
export function useBuscaDeLivros(q: string): {
  estado: "parado" | "buscando" | "pronto" | "erro";
  livros: LivroAchado[];
  tentarDeNovo(): void;
} {
  const busca = q.trim();
  const curta = Array.from(busca).length < MINIMO_DE_LETRAS;
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const semEspera = useRef(false);

  useEffect(() => {
    const espera = semEspera.current ? 0 : ESPERA_MS;
    semEspera.current = false;
    setResposta(null);
    if (curta) return;

    let vale = true;
    let limite: ReturnType<typeof setTimeout> | undefined;
    const controle = new AbortController();
    const buscar = async () => {
      // Passou do limite: cancelar faz o pedido falhar, e cai no erro.
      limite = setTimeout(() => controle.abort(), LIMITE_MS);
      try {
        const livros = await buscarLivros(busca, controle.signal);
        if (vale) setResposta({ q: busca, estado: "pronto", livros });
      } catch {
        if (vale) setResposta({ q: busca, estado: "erro", livros: [] });
      } finally {
        clearTimeout(limite);
      }
    };
    let atraso: ReturnType<typeof setTimeout> | undefined;
    if (espera) atraso = setTimeout(() => void buscar(), espera);
    else void buscar();

    return () => {
      vale = false;
      clearTimeout(atraso);
      clearTimeout(limite);
      controle.abort();
    };
  }, [busca, curta, tentativa]);

  const tentarDeNovo = useCallback(() => {
    semEspera.current = true;
    setTentativa((n) => n + 1);
  }, []);

  // Antes de o efeito rodar, a resposta guardada ainda pode ser a do texto anterior.
  const atual = !curta && resposta?.q === busca ? resposta : null;
  return {
    estado: curta ? "parado" : (atual?.estado ?? "buscando"),
    livros: atual?.livros ?? [],
    tentarDeNovo,
  };
}
