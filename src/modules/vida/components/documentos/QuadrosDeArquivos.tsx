import { FileText } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { ArquivosDoDocumento } from "../../hooks/useArquivosDoDocumento";
import { tamanhoLegivel } from "../../lib/arquivos";
import type { ArquivoGuardado } from "../../lib/cofre";

const ALTURA = "h-28 w-full";

const Quadro = ({ arquivo: a, abertos, onAbrir }: { arquivo: ArquivoGuardado; abertos: ArquivosDoDocumento; onAbrir: () => void }) => {
  const url = abertos.url(a.id);
  if (a.tipo === "image/jpeg" && abertos.estado(a.id) === "falhou") {
    return (
      <div className={`${ALTURA} glass-inner flex flex-col items-center justify-center gap-1.5 p-2 text-sm`}>
        <p className="text-muted-foreground">Não abriu</p>
        <Button type="button" variant="outline" size="sm" aria-label={`Tentar abrir ${a.nome} de novo`} onClick={() => void abertos.buscar(a.id)}>
          Tentar de novo
        </Button>
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={`Abrir ${a.nome}`}
      onClick={onAbrir}
      className={`${ALTURA} glass-inner block overflow-hidden transition-colors hover:bg-white/8 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {a.tipo === "application/pdf" ? (
        <span className="flex h-full flex-col items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <FileText aria-hidden="true" className="h-6 w-6" />
          PDF · {tamanhoLegivel(a.tamanho)}
        </span>
      ) : url ? (
        <img src={url} alt="" className="h-full w-full object-cover" onError={() => abertos.naoAbriu(a.id)} />
      ) : (
        <span aria-hidden="true" className="block h-full w-full animate-pulse bg-white/6" />
      )}
    </button>
  );
};

/** Os arquivos no painel: a foto, ou um quadro com o tamanho do PDF. */
export const QuadrosDeArquivos = ({
  arquivos,
  abertos,
  onAbrir,
}: {
  arquivos: ArquivoGuardado[];
  abertos: ArquivosDoDocumento;
  onAbrir: (id: string) => void;
}) => (
  <ul aria-label="Arquivos" className="grid grid-cols-2 gap-2.5">
    {arquivos.map((a) => (
      <li key={a.id} className="min-w-0 space-y-1">
        <Quadro arquivo={a} abertos={abertos} onAbrir={() => onAbrir(a.id)} />
        <p className="truncate text-xs text-muted-foreground">{a.nome}</p>
      </li>
    ))}
  </ul>
);
