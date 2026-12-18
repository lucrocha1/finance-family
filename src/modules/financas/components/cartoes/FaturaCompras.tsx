import { CreditCard } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { cn } from "@/lib/utils";
import { splitInstallmentSuffix } from "@/modules/financas/lib/transacoes";

import { brl, categoriaDaCompra, diaMes, type CompraLinha } from "./cartao";

type FaturaComprasProps = {
  compras: CompraLinha[];
  total: number;
  onEditar: (compra: CompraLinha) => void;
};

const cabecalho = "pb-2.5 text-left text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground";
const celula = "border-t border-white/6 px-2.5 py-2.5 text-[13px]";

// As compras da fatura escolhida: data, descrição (parcela com o selo "3/10"), categoria e valor. O repasse
// aparece como "Repasse · Pessoa", com o valor em cinza (fica fora do resultado do mês).
export const FaturaCompras = ({ compras, total, onEditar }: FaturaComprasProps) => {
  if (compras.length === 0) return <EmptyState compact icon={CreditCard} title="Nenhuma compra nesta fatura" className="border-0 py-10" />;

  const ordenadas = [...compras].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            <th scope="col" className={cn(cabecalho, "w-16 pl-2.5")}>
              Data
            </th>
            <th scope="col" className={cn(cabecalho, "px-2.5")}>
              Descrição
            </th>
            <th scope="col" className={cn(cabecalho, "px-2.5")}>
              Categoria
            </th>
            <th scope="col" className={cn(cabecalho, "px-2.5 text-right")}>
              Valor
            </th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((compra) => {
            const { name, suffix } = splitInstallmentSuffix(compra.description || "Sem descrição");
            return (
              <tr key={compra.id} className="hover:bg-white/3">
                <td className={cn(celula, "tabular-nums text-muted-foreground")}>{diaMes(compra.date)}</td>
                <td className={celula}>
                  <button type="button" onClick={() => onEditar(compra)} className="flex items-center gap-1.5 text-left font-medium text-foreground hover:underline">
                    <span>{name}</span>
                    {suffix && (
                      <span className="rounded-full border border-white/14 px-2 py-px text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                        {suffix.replace(/[()]/g, "")}
                      </span>
                    )}
                  </button>
                </td>
                <td className={cn(celula, "text-muted-foreground")}>{categoriaDaCompra(compra)}</td>
                <td className={cn(celula, "text-right tabular-nums", compra.repasse_id ? "text-muted-foreground" : "text-foreground")}>
                  {brl(Number(compra.amount || 0))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex justify-end gap-2.5 border-t border-white/6 px-2.5 pt-3 text-[13px]">
        <span className="text-muted-foreground">Total da fatura</span>
        <span className="font-medium tabular-nums text-foreground">{brl(total)}</span>
      </div>
    </div>
  );
};
