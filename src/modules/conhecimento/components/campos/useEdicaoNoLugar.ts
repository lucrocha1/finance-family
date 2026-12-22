import { useEffect, useId, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";

import { enterQueConfirma } from "@/lib/teclado";

type Leitura<T> = { valor: T | null } | { erro: string };

/** O campo com que este se confere, e se há gravação dele a caminho (o valor na tela ainda pode voltar). */
export type OutroCampo = { valor: string | null; gravando: boolean };

type Opcoes<T> = {
  valor: T | null;
  /** O que está escrito no campo, como vai para o banco, ou por que não vale. */
  ler(campo: HTMLInputElement): Leitura<T>;
  onGravar(valor: T | null): Promise<boolean>;
  /** Quando `ler` depende de outro campo: o que foi recusado é conferido de novo se ele muda. */
  outro?: OutroCampo;
};

// A edição no lugar de um campo da página: Enter ou sair grava, Esc desiste. O que não vale não é gravado e
// fica na tela com o erro. Com uma falha ao gravar, quem desfaz é a página: o campo só mostra o valor dela.
// Com o app escondido, o que já vale é gravado com a edição aberta: ele pode ser fechado sem o campo perder o foco.
export function useEdicaoNoLugar<T extends string | number>({ valor, ler, onGravar, outro }: Opcoes<T>) {
  // null = mostra o valor da página; um texto = o que a pessoa está escrevendo e ainda não gravou.
  const [rascunho, setRascunho] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const idDoErro = useId();
  // Só a edição aberta grava: depois do Enter ou do Esc, o blur que ainda chega não faz nada.
  const aberta = useRef(false);
  /** O campo, enquanto o que está escrito nele é o que foi recusado. */
  const recusado = useRef<HTMLInputElement | null>(null);
  const emFoco = useRef<HTMLInputElement | null>(null);
  /** O que foi gravado com o app escondido e ainda não voltou: sair do campo não manda de novo. */
  const aCaminho = useRef<{ valor: T | null } | null>(null);
  const gravado = valor === null ? "" : String(valor);
  const esperar = outro?.gravando ?? false;

  const abrir = () => {
    aberta.current = true;
  };
  const mudou = (novo: T | null) => novo !== (aCaminho.current ? aCaminho.current.valor : valor);
  const fechar = () => {
    aberta.current = false;
    recusado.current = null;
    setRascunho(null);
    setErro(null);
  };
  const gravar = (campo: HTMLInputElement) => {
    if (!aberta.current || (esperar && recusado.current)) return;
    // Uma data pela metade também tem valor vazio: só `badInput` a separa do campo que ninguém mexeu.
    if (campo.value === gravado && !campo.validity.badInput) {
      fechar();
      return;
    }
    const lido = ler(campo);
    if ("erro" in lido) {
      recusado.current = campo;
      setErro(lido.erro);
      return;
    }
    fechar();
    if (mudou(lido.valor)) void onGravar(lido.valor);
  };
  // Não fecha a edição nem mostra o erro: quem só trocou de aba volta e termina de escrever.
  const gravarEscondido = () => {
    const campo = emFoco.current;
    if (!campo || !aberta.current || campo.value === gravado || (esperar && recusado.current)) return;
    const lido = ler(campo);
    if ("erro" in lido || !mudou(lido.valor)) return;
    const envio = { valor: lido.valor };
    aCaminho.current = envio;
    void onGravar(envio.valor).finally(() => {
      if (aCaminho.current === envio) aCaminho.current = null;
    });
  };

  const gravarAgora = useRef(gravar);
  gravarAgora.current = gravar;
  const gravarEscondidoAgora = useRef(gravarEscondido);
  gravarEscondidoAgora.current = gravarEscondido;
  // Ao sair da tela não grava: a página aberta já pode ser outra, e o valor cairia nela.
  useEffect(() => {
    const aoEsconder = () => {
      if (document.visibilityState === "hidden") gravarEscondidoAgora.current();
    };
    document.addEventListener("visibilitychange", aoEsconder);
    return () => document.removeEventListener("visibilitychange", aoEsconder);
  }, []);
  // O outro campo mudou, e o banco já o tem: o recusado pode ter passado a valer. Com o foco nele, quem confere
  // é a saída do campo.
  useEffect(() => {
    const campo = recusado.current;
    if (!esperar && campo && campo !== document.activeElement) gravarAgora.current(campo);
  }, [esperar, outro?.valor]);

  return {
    erro,
    idDoErro,
    campo: {
      value: rascunho ?? gravado,
      "aria-invalid": erro !== null,
      "aria-describedby": erro ? idDoErro : undefined,
      onFocus: (e: FocusEvent<HTMLInputElement>) => {
        emFoco.current = e.currentTarget;
        abrir();
      },
      onChange: (e: ChangeEvent<HTMLInputElement>) => {
        abrir();
        recusado.current = null;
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
      onBlur: (e: FocusEvent<HTMLInputElement>) => {
        emFoco.current = null;
        gravar(e.currentTarget);
      },
    },
  };
}
