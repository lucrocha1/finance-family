import type { ReactNode } from "react";
import { Copy } from "lucide-react";

import { Button } from "@/components/ui/button";

// As peças do painel de um item do cofre aberto.

export const Copiar = ({ rotulo, onClick }: { rotulo: string; onClick: () => void }) => (
  <Button type="button" variant="ghost" size="icon" data-copiar="" aria-label={rotulo} onClick={onClick} className="shrink-0 text-muted-foreground">
    <Copy />
  </Button>
);

export const Bloco = ({ rotulo, valor, acoes }: { rotulo: string; valor: ReactNode; acoes?: ReactNode }) => (
  <div className="glass-inner flex items-center gap-2 py-2.5 pl-3.5 pr-2">
    <div className="min-w-0 flex-1">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <div className="break-words text-sm">{valor}</div>
    </div>
    {acoes}
  </div>
);

/** Um segredo: escondido até pedir. Escondido, ele não está no HTML. */
export const Segredo = ({
  rotulo,
  nome,
  valor,
  vendo,
  onVer,
  onCopiar,
  mais,
}: {
  rotulo: string;
  /** "a senha", para os botões. */
  nome: string;
  valor: string;
  vendo: boolean;
  onVer: (sim: boolean) => void;
  onCopiar: () => void;
  mais?: ReactNode;
}) => (
  <Bloco
    rotulo={rotulo}
    valor={
      vendo ? (
        <span className="whitespace-pre-wrap break-all font-mono">{valor}</span>
      ) : (
        <span aria-label="Valor escondido" className="tracking-widest">
          ••••••••••••
        </span>
      )
    }
    acoes={
      <div className="flex shrink-0 items-center">
        <Button type="button" variant="outline" size="sm" aria-label={`${vendo ? "Esconder" : "Ver"} ${nome}`} onClick={() => onVer(!vendo)}>
          {vendo ? "Esconder" : "Ver"}
        </Button>
        <Copiar rotulo={`Copiar ${nome}`} onClick={onCopiar} />
        {mais}
      </div>
    }
  />
);

export const Par = ({ nome, valor }: { nome: string; valor: ReactNode }) => (
  <div className="flex gap-3 text-sm">
    <dt className="w-28 shrink-0 text-muted-foreground">{nome}</dt>
    <dd className="min-w-0 flex-1 whitespace-pre-wrap break-words">{valor}</dd>
  </div>
);
