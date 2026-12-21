import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { parcelas, type Divida, type PagamentoDivida } from "@/modules/financas/lib/dividas";

import { brl, dataCompleta, diaMes, quandoEm, verbo } from "./formato";

type ParcelasListaProps = {
  divida: Divida;
  pagamentos: PagamentoDivida[];
  contas: { id: string; name: string }[];
  hojeIso: string;
  onPagar: () => void;
};

const POR_VEZ = 6;

const SELO = {
  paga: { texto: "Paga", classe: "bg-success/12 text-success" },
  atrasada: { texto: "Atrasada", classe: "bg-destructive/14 text-destructive" },
  a_vencer: { texto: "A vencer", classe: "bg-white/6 text-muted-foreground" },
} as const;

// As parcelas de uma dívida parcelada: 6 em volta da próxima em aberto (as três últimas pagas e as seguintes) e o
// "ver todas". Paga mostra quando e de onde; atrasada, há quantos dias; a próxima a vencer, em quantos. O Pagar fica
// só na primeira em aberto (o banco fecha sempre a mais antiga).
export const ParcelasLista = ({ divida, pagamentos, contas, hojeIso, onPagar }: ParcelasListaProps) => {
  const [todas, setTodas] = useState(false);
  const lista = parcelas(divida, pagamentos, hojeIso);
  if (lista.length === 0) return null;

  const primeiraAberta = divida.installments_paid ?? 0;
  const inicio = Math.max(0, Math.min(primeiraAberta - 3, lista.length - POR_VEZ));
  const visiveis = todas ? lista : lista.slice(inicio, inicio + POR_VEZ);
  const proximaAVencer = lista.find((p) => p.situacao === "a_vencer")?.numero ?? null;
  const ultima = lista[lista.length - 1];
  const dia = Number(divida.start_date.slice(8, 10));

  const detalhe = (p: (typeof lista)[number]) => {
    if (p.situacao === "atrasada") return quandoEm(p.dias);
    if (p.situacao === "a_vencer") return p.numero === proximaAVencer ? quandoEm(p.dias) : "";
    const pg = p.pagamento;
    if (!pg) return "";
    if (!pg.transaction_id) return `em ${diaMes(pg.date)} · fora do app`;
    const conta = contas.find((c) => c.id === pg.account_id)?.name;
    return conta ? `em ${diaMes(pg.date)} · ${conta}` : `em ${diaMes(pg.date)}`;
  };

  return (
    <section aria-label="Parcelas" className="glass overflow-hidden rounded-xl pt-1.5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <h2 className="text-[15px] font-medium text-foreground">Parcelas</h2>
        <span className="text-[12.5px] text-muted-foreground">{`${lista.length} × ${brl(divida.installment_amount ?? 0)} · todo dia ${dia}`}</span>
      </div>
      <ol>
        {visiveis.map((p) => {
          const selo = SELO[p.situacao];
          const pagarAqui = divida.status === "active" && p.numero === primeiraAberta + 1;
          return (
            <li key={p.numero} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-white/6 px-5 py-2.5">
              <span className="w-8 shrink-0 text-[12.5px] tabular-nums text-muted-foreground">{p.numero}</span>
              <span className="w-[92px] shrink-0 text-[13px] tabular-nums">{dataCompleta(p.vence)}</span>
              <span className="w-[96px] shrink-0 text-[13.5px] tabular-nums">{brl(p.valor)}</span>
              <span className="flex min-w-0 flex-[1_1_200px] flex-wrap items-center gap-2">
                <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-medium", selo.classe)}>{selo.texto}</span>
                <span className="text-xs text-muted-foreground">{detalhe(p)}</span>
              </span>
              <span className="flex w-[84px] justify-end">
                {pagarAqui && (
                  <Button type="button" size="sm" className="h-[34px] rounded-full px-3.5" aria-label={`${verbo(divida)} a parcela ${p.numero}`} onClick={onPagar}>
                    {verbo(divida)}
                  </Button>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {!todas && lista.length > POR_VEZ && (
        <div className="border-t border-white/6 px-5 py-3">
          <button type="button" className="text-[13px] font-medium text-muted-foreground hover:text-foreground" onClick={() => setTodas(true)}>
            {inicio === 0
              ? `Ver as ${lista.length - POR_VEZ} restantes, até ${dataCompleta(ultima.vence)}`
              : `Ver todas as ${lista.length} parcelas`}
          </button>
        </div>
      )}
    </section>
  );
};
