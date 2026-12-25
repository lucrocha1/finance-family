import { useEffect, useRef, useState, type ClipboardEvent, type ReactElement } from "react";
import { ClipboardPaste, ImageUp } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { erroNaImagem, TIPOS_DE_IMAGEM } from "../lib/arquivos";
import { imagemAbre, imagemDoTexto, lerCopiado, oQueFoiColado } from "../lib/imagemColada";
import { BUSCA } from "./campos/estilos";

type Props = {
  /** O botão que abre a janelinha. */
  children: ReactElement;
  /** O lado do botão em que a janelinha se alinha. */
  lado?: "start" | "end";
  /** O arquivo da imagem ou o link dela, que já abriu como imagem. */
  onEscolher(nova: File | string): void;
};

// A escolha da capa: colar a imagem copiada, colar o link dela ou escolher um arquivo. Abre pronta para o
// Ctrl+V. No celular, onde não há Ctrl+V, quem cola é o botão Colar.
export function EscolherCapa({ children, lado = "end", onEscolher }: Props) {
  const mobile = useIsMobile();
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const janela = useRef<HTMLDivElement>(null);
  const seletor = useRef<HTMLInputElement>(null);
  // Fechar, sair da página ou colar outra coisa desiste do que ainda estava sendo lido ou conferido.
  const vez = useRef(0);
  useEffect(
    () => () => {
      vez.current += 1;
    },
    [],
  );

  const recomecar = () => {
    setErro(null);
    setConferindo(false);
    return ++vez.current;
  };
  const mudarAberto = (abrir: boolean) => {
    recomecar();
    setTexto("");
    setAberto(abrir);
  };
  const escolher = (nova: File | string) => {
    mudarAberto(false);
    onEscolher(nova);
  };

  const usar = async (colado: File | string) => {
    const minha = recomecar();
    const nova = typeof colado === "string" ? imagemDoTexto(colado) : colado;
    if (nova === null) {
      setErro("Isso não é uma imagem nem o link de uma.");
      return;
    }
    if (typeof nova !== "string") {
      const problema = erroNaImagem(nova);
      if (problema) setErro(problema);
      else escolher(nova);
      return;
    }
    setConferindo(true);
    const abre = await imagemAbre(nova);
    if (vez.current !== minha) return;
    setConferindo(false);
    if (abre) escolher(nova);
    else setErro("Esse link não abre uma imagem. Copie a própria imagem e cole aqui.");
  };

  const aoColar = (e: ClipboardEvent) => {
    const colado = oQueFoiColado(e.clipboardData);
    if (colado === null) return;
    e.preventDefault();
    if (typeof colado === "string") setTexto(colado);
    void usar(colado);
  };

  const colar = async () => {
    const minha = recomecar();
    try {
      const copiado = await lerCopiado();
      if (vez.current !== minha) return;
      if (copiado === null) setErro("Não há imagem copiada.");
      else void usar(copiado);
    } catch {
      if (vez.current !== minha) return;
      setErro(`O navegador não deixou ler o que você copiou. ${mobile ? "Escolha o arquivo." : "Use Ctrl+V."}`);
    }
  };

  const aviso = conferindo
    ? "Conferindo o link…"
    : mobile
      ? "Copie uma imagem e toque em Colar."
      : "Copie uma imagem e aperte Ctrl+V.";

  return (
    <>
      <Popover open={aberto} onOpenChange={mudarAberto}>
        <PopoverTrigger asChild>{children}</PopoverTrigger>
        <PopoverContent
          ref={janela}
          align={lado}
          collisionPadding={12}
          aria-label="Capa"
          className="flex w-72 flex-col gap-2.5 p-3"
          onPaste={aoColar}
          onOpenAutoFocus={(e) => {
            // No celular, o foco no campo abriria o teclado por cima da janelinha.
            if (!mobile) return;
            e.preventDefault();
            janela.current?.focus();
          }}
        >
          <input
            type="text"
            inputMode="url"
            enterKeyHint="go"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-label="Imagem ou link da imagem"
            placeholder={mobile ? "Ou o link da imagem" : "Cole a imagem ou o link dela"}
            value={texto}
            onChange={(e) => {
              recomecar();
              setTexto(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (texto.trim()) void usar(texto);
            }}
            className={BUSCA}
          />
          <p role={erro ? "alert" : "status"} className={cn("text-xs", erro ? "text-destructive" : "text-muted-foreground")}>
            {erro ?? aviso}
          </p>
          <div className="flex gap-2">
            {typeof navigator.clipboard?.read === "function" && (
              <Button type="button" variant="outline" size="sm" className="h-8 flex-1 px-3 text-xs" onClick={() => void colar()}>
                <ClipboardPaste aria-hidden="true" />
                Colar
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" className="h-8 flex-1 px-3 text-xs" onClick={() => seletor.current?.click()}>
              <ImageUp aria-hidden="true" />
              Escolher arquivo
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      {/* Fora da janelinha: ela pode fechar com a escolha do arquivo ainda aberta. */}
      <input
        ref={seletor}
        type="file"
        accept={TIPOS_DE_IMAGEM.join(",")}
        hidden
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (!arquivo) return;
          setAberto(true); // um aviso precisa de onde aparecer
          void usar(arquivo);
        }}
      />
    </>
  );
}
