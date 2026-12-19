import { useEffect, useRef, useState } from "react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useCronometro } from "../hooks/useCronometro";
import { formatarCronometro, formatarDuracao, semanaDe, totaisDaSemana, totalDoDia } from "../lib/metricas";
import { prepararSino, tocarSino, vibrar } from "../lib/sino";
import type { MetricEntry } from "../lib/tipos";

// Rótulos curtos para caber no celular; o "min" fica só para o leitor de tela e numa legenda abaixo.
const minutos = (n: number) => (
  <>
    {n}
    <span className="sr-only"> min</span>
  </>
);
const TEMPOS = [
  { value: "livre", label: "Livre" },
  { value: "5", label: minutos(5) },
  { value: "10", label: minutos(10) },
  { value: "15", label: minutos(15) },
  { value: "20", label: minutos(20) },
  { value: "30", label: minutos(30) },
];

// O sino só toca se a contagem chegou a zero agora há pouco; ao destravar o celular muito depois, fecha mudo.
const JANELA_DO_SINO_MS = 5000;
// Passado isto, Cancelar pede confirmação (o tempo meditado não é gravado).
const CANCELA_SEM_PERGUNTAR_SEG = 60;

const RAIO = 54;
const VOLTA = 2 * Math.PI * RAIO;

type Props = {
  hoje: string;
  /** Os registros da semana de `hoje` (a tela já os lê). */
  registros: MetricEntry[];
  temHabitoLigado: boolean;
  /** Nome de um hábito solto que o botão liga ("Meditar"); sem ele, o botão cria um. */
  nomeParaLigar?: string | null;
  onCriarHabito: () => void;
};

export const AbaMeditar = ({ hoje, registros, temHabitoLigado, nomeParaLigar = null, onCriarHabito }: Props) => {
  const { rodando, agoraMs, iniciar, parar, cancelar } = useCronometro();
  const [escolha, setEscolha] = useState("livre");
  const [confirmandoCancelar, setConfirmandoCancelar] = useState(false);

  const meditando = rodando?.metric === "meditacao" ? rodando : null;
  const planejado = meditando?.planned_minutes ?? null;
  const inicioMs = meditando?.started_at ? Date.parse(meditando.started_at) : null;
  const decorrido = inicioMs === null ? 0 : Math.max(0, Math.floor((agoraMs - inicioMs) / 1000));
  const restante = planejado ? planejado * 60 - decorrido : null;

  // O sino toca uma vez por meditação, só quando esta aba vê a contagem passar de > 0 para ≤ 0.
  // Aberta já vencida (o app estava fechado), não toca: o provedor grava início + minutos.
  const viuPositivo = useRef<string | null>(null);
  const tocou = useRef<string | null>(null);
  const idMeditando = meditando?.id ?? null;
  useEffect(() => {
    if (!idMeditando || restante === null) return;
    if (restante > 0) {
      viuPositivo.current = idMeditando;
      return;
    }
    if (viuPositivo.current !== idMeditando || tocou.current === idMeditando) return;
    tocou.current = idMeditando;
    const passouMs = inicioMs !== null && planejado ? agoraMs - (inicioMs + planejado * 60_000) : 0;
    if (passouMs <= JANELA_DO_SINO_MS) {
      tocarSino();
      vibrar();
    }
    void parar();
  }, [idMeditando, restante, parar, agoraMs, inicioMs, planejado]);

  // Mantém a tela acesa durante a meditação com tempo. O navegador solta a trava quando a página
  // some; ao voltar a ficar visível, pede de novo. Falhas são ignoradas.
  const comTempo = idMeditando !== null && planejado !== null;
  useEffect(() => {
    if (!comTempo) return;
    let trava: { release(): Promise<void> } | null = null;
    let saiu = false;
    const pedir = () => {
      try {
        void navigator.wakeLock
          ?.request("screen")
          .then((t) => {
            if (saiu) void t.release().catch(() => {});
            else {
              void trava?.release().catch(() => {});
              trava = t;
            }
          })
          .catch(() => {});
      } catch {
        // Sem Wake Lock neste aparelho.
      }
    };
    const aoVoltar = () => {
      if (document.visibilityState === "visible") pedir();
    };
    pedir();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      saiu = true;
      document.removeEventListener("visibilitychange", aoVoltar);
      void trava?.release().catch(() => {});
    };
  }, [comTempo, idMeditando]);

  const hojeSeg = totalDoDia(registros, "meditacao", hoje, agoraMs);
  const semanaSeg = totaisDaSemana(registros, semanaDe(hoje).de, agoraMs).reduce((s, d) => s + d.meditacao, 0);

  const iniciando = useRef(false);
  const [aguardando, setAguardando] = useState(false);
  const comecar = async () => {
    if (iniciando.current) return;
    iniciando.current = true;
    setAguardando(true);
    prepararSino();
    try {
      await iniciar("meditacao", escolha === "livre" ? null : Number(escolha));
    } finally {
      iniciando.current = false;
      setAguardando(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-6 py-6">
      {meditando ? (
        <>
          <div className="relative flex size-56 items-center justify-center">
            {planejado ? (
              <svg viewBox="0 0 120 120" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                <circle cx="60" cy="60" r={RAIO} fill="none" strokeWidth="4" className="stroke-white/10" />
                <circle
                  cx="60"
                  cy="60"
                  r={RAIO}
                  fill="none"
                  strokeWidth="4"
                  strokeLinecap="round"
                  className="stroke-data"
                  strokeDasharray={VOLTA}
                  strokeDashoffset={VOLTA * Math.min(1, Math.max(0, decorrido / (planejado * 60)))}
                />
              </svg>
            ) : null}
            <span className="metric-value tabular-nums text-5xl text-foreground">
              {formatarCronometro(restante !== null ? Math.max(0, restante) : decorrido)}
            </span>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void parar()}>Terminar</Button>
            <Button
              variant="outline"
              onClick={() => (decorrido > CANCELA_SEM_PERGUNTAR_SEG ? setConfirmandoCancelar(true) : void cancelar())}
            >
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center gap-1.5">
            <SegmentedControl aria-label="Tempo da meditação" value={escolha} onChange={setEscolha} options={TEMPOS} size="sm" />
            <p className="text-xs text-muted-foreground" aria-hidden="true">
              minutos
            </p>
          </div>
          <Button onClick={() => void comecar()} disabled={aguardando}>Começar</Button>
        </>
      )}

      <p className="tabular-nums text-sm text-muted-foreground">
        Hoje {formatarDuracao(hojeSeg)} · Semana {formatarDuracao(semanaSeg)}
      </p>

      {!temHabitoLigado && (
        <div className="flex flex-col items-center gap-2 text-center text-sm text-muted-foreground">
          <p>Ligue um hábito à meditação para ele ficar feito sozinho.</p>
          <Button variant="outline" size="sm" onClick={onCriarHabito}>
            {nomeParaLigar ? `Ligar o hábito ${nomeParaLigar}` : "Criar hábito de meditação"}
          </Button>
        </div>
      )}

      <AlertDialog open={confirmandoCancelar && meditando !== null} onOpenChange={setConfirmandoCancelar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar a meditação?</AlertDialogTitle>
            <AlertDialogDescription>O tempo não vai ser gravado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar meditando</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                setConfirmandoCancelar(false);
                void cancelar();
              }}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
