import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { dividirBloco, mesmoBloco, problemaDoBloco } from "../lib/horario";
import { problemaDoHorario } from "../lib/tela";
import type { Bloco, DiaDaSemana } from "../lib/tipos";

type Props = {
  slots: Bloco[];
  onMudar(slots: Bloco[]): void;
  /** Há um horário livre digitado e ainda não acrescentado: quem usa não deve salvar nem fechar o editor. */
  onPendente?(pendente: boolean): void;
};

const DIAS: { n: DiaDaSemana; nome: string }[] = [
  { n: 1, nome: "Segunda" },
  { n: 2, nome: "Terça" },
  { n: 3, nome: "Quarta" },
  { n: 4, nome: "Quinta" },
  { n: 5, nome: "Sexta" },
  { n: 6, nome: "Sábado" },
];
// Os dois blocos da noite da FEA.
const PRONTOS = [
  { start: "19:30", end: "21:10" },
  { start: "21:20", end: "23:00" },
];

const ehPronto = (b: Bloco) => b.weekday <= 6 && PRONTOS.some((p) => p.start === b.start && p.end === b.end);
const nomeDoBloco = (b: Bloco) => `${DIAS[b.weekday - 1]?.nome ?? "Domingo"}, ${b.start} às ${b.end}`;
const emOrdem = (slots: Bloco[]) => [...slots].sort((a, b) => a.weekday - b.weekday || a.start.localeCompare(b.start));

// Os dias e as aulas de uma matéria: os blocos prontos da noite ou um horário livre, que se divide de 2 em 2 horas.
export const EditorDeHorario = ({ slots, onMudar, onPendente }: Props) => {
  const [dia, setDia] = useState<DiaDaSemana>(1);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const pendente = start !== "" || end !== "";
  const avisar = useRef(onPendente);
  avisar.current = onPendente;
  useEffect(() => {
    avisar.current?.(pendente);
  }, [pendente]);
  useEffect(() => () => avisar.current?.(false), []);
  const apagar = () => {
    setStart("");
    setEnd("");
  };

  const alternar = (bloco: Bloco) =>
    onMudar(
      slots.some((s) => mesmoBloco(s, bloco)) ? slots.filter((s) => !mesmoBloco(s, bloco)) : emOrdem([...slots, bloco]),
    );

  const livre: Bloco = { weekday: dia, start, end };
  const completo = start !== "" && end !== "";
  const partes = completo ? dividirBloco(livre) : [];
  const problemaDoLivre = completo ? (problemaDoBloco(livre) ?? problemaDoHorario([...slots, ...partes])) : null;
  const problema = problemaDoHorario(slots);
  const outros = slots.filter((s) => !ehPronto(s));

  const acrescentar = () => {
    onMudar(emOrdem([...slots, ...partes]));
    apagar();
  };

  return (
    <div className="glass-inner space-y-3 rounded-lg p-3">
      <div className="space-y-1">
        {DIAS.map(({ n, nome }) => (
          <div key={n} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-xs text-muted-foreground">{nome}</span>
            {PRONTOS.map((p) => {
              const bloco = { weekday: n, ...p };
              const ativo = slots.some((s) => mesmoBloco(s, bloco));
              return (
                <button
                  key={p.start}
                  type="button"
                  aria-pressed={ativo}
                  aria-label={nomeDoBloco(bloco)}
                  onClick={() => alternar(bloco)}
                  className={cn(
                    "min-h-11 min-w-16 rounded-full px-3 text-xs font-medium tabular-nums transition-colors",
                    ativo ? "bg-white/10 text-foreground" : "bg-white/4 text-muted-foreground hover:text-foreground",
                  )}
                >
                  {p.start}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {outros.length > 0 && (
        <ul className="space-y-1">
          {outros.map((b, i) => (
            <li key={`${nomeDoBloco(b)} ${i}`} className="flex items-center justify-between gap-2 text-sm">
              <span className="tabular-nums">{nomeDoBloco(b)}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0"
                aria-label={`Remover ${nomeDoBloco(b)}`}
                onClick={() => onMudar(slots.filter((s) => s !== b))}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Horário livre</p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Dia
            <select
              value={dia}
              onChange={(e) => setDia(Number(e.target.value) as DiaDaSemana)}
              className="block h-11 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            >
              {DIAS.map(({ n, nome }) => (
                <option key={n} value={n}>
                  {nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Começa
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="h-11 w-28 text-foreground" />
          </label>
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Termina
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className="h-11 w-28 text-foreground" />
          </label>
        </div>
        {partes.length > 1 && (
          <p role="status" className="text-xs text-muted-foreground">
            {start} às {end} vira {partes.length} aulas: {partes.map((p) => `${p.start} às ${p.end}`).join(" e ")}.
          </p>
        )}
        {problemaDoLivre && (
          <p role="alert" className="text-xs text-destructive">
            {problemaDoLivre}
          </p>
        )}
        <Button type="button" variant="outline" className="h-11" disabled={!completo || !!problemaDoLivre} onClick={acrescentar}>
          <Plus aria-hidden="true" />
          Acrescentar horário
        </Button>
        {/* O campo de hora de alguns celulares não deixa limpar. */}
        {pendente && (
          <Button type="button" variant="ghost" className="ml-2 h-11" onClick={apagar}>
            Apagar horário
          </Button>
        )}
      </div>

      {problema && (
        <p role="alert" className="text-xs text-destructive">
          {problema}
        </p>
      )}
    </div>
  );
};
