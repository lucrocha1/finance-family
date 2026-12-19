import { useEffect, useRef, useState } from "react";
import { addDays, format, isValid, parse, parseISO } from "date-fns";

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
const inteiro = (texto: string) => texto === "" || /^\d+$/.test(texto);
const minutosDe = (horas: string, minutos: string) => Number(horas || 0) * 60 + Number(minutos || 0);

/** Erro da duração (horas e minutos inteiros, minutos de 0 a 59, total maior que zero) ou null. */
function erroDaDuracao(horas: string, minutos: string): string | null {
  if (horas === "" && minutos === "") return "Informe a duração.";
  if (!inteiro(horas) || !inteiro(minutos)) return "Use números inteiros, sem sinal.";
  if (Number(minutos || 0) > 59) return "Os minutos vão de 0 a 59.";
  if (minutosDe(horas, minutos) <= 0) return "A duração tem que ser maior que zero.";
  return null;
}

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
  const salvandoRef = useRef(false);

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
    salvandoRef.current = false;
  }, [aberto]);

  const agora = agoraMs ?? Date.now();
  const hoje = format(new Date(agora), "yyyy-MM-dd");

  // Horário que o usuário não mexeu fica como estava (com os segundos); só o alterado vira o digitado.
  const horarioEditavel = modo === "editar" && !aMao;
  const inicioMudou = horarioEditavel && inicio !== hhmm(registro.started_at);
  const fimMudou = horarioEditavel && !aberta && fim !== hhmm(registro.ended_at);
  const inicioData = horarioEditavel
    ? inicioMudou
      ? emData(registro.day, inicio)
      : parseISO(registro.started_at as string)
    : null;
  // O fim se monta no dia do INÍCIO; se o horário cair no início ou antes dele, é o dia seguinte (a sessão
  // que cruzou a meia-noite). Assim um cronômetro esquecido (começou 09:00, parou 08:00 do dia seguinte)
  // se corrige com 18:00 no mesmo dia.
  let fimData: Date | null = null;
  if (horarioEditavel && !aberta && registro.ended_at) {
    if (!fimMudou) fimData = parseISO(registro.ended_at);
    else if (inicioData) {
      const noDia = emData(format(inicioData, "yyyy-MM-dd"), fim);
      fimData = noDia && noDia.getTime() <= inicioData.getTime() ? addDays(noDia, 1) : noDia;
    }
  }

  let erro: string | null = null;
  if (horarioEditavel) {
    if (!inicioData || (!aberta && !fimData)) erro = "Informe o horário.";
    else if (inicioData.getTime() > agora || (fimData && fimData.getTime() > agora)) erro = "Não dá para marcar no futuro.";
    else if (fimData && fimData.getTime() <= inicioData.getTime()) erro = "O fim tem que ser depois do início.";
  } else {
    erro = erroDaDuracao(horas, minutos);
    if (!erro && modo === "lancar") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(diaLancado) || !isValid(parseISO(diaLancado))) erro = "Escolha o dia.";
      else if (diaLancado > hoje) erro = "Não dá para lançar num dia futuro.";
    }
  }
  // "Informe..." é o estado de partida (campo vazio): fica sem aviso até digitar.
  const erroVisivel = erro !== null && !erro.startsWith("Informe") ? erro : null;

  const encosta =
    horarioEditavel && inicioData && !erro
      ? sobrepostas(
          { id: registro.id, started_at: inicioData.toISOString(), ended_at: fimData ? fimData.toISOString() : null },
          outras,
        ).length > 0
      : false;

  const salvar = async () => {
    if (erro || salvandoRef.current) return;
    salvandoRef.current = true;
    setSalvando(true);
    try {
      let ok = true;
      if (props.modo === "lancar") {
        ok = await props.onSalvar({ metric: metrica, day: diaLancado, value: minutosDe(horas, minutos) });
      } else if (aMao) {
        const value = minutosDe(horas, minutos);
        if (value !== registro.value) ok = await props.onSalvar({ value });
      } else if (inicioData) {
        // Só vai o que mudou; sem mudança nenhuma, fecha sem gravar.
        const patch: PatchDaSessao = {};
        if (inicioMudou) patch.started_at = inicioData.toISOString();
        if (fimMudou && fimData) patch.ended_at = fimData.toISOString();
        if (Object.keys(patch).length > 0) ok = await props.onSalvar(patch);
      }
      if (ok) onFechar();
    } finally {
      salvandoRef.current = false;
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
          {encosta && (
            <p role="status" className="text-xs text-warning">
              Esta sessão encosta em outra.
            </p>
          )}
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
