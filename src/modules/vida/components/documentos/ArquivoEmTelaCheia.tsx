import { Suspense, lazy, useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X, ZoomIn, ZoomOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ArquivosDoDocumento } from "../../hooks/useArquivosDoDocumento";
import type { ArquivoGuardado } from "../../lib/cofre";
import { BotaoEntregar } from "./BotaoEntregar";
import { RecadoDoLeitor } from "./RecadoDoLeitor";

// O leitor de PDF é pesado e só vem quando um PDF abre. Um por abertura: se não chegou, abrir de novo tenta outra vez.
const chamarLeitor = () =>
  lazy(() => import("./LeitorDePdf").catch(() => ({ default: () => <RecadoDoLeitor>Não deu para mostrar este PDF.</RecadoDoLeitor> })));

/** Um arquivo na tela toda: cabe na tela, e um toque alterna para o tamanho maior, com rolagem. */
export const ArquivoEmTelaCheia = ({
  documento,
  arquivo: a,
  abertos,
  onFechar,
}: {
  /** O nome do documento, para o arquivo baixado. */
  documento: string;
  arquivo: ArquivoGuardado;
  abertos: ArquivosDoDocumento;
  onFechar: () => void;
}) => {
  const [grande, setGrande] = useState(false);
  const [Leitor] = useState(chamarLeitor);
  const { buscar } = abertos;
  useEffect(() => void buscar(a.id), [buscar, a.id]);
  const url = abertos.url(a.id);
  const bytes = abertos.bytes(a.id);
  const alternar = () => setGrande((g) => !g);

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onFechar()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          aria-describedby={undefined}
          // O foco vai para a janela: num botão, um Enter sem querer já baixaria.
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            (e.currentTarget as HTMLElement).focus();
          }}
          className="fixed inset-0 z-50 flex flex-col bg-background outline-hidden"
        >
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-base font-semibold">{a.nome}</DialogPrimitive.Title>
            {bytes && (
              <Button type="button" variant="ghost" size="icon" aria-label="Tamanho maior" aria-pressed={grande} onClick={alternar}>
                {grande ? <ZoomOut /> : <ZoomIn />}
              </Button>
            )}
            <BotaoEntregar documento={documento} arquivos={[a]} abertos={abertos} curto />
            <DialogPrimitive.Close asChild>
              <Button type="button" variant="ghost" size="icon" aria-label="Fechar">
                <X />
              </Button>
            </DialogPrimitive.Close>
          </div>
          <div data-rolagem="" className="min-h-0 flex-1 overflow-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
            {abertos.estado(a.id) === "falhou" ? (
              <RecadoDoLeitor>
                Não abriu
                <Button type="button" variant="outline" onClick={() => void buscar(a.id)}>
                  Tentar de novo
                </Button>
              </RecadoDoLeitor>
            ) : url ? (
              <div className={cn(!grande && "flex h-full items-center justify-center")}>
                <img
                  src={url}
                  alt={a.nome}
                  onClick={alternar}
                  onError={() => abertos.naoAbriu(a.id)}
                  className={grande ? "w-[220%] max-w-none cursor-zoom-out sm:w-full" : "max-h-full max-w-full cursor-zoom-in object-contain"}
                />
              </div>
            ) : bytes ? (
              <div onClick={alternar} className={grande ? "cursor-zoom-out" : "cursor-zoom-in"}>
                <Suspense fallback={<RecadoDoLeitor>Abrindo…</RecadoDoLeitor>}>
                  <Leitor bytes={bytes} grande={grande} />
                </Suspense>
              </div>
            ) : (
              <RecadoDoLeitor>Abrindo…</RecadoDoLeitor>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};
