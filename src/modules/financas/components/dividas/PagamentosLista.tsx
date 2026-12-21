import { useState } from "react";
import { Undo2 } from "lucide-react";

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
import type { Divida, PagamentoDivida } from "@/modules/financas/lib/dividas";

import { brl, dataCompleta, meDeve, plural } from "./formato";

type PagamentosListaProps = {
  divida: Divida;
  pagamentos: PagamentoDivida[];
  contas: { id: string; name: string }[];
  onDesfazer: (p: PagamentoDivida) => Promise<boolean>;
};

const POR_VEZ = 10;

// Os pagamentos (ou recebimentos) da dívida, do mais novo ao mais antigo, com Desfazer e a confirmação dizendo o
// efeito. A dívida renegociada fica congelada: sem Desfazer.
export const PagamentosLista = ({ divida, pagamentos, contas, onDesfazer }: PagamentosListaProps) => {
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [alvo, setAlvo] = useState<PagamentoDivida | null>(null);
  const [fazendo, setFazendo] = useState(false);

  const recebe = meDeve(divida);
  const nomePagamento = recebe ? "recebimento" : "pagamento";
  const soma = pagamentos.reduce((s, p) => s + Math.round(p.amount * 100), 0) / 100;
  const conta = (p: PagamentoDivida) => contas.find((c) => c.id === p.account_id)?.name ?? "removida";
  const podeDesfazer = divida.status !== "renegotiated";

  const detalhe = (p: PagamentoDivida) => {
    if (!p.transaction_id) return "fora do app; não mexeu em conta";
    return recebe ? `para a conta ${conta(p)}` : `da conta ${conta(p)}`;
  };

  const efeito = (p: PagamentoDivida) => {
    const fim = p.installment_number !== null ? "a parcela reabre" : "o valor volta para o restante";
    if (!p.transaction_id) return `${fim.charAt(0).toUpperCase()}${fim.slice(1)}; nenhuma conta muda.`;
    return recebe ? `O dinheiro sai da conta ${conta(p)} e ${fim}.` : `O dinheiro volta para a conta ${conta(p)} e ${fim}.`;
  };

  return (
    <section aria-label={recebe ? "Recebimentos" : "Pagamentos"} className="glass overflow-hidden rounded-xl pt-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <h2 className="text-[15px] font-medium text-foreground">{recebe ? "Recebimentos" : "Pagamentos"}</h2>
        {pagamentos.length > 0 && (
          <span className="text-[12.5px] text-muted-foreground">{`${plural(pagamentos.length, nomePagamento, `${nomePagamento}s`)} · ${brl(soma)}`}</span>
        )}
      </div>
      {pagamentos.length === 0 ? (
        <p className="border-t border-white/6 px-5 py-4 text-sm text-muted-foreground">{`Nenhum ${nomePagamento} ainda.`}</p>
      ) : (
        pagamentos.slice(0, mostrar).map((p) => {
          const data = dataCompleta(p.date);
          return (
            <div key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/6 px-5 py-3">
              <span className="w-[88px] shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{data}</span>
              <span className="flex min-w-0 flex-[1_1_220px] flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">
                  {p.installment_number !== null ? `Parcela ${p.installment_number}` : recebe ? "Recebimento" : "Pagamento"}
                </span>
                <span className="text-[12.5px] text-muted-foreground">
                  <span>{detalhe(p)}</span>
                  {p.notes && <span>{` · ${p.notes}`}</span>}
                </span>
              </span>
              <span className="w-[120px] shrink-0 text-right text-[14.5px] tabular-nums text-foreground">{brl(p.amount)}</span>
              <span className="flex min-w-[100px] justify-end">
                {podeDesfazer && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 rounded-full px-3 text-muted-foreground"
                    aria-label={`Desfazer o ${nomePagamento} de ${data}`}
                    onClick={() => setAlvo(p)}
                  >
                    <Undo2 className="mr-1 h-3.5 w-3.5" />
                    Desfazer
                  </Button>
                )}
              </span>
            </div>
          );
        })
      )}
      {pagamentos.length > mostrar && (
        <div className="border-t border-white/6 px-5 py-3">
          <button type="button" className="text-[13px] font-medium text-muted-foreground hover:text-foreground" onClick={() => setMostrar((n) => n + POR_VEZ)}>
            Ver mais
          </button>
        </div>
      )}

      <AlertDialog open={alvo !== null} onOpenChange={(open) => !open && setAlvo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{alvo ? `Desfazer o ${nomePagamento} de ${brl(alvo.amount)} de ${dataCompleta(alvo.date)}?` : ""}</AlertDialogTitle>
            <AlertDialogDescription>{alvo ? efeito(alvo) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={fazendo}
              onClick={async (event) => {
                event.preventDefault();
                if (!alvo) return;
                setFazendo(true);
                const ok = await onDesfazer(alvo);
                setFazendo(false);
                if (ok) setAlvo(null);
              }}
            >
              Desfazer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
};
