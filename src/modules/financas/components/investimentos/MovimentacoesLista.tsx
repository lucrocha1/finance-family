import { useState } from "react";
import { Check, Trash2, Undo2, X } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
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
import { cn } from "@/lib/utils";
import type { ItemHistorico, Movimento, PontoValor } from "@/modules/financas/lib/carteira";

import { brl, dataCompleta } from "./formato";

type MovimentacoesListaProps = {
  itens: ItemHistorico[];
  contas: { id: string; name: string }[];
  onDesfazer: (m: Movimento) => Promise<boolean>;
  onConfirmar: (m: Movimento) => Promise<boolean>;
  onCancelar: (m: Movimento) => Promise<boolean>;
  onApagar: (p: PontoValor) => Promise<boolean>;
};

type Filtro = "todas" | "dinheiro" | "valores";
type Pergunta = { titulo: string; texto: string; acao: string; fazer: () => Promise<boolean> };
const POR_VEZ = 10;

const titulo = (i: ItemHistorico) => {
  if (i.tipo === "ponto") {
    const origem = i.ponto?.origem;
    return origem === "resgate" ? "Valor depois do resgate" : origem === "abertura" ? "Valor no começo" : origem === "legado" ? "Valor que o app tinha" : "Valor atualizado";
  }
  if (i.tipo === "abertura") return "Abertura";
  return i.tipo === "resgate" ? "Resgate" : "Aporte";
};

// Movimentações do investimento: aportes, resgates, abertura e pontos de valor, do mais novo ao mais antigo, com
// desfazer, confirmar/cancelar o agendado e apagar um valor digitado. Tudo pede confirmação dizendo o efeito.
export const MovimentacoesLista = ({ itens, contas, onDesfazer, onConfirmar, onCancelar, onApagar }: MovimentacoesListaProps) => {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [fazendo, setFazendo] = useState(false);

  const conta = (id: string | null) => contas.find((c) => c.id === id)?.name ?? "de origem";
  const filtrados = itens.filter((i) => (filtro === "todas" ? true : filtro === "valores" ? i.tipo === "ponto" : i.tipo === "aporte" || i.tipo === "resgate"));
  const visiveis = filtrados.slice(0, mostrar);

  const detalhe = (i: ItemHistorico) => {
    const m = i.mov;
    if (i.tipo === "ponto") {
      if (i.ponto?.origem === "resgate") return "o valor confirmado no resgate";
      if (i.ponto?.origem === "legado") return "guardado ao preencher um mês passado; não é valor conferido";
      return "marcação do valor; não mexe em conta";
    }
    if (!m) return "";
    if (m.kind === "abertura") return "o que já estava aplicado; não mexeu em conta";
    if (m.kind === "resgate") return `para a conta ${conta(m.account_id)}${Math.abs(m.realized_gain) > 0.004 ? ` · ganho de ${brl(m.realized_gain)}` : ""}`;
    return [`da conta ${conta(m.account_id)}`, m.descricao === "Aporte recorrente" ? "aporte recorrente" : null, i.pendente ? "agendado" : null].filter(Boolean).join(" · ");
  };

  const perguntar = (p: Pergunta) => setPergunta(p);

  // O que acontece com o valor de hoje ao apagar um ponto: só muda se for o mais recente e houver outro antes.
  const pontosEmOrdem = itens.filter((i) => i.tipo === "ponto");
  const efeitoDeApagar = (p: PontoValor) => {
    const anterior = pontosEmOrdem[0]?.ponto?.id === p.id ? pontosEmOrdem[1] : undefined;
    return anterior
      ? `Ele sai do gráfico; o valor de hoje passa a vir do valor de ${dataCompleta(anterior.data)}.`
      : "Ele sai do gráfico; o valor de hoje não muda.";
  };

  const acoes = (i: ItemHistorico) => {
    const m = i.mov;
    const p = i.ponto;
    const data = dataCompleta(i.data);
    if (m && m.kind === "aporte" && i.pendente && m.transaction_id) {
      return (
        <>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-3 text-muted-foreground"
            aria-label={`Confirmar o aporte de ${data}`}
            onClick={() => perguntar({ titulo: `Confirmar o aporte de ${brl(m.amount)}?`, texto: `Sai da conta ${conta(m.account_id)} hoje.`, acao: "Confirmar aporte", fazer: () => onConfirmar(m) })}
          >
            <Check className="mr-1 h-3.5 w-3.5" />
            Confirmar
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 rounded-full px-3 text-muted-foreground"
            aria-label={`Cancelar o aporte de ${data}`}
            onClick={() => perguntar({ titulo: `Cancelar o aporte agendado de ${brl(m.amount)} para ${data}?`, texto: "Nada saiu da conta ainda.", acao: "Cancelar aporte", fazer: () => onCancelar(m) })}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            Cancelar
          </Button>
        </>
      );
    }
    if (m && (m.kind === "aporte" || m.kind === "resgate") && m.transaction_id) {
      const aporte = m.kind === "aporte";
      return (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-full px-3 text-muted-foreground"
          aria-label={`Desfazer o ${aporte ? "aporte" : "resgate"} de ${data}`}
          onClick={() =>
            perguntar({
              titulo: `Desfazer o ${aporte ? "aporte" : "resgate"} de ${brl(m.amount)} de ${data}?`,
              texto: aporte ? `O dinheiro volta para a conta ${conta(m.account_id)} e sai do investido.` : `O dinheiro sai da conta ${conta(m.account_id)} e volta para o investimento.`,
              acao: "Desfazer",
              fazer: () => onDesfazer(m),
            })
          }
        >
          <Undo2 className="mr-1 h-3.5 w-3.5" />
          Desfazer
        </Button>
      );
    }
    if (p && p.origem !== "resgate") {
      return (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 rounded-full px-3 text-muted-foreground"
          aria-label={`Apagar o valor de ${data}`}
          onClick={() =>
            perguntar({ titulo: `Apagar o valor de ${brl(p.valor)} de ${data}?`, texto: efeitoDeApagar(p), acao: "Apagar valor", fazer: () => onApagar(p) })
          }
        >
          <Trash2 className="mr-1 h-3.5 w-3.5" />
          Apagar
        </Button>
      );
    }
    return null;
  };

  const valor = (i: ItemHistorico) => {
    if (i.tipo === "ponto") return <span className="text-data">{brl(i.valor)}</span>;
    if (i.tipo === "resgate") return <span className="text-success">{`+${brl(i.valor)}`}</span>;
    if (i.tipo === "abertura") return <span className="text-foreground">{brl(i.valor)}</span>;
    return <span className={i.pendente ? "text-muted-foreground" : "text-foreground"}>{`−${brl(i.valor)}`}</span>;
  };

  return (
    <section aria-label="Movimentações" className="glass overflow-hidden rounded-xl pt-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <h2 className="text-[15px] font-medium text-foreground">Movimentações</h2>
        <SegmentedControl
          size="sm"
          aria-label="Mostrar"
          value={filtro}
          onChange={(f) => {
            setFiltro(f);
            setMostrar(POR_VEZ);
          }}
          options={[
            { value: "todas", label: "Todas" },
            { value: "dinheiro", label: "Aportes e resgates" },
            { value: "valores", label: "Valores" },
          ]}
        />
      </div>
      {visiveis.length === 0 ? (
        <p className="border-t border-white/6 px-5 py-4 text-sm text-muted-foreground">Nada por aqui.</p>
      ) : (
        visiveis.map((i) => (
          <div key={i.chave} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/6 px-5 py-3">
            <span className="w-[88px] shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{dataCompleta(i.data)}</span>
            <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
              <span className="text-sm font-medium text-foreground">{titulo(i)}</span>
              <span className="text-[12.5px] text-muted-foreground">{detalhe(i)}</span>
            </span>
            <span className={cn("w-[130px] shrink-0 text-right text-[14.5px] tabular-nums")}>{valor(i)}</span>
            <span className="flex min-w-[100px] justify-end gap-1">{acoes(i)}</span>
          </div>
        ))
      )}
      {filtrados.length > mostrar && (
        <div className="border-t border-white/6 px-5 py-3">
          <button type="button" className="text-[13px] font-medium text-muted-foreground hover:text-foreground" onClick={() => setMostrar((n) => n + POR_VEZ)}>
            Ver mais
          </button>
        </div>
      )}

      <AlertDialog open={pergunta !== null} onOpenChange={(open) => !open && setPergunta(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{pergunta?.titulo}</AlertDialogTitle>
            <AlertDialogDescription>{pergunta?.texto}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={fazendo}
              onClick={async (event) => {
                event.preventDefault();
                if (!pergunta) return;
                setFazendo(true);
                const ok = await pergunta.fazer();
                setFazendo(false);
                if (ok) setPergunta(null);
              }}
            >
              {pergunta?.acao}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
