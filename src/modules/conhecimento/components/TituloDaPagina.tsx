import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

import { erroNoTitulo } from "../lib/links";

function ajustarAltura(el: HTMLTextAreaElement | null) {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

type Props = {
  titulo: string;
  /** Chegou de "Nova nota" / "Novo conteúdo": o título já vem em foco e selecionado. */
  foco: boolean;
  /** Devolve a mensagem de erro (nome repetido, sem internet) ou null. */
  onRenomear(titulo: string): Promise<string | null>;
};

// O título da página, editável no lugar (desenho, "A página" › Título). Grava no Enter ou ao sair do
// campo. O que não passa na regra do título não vai ao banco; o erro aparece embaixo, como o do banco.
// É o h2 da tela: o h1 é o título do app.
export function TituloDaPagina({ titulo, foco, onRenomear }: Props) {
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

  // A caixa cresce com o título (quebra em mais linhas, sem barra de rolagem), ao escrever e quando a
  // largura da tela muda.
  useLayoutEffect(() => ajustarAltura(campo.current), [valor]);
  useEffect(() => {
    const ajustar = () => ajustarAltura(campo.current);
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, []);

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

  return (
    <div className="flex flex-col gap-1.5">
      <h2>
        <textarea
          ref={campo}
          aria-label="Título da página"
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
          className="block w-full resize-none overflow-hidden bg-transparent p-0 text-2xl font-semibold leading-tight tracking-tight text-foreground outline-none placeholder:text-faint sm:text-3xl"
        />
      </h2>
      {erro && (
        <p id={idDoErro} role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}
