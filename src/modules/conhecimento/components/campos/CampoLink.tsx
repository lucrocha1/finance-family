import { useRef, useState } from "react";
import { Pencil } from "lucide-react";

import { cn } from "@/lib/utils";
import { GATILHO } from "./estilos";

/** O link do conteúdo: sem esquema vira https; só http(s) com um domínio de verdade. */
function normalizarLink(texto: string): { url: string | null } | { erro: string } {
  const t = texto.trim();
  if (t === "") return { url: null };
  const url = /^https?:\/\//i.test(t) ? t.replace(/^https?:\/\//i, (m) => m.toLowerCase()) : `https://${t}`;
  if (url.length > 2000) return { erro: "O link pode ter até 2.000 caracteres." };
  try {
    if (!new URL(url).hostname.includes(".")) throw new Error("sem domínio");
  } catch {
    return { erro: "Esse link não parece certo." };
  }
  return { url };
}

const semEsquema = (url: string) => url.replace(/^https?:\/\//i, "").replace(/\/$/, "");

export function CampoLink({ url, onGravar }: { url: string | null; onGravar(url: string | null): Promise<boolean> }) {
  const [editando, setEditando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Só a edição aberta grava: depois do Enter ou do Esc, um blur que ainda chegue não faz nada.
  const aberto = useRef(false);

  const editar = () => {
    aberto.current = true;
    setEditando(true);
  };
  const sair = () => {
    aberto.current = false;
    setEditando(false);
    setErro(null);
  };
  const gravar = (texto: string) => {
    if (!aberto.current) return;
    const r = normalizarLink(texto);
    if ("erro" in r) {
      setErro(r.erro);
      return;
    }
    sair();
    if (r.url !== url) void onGravar(r.url);
  };

  if (editando) {
    return (
      <>
        <input
          aria-label="Link"
          type="url"
          inputMode="url"
          autoFocus
          defaultValue={url ?? ""}
          placeholder="https://"
          aria-invalid={erro !== null}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              gravar(e.currentTarget.value);
            } else if (e.key === "Escape") {
              sair();
            }
          }}
          onBlur={(e) => gravar(e.currentTarget.value)}
          className="h-7 w-full min-w-0 rounded-md bg-white/4 px-2 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-ring"
        />
        {erro && (
          <p role="alert" className="w-full text-xs text-destructive">
            {erro}
          </p>
        )}
      </>
    );
  }
  if (!url) {
    return (
      <button type="button" onClick={editar} className={cn(GATILHO, "text-faint")}>
        Colar o link
      </button>
    );
  }
  return (
    <>
      {/^https?:\/\//i.test(url) ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="min-w-0 truncate px-1.5 text-[13px] text-data underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {semEsquema(url)}
        </a>
      ) : (
        <span className="min-w-0 truncate px-1.5 text-[13px]">{url}</span>
      )}
      <button
        type="button"
        aria-label="Editar link"
        onClick={editar}
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Pencil aria-hidden="true" className="size-3.5" />
      </button>
    </>
  );
}
