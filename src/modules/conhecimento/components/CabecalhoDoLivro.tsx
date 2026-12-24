import type { ReactNode } from "react";
import { ImagePlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { MAX_AUTOR } from "../lib/limites";
import type { Pagina } from "../lib/tipos";
import { CampoTexto } from "./campos/CampoTexto";
import { CapaDoLivro } from "./CapaDoLivro";
import { EscolherCapa } from "./EscolherCapa";

type Props = {
  pagina: Pagina;
  urlDe(src: string | null): string | undefined;
  capaOcupada: boolean;
  onEscolherCapa(nova: File | string): void;
  onRemoverCapa(): void;
  onGravarAutor(autor: string | null): Promise<boolean>;
  titulo: ReactNode;
  campos: ReactNode;
};

const BOTAO = "h-8 px-2.5 text-xs";

// O topo da página do livro: a capa em pé e, ao lado, o título, o autor e os campos. Sem espaço para os dois
// (no celular, ou com a lateral ao lado numa janela estreita), a capa fica em cima.
export function CabecalhoDoLivro({ pagina, urlDe, capaOcupada, titulo, campos, ...acoes }: Props) {
  const daCapa = { type: "button", variant: "outline", size: "sm", disabled: capaOcupada, className: BOTAO } as const;
  return (
    <div className="@container">
      <div className="flex flex-col gap-6 @xl:flex-row @xl:items-start @xl:gap-7">
        <div className="flex w-36 shrink-0 flex-col gap-2.5 @xl:w-44 @3xl:w-50">
          <CapaDoLivro pagina={pagina} urlDe={urlDe} />
          <div className="flex flex-wrap justify-center gap-1.5">
            {pagina.cover ? (
              <>
                <EscolherCapa lado="start" onEscolher={acoes.onEscolherCapa}>
                  <Button {...daCapa} aria-label="Trocar capa">
                    {capaOcupada ? "Enviando…" : "Trocar"}
                  </Button>
                </EscolherCapa>
                <Button {...daCapa} aria-label="Remover capa" onClick={acoes.onRemoverCapa}>
                  Remover
                </Button>
              </>
            ) : (
              <EscolherCapa lado="start" onEscolher={acoes.onEscolherCapa}>
                <Button {...daCapa}>
                  <ImagePlus aria-hidden="true" />
                  {capaOcupada ? "Enviando…" : "Adicionar capa"}
                </Button>
              </EscolherCapa>
            )}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <div className="flex flex-col gap-1">
            {titulo}
            <CampoTexto
              rotulo="Autor"
              placeholder="Autor"
              valor={pagina.author}
              max={MAX_AUTOR}
              onGravar={acoes.onGravarAutor}
              className="-ml-1.5 h-8 text-[15px] text-muted-foreground"
            />
          </div>
          {campos}
          <p className="text-xs text-muted-foreground">
            As datas entram sozinhas quando o livro passa para Lendo e para Lido. Dá para mudar, para registrar o que você leu antes do Flow.
          </p>
        </div>
      </div>
    </div>
  );
}
