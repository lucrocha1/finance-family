import type { NodeViewRenderer } from "@tiptap/core";
import type { lerCitacao } from "../lib/frases";
import { COR_COM_DESTINO, COR_SEM_DESTINO } from "./SugestaoDeLinks";

// A frase citada na tela (desenho de Livros e Frases, "O Markdown"): a frase entre aspas e a origem, lidas da
// lista de páginas. Corrigir a frase muda o bloco em todas as notas, sem mexer no texto de nenhuma.

export type OpcoesDaFraseCitada = {
  citacao: (titulo: string) => ReturnType<typeof lerCitacao>;
  abrir: (titulo: string) => void;
  /** As frases na tela; a tela chama cada uma de novo quando as páginas mudam. */
  citacoes: Set<() => void>;
};

const ORIGEM = "mt-1 text-xs";

export function vistaDaFraseCitada({ citacao, abrir, citacoes }: OpcoesDaFraseCitada): NodeViewRenderer {
  return ({ node: inicial }) => {
    let no = inicial;
    const nome = () => String(no.attrs.titulo ?? "").trim();

    const dom = document.createElement("div");
    dom.className = "glass-inner my-3 px-4 py-3";
    dom.setAttribute("data-frase-citada", "");
    const texto = document.createElement("div");
    const origem = document.createElement("div");
    dom.append(texto, origem);

    const desenhar = () => {
      const lida = citacao(nome());
      const frase = lida.tipo === "frase";
      // No bloco, só esta classe muda: as do editor (selecionado, seção fechada) também moram nele.
      dom.classList.toggle("cursor-pointer", lida.tipo !== "nada");
      if (frase) {
        texto.className = "whitespace-pre-wrap italic";
        texto.textContent = `“${lida.quote}”`;
        origem.className = `${ORIGEM} ${lida.origem ? "text-muted-foreground" : "text-faint"}`;
        origem.textContent = lida.origem ?? "Sem origem";
      } else {
        // O nome não é de uma frase: vale como um link para a outra página, ou sem destino.
        texto.className = lida.tipo === "pagina" ? COR_COM_DESTINO : COR_SEM_DESTINO;
        texto.textContent = lida.tipo === "pagina" ? lida.title : nome();
        origem.textContent = "";
      }
      origem.hidden = !frase;
    };

    // Sem destino não abre nada: o link comum criaria uma nota com o nome da frase apagada.
    dom.addEventListener("click", () => {
      if (citacao(nome()).tipo !== "nada") abrir(nome());
    });

    citacoes.add(desenhar);
    desenhar();
    return {
      dom,
      update: (novo) => {
        if (novo.type !== no.type) return false;
        no = novo;
        desenhar();
        return true;
      },
      ignoreMutation: () => true,
      destroy: () => {
        citacoes.delete(desenhar);
      },
    };
  };
}
