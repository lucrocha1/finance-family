import { useEffect, useRef, useState } from "react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useCronometro } from "../hooks/useCronometro";
import { formatarCronometro, formatarDuracao, semanaDe, totaisDaSemana, totalDoDia } from "../lib/metricas";
import { prepararSino, tocarSino, vibrar } from "../lib/sino";
import type { MetricEntry } from "../lib/tipos";

const TEMPOS = [
  { value: "livre", label: "Livre" },
  { value: "5", label: "5 min" },
  { value: "10", label: "10 min" },
  { value: "15", label: "15 min" },
  { value: "20", label: "20 min" },
  { value: "30", label: "30 min" },
];

const RAIO = 54;
const VOLTA = 2 * Math.PI * RAIO;

type Props = {
  hoje: string;
  /** Os registros da semana de `hoje` (a tela já os lê). */
  registros: MetricEntry[];
  temHabitoLigado: boolean;
  onCriarHabito: () => void;
};

export const AbaMeditar = ({ hoje, registros, temHabitoLigado, onCriarHabito }: Props) => {
  const { rodando, agoraMs, iniciar, parar, cancelar } = useCronometro();
  const [escolha, setEscolha] = useState("livre");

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
    tocarSino();
    vibrar();
    void parar();
  }, [idMeditando, restante, parar]);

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
            <Button variant="outline" onClick={() => void cancelar()}>
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <>
          <SegmentedControl aria-label="Tempo da meditação" value={escolha} onChange={setEscolha} options={TEMPOS} size="sm" />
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
            Criar hábito de meditação
          </Button>
        </div>
      )}
    </div>
  );
};
