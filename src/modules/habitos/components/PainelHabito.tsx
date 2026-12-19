import { useState } from "react";

import { DetailPanel } from "@/components/base/DetailPanel";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { NAV_SPACES } from "@/components/layout/navigation";
import { enterQueConfirma } from "@/lib/teclado";
import { PARTE_LABEL, type Habit, type HabitDay, type ParteDoDia, type SituacaoDoDia } from "../lib/tipos";
import { CampoDias } from "./CampoDias";
import { GradeDoHistorico } from "./GradeDoHistorico";

type PainelHabitoProps = {
  habito: Habit | null;
  /** Os dias já carregados (só as últimas semanas): alimentam a grade. */
  dias: HabitDay[];
  hoje: string;
  /** Devolve se gravou (se não, o campo continua com o valor anterior). */
  onChange: (patch: Partial<Habit>) => Promise<boolean>;
  onMarcar: (dia: string, situacao: SituacaoDoDia) => void;
  onArquivar: () => void;
  onDesarquivar: () => void;
  onApagar: () => void;
  onFechar: () => void;
  /** Quantos dias feitos o hábito tem no banco todo (null se não deu para contar). */
  contarFeitos: () => Promise<number | null>;
};

const SEM_TELA = "__sem__";

const TELAS = NAV_SPACES.flatMap((espaco) =>
  espaco.items.filter((item) => item.path !== "/habitos").map((item) => ({ path: item.path, label: `${espaco.label} › ${item.label}` })),
);

const Linha = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[6.5rem_1fr] items-start gap-3">
    <span className="pt-1.5 text-xs text-muted-foreground">{rotulo}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

const textoDaConfirmacao = (n: number | null) => {
  if (n === null) return "Apagar o hábito e os dias feitos dele? Não dá para desfazer.";
  if (n === 0) return "Apagar o hábito? Não dá para desfazer.";
  if (n === 1) return "Apagar o hábito e o 1 dia feito dele? Não dá para desfazer.";
  return `Apagar o hábito e os ${n} dias feitos dele? Não dá para desfazer.`;
};

const Corpo = ({ habito, dias, hoje, onChange, onMarcar }: Pick<PainelHabitoProps, "dias" | "hoje" | "onChange" | "onMarcar"> & { habito: Habit }) => {
  const telas = habito.link_path && !TELAS.some((t) => t.path === habito.link_path) ? [...TELAS, { path: habito.link_path, label: habito.link_path }] : TELAS;
  return (
    <div className="space-y-4">
      <Input
        key={habito.name}
        defaultValue={habito.name}
        aria-label="Nome"
        maxLength={80}
        className="h-9 text-base font-medium"
        onBlur={(e) => {
          const v = e.target.value.trim();
          if (!v) e.target.value = habito.name;
          else if (v !== habito.name) void onChange({ name: v });
          else e.target.value = habito.name;
        }}
        onKeyDown={(e) => enterQueConfirma(e) && e.currentTarget.blur()}
      />

      <div className="space-y-3">
        <Linha rotulo="Dias">
          <CampoDias dias={habito.weekdays} onChange={(weekdays) => void onChange({ weekdays })} />
        </Linha>
        <Linha rotulo="Parte do dia">
          <SegmentedControl<ParteDoDia>
            size="sm"
            aria-label="Parte do dia"
            value={habito.part_of_day}
            onChange={(part_of_day) => void onChange({ part_of_day })}
            options={(Object.keys(PARTE_LABEL) as ParteDoDia[]).map((p) => ({ value: p, label: PARTE_LABEL[p] }))}
          />
        </Linha>
        <Linha rotulo="Liga com">
          <SegmentedControl<"nenhuma" | "meditacao">
            size="sm"
            aria-label="Liga com"
            value={habito.metric ?? "nenhuma"}
            onChange={(v) => void onChange({ metric: v === "meditacao" ? "meditacao" : null })}
            options={[
              { value: "nenhuma", label: "Nenhuma" },
              { value: "meditacao", label: "Meditação" },
            ]}
          />
        </Linha>
        <Linha rotulo="Anotar abre">
          <Select value={habito.link_path ?? SEM_TELA} onValueChange={(v) => void onChange({ link_path: v === SEM_TELA ? null : v })}>
            <SelectTrigger aria-label="Anotar abre" className="h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_TELA}>Nenhuma tela</SelectItem>
              {telas.map((t) => (
                <SelectItem key={t.path} value={t.path}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Linha>
      </div>

      <div className="space-y-1.5">
        <h3 className="text-sm font-medium">Histórico</h3>
        <GradeDoHistorico habito={habito} dias={dias} hoje={hoje} onMarcar={onMarcar} />
      </div>
    </div>
  );
};

export const PainelHabito = ({ habito, dias, hoje, onChange, onMarcar, onArquivar, onDesarquivar, onApagar, onFechar, contarFeitos }: PainelHabitoProps) => {
  // `undefined`: sem confirmação aberta; número ou null: aberta com a contagem (null = não deu para contar).
  const [confirmando, setConfirmando] = useState<number | null | undefined>(undefined);
  const pedirApagar = async () => {
    let n: number | null = null;
    try {
      n = await contarFeitos();
    } catch {
      n = null;
    }
    setConfirmando(n);
  };
  const arquivado = !!habito?.archived_at;
  return (
    <>
      <DetailPanel
        open={habito !== null}
        onOpenChange={(aberto) => {
          if (!aberto) onFechar();
        }}
        title="Hábito"
        footer={
          habito && (
            <div className="flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={arquivado ? onDesarquivar : onArquivar}>
                {arquivado ? "Desarquivar" : "Arquivar"}
              </Button>
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => void pedirApagar()}>
                Apagar
              </Button>
            </div>
          )
        }
      >
        {habito && <Corpo key={habito.id} habito={habito} dias={dias} hoje={hoje} onChange={onChange} onMarcar={onMarcar} />}
      </DetailPanel>
      <AlertDialog open={confirmando !== undefined} onOpenChange={(aberto) => !aberto && setConfirmando(undefined)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar este hábito?</AlertDialogTitle>
            <AlertDialogDescription>{textoDaConfirmacao(confirmando ?? null)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                setConfirmando(undefined);
                onApagar();
              }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
