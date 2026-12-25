import { useEffect, useId, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { erroNoTitulo } from "../lib/links";
import { ErroDoCampo } from "./campos/ErroDoCampo";
import { CAMPO } from "./campos/estilos";
import { useAlturaDoTexto } from "./campos/useAlturaDoTexto";

type Props = {
  titulo: string;
  /** "campo": o Nome da frase, numa linha dos campos. O destaque da página dela é a frase. */
  tamanho?: "grande" | "campo";
  /** Chegou de "Nova nota" / "Novo conteúdo": o título já vem em foco e selecionado. */
  foco: boolean;
  /** Devolve a mensagem de erro (nome repetido, sem internet) ou null. */
  onRenomear(titulo: string): Promise<string | null>;
};

// O título da página, editável no lugar (desenho, "A página" › Título). Grava no Enter ou ao sair do
// campo. O que não passa na regra do título não vai ao banco; o erro aparece embaixo, como o do banco.
// Grande, é o h2 da tela: o h1 é o título do app.
export function TituloDaPagina({ titulo, tamanho = "grande", foco, onRenomear }: Props) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const idDoErro = useId();
  // null = mostra o título da página; um texto = o que a pessoa está escrevendo e ainda não gravou.
  const [rascunho, setRascunhoNaTela] = useState<string | null>(null);
  const rascunhoAtual = useRef<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const emVoo = useRef(false);
  const valor = rascunho ?? titulo;

  const setRascunho = (v: string | null) => {
    rascunhoAtual.current = v;
    setRascunhoNaTela(v);
  };

  useEffect(() => {
    if (!foco) return;
    campo.current?.focus();
    campo.current?.select();
  }, [foco]);

  useAlturaDoTexto(campo, valor);

  const gravar = async () => {
    const atual = rascunhoAtual.current;
    if (atual === null) return;
    const novo = atual.trim();
    if (novo === titulo) {
      setRascunho(null);
      setErro(null);
      return;
    }
    const invalido = erroNoTitulo(novo);
    if (invalido) {
      setErro(invalido);
      return;
    }
    if (emVoo.current) return;
    emVoo.current = true;
    try {
      const falha = await onRenomear(novo);
      if (falha) setErro(falha);
      // Se a pessoa continuou escrevendo enquanto gravava, o que ela escreveu fica.
      else if (rascunhoAtual.current === atual) {
        setRascunho(null);
        setErro(null);
      }
    } finally {
      emVoo.current = false;
    }
  };

  const caixa = (
    <textarea
      ref={campo}
      aria-label={tamanho === "campo" ? "Nome" : "Título da página"}
      aria-invalid={erro !== null}
      aria-describedby={erro ? idDoErro : undefined}
      rows={1}
      maxLength={200}
      value={valor}
      placeholder="Sem título"
      onChange={(e) => {
        setRascunho(e.target.value.replace(/[\r\n]+/g, " "));
        if (erro) setErro(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          const atual = rascunhoAtual.current;
          void gravar();
          // Com erro na regra, o foco fica para corrigir; senão, sai do campo.
          if (atual === null || !erroNoTitulo(atual.trim())) e.currentTarget.blur();
        } else if (e.key === "Escape") {
          setRascunho(null);
          setErro(null);
          e.currentTarget.blur();
        }
      }}
      onBlur={() => void gravar()}
      className={cn(
        "block w-full resize-none overflow-hidden",
        tamanho === "campo"
          ? cn(CAMPO, "h-auto py-1 leading-5")
          : "bg-transparent p-0 text-2xl font-semibold leading-tight tracking-tight text-foreground outline-none placeholder:text-faint sm:text-3xl",
      )}
    />
  );

  if (tamanho === "campo") {
    return (
      <>
        {caixa}
        <ErroDoCampo id={idDoErro} erro={erro} />
      </>
    );
  }
  return (
    <div className="flex flex-col gap-1.5">
      <h2>{caixa}</h2>
      {erro && (
        <p id={idDoErro} role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
