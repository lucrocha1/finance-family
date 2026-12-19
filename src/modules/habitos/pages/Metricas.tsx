import { useRef, useState } from "react";
import { addDays, addWeeks, format, parseISO } from "date-fns";
import { Activity, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { useToday } from "@/hooks/useToday";
import { CartaoMetrica } from "../components/CartaoMetrica";
import { GraficoDaSemana } from "../components/GraficoDaSemana";
import { SessaoDialog } from "../components/SessaoDialog";
import { SessoesDoDia } from "../components/SessoesDoDia";
import { useCronometro } from "../hooks/useCronometro";
import { useRegistros } from "../hooks/useRegistros";
import { DIAS_DA_SEMANA, diaDaSemana, isoDoDia } from "../lib/dias";
import { formatarDuracao, semanaDe, totaisDaSemana, totalDoDia } from "../lib/metricas";
import { METRICA_LABEL, type MetricEntry, type Metrica } from "../lib/tipos";

// Métricas: o cronômetro de cada métrica, a semana em gráfico e as sessões do dia escolhido.
// Desenho: docs/superpowers/specs/2026-12-18-flow-habitos-metricas-design.md ("Métricas").

const METRICAS: Metrica[] = ["trabalho", "estudo", "meditacao"];
// DD/MM no ano corrente; fora dele, DD/MM/AAAA.
const dataCurta = (dia: string, hoje: string) => format(parseISO(dia), dia.slice(0, 4) === hoje.slice(0, 4) ? "dd/MM" : "dd/MM/yyyy");

type Janela = { modo: "editar"; registro: MetricEntry } | { modo: "lancar" } | null;

const MetricasPage = () => {
  const hoje = isoDoDia(useToday());
  const atual = semanaDe(hoje);
  // A segunda-feira da semana vista; null = a atual (que vira sozinha à meia-noite).
  const [segundaVista, setSegundaVista] = useState<string | null>(null);
  const de = segundaVista && segundaVista < atual.de ? segundaVista : atual.de;
  const naAtual = de === atual.de;
  const ate = isoDoDia(addDays(parseISO(de), 6));
  const { registros, loading, lancar, editar, apagar } = useRegistros({ de, ate });
  // Os cartões mostram hoje, qualquer que seja a semana na tela.
  const doDia = useRegistros({ de: hoje, ate: hoje });
  const { rodando, agoraMs, iniciar, parar } = useCronometro();
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const [janela, setJanela] = useState<Janela>(null);
  const [carregou, setCarregou] = useState(false);
  // Um ▶/■ por vez: o segundo toque, antes da resposta do primeiro, não dispara outra chamada.
  const ocupadoRef = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const comTrava = async (acao: () => Promise<unknown>) => {
    if (ocupadoRef.current) return;
    ocupadoRef.current = true;
    setOcupado(true);
    try {
      await acao();
    } finally {
      ocupadoRef.current = false;
      setOcupado(false);
    }
  };

  // Só o primeiro carregamento troca a tela pelo esqueleto; ao mudar de semana ela fica no lugar.
  if (!loading && !carregou) setCarregou(true);
  if (loading && !carregou) return <PageSkeleton />;

  const emUso = escolhido && escolhido >= de && escolhido <= ate ? escolhido : hoje >= de && hoje <= ate ? hoje : de;
  const semana = totaisDaSemana(registros, de, agoraMs);
  const somas = METRICAS.map((m) => ({ m, seg: semana.reduce((s, d) => s + d[m], 0) }));
  const vazia = registros.length === 0;
  const tituloDoDia = `${DIAS_DA_SEMANA.find((d) => d.n === diaDaSemana(emUso))?.curto ?? ""} ${dataCurta(emUso, hoje)}`;

  return (
    <div className="space-y-5">
      <PageHeader description="Tempo de trabalho, estudo e meditação" />

      <div className="grid gap-3 md:grid-cols-3">
        {METRICAS.map((m) => (
          <CartaoMetrica
            key={m}
            metrica={m}
            totalHojeSeg={totalDoDia(doDia.registros, m, hoje, agoraMs)}
            rodando={rodando?.metric === m ? rodando : null}
            agoraMs={agoraMs}
            ocupado={ocupado}
            onLigar={() => void comTrava(() => iniciar(m))}
            onParar={() => void comTrava(() => parar())}
            acao={
              m === "meditacao" ? (
                <Button asChild variant="outline" size="pill">
                  <Link to="/habitos?vista=meditar">Meditar</Link>
                </Button>
              ) : undefined
            }
          />
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-pill" aria-label="Semana anterior" onClick={() => setSegundaVista(isoDoDia(addWeeks(parseISO(de), -1)))}>
            <ChevronLeft aria-hidden="true" />
          </Button>
          <h2 className="text-sm font-medium tabular-nums text-foreground">{`Semana ${dataCurta(de, hoje)} – ${dataCurta(ate, hoje)}`}</h2>
          <Button variant="ghost" size="icon-pill" aria-label="Próxima semana" disabled={naAtual} onClick={() => setSegundaVista(isoDoDia(addWeeks(parseISO(de), 1)))}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <p className="tabular-nums text-sm text-muted-foreground">
          {somas.map(({ m, seg }) => `${METRICA_LABEL[m]} ${formatarDuracao(seg)}`).join(" · ")}
        </p>
      </div>

      {vazia ? (
        <EmptyState
          icon={Activity}
          title="Nada medido nesta semana"
          action={
            <Button size="pill" onClick={() => setJanela({ modo: "lancar" })}>
              <Plus aria-hidden="true" />
              Lançar tempo
            </Button>
          }
        />
      ) : (
        <>
          <div className="glass-card p-4">
            <GraficoDaSemana dias={semana} diaEscolhido={emUso} onEscolherDia={setEscolhido} />
          </div>
          <div className="glass-card p-4">
            <SessoesDoDia
              titulo={`Sessões de ${tituloDoDia}`}
              dia={emUso}
              registros={registros.filter((r) => r.day === emUso)}
              agoraMs={agoraMs}
              onEditar={(registro) => setJanela({ modo: "editar", registro })}
              onApagar={(id) => void apagar(id).then(() => doDia.recarregar())}
              onAdicionar={() => setJanela({ modo: "lancar" })}
            />
          </div>
        </>
      )}

      {janela?.modo === "editar" && (
        <SessaoDialog
          key={janela.registro.id}
          aberto
          onFechar={() => setJanela(null)}
          modo="editar"
          registro={janela.registro}
          dia={janela.registro.day}
          outras={registros}
          agoraMs={agoraMs}
          onSalvar={async (patch) => {
            const ok = await editar(janela.registro.id, patch);
            if (ok) void doDia.recarregar();
            return ok;
          }}
        />
      )}
      {janela?.modo === "lancar" && (
        <SessaoDialog key="novo" aberto onFechar={() => setJanela(null)} modo="lancar" dia={emUso} outras={registros} agoraMs={agoraMs} onSalvar={async (n) => {
            const ok = await lancar(n);
            if (ok) void doDia.recarregar();
            return ok;
          }} />
      )}
    </div>
  );
};

export default MetricasPage;
