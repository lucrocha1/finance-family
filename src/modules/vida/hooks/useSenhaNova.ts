import { useState } from "react";

import { problemaDaSenha } from "../lib/cofre";

/** A senha nova do cofre, digitada duas vezes (criar, trocar e recuperar). */
export function useSenhaNova() {
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erros, setErros] = useState<{ senha?: string | null; repetida?: string | null }>({});

  /** Devolve a senha se ela serve; senão mostra o que falta. */
  const conferir = (): string | null => {
    const problema = problemaDaSenha(senha);
    const diferente = !problema && senha.normalize("NFC") !== repetida.normalize("NFC") ? "As duas senhas não são iguais." : null;
    setErros({ senha: problema, repetida: diferente });
    return problema || diferente ? null : senha;
  };
  const mudar = (qual: "senha" | "repetida", valor: string) => {
    (qual === "senha" ? setSenha : setRepetida)(valor);
    setErros((e) => ({ ...e, [qual]: null }));
  };
  return { senha, repetida, erros, mudar, conferir };
}
export type SenhaNova = ReturnType<typeof useSenhaNova>;
