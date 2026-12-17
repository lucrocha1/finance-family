import { useState } from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enterQueConfirma } from "../lib/teclado";
import type { ProjectLink } from "../lib/tipos";

const URL_SEGURA = /^https?:\/\//i;

const comProtocolo = (url: string) =>
  /^https?:/i.test(url) ? url : `https://${url}`;

// Links do projeto (Drive, Figma, repositório): abrem em nova aba.
export const LinksDoProjeto = ({
  links,
  onChange,
}: {
  links: ProjectLink[];
  onChange: (links: ProjectLink[]) => void;
}) => {
  const [adicionando, setAdicionando] = useState(false);
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");

  const endereco = url
    .trim()
    .replace(/^https?:\/\//i, "")
    .trim();
  const podeAdicionar = label.trim() !== "" && endereco !== "";
  const adicionar = () => {
    if (!podeAdicionar) return;
    onChange([
      ...links,
      { label: label.trim(), url: comProtocolo(url.trim()) },
    ]);
    setLabel("");
    setUrl("");
    setAdicionando(false);
  };

  return (
    <div className="space-y-2">
      {links.length > 0 && (
        <ul className="space-y-1">
          {links.map((l, i) => (
            <li
              key={`${l.url}-${i}`}
              className="flex items-center gap-2 text-sm"
            >
              {URL_SEGURA.test(l.url) ? (
                <a
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="min-w-0 truncate rounded-sm text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {l.label}
                </a>
              ) : (
                <span className="min-w-0 truncate text-foreground">
                  {l.label}
                </span>
              )}
              <button
                type="button"
                aria-label={`Remover link ${l.label}`}
                onClick={() => onChange(links.filter((_, j) => j !== i))}
                className="ml-auto rounded-sm p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adicionando ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Rótulo"
            placeholder="Rótulo"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="h-8 w-32"
          />
          <Input
            aria-label="Endereço"
            placeholder="Endereço"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) =>
              enterQueConfirma(e) && (e.preventDefault(), adicionar())
            }
            className="h-8 min-w-0 flex-1"
          />
          <Button
            type="button"
            size="sm"
            className="h-8"
            disabled={!podeAdicionar}
            onClick={adicionar}
          >
            Adicionar
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 px-2 text-muted-foreground"
          onClick={() => setAdicionando(true)}
        >
          + Adicionar link
        </Button>
      )}
    </div>
  );
};
