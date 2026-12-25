import { getSchema, type JSONContent } from "@tiptap/core";
import { MarkdownManager } from "@tiptap/markdown";
import type { Schema } from "@tiptap/pm/model";
import { Lexer } from "marked";
import { comEscapesDoFlow } from "./escapes";
import { OPCOES_DO_MARKDOWN, SO_CRU, blocoCru, extensoesDoTexto } from "./extensoes";

// Ler e escrever o Markdown de uma página sem editor e sem DOM, com o mesmo esquema e as mesmas regras
// do editor. O editor deve abrir a página com `deMarkdown` (e não com `contentType: "markdown"`), para
// ter a mesma rede de segurança: um bloco que o esquema não aceita vira Markdown cru em vez de sumir.

type Motor = { esquema: Schema; md: MarkdownManager };
let motor: Motor | null = null;

function oMotor(): Motor {
  if (!motor) {
    const extensions = extensoesDoTexto();
    motor = {
      esquema: getSchema(extensions),
      md: comEscapesDoFlow(new MarkdownManager({ ...OPCOES_DO_MARKDOWN, extensions })),
    };
  }
  return motor;
}

const docVazio = (): JSONContent => ({ type: "doc", content: [{ type: "paragraph" }] });

/** O documento conferido pelo esquema (o mesmo JSON que o editor teria), ou null se não vale. */
function conferido(esquema: Schema, doc: JSONContent): JSONContent | null {
  try {
    const no = esquema.nodeFromJSON(doc);
    no.check();
    return no.toJSON() as JSONContent;
  } catch {
    return null;
  }
}

function temSoCru(no: JSONContent): boolean {
  return no.type === SO_CRU || (no.content ?? []).some(temSoCru);
}

function lido({ esquema, md }: Motor, texto: string): JSONContent | null {
  try {
    const doc = md.parse(texto);
    return temSoCru(doc) ? null : conferido(esquema, doc);
  } catch {
    return null;
  }
}

/**
 * Os blocos do texto, ou ele inteiro como um só: o marked lança erro numa citação (`> `) que tem uma
 * numerada recuada seguida de linha solta.
 */
function blocosDoTexto({ md }: Motor, texto: string): { type?: string; raw?: string }[] {
  try {
    return Lexer.lex(texto, md.instance.defaults);
  } catch {
    return [{ raw: texto }];
  }
}

/**
 * Bloco a bloco: o bloco que não dá para montar no esquema, ou que tem HTML ou [^nota] fora de um
 * parágrafo (o marcador SO_CRU), fica como Markdown cru, igual. Se nem assim o documento passa, o texto
 * inteiro fica cru: um texto com conteúdo nunca abre como página vazia (que seria gravada por cima dele).
 */
function porBlocos(m: Motor, texto: string): JSONContent {
  const blocos: JSONContent[] = [];
  for (const token of blocosDoTexto(m, texto)) {
    const raw = (token.raw ?? "").replace(/\n+$/, "");
    if (token.type === "space" || raw.trim() === "") continue;
    blocos.push(...(lido(m, raw)?.content ?? [blocoCru(raw)]));
  }
  return (
    conferido(m.esquema, { type: "doc", content: blocos }) ??
    (texto.trim() === "" ? docVazio() : { type: "doc", content: [blocoCru(texto)] })
  );
}

export function deMarkdown(texto: string): JSONContent {
  const m = oMotor();
  return lido(m, texto) ?? porBlocos(m, texto);
}

export function paraMarkdown(doc: JSONContent): string {
  return oMotor().md.serialize(doc);
}
