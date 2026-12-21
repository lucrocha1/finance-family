import { cn } from "@/lib/utils";
import { atrasado, itensDoDia, semanasDoMes, type ItemAgenda, type Mes } from "@/modules/financas/lib/agenda";

import { mesLongo, valorCurto } from "./formato";

type AgendaCalendarioProps = {
  mes: Mes;
  itens: ItemAgenda[];
  hojeIso: string;
  diaEscolhido: string;
  onEscolher: (dia: string) => void;
};

const SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const CABEM = 3;

const Evento = ({ item, hojeIso }: { item: ItemAgenda; hojeIso: string }) => {
  const fechamento = item.origem === "fechamento";
  return (
    <span
      data-item
      className={cn(
        "flex min-w-0 items-center gap-[5px] rounded-[7px] px-1.5 py-0.5 text-[11px]",
        fechamento
          ? "italic text-muted-foreground"
          : item.pago
            ? "text-muted-foreground"
            : atrasado(item, hojeIso)
              ? "bg-destructive/15 text-destructive"
              : "bg-white/5 text-foreground",
      )}
    >
      <span className="min-w-0 flex-1 truncate">{item.pago ? `✓ ${item.nome}` : item.nome}</span>
      {!fechamento && (
        <span className={cn("shrink-0 text-[10.5px] tabular-nums", item.sentido === "receber" && !item.pago && "text-success")}>
          {item.sentido === "receber" ? `+${valorCurto(item.valor)}` : valorCurto(item.valor)}
        </span>
      )}
    </span>
  );
};

const Legenda = () => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11.5px] text-muted-foreground">
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-destructive" aria-hidden="true" />
      atrasado
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />a receber
    </span>
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden="true">✓</span>
      pago
    </span>
  </div>
);

// O mês em semanas de domingo a sábado; cada dia mostra suas contas e, clicado, vira o dia do painel (o de outro
// mês leva a tela para o mês dele).
export const AgendaCalendario = ({ mes, itens, hojeIso, diaEscolhido, onEscolher }: AgendaCalendarioProps) => (
  <div className="space-y-3">
    <div className="glass overflow-hidden rounded-xl">
      <div className="grid grid-cols-7">
        {SEMANA.map((d) => (
          <div key={d} className="px-2 py-2 text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {semanasDoMes(mes)
          .flat()
          .map(({ dia, doMes }) => {
            // Dia de fora do mês fica sem contas: a lista só tem o mês visto (e o que está em aberto até hoje + 7).
            const doDia = doMes ? itensDoDia(itens, dia) : [];
            const resto = doDia.length - CABEM;
            const escolhido = dia === diaEscolhido;
            const numero = Number(dia.slice(8, 10));
            return (
              <button
                key={dia}
                type="button"
                data-dia={dia}
                aria-label={`${numero} de ${mesLongo(dia)}`}
                aria-pressed={escolhido}
                onClick={() => onEscolher(dia)}
                className={cn(
                  "flex min-h-[104px] min-w-0 flex-col items-stretch gap-[3px] border-l border-t border-white/6 p-1.5 text-left transition-colors hover:bg-white/3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring [&:nth-child(7n+1)]:border-l-0",
                  !doMes && "bg-background/40",
                  escolhido && "bg-white/4",
                )}
              >
                <span
                  className={cn(
                    "grid h-[26px] w-[26px] place-items-center rounded-full text-xs tabular-nums",
                    dia === hojeIso ? "bg-primary font-semibold text-primary-foreground" : doMes ? "text-foreground" : "text-faint",
                    escolhido && dia !== hojeIso && "ring-1 ring-white/40",
                  )}
                >
                  {numero}
                </span>
                {doDia.slice(0, CABEM).map((item) => (
                  <Evento key={item.chave} item={item} hojeIso={hojeIso} />
                ))}
                {resto > 0 && <span className="px-1.5 text-[11px] text-muted-foreground">+{resto}</span>}
              </button>
            );
          })}
      </div>
    </div>
    <Legenda />
  </div>
);
