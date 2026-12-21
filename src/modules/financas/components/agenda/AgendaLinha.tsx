import { Pencil } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { atrasado, diaEmSaoPaulo, diasEntre, type Acao, type Compromisso, type ItemAgenda } from "@/modules/financas/lib/agenda";

import { brl, diaMes, iconeDaOrigem, quandoEm, rotuloDaAcao } from "./formato";

type AgendaLinhaProps = {
  item: ItemAgenda;
  hojeIso: string;
  /** "painel": ao lado do calendário; "lista": a aba Lista, com a data na linha. */
  jeito: "painel" | "lista";
  /** Com botão à direita; sem ele, a linha inteira faz a ação (o que não é de hoje nem atrasado, na Lista). */
  comBotao: boolean;
  onAcao: (item: ItemAgenda) => void;
  onEditar?: (c: Compromisso) => void;
};

// Ações que mexem no dinheiro na hora, sem janela: só pelo botão à vista, nunca por tocar na linha.
const IMEDIATAS: Acao[] = ["pagar_transacao", "confirmar_aporte"];

const textoDoPago = (item: ItemAgenda) => {
  const verbo = item.sentido === "receber" ? "recebido" : "pago";
  return item.compromisso?.paid_at ? `${verbo} em ${diaMes(diaEmSaoPaulo(item.compromisso.paid_at))}` : verbo;
};

const detalheDaLinha = (item: ItemAgenda, hojeIso: string, jeito: AgendaLinhaProps["jeito"]) => {
  const dias = diasEntre(hojeIso, item.data);
  const vencido = atrasado(item, hojeIso);
  if (jeito === "painel") {
    if (vencido) return `${item.detalhe} · venceu ${diaMes(item.data)} (${quandoEm(dias)})`;
    return item.pago ? `${item.detalhe} · ${textoDoPago(item)}` : item.detalhe;
  }
  if (vencido) return `${diaMes(item.data)} · ${item.detalhe} · ${quandoEm(dias)}`;
  if (item.pago) return `${diaMes(item.data)} · ${item.detalhe} · ${textoDoPago(item)}`;
  if (dias === 0) return item.detalhe;
  return `${diaMes(item.data)} · ${quandoEm(dias)} · ${item.detalhe}`;
};

// Uma conta da Agenda: de onde vem, o valor e o que fazer (pagar, receber, confirmar, desfazer, ver).
export const AgendaLinha = ({ item, hojeIso, jeito, comBotao, onAcao, onEditar }: AgendaLinhaProps) => {
  const Icone = iconeDaOrigem(item.origem);
  const rotulo = rotuloDaAcao(item);
  const mostraBotao = rotulo !== null && (comBotao || IMEDIATAS.includes(item.acao));
  const linhaClicavel = rotulo !== null && !mostraBotao;
  const entra = item.sentido === "receber";

  return (
    <div
      className={cn(
        "relative flex items-center gap-2.5 px-4 py-3 text-foreground",
        jeito === "painel" ? "border-t border-white/6" : "glass rounded-xl",
        linhaClicavel && "transition-colors hover:bg-white/3",
      )}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/6">
        <Icone className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {linhaClicavel ? (
          <button
            type="button"
            aria-label={`${rotulo} ${item.nome}`}
            onClick={() => onAcao(item)}
            className="block max-w-full truncate text-left text-[14px] font-medium after:absolute after:inset-0 after:rounded-xl after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {item.nome}
          </button>
        ) : (
          <p className="truncate text-[14px] font-medium">{item.nome}</p>
        )}
        <p className="truncate text-[12.5px] text-muted-foreground">{detalheDaLinha(item, hojeIso, jeito)}</p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className={cn("text-[14px] tabular-nums", item.pago ? "text-muted-foreground" : entra && "text-success")}>
          {entra ? `+${brl(item.valor)}` : brl(item.valor)}
        </span>
        {mostraBotao && (
          <Button type="button" variant="outline" size="sm" className="h-[30px] rounded-full px-3 text-[12.5px]" onClick={() => onAcao(item)}>
            {rotulo}
          </Button>
        )}
      </div>
      {item.compromisso && onEditar && (
        <button
          type="button"
          aria-label={`Editar ${item.nome}`}
          onClick={() => onEditar(item.compromisso!)}
          className="relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full text-faint transition-colors hover:bg-white/6 hover:text-foreground"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
