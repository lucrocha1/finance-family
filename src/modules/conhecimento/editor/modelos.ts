import type { TipoDePagina } from "../lib/tipos";

/** O texto de uma página nova, por tipo (chamada 16), já na forma do contrato do Markdown. */
export const MODELO: Record<TipoDePagina, string> = {
  nota: "",
  conteudo: "> [!resumo]\n\n## O que ficou\n\n## Anotações",
  livro: "",
  frase: "",
};
