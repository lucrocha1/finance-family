import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, X } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { enterQueConfirma } from "../lib/teclado";
import type { ChecklistItem } from "../lib/tipos";

// O banco aceita o texto de um item com até 300 caracteres.
const MAX_ITEM = 300;

type ChecklistEditorProps = {
  itens: ChecklistItem[];
  /** Devolve se o item foi gravado (se não, o campo volta com o texto). */
  onAdicionar: (content: string) => Promise<boolean> | void;
  onAlternar: (id: string) => void;
  onEditar: (id: string, content: string) => void;
  onMover: (id: string, direcao: "cima" | "baixo") => void;
  onRemover: (id: string) => void;
};

const Item = ({ item, primeiro, ultimo, onAlternar, onEditar, onMover, onRemover }: { item: ChecklistItem; primeiro: boolean; ultimo: boolean } & Omit<ChecklistEditorProps, "itens" | "onAdicionar">) => {
  const [editando, setEditando] = useState(false);
  // Enter salva uma vez e Escape nunca salva: o blur da remoção do campo não pode repetir nem desfazer isso.
  const resolvido = useRef(false);
  const salvar = (valor: string) => {
    if (resolvido.current) return;
    resolvido.current = true;
    const v = valor.trim();
    setEditando(false);
    if (v && v !== item.content) onEditar(item.id, v);
  };
  const nome = `"${item.content}"`;
  return (
    <li className="group flex items-center gap-2">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? `Desmarcar ${nome}` : `Marcar ${nome}`}
        onClick={() => onAlternar(item.id)}
        className={cn("flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-white/20", item.done && "bg-white/10")}
      >
        {item.done && <Check className="h-3 w-3" />}
      </button>
      {editando ? (
        <Input
          autoFocus
          defaultValue={item.content}
          aria-label="Editar item"
          maxLength={MAX_ITEM}
          className="h-7 flex-1 px-2 text-sm"
          onBlur={(e) => salvar(e.target.value)}
          onKeyDown={(e) => {
            if (enterQueConfirma(e)) salvar(e.currentTarget.value);
            if (e.key === "Escape") {
              resolvido.current = true;
              setEditando(false);
            }
          }}
        />
      ) : (
        <button type="button" onClick={() => {
            resolvido.current = false;
            setEditando(true);
          }} className={cn("flex-1 truncate text-left text-sm", item.done && "text-muted-foreground line-through")}>
          {item.content}
        </button>
      )}
      <button type="button" aria-label={`Subir ${nome}`} disabled={primeiro} onClick={() => onMover(item.id, "cima")} className="text-faint enabled:hover:text-foreground disabled:opacity-30">
        <ArrowUp className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={`Descer ${nome}`} disabled={ultimo} onClick={() => onMover(item.id, "baixo")} className="text-faint enabled:hover:text-foreground disabled:opacity-30">
        <ArrowDown className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label={`Remover ${nome}`} onClick={() => onRemover(item.id)} className="text-faint hover:text-foreground">
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
};

export const ChecklistEditor = ({ itens, onAdicionar, ...acoes }: ChecklistEditorProps) => {
  const [novo, setNovo] = useState("");
  const feitos = itens.filter((i) => i.done).length;
  const pct = itens.length ? (feitos / itens.length) * 100 : 0;

  // O campo limpa na hora (dá para emendar o próximo item); se não gravar, o texto volta, a menos que
  // já tenham começado a digitar outro.
  const adicionar = async () => {
    const v = novo.trim();
    if (!v) return;
    setNovo("");
    const gravou = await onAdicionar(v);
    if (gravou === false) setNovo((atual) => (atual === "" ? v : atual));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">Checklist</h3>
        {itens.length > 0 && (
          <span className="tabular-nums text-xs text-muted-foreground">
            {feitos}/{itens.length}
          </span>
        )}
      </div>
      {itens.length > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-data transition-all" style={{ width: `${pct}%` }} />
        </div>
      )}
      <ul className="space-y-1.5">
        {itens.map((item, i) => (
          <Item key={item.id} item={item} primeiro={i === 0} ultimo={i === itens.length - 1} {...acoes} />
        ))}
      </ul>
      <Input
        value={novo}
        onChange={(e) => setNovo(e.target.value)}
        placeholder="Adicionar item"
        aria-label="Adicionar item"
        maxLength={MAX_ITEM}
        className="h-8"
        onKeyDown={(e) => {
          if (enterQueConfirma(e)) void adicionar();
        }}
      />
    </div>
  );
};
