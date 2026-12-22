import { useCallback, useRef, useState } from "react";

import { livroRepetido, nomeDoLivro } from "../lib/livros";
import { baixarCapa, paginasDaEdicao, urlDaCapa, type LivroAchado } from "../lib/openLibrary";
import type { NovaPagina, Pagina, Status } from "../lib/tipos";
import { useArquivos } from "./useArquivos";

/** Quanto a pessoa espera, no total, pelas páginas da edição e pela cópia da capa. */
const LIMITE_MS = 8000;

const aoCancelar = (sinal: AbortSignal) =>
  new Promise<null>((ok) => sinal.addEventListener("abort", () => ok(null), { once: true }));

/** O livro nasce completo, numa gravação só: antes dela vêm as páginas da edição e a cópia da capa. */
export function useNovoLivro({ paginas, criar }: { paginas: Pagina[]; criar: (n: NovaPagina) => Promise<Pagina | null> }) {
  const { enviar, apagar } = useArquivos();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const emVoo = useRef(false);

  // Um livro de cada vez: o segundo clique chega antes de a tela desligar os botões.
  const umPorVez = useCallback(async (chave: string, tarefa: () => Promise<Pagina | null>) => {
    if (emVoo.current) return null;
    emVoo.current = true;
    setOcupado(chave);
    try {
      return await tarefa();
    } finally {
      emVoo.current = false;
      setOcupado(null);
    }
  }, []);

  /** O endereço da cópia no armazenamento do Flow, ou nulo se ela falhou ou não ficou pronta a tempo. */
  const copiarCapa = useCallback(
    async (capa: number, sinal: AbortSignal): Promise<string | null> => {
      const arquivo = await baixarCapa(capa, sinal);
      if (!arquivo || sinal.aborted) return null;
      // O envio não se cancela: passou do limite, o livro segue sem ele, e a cópia que chegar depois é apagada.
      const envio = enviar(arquivo, { avisar: false }).catch(() => null);
      const copia = await Promise.race([envio, aoCancelar(sinal)]);
      if (!copia) void envio.then((tarde) => (tarde ? apagar(tarde) : undefined));
      return copia;
    },
    [enviar, apagar],
  );

  const adicionar = useCallback(
    (l: LivroAchado, status: Status) =>
      umPorVez(l.chave, async () => {
        const repetido = livroRepetido(paginas, l);
        if (repetido) return repetido;
        const controle = new AbortController();
        const limite = setTimeout(() => controle.abort(), LIMITE_MS);
        const [daEdicao, copia] = await Promise.all([
          l.edicao ? paginasDaEdicao(l.edicao, controle.signal) : null,
          l.capa ? copiarCapa(l.capa, controle.signal) : null,
        ]);
        clearTimeout(limite);
        const novo = await criar({
          kind: "livro",
          title: (titulos) => nomeDoLivro(l.title, l.author, titulos),
          author: l.author,
          pages: daEdicao ?? l.paginas,
          cover: copia ?? (l.capa ? urlDaCapa(l.capa, "L") : null),
          status,
        });
        if (!novo && copia) void apagar(copia);
        return novo;
      }),
    [paginas, criar, umPorVez, copiarCapa, apagar],
  );

  const aMao = useCallback(
    (titulo: string, status: Status) =>
      umPorVez("a-mao", () => criar({ kind: "livro", title: (titulos) => nomeDoLivro(titulo, null, titulos), status })),
    [criar, umPorVez],
  );

  return { adicionar, aMao, ocupado };
}
