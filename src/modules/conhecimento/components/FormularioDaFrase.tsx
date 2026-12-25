import { useRef, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { caberNaFrase, limparFrase, rotuloDoLugar, type DadosDaFrase } from "../lib/frases";
import { MAX_AUTOR, MAX_FRASE, MAX_LUGAR } from "../lib/limites";
import type { Pagina } from "../lib/tipos";
import { AvisoDoLimite } from "./campos/AvisoDoLimite";
import { CampoOrigem } from "./campos/CampoOrigem";

type Props = {
  origem: Pagina | null;
  /** Aberto dentro de um livro ou conteúdo: a origem é ele, sem escolha. */
  fixa: boolean;
  /** Dentro da janela "Nova frase": o painel, o nome e a explicação são dela. */
  emJanela?: boolean;
  paginas: Pagina[];
  onGuardar(d: DadosDaFrase): Promise<boolean>;
  onFechar(): void;
};

const ENTRADA = "border-white/14 bg-white/4";

const Rotulo = ({ children }: { children: ReactNode }) => <span className="text-xs text-muted-foreground">{children}</span>;

// Uma frase nova. Depois de guardar, continua aberto e limpo, para registrar várias em seguida
// (chamada 8): sai a frase e a página, ficam a origem e quem disse.
export function FormularioDaFrase({ origem, fixa, emJanela = false, paginas, onGuardar, onFechar }: Props) {
  const [quote, setQuote] = useState("");
  const [place, setPlace] = useState("");
  const [author, setAuthor] = useState("");
  const [origemId, setOrigemId] = useState(origem?.id ?? null);
  const [guardando, setGuardando] = useState(false);
  const emVoo = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  const campoDaFrase = useRef<HTMLTextAreaElement>(null);
  const deOnde = fixa ? origem : (paginas.find((p) => p.id === origemId) ?? null);
  const vazia = limparFrase(quote) === "";

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (vazia || emVoo.current) return;
    emVoo.current = true;
    setGuardando(true);
    try {
      if (!(await onGuardar({ quote, source_note_id: deOnde?.id ?? null, place, author }))) return;
      // O que a pessoa já escreveu para a próxima, enquanto esta era guardada, fica.
      setQuote((q) => (q === quote ? "" : q));
      setPlace((p) => (p === place ? "" : p));
      // O foco só volta se ela ainda está aqui: o botão desligado durante a gravação o solta.
      const foco = document.activeElement;
      if (!foco || foco === document.body || formulario.current?.contains(foco)) campoDaFrase.current?.focus();
    } finally {
      emVoo.current = false;
      setGuardando(false);
    }
  };

  return (
    <form
      ref={formulario}
      aria-label={emJanela ? undefined : "Nova frase"}
      onSubmit={(e) => void guardar(e)}
      className={cn("flex flex-col gap-3", !emJanela && "glass-inner p-3.5")}
    >
      <div>
        <label className="flex flex-col gap-1.5">
          <Rotulo>A frase</Rotulo>
          <Textarea
            ref={campoDaFrase}
            autoFocus
            rows={3}
            maxLength={MAX_FRASE}
            placeholder="Cole ou digite a frase"
            value={quote}
            onChange={(e) => setQuote(caberNaFrase(e.target.value))}
            className={ENTRADA}
          />
        </label>
        <AvisoDoLimite texto={quote} />
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <Rotulo>De onde veio</Rotulo>
          <div className="flex h-10 min-w-0 items-center">
            {fixa ? (
              <span className="truncate text-sm text-foreground">{origem?.title}</span>
            ) : (
              <CampoOrigem valor={deOnde?.id ?? null} paginas={paginas} emJanela={emJanela} onEscolher={setOrigemId} />
            )}
          </div>
        </div>
        <label className="flex w-44 flex-col gap-1.5">
          <Rotulo>{rotuloDoLugar(deOnde)} (opcional)</Rotulo>
          <Input maxLength={MAX_LUGAR} value={place} onChange={(e) => setPlace(e.target.value)} className={ENTRADA} />
        </label>
        <label className="flex min-w-44 flex-1 flex-col gap-1.5">
          <Rotulo>Quem disse (opcional)</Rotulo>
          {/* Sem quem disse, vale o autor da origem. */}
          <Input
            maxLength={MAX_AUTOR}
            placeholder={deOnde?.author ?? undefined}
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            className={ENTRADA}
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2.5">
        {!emJanela && (
          <p className="min-w-52 flex-1 text-xs text-muted-foreground">
            Vira uma página própria{fixa && `, ligada a este ${origem?.kind === "livro" ? "livro" : "conteúdo"}`}. Dá para citar em qualquer outra.
          </p>
        )}
        {/* Fechar no meio da gravação levaria o que foi digitado, se ela falhasse. */}
        <Button type="button" variant="outline" size="sm" disabled={guardando} onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={vazia || guardando}>
          {guardando ? "Guardando…" : "Guardar frase"}
        </Button>
      </div>
    </form>
  );
}
