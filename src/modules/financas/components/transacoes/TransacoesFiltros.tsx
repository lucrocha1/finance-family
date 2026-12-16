import { ChevronLeft, ChevronRight } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type TipoFiltro = "all" | "income" | "expense" | "transfer";
export type SituacaoFiltro = "all" | "paid" | "pending" | "overdue";
type Opcao = { value: string; label: string };

type FiltroMenuProps = {
  label: string;
  allLabel: string;
  value: string;
  onChange: (value: string) => void;
  options: Opcao[];
};

/** Menu de filtro: mostra o nome do filtro em "todas" e "Filtro: valor" quando há escolha. */
export const FiltroMenu = ({ label, allLabel, value, onChange, options }: FiltroMenuProps) => {
  const escolhido = value === "all" ? null : options.find((option) => option.value === value);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={label}
        className={cn(
          "h-9 w-auto gap-1.5 rounded-full border-white/9 bg-white/3 pl-3.5 pr-2.5 text-[13px] focus:ring-offset-0",
          escolhido ? "text-foreground" : "text-muted-foreground",
        )}
      >
        <SelectValue>{escolhido ? `${label}: ${escolhido.label}` : label}</SelectValue>
      </SelectTrigger>
      <SelectContent className="border-border bg-card text-card-foreground">
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

type TransacoesFiltrosProps = {
  /** "Dezembro de 2026". */
  monthLabel: string;
  onMonth: (delta: -1 | 1) => void;
  type: TipoFiltro;
  onType: (value: TipoFiltro) => void;
  status: SituacaoFiltro;
  onStatus: (value: SituacaoFiltro) => void;
  category: string;
  onCategory: (value: string) => void;
  account: string;
  onAccount: (value: string) => void;
  card: string;
  onCard: (value: string) => void;
  categories: { id: string; name: string }[];
  accounts: { id: string; name: string }[];
  cards: { id: string; name: string }[];
};

// Filtros numa linha, sem painel: o mês, o tipo e os quatro menus.
export const TransacoesFiltros = (props: TransacoesFiltrosProps) => (
  <div role="group" aria-label="Filtros" className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
    <div className="flex items-center gap-0.5 rounded-full bg-white/4 p-[3px]">
      <Button variant="ghost" size="icon-pill" aria-label="Mês anterior" className="h-[30px] w-[30px]" onClick={() => props.onMonth(-1)}>
        <ChevronLeft />
      </Button>
      <p className="min-w-[140px] text-center text-[13.5px] font-semibold text-foreground">{props.monthLabel}</p>
      <Button variant="ghost" size="icon-pill" aria-label="Próximo mês" className="h-[30px] w-[30px]" onClick={() => props.onMonth(1)}>
        <ChevronRight />
      </Button>
    </div>
    <SegmentedControl
      size="sm"
      aria-label="Tipo"
      value={props.type}
      onChange={props.onType}
      options={[
        { value: "all", label: "Todos" },
        { value: "income", label: "Receitas" },
        { value: "expense", label: "Despesas" },
        { value: "transfer", label: "Transferências" },
      ]}
    />
    <div className="flex flex-wrap gap-2">
      <FiltroMenu
        label="Situação"
        allLabel="Todas"
        value={props.status}
        onChange={(value) => props.onStatus(value as SituacaoFiltro)}
        options={[
          { value: "paid", label: "Pago" },
          { value: "pending", label: "Pendente" },
          { value: "overdue", label: "Atrasado" },
        ]}
      />
      <FiltroMenu
        label="Categoria"
        allLabel="Todas"
        value={props.category}
        onChange={props.onCategory}
        options={props.categories.map((c) => ({ value: c.id, label: c.name }))}
      />
      <FiltroMenu
        label="Conta"
        allLabel="Todas"
        value={props.account}
        onChange={props.onAccount}
        options={props.accounts.map((a) => ({ value: a.id, label: a.name }))}
      />
      <FiltroMenu
        label="Cartão"
        allLabel="Todos"
        value={props.card}
        onChange={props.onCard}
        options={[{ value: "none", label: "Sem cartão" }, ...props.cards.map((c) => ({ value: c.id, label: c.name }))]}
      />
    </div>
  </div>
);
