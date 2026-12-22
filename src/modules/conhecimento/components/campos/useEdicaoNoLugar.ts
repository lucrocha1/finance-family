import { useId, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";

import { enterQueConfirma } from "@/lib/teclado";

type Leitura<T> = { valor: T | null } | { erro: string };

type Opcoes<T> = {
  valor: T | null;
  /** O que está escrito no campo, como vai para o banco, ou por que não vale. */
  ler(campo: HTMLInputElement): Leitura<T>;
  onGravar(valor: T | null): Promise<boolean>;
};

// A edição no lugar de um campo da página: Enter ou sair grava, Esc desiste. O que não vale não é gravado e
// fica na tela com o erro. Com uma falha ao gravar, quem desfaz é a página: o campo só mostra o valor dela.
export function useEdicaoNoLugar<T extends string | number>({ valor, ler, onGravar }: Opcoes<T>) {
  // null = mostra o valor da página; um texto = o que a pessoa está escrevendo e ainda não gravou.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const idDoErro = useId();
  // Só a edição aberta grava: depois do Enter ou do Esc, o blur que ainda chega não faz nada.
  const aberta = useRef(false);
  const gravado = valor === null ? "" : String(valor);

  const abrir = () => {
    aberta.current = true;
  };
  const fechar = () => {
    aberta.current = false;
    setRascunho(null);
    setErro(null);
  };
  const gravar = (campo: HTMLInputElement) => {
    if (!aberta.current) return;
    // Uma data pela metade também tem valor vazio: só `badInput` a separa do campo que ninguém mexeu.
    if (campo.value === gravado && !campo.validity.badInput) {
      fechar();
      return;
    }
    const lido = ler(campo);
    if ("erro" in lido) {
      setErro(lido.erro);
      return;
    }
    fechar();
    if (lido.valor !== valor) void onGravar(lido.valor);
  };

  return {
    erro,
    idDoErro,
    campo: {
      value: rascunho ?? gravado,
      "aria-invalid": erro !== null,
      "aria-describedby": erro ? idDoErro : undefined,
      onFocus: abrir,
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        abrir();
        setRascunho(e.target.value);
        setErro(null);
      },
      onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
        if (enterQueConfirma(e)) {
          e.preventDefault();
          gravar(e.currentTarget);
          // Com erro, o foco fica para corrigir.
          if (!aberta.current) e.currentTarget.blur();
        } else if (e.key === "Escape") {
          fechar();
          // Uma data pela metade não muda o `value`, e o React não a apagaria.
          e.currentTarget.value = gravado;
          e.currentTarget.blur();
        }
      },
      onBlur: (e: FocusEvent<HTMLInputElement>) => gravar(e.currentTarget),
    },
  };
}
