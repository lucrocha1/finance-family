import { useRef, useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";
import { Check, Pencil, X } from "lucide-react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { semAcento } from "../lib/links";
import { FONTE_LABEL, FONTES, statusLabel } from "../lib/nomes";
import type { Assunto, CamposDaPagina as Campos, Fonte, Pagina, Status } from "../lib/tipos";
import { ChipDeStatus } from "./ChipDeStatus";

type Props = {
  pagina: Pagina;
  assuntos: Assunto[];
  onCriarAssunto(nome: string): Promise<Assunto | null>;
  onAtualizar(campos: Partial<Campos>): Promise<boolean>;
};

const STATUS: Status[] = ["quero", "em_andamento", "concluido"];
const MAX_TAGS = 30;
const MAX_ASSUNTO = 40;

// O valor de um campo (como no mockup): chip cinza. Vazio é só o texto apagado.
const CHIP = "inline-flex max-w-full items-center truncate rounded-full bg-white/7 px-2.5 py-0.5 text-xs text-foreground";
const GATILHO =
  "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full px-1.5 text-[13px] transition-colors hover:bg-white/6 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data";
const GATILHO_DO_SELECT =
  "h-7 w-auto gap-1.5 rounded-full border-0 bg-transparent px-1.5 text-[13px] hover:bg-white/6 focus:ring-2 focus:ring-data focus:ring-offset-0 data-[placeholder]:text-faint";
const ITEM =
  "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm text-foreground transition-colors hover:bg-white/6 focus-visible:bg-white/6 focus-visible:outline-none disabled:opacity-50";
const VAZIO = <span className="text-faint">Vazio</span>;

/** Tag como o banco aceita: minúscula, sem # e sem espaço (vira hífen); / aninha. */
function normalizarTag(texto: string): string {
  return texto.toLowerCase().replace(/#/g, "").trim().replace(/\s+/g, "-").slice(0, 60);
}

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

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <span className="text-[13px] text-muted-foreground">{rotulo}</span>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function CampoAssunto({
  valor,
  assuntos,
  onEscolher,
  onCriar,
}: {
  valor: string | null;
  assuntos: Assunto[];
  onEscolher(id: string | null): void;
  onCriar(nome: string): Promise<Assunto | null>;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [criando, setCriando] = useState(false);
  const emVoo = useRef(false);
  const atual = assuntos.find((a) => a.id === valor) ?? null;
  const q = busca.trim();
  const achados = q === "" ? assuntos : assuntos.filter((a) => semAcento(a.name).includes(semAcento(q)));
  const exato = assuntos.find((a) => a.name.toLowerCase() === q.toLowerCase()) ?? null;
  const podeCriar = q !== "" && q.length <= MAX_ASSUNTO && exato === null;

  const mudarAberto = (o: boolean) => {
    setAberto(o);
    if (!o) setBusca("");
  };
  const escolher = (id: string | null) => {
    mudarAberto(false);
    if (id !== valor) onEscolher(id);
  };
  const criar = async () => {
    if (!podeCriar || emVoo.current) return;
    emVoo.current = true;
    setCriando(true);
    try {
      const novo = await onCriar(q);
      if (novo) escolher(novo.id);
    } finally {
      emVoo.current = false;
      setCriando(false);
    }
  };

  return (
    <Popover open={aberto} onOpenChange={mudarAberto}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Assunto" className={GATILHO}>
          {atual ? <span className={CHIP}>{atual.name}</span> : VAZIO}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-1.5">
        <input
          aria-label="Buscar assunto"
          placeholder="Buscar ou criar"
          maxLength={MAX_ASSUNTO}
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            const escolhido = exato ?? (q !== "" ? achados[0] : undefined);
            if (escolhido) escolher(escolhido.id);
            else void criar();
          }}
          className="h-8 w-full rounded-md bg-white/4 px-2.5 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-data"
        />
        <div className="mt-1 flex max-h-60 flex-col overflow-y-auto">
          {achados.map((a) => (
            <button key={a.id} type="button" onClick={() => escolher(a.id)} className={ITEM}>
              <span className="min-w-0 flex-1 truncate">{a.name}</span>
              {a.id === valor && <Check aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
            </button>
          ))}
          {podeCriar && (
            <button type="button" disabled={criando} onClick={() => void criar()} className={ITEM}>
              Criar «{q}»
            </button>
          )}
          {valor !== null && q === "" && (
            <button type="button" onClick={() => escolher(null)} className={cn(ITEM, "text-muted-foreground")}>
              Tirar o assunto
            </button>
          )}
          {achados.length === 0 && !podeCriar && <p className="px-2.5 py-2 text-xs text-muted-foreground">Nenhum assunto ainda.</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function CampoLink({ url, onGravar }: { url: string | null; onGravar(url: string | null): Promise<boolean> }) {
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
          className="h-7 w-full min-w-0 rounded-md bg-white/4 px-2 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:ring-2 focus-visible:ring-data"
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
          className="min-w-0 truncate px-1.5 text-[13px] text-data underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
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
        className="flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-white/6 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
      >
        <Pencil aria-hidden="true" className="size-3.5" />
      </button>
    </>
  );
}

function CampoTags({ tags, onGravar }: { tags: string[]; onGravar(tags: string[]): Promise<boolean> }) {
  const [rascunho, setRascunho] = useState("");

  const adicionar = () => {
    const tag = normalizarTag(rascunho);
    setRascunho("");
    if (tag === "" || tags.includes(tag) || tags.length >= MAX_TAGS) return;
    void onGravar([...tags, tag]);
  };

  return (
    <>
      {tags.map((t) => (
        <span key={t} className={cn(CHIP, "gap-1 pr-1")}>
          <span className="truncate">{t}</span>
          <button
            type="button"
            aria-label={`Tirar a tag ${t}`}
            onClick={() => void onGravar(tags.filter((x) => x !== t))}
            className="flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-data"
          >
            <X aria-hidden="true" className="size-3" />
          </button>
        </span>
      ))}
      {tags.length < MAX_TAGS && (
        <input
          aria-label="Nova tag"
          value={rascunho}
          maxLength={60}
          placeholder={tags.length === 0 ? "Vazio" : "Adicionar"}
          onChange={(e) => setRascunho(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              adicionar();
            }
          }}
          onBlur={adicionar}
          className="h-7 min-w-24 flex-1 rounded-md bg-transparent px-1.5 text-[13px] text-foreground outline-none placeholder:text-faint focus-visible:bg-white/4"
        />
      )}
    </>
  );
}

// Os campos do topo da página, editáveis no lugar como no Notion (desenho, "A página" › Campos):
// na nota, Assunto e Tags; no conteúdo, também Fonte, Status e Link. Criado em é só leitura.
export function CamposDaPagina({ pagina, assuntos, onCriarAssunto, onAtualizar }: Props) {
  const conteudo = pagina.kind === "conteudo";
  return (
    <div role="group" aria-label="Campos da página" className="flex flex-col gap-0.5">
      <Linha rotulo="Assunto">
        <CampoAssunto
          valor={pagina.subject_id}
          assuntos={assuntos}
          onEscolher={(id) => void onAtualizar({ subject_id: id })}
          onCriar={onCriarAssunto}
        />
      </Linha>
      {conteudo && (
        <Linha rotulo="Fonte">
          <Select value={pagina.source ?? ""} onValueChange={(v) => void onAtualizar({ source: v as Fonte })}>
            <SelectTrigger aria-label="Fonte" className={GATILHO_DO_SELECT}>
              <SelectValue placeholder="Vazio">{pagina.source ? <span className={CHIP}>{FONTE_LABEL[pagina.source]}</span> : null}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {FONTES.map((f) => (
                <SelectItem key={f} value={f}>
                  {FONTE_LABEL[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Linha>
      )}
      {conteudo && (
        <Linha rotulo="Status">
          <Select value={pagina.status ?? ""} onValueChange={(v) => void onAtualizar({ status: v as Status })}>
            <SelectTrigger aria-label="Status" className={GATILHO_DO_SELECT}>
              <SelectValue placeholder="Vazio">
                {pagina.status ? <ChipDeStatus kind={pagina.kind} status={pagina.status} /> : null}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUS.map((s) => (
                <SelectItem key={s} value={s}>
                  {statusLabel(pagina.kind, s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Linha>
      )}
      {conteudo && (
        <Linha rotulo="Link">
          <CampoLink url={pagina.url} onGravar={(url) => onAtualizar({ url })} />
        </Linha>
      )}
      <Linha rotulo="Tags">
        <CampoTags tags={pagina.tags} onGravar={(tags) => onAtualizar({ tags })} />
      </Linha>
      <Linha rotulo="Criado em">
        <span className="px-1.5 text-[13px] tabular-nums text-foreground/90">{format(parseISO(pagina.created_at), "dd/MM/yyyy")}</span>
      </Linha>
    </div>
  );
}
