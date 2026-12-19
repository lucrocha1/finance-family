import { useEffect, useRef, useState } from "react";
import { format, isValid, parse, parseISO } from "date-fns";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sobrepostas } from "../lib/metricas";
import { METRICA_LABEL, type MetricEntry, type Metrica } from "../lib/tipos";

/** O que a edição grava: horários (sessão) ou minutos (lançado à mão). */
export type PatchDaSessao = { started_at?: string; ended_at?: string; value?: number };
export type NovoLancamento = { metric: Metrica; day: string; value: number };

type Props = {
  aberto: boolean;
  onFechar: () => void;
  dia: string;
  /** Os outros registros do período, para avisar quando a sessão encosta em outra. */
  outras: MetricEntry[];
  /** Para recusar o futuro; sem ele vale Date.now(). */
  agoraMs?: number;
} & (
  | { modo: "editar"; registro: MetricEntry; onSalvar: (patch: PatchDaSessao) => Promise<boolean> }
  | { modo: "lancar"; registro?: undefined; onSalvar: (novo: NovoLancamento) => Promise<boolean> }
);

const hhmm = (iso: string | null) => (iso ? format(parseISO(iso), "HH:mm") : "");
const diaLocal = (iso: string) => format(parseISO(iso), "yyyy-MM-dd");
const emData = (dia: string, hora: string): Date | null => {
  const d = parse(`${dia} ${hora}`, "yyyy-MM-dd HH:mm", new Date());
  return isValid(d) ? d : null;
};
const numero = (texto: string) => (texto === "" ? 0 : Number(texto));
const minutosDe = (horas: string, minutos: string) => numero(horas) * 60 + numero(minutos);

const campoClasse = "text-sm text-foreground tabular-nums";

const CampoDuracao = ({
  horas,
  minutos,
  onHoras,
  onMinutos,
}: {
  horas: string;
  minutos: string;
  onHoras: (v: string) => void;
  onMinutos: (v: string) => void;
}) => (
  <div className="grid grid-cols-2 gap-3">
    <label className="block space-y-1 text-xs text-muted-foreground">
      Horas
      <Input type="number" min={0} max={24} value={horas} onChange={(e) => onHoras(e.target.value)} className={campoClasse} />
    </label>
    <label className="block space-y-1 text-xs text-muted-foreground">
      Minutos
      <Input type="number" min={0} max={59} value={minutos} onChange={(e) => onMinutos(e.target.value)} className={campoClasse} />
    </label>
  </div>
);

// Editar uma sessão (horários ou, se foi lançada à mão, a duração) ou lançar tempo à mão.
export const SessaoDialog = (props: Props) => {
  const { aberto, onFechar, dia, outras, agoraMs, modo, registro } = props;

  const aMao = modo === "editar" && registro.started_at === null;
  const aberta = modo === "editar" && !!registro.started_at && !registro.ended_at;

  const [inicio, setInicio] = useState("");
  const [fim, setFim] = useState("");
  const [horas, setHoras] = useState("");
  const [minutos, setMinutos] = useState("");
  const [metrica, setMetrica] = useState<Metrica>("trabalho");
  const [diaLancado, setDiaLancado] = useState(dia);
  const [salvando, setSalvando] = useState(false);

  // Recomeça só ao abrir: uma recarga da lista com o dialog aberto não apaga o que foi digitado.
  const inicialRef = useRef({ registro, dia });
  inicialRef.current = { registro, dia };
  useEffect(() => {
    if (!aberto) return;
    const { registro: r, dia: d } = inicialRef.current;
    setInicio(hhmm(r?.started_at ?? null));
    setFim(hhmm(r?.ended_at ?? null));
    const total = r?.value ?? 0;
    setHoras(r?.value != null ? String(Math.floor(total / 60)) : "");
    setMinutos(r?.value != null ? String(total % 60) : "");
    setMetrica("trabalho");
    setDiaLancado(d);
    setSalvando(false);
  }, [aberto]);

  const agora = agoraMs ?? Date.now();
  const hoje = format(new Date(agora), "yyyy-MM-dd");

  // Horários da sessão editada: o início é no dia do registro; o fim, no dia em que ela terminou.
  const inicioData = modo === "editar" && !aMao ? emData(registro.day, inicio) : null;
  const fimData =
    modo === "editar" && !aMao && !aberta && registro.ended_at ? emData(diaLocal(registro.ended_at), fim) : null;

  let erro: string | null = null;
  if (modo === "editar" && !aMao) {
    if (!inicioData || (!aberta && !fimData)) erro = "Informe o horário.";
    else if (inicioData.getTime() > agora || (fimData && fimData.getTime() > agora)) erro = "Não dá para marcar no futuro.";
    else if (fimData && fimData.getTime() <= inicioData.getTime()) erro = "O fim tem que ser depois do início.";
  } else {
    const total = minutosDe(horas, minutos);
    if (!(total > 0)) erro = "Informe uma duração maior que zero.";
    else if (modo === "lancar" && diaLancado > hoje) erro = "Não dá para lançar num dia futuro.";
  }
  // Sem horário válido o aviso de duração só atrapalha: "Informe..." fica discreto até digitar.
  const erroVisivel = erro !== null && erro !== "Informe o horário." && erro !== "Informe uma duração maior que zero." ? erro : null;

  const encosta =
    modo === "editar" && !aMao && inicioData && !erro
      ? sobrepostas(
          { id: registro.id, started_at: inicioData.toISOString(), ended_at: fimData ? fimData.toISOString() : null },
          outras,
        ).length > 0
      : false;

  const salvar = async () => {
    if (erro || salvando) return;
    setSalvando(true);
    try {
      let ok: boolean;
      if (props.modo === "lancar") {
        ok = await props.onSalvar({ metric: metrica, day: diaLancado, value: minutosDe(horas, minutos) });
      } else if (aMao) {
        ok = await props.onSalvar({ value: minutosDe(horas, minutos) });
      } else if (inicioData) {
        ok = await props.onSalvar(
          fimData
            ? { started_at: inicioData.toISOString(), ended_at: fimData.toISOString() }
            : { started_at: inicioData.toISOString() },
        );
      } else {
        return;
      }
      if (ok) onFechar();
    } finally {
      setSalvando(false);
    }
  };

  const titulo = modo === "lancar" ? "Lançar tempo" : aMao ? "Editar duração" : "Editar sessão";

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          <DialogDescription className="sr-only">
            {modo === "lancar" ? "Métrica, dia e duração do tempo lançado." : "Horários ou duração do registro."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {modo === "lancar" && (
            <>
              <div className="space-y-1 text-xs text-muted-foreground">
                <span>Métrica</span>
                <Select value={metrica} onValueChange={(v) => setMetrica(v as Metrica)}>
                  <SelectTrigger aria-label="Métrica" className="text-sm text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(METRICA_LABEL) as Metrica[]).map((m) => (
                      <SelectItem key={m} value={m}>
                        {METRICA_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <label className="block space-y-1 text-xs text-muted-foreground">
                Dia
                <Input
                  type="date"
                  value={diaLancado}
                  max={hoje}
                  onChange={(e) => setDiaLancado(e.target.value)}
                  className={campoClasse}
                />
              </label>
            </>
          )}

          {modo === "editar" && !aMao && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1 text-xs text-muted-foreground">
                Início
                <Input type="time" value={inicio} onChange={(e) => setInicio(e.target.value)} className={campoClasse} />
              </label>
              {!aberta && (
                <label className="block space-y-1 text-xs text-muted-foreground">
                  Fim
                  <Input type="time" value={fim} onChange={(e) => setFim(e.target.value)} className={campoClasse} />
                </label>
              )}
            </div>
          )}

          {(modo === "lancar" || aMao) && (
            <CampoDuracao horas={horas} minutos={minutos} onHoras={setHoras} onMinutos={setMinutos} />
          )}

          {erroVisivel && (
            <p role="alert" className="text-xs text-destructive">
              {erroVisivel}
            </p>
          )}
          {encosta && <p className="text-xs text-warning">Esta sessão encosta em outra.</p>}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={erro !== null || salvando} onClick={() => void salvar()}>
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
