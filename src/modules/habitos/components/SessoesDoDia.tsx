import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Clock, Pencil, Plus, Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/base/EmptyState";
import { formatarDuracao, segundosDoRegistro } from "../lib/metricas";
import { METRICA_LABEL, type MetricEntry } from "../lib/tipos";

const hora = (iso: string) => format(parseISO(iso), "HH:mm");

// Sessões primeiro (início mais recente em cima), lançados à mão depois.
function ordenar(registros: MetricEntry[]): MetricEntry[] {
  const comHora = registros
    .filter((r) => r.started_at)
    .sort((a, b) => parseISO(b.started_at as string).getTime() - parseISO(a.started_at as string).getTime());
  const aMao = registros
    .filter((r) => !r.started_at)
    .sort((a, b) => parseISO(b.created_at).getTime() - parseISO(a.created_at).getTime());
  return [...comHora, ...aMao];
}

// O que foi registrado num dia: cada linha edita ou apaga (apagar pergunta antes).
export const SessoesDoDia = ({
  dia,
  registros,
  agoraMs,
  onEditar,
  onApagar,
  onAdicionar,
  titulo,
}: {
  dia: string;
  registros: MetricEntry[];
  agoraMs: number;
  onEditar: (registro: MetricEntry) => void;
  onApagar: (id: string) => void;
  onAdicionar: () => void;
  /** Título da seção; sem ele vale a data (dd/MM). */
  titulo?: string;
}) => {
  const [apagando, setApagando] = useState<MetricEntry | null>(null);
  const linhas = ordenar(registros);

  return (
    <section aria-label={titulo ?? `Sessões de ${format(parseISO(dia), "dd/MM")}`} className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-foreground">{titulo ?? format(parseISO(dia), "dd/MM")}</h3>
        <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={onAdicionar}>
          <Plus aria-hidden="true" className="mr-1 h-4 w-4" />
          Lançar tempo
        </Button>
      </div>

      {linhas.length === 0 ? (
        <EmptyState compact icon={Clock} title="Nada neste dia" />
      ) : (
        <ul className="space-y-1.5">
          {linhas.map((r) => {
            const nome = METRICA_LABEL[r.metric];
            const aberta = !!r.started_at && !r.ended_at;
            return (
              <li key={r.id} className="glass-inner flex items-center gap-3 rounded-lg px-3 py-2 text-sm">
                <span className="w-20 shrink-0 text-foreground">{nome}</span>
                <span className="min-w-0 flex-1 tabular-nums text-muted-foreground">
                  {r.started_at ? (
                    <>
                      {hora(r.started_at)} – {r.ended_at ? hora(r.ended_at) : <span className="text-data">rodando</span>}
                    </>
                  ) : (
                    "lançado à mão"
                  )}
                </span>
                <span className={aberta ? "tabular-nums text-data" : "tabular-nums text-foreground"}>
                  {formatarDuracao(segundosDoRegistro(r, agoraMs))}
                </span>
                <button
                  type="button"
                  aria-label={`Editar ${nome}`}
                  onClick={() => onEditar(r)}
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                >
                  <Pencil aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label={`Apagar ${nome}`}
                  onClick={() => setApagando(r)}
                  className="rounded-full p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground"
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <AlertDialog open={apagando !== null} onOpenChange={(o) => !o && setApagando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar este registro?</AlertDialogTitle>
            <AlertDialogDescription>
              {apagando
                ? `${METRICA_LABEL[apagando.metric]}, ${formatarDuracao(segundosDoRegistro(apagando, agoraMs))}. Isso não dá para desfazer.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                if (apagando) onApagar(apagando.id);
                setApagando(null);
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
