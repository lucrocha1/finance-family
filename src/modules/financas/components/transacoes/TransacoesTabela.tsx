import type { MouseEvent, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle, CreditCard, HandCoins, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { brl } from "@/modules/financas/components/visao-geral/format";
import { isInvoicePayment } from "@/modules/financas/lib/invoicePayment";
import { isRepasse } from "@/modules/financas/lib/repasses";
import { asSingle, computedStatus, splitInstallmentSuffix, type TransactionRow } from "@/modules/financas/lib/transacoes";

type TransacoesTabelaProps = {
  rows: TransactionRow[];
  todayIso: string;
  /** Quantas linhas a lista filtrada tem, e o trecho desta página. */
  total: number;
  startIndex: number;
  endIndex: number;
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
  /** Clique na linha (o aporte vai para Investimentos, o pagamento de dívida para a dívida; o resto abre a edição). */
  onOpen: (tx: TransactionRow) => void;
  /** Transação de pagamento de dívida → id da dívida (essas linhas só mudam pela tela da dívida). */
  dividaDaTransacao?: Map<string, string>;
  /** Transação de pagamento de compromisso da Agenda → vencimento dele (só muda pela Agenda). */
  compromissoDaTransacao?: Map<string, string>;
  onEdit: (tx: TransactionRow) => void;
  onPay: (tx: TransactionRow) => void;
  onDelete: (tx: TransactionRow) => void;
};

const dayMonth = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

const Acao = ({ label, onClick, className, children }: { label: string; onClick: () => void; className?: string; children: ReactNode }) => (
  <Button
    type="button"
    variant="ghost"
    size="icon-pill"
    aria-label={label}
    className={cn("h-[30px] w-[30px] text-muted-foreground hover:text-foreground [&_svg]:size-[15px]", className)}
    onClick={(event: MouseEvent) => {
      event.stopPropagation();
      onClick();
    }}
  >
    {children}
  </Button>
);

const Cabecalho = ({ className, children }: { className: string; children: ReactNode }) => (
  <th scope="col" className={cn("px-3 pb-2.5 pt-0.5 text-left text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground", className)}>
    {children}
  </th>
);

// A lista do mês, como a de hoje: Data, Descrição, Categoria, Valor, Conta e as ações ao passar o mouse.
const linkDeOrigem =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/15 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground";

export const TransacoesTabela = ({
  rows,
  todayIso,
  total,
  startIndex,
  endIndex,
  page,
  pageCount,
  onPage,
  onOpen,
  onEdit,
  onPay,
  onDelete,
  dividaDaTransacao,
  compromissoDaTransacao,
}: TransacoesTabelaProps) => (
  <>
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <Cabecalho className="w-[9%] pl-2">Data</Cabecalho>
            <Cabecalho className="w-[33%]">Descrição</Cabecalho>
            <Cabecalho className="w-[18%]">Categoria</Cabecalho>
            <Cabecalho className="w-[16%]">Valor</Cabecalho>
            <Cabecalho className="w-[15%]">Conta</Cabecalho>
            <Cabecalho className="w-[9%]">
              <span className="sr-only">Ações</span>
            </Cabecalho>
          </tr>
        </thead>
        <tbody>
          {rows.map((tx) => {
            const status = computedStatus(tx, todayIso);
            const { name, suffix } = splitInstallmentSuffix(tx.description || "Sem descrição");
            const category = asSingle(tx.categories);
            const account = asSingle(tx.accounts);
            const card = asSingle(tx.cards);
            const invoicePay = isInvoicePayment(tx);
            const neutral = invoicePay || tx.type === "transfer";
            // Repasse: o dinheiro não é do Lucas; o valor fica em cinza claro, como fatura e aporte, mas com o sinal.
            const repasse = isRepasse(tx);
            const recurring = Boolean(tx.is_recurring) || Boolean(tx.recurrence_parent_id);
            const cardPurchase = Boolean(tx.card_id) && tx.type === "expense";
            const prefix = neutral ? "" : tx.type === "income" ? "+" : tx.type === "expense" ? "-" : "";
            const valueTone = neutral || repasse ? "text-foreground/80" : tx.type === "income" ? "text-success" : "text-destructive";
            const cell = "border-t border-white/6 px-3 py-2.5 align-middle";

            return (
              <tr key={tx.id} className="group cursor-pointer hover:bg-white/[0.035]" onClick={() => onOpen(tx)}>
                <td className={cn(cell, "pl-2 text-[12.5px] tabular-nums text-muted-foreground")}>{dayMonth(tx.date)}</td>
                <th scope="row" className={cn(cell, "text-left font-medium text-foreground")}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>{name}</span>
                    {suffix && <span className="text-xs font-normal tabular-nums text-muted-foreground">{suffix}</span>}
                    {repasse && tx.type === "income" && (
                      <span className="rounded-full border border-white/15 px-2 py-px text-[10.5px] font-semibold text-muted-foreground">Devolução</span>
                    )}
                    {recurring && (
                      <span className="rounded-full border border-white/15 px-2 py-px text-[10.5px] font-semibold text-muted-foreground">Recorrente</span>
                    )}
                  </div>
                </th>
                <td className={cn(cell, "text-muted-foreground")}>
                  {invoicePay ? (
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Pagamento de fatura
                    </div>
                  ) : repasse ? (
                    <div className="flex items-center gap-2">
                      <HandCoins className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {`Repasse · ${tx.repasse_pessoa ?? ""}`}
                    </div>
                  ) : category?.name ? (
                    <div className="flex items-center gap-2">
                      <span className="h-[7px] w-[7px] shrink-0 rounded-full bg-muted-foreground/60" aria-hidden="true" />
                      {category.name}
                    </div>
                  ) : (
                    <span className="text-muted-foreground/70">Sem categoria</span>
                  )}
                </td>
                <td className={cn(cell, "whitespace-nowrap")}>
                  <div className="flex items-center gap-2">
                    {status === "pending" && <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">Pendente</span>}
                    {status === "overdue" && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">Atrasado</span>}
                    <span className={cn("tabular-nums", valueTone)}>
                      {prefix}
                      {brl(Number(tx.amount || 0))}
                    </span>
                  </div>
                </td>
                <td className={cn(cell, "text-muted-foreground")}>
                  {tx.card_id ? (
                    <div className="flex items-center gap-1.5">
                      <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {card?.name || "Cartão"}
                    </div>
                  ) : (
                    account?.name || "Sem conta"
                  )}
                </td>
                <td className={cn(cell, "pr-1")}>
                  {tx.investment_id ? (
                    <div className="flex justify-end">
                      <Link to={`/investments/${tx.investment_id}`} onClick={(event) => event.stopPropagation()} className={linkDeOrigem}>
                        Investimento
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : dividaDaTransacao?.has(tx.id) ? (
                    <div className="flex justify-end">
                      <Link to={`/debts/${dividaDaTransacao.get(tx.id)}`} onClick={(event) => event.stopPropagation()} className={linkDeOrigem}>
                        Dívida
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : compromissoDaTransacao?.has(tx.id) ? (
                    <div className="flex justify-end">
                      <Link to={`/schedule?dia=${compromissoDaTransacao.get(tx.id)}`} onClick={(event) => event.stopPropagation()} className={linkDeOrigem}>
                        Agenda
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  ) : (
                    <div className="flex min-h-[30px] justify-end opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 motion-reduce:transition-none">
                      {status !== "paid" && !cardPurchase && (
                        <Acao label={`Marcar ${name} como ${tx.type === "income" ? "recebida" : "paga"}`} onClick={() => onPay(tx)} className="hover:text-success">
                          <CheckCircle />
                        </Acao>
                      )}
                      <Acao label={`Editar ${name}`} onClick={() => onEdit(tx)}>
                        <Pencil />
                      </Acao>
                      <Acao label={`Excluir ${name}`} onClick={() => onDelete(tx)}>
                        <Trash2 />
                      </Acao>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/7 px-2 py-3 text-[12.5px] text-muted-foreground">
      <p>{`Mostrando ${total === 0 ? 0 : startIndex + 1}–${endIndex} de ${total}`}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="h-[34px]" disabled={page <= 1} onClick={() => onPage(Math.max(page - 1, 1))}>
          Anterior
        </Button>
        <Button variant="outline" size="sm" className="h-[34px]" disabled={page >= pageCount} onClick={() => onPage(Math.min(page + 1, pageCount))}>
          Próxima
        </Button>
      </div>
    </div>
  </>
);
