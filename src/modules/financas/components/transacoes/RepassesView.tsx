import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CheckCircle, HandCoins, Info, Pencil, Plus, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FiltroMenu } from "@/modules/financas/components/transacoes/TransacoesFiltros";
import { brl } from "@/modules/financas/components/visao-geral/format";
import {
  filtrarRepasses,
  recebidoNoMes,
  resumoPorPessoa,
  type Repasse,
  type RepasseTx,
  type SituacaoRepasse,
} from "@/modules/financas/lib/repasses";

type RepassesViewProps = {
  repasses: Repasse[];
  todayIso: string;
  /** A consulta falhou (por exemplo, o banco ainda sem as colunas do repasse). */
  erro: boolean;
  onNovo: () => void;
  /** Marca a próxima devolução como recebida. */
  onReceber: (tx: RepasseTx) => void;
  onEditar: (repasse: Repasse) => void;
  onExcluir: (repasse: Repasse) => void;
};

const reais = (cents: number) => brl(cents / 100);
const centavos = (amount: number | string) => Math.round(Number(amount) * 100);

/** "10/12" no ano de hoje; "10/01/2027" em outro ano. */
const dataCurta = (iso: string, todayIso: string) =>
  iso.slice(0, 4) === todayIso.slice(0, 4) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const juntarNomes = (nomes: string[]) =>
  nomes.length <= 1 ? (nomes[0] ?? "") : `${nomes.slice(0, -1).join(", ")} e ${nomes[nomes.length - 1]}`;

const Rotulo = ({ children }: { children: ReactNode }) => (
  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{children}</p>
);

const SeloAmigo = () => (
  <span className="rounded-full border border-white/15 px-2 py-px text-[10.5px] font-semibold text-muted-foreground">amigo</span>
);

/** Barra do devolvido sobre o gasto (ciano: é dado). */
const Barra = ({ parte, total, label, className }: { parte: number; total: number; label?: string; className?: string }) => {
  const pct = total > 0 ? Math.min(100, Math.round((parte / total) * 100)) : 0;
  return (
    <div role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={cn("overflow-hidden rounded-full bg-white/7", className)}>
      <div className="h-full rounded-full bg-data" style={{ width: `${pct}%` }} />
    </div>
  );
};

const rotuloBarra = (devolvido: number, gastou: number) => {
  if (gastou > 0 && devolvido >= gastou) return "Devolveu tudo o que você gastou";
  if (devolvido <= 0) return "Ainda não devolveu";
  return `Devolveu ${Math.round((devolvido / gastou) * 100)}% do que você gastou`;
};

const tituloVazio: Record<SituacaoRepasse, string> = {
  aberto: "Nenhum repasse em aberto",
  quitados: "Nenhum repasse quitado",
  todos: "Nenhum repasse com esse filtro",
};

// Aba Repasses: quanto cada pessoa ainda deve e a lista dos repasses, com o Recebi.
// Desenho: docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md.
export const RepassesView = ({ repasses, todayIso, erro, onNovo, onReceber, onEditar, onExcluir }: RepassesViewProps) => {
  const [situacao, setSituacao] = useState<SituacaoRepasse>("aberto");
  const [pessoa, setPessoa] = useState("all");

  const pessoas = useMemo(() => resumoPorPessoa(repasses), [repasses]);
  const faltaCents = pessoas.reduce((sum, p) => sum + p.faltaCents, 0);
  const recebidoCents = useMemo(() => recebidoNoMes(repasses, todayIso.slice(0, 7)), [repasses, todayIso]);
  const mes = new Date(`${todayIso}T00:00:00`).toLocaleDateString("pt-BR", { month: "long" });
  const proximaData = useMemo(
    () =>
      repasses
        .flatMap((r) => r.devolucoes)
        .filter((tx) => tx.status !== "paid" && tx.date >= todayIso)
        .map((tx) => tx.date)
        .sort()[0] ?? null,
    [repasses, todayIso],
  );
  const devedores = pessoas.filter((p) => p.faltaCents > 0).map((p) => p.pessoa);
  const emAberto = repasses.filter((r) => !r.quitado).length;
  const lista = filtrarRepasses(repasses, situacao, pessoa);

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 px-1 text-[12.5px] leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 h-[15px] w-[15px] shrink-0" aria-hidden="true" />
        <span>
          Gastos que você pagou por alguém e que <b className="font-semibold text-foreground">voltam para você</b>. Ficam fora do resultado do
          mês; o dinheiro continua passando pelas suas contas, e as devoluções entram no saldo previsto e na Agenda.
        </span>
      </p>

      {erro ? (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>Não foi possível carregar os repasses. Recarregue a página; se continuar, confira se a atualização do banco dos repasses já foi aplicada.</span>
        </div>
      ) : repasses.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title="Nenhum repasse ainda"
          description="Quando pagar algo por alguém (mãe, pai, irmã, um amigo), lance aqui e acompanhe a devolução."
          action={<Button onClick={onNovo}><Plus />Novo repasse</Button>}
        />
      ) : (
        <>
          <section aria-label="Resumo dos repasses" className="glass-card flex flex-col gap-5 rounded-xl px-6 py-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <Rotulo>Falta receber</Rotulo>
                <p className="mt-2 text-[26px] tabular-nums text-data">{reais(faltaCents)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {devedores.length === 0
                    ? "Nada a receber."
                    : `de ${juntarNomes(devedores)}${proximaData ? ` · próxima devolução em ${dataCurta(proximaData, todayIso)}` : ""}`}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Recebido em {mes}{" "}
                <span data-recebido className="tabular-nums text-foreground">{reais(recebidoCents)}</span>
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {pessoas.map((p) => (
                <article key={p.pessoa} aria-label={p.pessoa} className="flex min-w-0 flex-col gap-2 rounded-lg border border-white/6 bg-white/3 px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">{p.pessoa}</span>
                      {p.amigo && <SeloAmigo />}
                    </span>
                    {p.atrasados > 0 ? (
                      <span className="whitespace-nowrap text-[11.5px] font-semibold text-destructive">{`${p.atrasados} atrasada${p.atrasados > 1 ? "s" : ""}`}</span>
                    ) : p.faltaCents === 0 ? (
                      <span className="whitespace-nowrap text-[11.5px] font-semibold text-success">em dia</span>
                    ) : null}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Falta</p>
                    <p className={cn("mt-0.5 text-lg tabular-nums", p.faltaCents > 0 ? "text-foreground" : "text-muted-foreground")}>{reais(p.faltaCents)}</p>
                  </div>
                  <Barra parte={p.devolvidoCents} total={p.gastouCents} label={rotuloBarra(p.devolvidoCents, p.gastouCents)} className="h-1.5" />
                  <p className="text-xs text-muted-foreground">
                    gastou <span className="tabular-nums">{reais(p.gastouCents)}</span> · devolveu <span className="tabular-nums">{reais(p.devolvidoCents)}</span>
                  </p>
                </article>
              ))}
            </div>
          </section>

          <section aria-label="Repasses" className="glass-card rounded-xl px-5 pb-1.5 pt-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2.5">
              <SegmentedControl
                size="sm"
                aria-label="Situação"
                value={situacao}
                onChange={setSituacao}
                options={[
                  { value: "aberto", label: <>Em aberto <span className="ml-1 tabular-nums text-muted-foreground">{emAberto}</span></> },
                  { value: "quitados", label: <>Quitados <span className="ml-1 tabular-nums text-muted-foreground">{repasses.length - emAberto}</span></> },
                  { value: "todos", label: "Todos" },
                ]}
              />
              <FiltroMenu label="Pessoa" allLabel="Todas" value={pessoa} onChange={setPessoa} options={pessoas.map((p) => ({ value: p.pessoa, label: p.pessoa }))} />
            </div>

            {lista.length === 0 ? (
              <EmptyState compact icon={HandCoins} title={tituloVazio[situacao]} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] table-fixed text-sm">
                  <thead>
                    <tr className="border-b border-white/7 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <th scope="col" className="w-[9%] px-2.5 py-2.5 font-semibold">Data</th>
                      <th scope="col" className="w-[18%] px-2.5 py-2.5 font-semibold">O que foi</th>
                      <th scope="col" className="w-[12%] px-2.5 py-2.5 font-semibold">Pessoa</th>
                      <th scope="col" className="w-[11%] px-2.5 py-2.5 text-right font-semibold">Valor</th>
                      <th scope="col" className="w-[17%] px-2.5 py-2.5 font-semibold">Devolvido</th>
                      <th scope="col" className="w-[17%] px-2.5 py-2.5 font-semibold">Próxima devolução</th>
                      <th scope="col" className="w-[16%] px-2.5 py-2.5">
                        <span className="sr-only">Ações</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map((repasse) => {
                      const proxima = repasse.proxima;
                      const atrasada = Boolean(proxima && proxima.tx.date < todayIso);
                      return (
                        <tr key={repasse.id} className="border-b border-white/5 last:border-b-0 hover:bg-white/[0.035]">
                          <td className="px-2.5 py-2.5 text-[12.5px] tabular-nums text-muted-foreground">{dataCurta(repasse.data, todayIso)}</td>
                          <th scope="row" className="break-words px-2.5 py-2.5 text-left font-medium text-foreground">{repasse.descricao}</th>
                          <td className="px-2.5 py-2.5 text-muted-foreground">
                            <span className="flex flex-wrap items-center gap-1.5">
                              {repasse.pessoa}
                              {repasse.amigo && <SeloAmigo />}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-right tabular-nums text-foreground">{reais(repasse.valorCents)}</td>
                          <td className="px-2.5 py-2.5">
                            <div className="flex max-w-[170px] flex-col gap-1.5">
                              <span className="text-xs tabular-nums text-muted-foreground">
                                <span className="text-foreground">{reais(repasse.devolvidoCents)}</span> de {reais(repasse.valorCents)}
                              </span>
                              <Barra parte={repasse.devolvidoCents} total={repasse.valorCents} className="h-1" />
                            </div>
                          </td>
                          <td className="px-2.5 py-2.5">
                            {proxima ? (
                              <div className="flex flex-col gap-0.5">
                                <span className="flex items-center gap-1.5">
                                  {atrasada && <span className="rounded-full bg-destructive/15 px-2 py-0.5 text-[11px] font-semibold text-destructive">Atrasada</span>}
                                  <span className="tabular-nums text-foreground">{dataCurta(proxima.tx.date, todayIso)}</span>
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  <span className="tabular-nums">{reais(centavos(proxima.tx.amount))}</span> · {proxima.total > 1 ? `${proxima.indice} de ${proxima.total}` : "de uma vez"}
                                </span>
                              </div>
                            ) : (
                              <span className="text-muted-foreground">Quitado</span>
                            )}
                          </td>
                          <td className="px-2.5 py-1.5">
                            <div className="flex items-center justify-end gap-0.5">
                              {proxima && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  aria-label={`Marcar devolução de ${repasse.descricao} como recebida`}
                                  className="h-[30px] gap-1.5 px-3 text-xs"
                                  onClick={() => onReceber(proxima.tx)}
                                >
                                  <CheckCircle className="h-[13px] w-[13px]" aria-hidden="true" />
                                  Recebi
                                </Button>
                              )}
                              {repasse.gasto && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon-pill"
                                    aria-label={`Editar ${repasse.descricao}`}
                                    className="h-[30px] w-[30px] text-muted-foreground hover:text-foreground"
                                    onClick={() => onEditar(repasse)}
                                  >
                                    <Pencil className="h-[15px] w-[15px]" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon-pill"
                                    aria-label={`Excluir ${repasse.descricao}`}
                                    className="h-[30px] w-[30px] text-muted-foreground hover:text-destructive"
                                    onClick={() => onExcluir(repasse)}
                                  >
                                    <Trash2 className="h-[15px] w-[15px]" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
