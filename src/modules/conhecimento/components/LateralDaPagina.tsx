import { useRef, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TipoDeNo } from "../lib/nomes";
import type { Rede } from "../lib/rede";
import { textoSimples } from "../lib/textos";
import type { Citacao, PaginaResumo } from "../lib/tipos";
import { Grafo } from "./grafo/Grafo";

type Destino = { id: string; kind: TipoDeNo };

type Props = {
  /** No celular as seções ficam embaixo do texto e abrem e fecham (chamada 25). */
  recolhivel: boolean;
  titulos: { nivel: 1 | 2 | 3; texto: string; indice: number }[];
  onIrParaTitulo(indice: number): void;
  /** A página e os vizinhos de 1 nível. */
  grafo: Rede;
  centro: string;
  onAbrirPagina(p: Destino): void;
  citadoEm: Citacao[];
  mencoes: Citacao[];
  carregandoCitacoes: boolean;
  erroNasCitacoes: boolean;
  onLigar(id: string): Promise<boolean>;
  ligaPara: PaginaResumo[];
  /** Títulos citados no texto que não são de nenhuma página. */
  semDestino: string[];
  onAbrirLink(titulo: string): void;
};

const ROTULO = "text-[11px] font-semibold uppercase tracking-wider text-muted-foreground";
const DICA = "text-xs text-muted-foreground";

function Secao({ titulo, recolhivel, children }: { titulo: string; recolhivel: boolean; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  if (!recolhivel) {
    return (
      <section aria-label={titulo} className="glass flex flex-col gap-2.5 rounded-xl p-4">
        <h3 className={ROTULO}>{titulo}</h3>
        {children}
      </section>
    );
  }
  return (
    <section aria-label={titulo} className="glass rounded-xl">
      <h3>
        <button
          type="button"
          aria-expanded={aberta}
          onClick={() => setAberta((a) => !a)}
          className={cn(
            ROTULO,
            "flex w-full items-center gap-2 rounded-xl px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <ChevronDown aria-hidden="true" className={cn("size-4 shrink-0 transition-transform", !aberta && "-rotate-90")} />
          {titulo}
        </button>
      </h3>
      {aberta && <div className="flex flex-col gap-2.5 px-4 pb-4">{children}</div>}
    </section>
  );
}

// O lado da página (desenho, "A página" › Lateral): os títulos do texto, o grafo local, quem cita
// esta página, as menções ainda sem link e as páginas que ela cita. No computador fica ao lado do
// texto; no celular, embaixo, em seções que abrem e fecham.
export function LateralDaPagina(props: Props) {
  const { recolhivel, titulos, grafo, centro, citadoEm, mencoes, ligaPara, semDestino } = props;
  const [ligando, setLigando] = useState<ReadonlySet<string>>(() => new Set());
  const emVoo = useRef(new Set<string>());

  const ligar = async (id: string) => {
    if (emVoo.current.has(id)) return;
    emVoo.current.add(id);
    setLigando(new Set(emVoo.current));
    try {
      await props.onLigar(id);
    } finally {
      emVoo.current.delete(id);
      setLigando(new Set(emVoo.current));
    }
  };

  const abrirDoGrafo = (id: string | null) => {
    if (id === null || id === centro) return;
    const no = grafo.nos.find((n) => n.id === id);
    if (no) props.onAbrirPagina(no);
  };

  const totalLigaPara = ligaPara.length + semDestino.length;

  return (
    <aside aria-label="Ligações da página" className="flex min-w-0 flex-col gap-3 lg:w-80 lg:shrink-0">
      {titulos.length > 0 && (
        <Secao key="nesta-pagina" titulo="Nesta página" recolhivel={recolhivel}>
          <ul className="-mx-2 flex flex-col">
            {titulos.map((t) => (
              <li key={t.indice}>
                <button
                  type="button"
                  onClick={() => props.onIrParaTitulo(t.indice)}
                  className={cn(
                    "w-full truncate rounded-md px-2 py-1 text-left text-[13px] transition-colors hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    t.nivel === 1 ? "text-foreground/90" : "text-muted-foreground",
                    t.nivel === 2 && "pl-5",
                    t.nivel === 3 && "pl-8",
                  )}
                >
                  {textoSimples(t.texto, 120) || t.texto}
                </button>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <Secao key="grafo" titulo="Second Brain" recolhivel={recolhivel}>
        <div className="h-48 overflow-hidden rounded-lg">
          <Grafo
            compacto
            rede={grafo}
            selecionada={centro}
            centro={centro}
            onSelecionar={abrirDoGrafo}
            onAbrir={abrirDoGrafo}
            aria-label="Second Brain desta página"
          />
        </div>
      </Secao>

      {/* Sem a leitura não há contagem: no celular, a seção fechada mostra só o título. */}
      <Secao key="citado-em" titulo={props.erroNasCitacoes ? "Citado em" : `Citado em · ${citadoEm.length}`} recolhivel={recolhivel}>
        {citadoEm.length === 0 ? (
          <p className={DICA}>
            {props.carregandoCitacoes
              ? "Carregando…"
              : props.erroNasCitacoes
                ? "Não deu para carregar as citações."
                : "Nenhuma página cita esta ainda."}
          </p>
        ) : (
          citadoEm.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => props.onAbrirPagina(c)}
              className="glass-inner flex flex-col gap-1 rounded-lg p-3 text-left transition-colors hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="text-[13px] font-medium text-foreground">{c.title}</span>
              {c.trecho && <span className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{c.trecho}</span>}
            </button>
          ))
        )}
      </Secao>

      {mencoes.length > 0 && (
        <Secao key="mencoes" titulo={`Menções sem link · ${mencoes.length}`} recolhivel={recolhivel}>
          {mencoes.map((m) => (
            <div key={m.id} className="glass-inner flex flex-col gap-1 rounded-lg p-3">
              <button
                type="button"
                onClick={() => props.onAbrirPagina(m)}
                className="self-start rounded-sm text-left text-[13px] font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {m.title}
              </button>
              {m.trecho && <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">{m.trecho}</p>}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1 h-8 self-start"
                disabled={ligando.has(m.id)}
                onClick={() => void ligar(m.id)}
              >
                Ligar
              </Button>
            </div>
          ))}
        </Secao>
      )}

      <Secao key="liga-para" titulo={`Liga para · ${totalLigaPara}`} recolhivel={recolhivel}>
        {totalLigaPara === 0 ? (
          <p className={DICA}>Escreva [[ no texto para ligar a outra página.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {ligaPara.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => props.onAbrirPagina(p)}
                className="max-w-full truncate rounded-full bg-white/7 px-2.5 py-0.5 text-xs text-data underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {p.title}
              </button>
            ))}
            {semDestino.map((t) => (
              <button
                key={t}
                type="button"
                title="Ainda não existe: tocar cria a nota"
                onClick={() => props.onAbrirLink(t)}
                className="max-w-full truncate rounded-full border border-dashed border-white/15 px-2.5 py-0.5 text-xs text-faint transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </Secao>
    </aside>
  );
}
