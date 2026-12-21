import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { campo, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { encerrado, pontosConferidos, ultimoPonto, valorNaData, type FotoValor, type Investimento, type Movimento, type PontoValor } from "@/modules/financas/lib/carteira";

import { digitosDe, digitosDoValor, mostrarDinheiro, valorDe } from "./dinheiro";
import { brl, corDoSinal, dataCompleta, diaMes, sinalBrl, sinalPct } from "./formato";

type AtualizarValoresDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investimentos: Investimento[];
  movimentos: Movimento[];
  pontos: PontoValor[];
  fotos: FotoValor[];
  hojeIso: string;
  /** Só este investimento (o "Atualizar valor" da tela dele). */
  somente?: string;
  onSalvar: (data: string, itens: { investmentId: string; valor: number }[]) => Promise<boolean>;
};

// Atualizar valores: quanto vale cada investimento numa data (pode ser passada). Em branco não muda.
export const AtualizarValoresDialog = ({ open, onOpenChange, investimentos, movimentos, pontos, fotos, hojeIso, somente, onSalvar }: AtualizarValoresDialogProps) => {
  const linhas = investimentos.filter((i) => !encerrado(i, movimentos) && (!somente || i.id === somente));
  const [data, setData] = useState(hojeIso);
  const [digitos, setDigitos] = useState<Record<string, string>>({});
  // O que veio preenchido (o ponto já gravado na data): igual não vai para salvar, senão o ponto ganharia a hora de
  // agora e os movimentos do dia registrados depois dele passariam a contar como de antes.
  const [originais, setOriginais] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  // O ponto já digitado na data vem preenchido (salvar de novo troca o valor do dia).
  const preenchidosNa = (dia: string) =>
    Object.fromEntries(
      linhas.map((i) => {
        const p = pontos.find((x) => x.investment_id === i.id && x.valor_em === dia && x.origem !== "resgate");
        return [i.id, p ? digitosDoValor(p.valor) : ""];
      }),
    );

  // Só ao abrir: com a janela aberta, a lista recarregada não apaga o que está sendo digitado.
  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setData(hojeIso);
    const preenchidos = preenchidosNa(hojeIso);
    setDigitos(preenchidos);
    setOriginais(preenchidos);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reabre só na transição para aberta
  }, [open, hojeIso]);

  const inicioDe = (id: string) =>
    movimentos
      .filter((m) => m.investment_id === id && m.consolidated)
      .map((m) => m.date)
      .sort()[0] ?? null;

  const habilitadas = linhas.filter((i) => {
    const inicio = inicioDe(i.id);
    return inicio !== null && data >= inicio;
  });
  const preenchidas = habilitadas.filter((i) => digitos[i.id] && digitos[i.id] !== originais[i.id]);
  const rotuloSalvar = preenchidas.length === 0 ? "Salvar valores" : preenchidas.length === 1 ? "Salvar 1 valor" : `Salvar ${preenchidas.length} valores`;

  const salvar = async () => {
    if (preenchidas.length === 0) return;
    setSalvando(true);
    const ok = await onSalvar(
      data,
      preenchidas.map((i) => ({ investmentId: i.id, valor: valorDe(digitos[i.id]) })),
    );
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[680px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>{somente ? "Atualizar valor" : "Atualizar valores"}</DialogTitle>
          <DialogDescription>Digite quanto vale cada investimento nesta data. O que ficar em branco não muda.</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <div className="space-y-1.5">
            <Label htmlFor="valores-data" className={rotulo}>
              Valores de
            </Label>
            <Input
              id="valores-data"
              type="date"
              value={data}
              max={hojeIso}
              onChange={(e) => {
                const dia = e.target.value || hojeIso;
                setData(dia);
                const preenchidos = preenchidosNa(dia);
                setDigitos(preenchidos);
                setOriginais(preenchidos);
              }}
              className={cn(campo, "w-[170px]")}
            />
          </div>
          <p className={cn(dica, "mb-2 flex-[1_1_240px]")}>Pode ser uma data passada: com o extrato em mãos, dá para preencher os meses anteriores.</p>
        </div>

        <div className="mt-1">
          {linhas.map((i) => {
            const inicio = inicioDe(i.id);
            const bloqueada = inicio === null || data < inicio;
            const ultimo = ultimoPonto(pontosConferidos(pontos.filter((p) => p.investment_id === i.id)));
            const estimado = valorNaData(i, movimentos, pontos, fotos, data, hojeIso).valor;
            const mostraEstimado = !ultimo || Math.round(ultimo.valor * 100) !== Math.round(estimado * 100);
            const digitado = digitos[i.id] ? valorDe(digitos[i.id]) : null;
            const diferenca = digitado === null ? null : digitado - estimado;
            return (
              <div key={i.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-white/6 py-3">
                <div className="flex min-w-0 flex-[1_1_200px] flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">{i.name}</span>
                  <span className="text-xs text-muted-foreground">
                    <span>{ultimo ? `último ${brl(ultimo.valor)} em ${diaMes(ultimo.valor_em)}` : "sem valor conferido"}</span>
                    {mostraEstimado && !bloqueada && <span>{` · estimado ${brl(estimado)}`}</span>}
                  </span>
                </div>
                <Input
                  aria-label={`Valor de ${i.name}`}
                  inputMode="numeric"
                  value={mostrarDinheiro(digitos[i.id] ?? "")}
                  placeholder={bloqueada ? "" : brl(estimado)}
                  disabled={bloqueada}
                  onChange={(e) => setDigitos((atual) => ({ ...atual, [i.id]: digitosDe(e.target.value) }))}
                  className={cn(campo, "w-[150px] flex-[0_0_150px] text-right tabular-nums")}
                />
                <span className="flex-[0_0_140px] text-right text-xs tabular-nums">
                  {bloqueada ? (
                    <span className="text-muted-foreground">{inicio ? `começou em ${dataCompleta(inicio)}` : "ainda sem aporte"}</span>
                  ) : diferenca === null ? (
                    <span className="text-faint">fica como está</span>
                  ) : (
                    <span className={corDoSinal(diferenca)}>{`${sinalBrl(diferenca)}${estimado > 0 ? ` · ${sinalPct((diferenca / estimado) * 100)}` : ""}`}</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
        <p className={dica}>A diferença compara com o estimado: o último valor mais os aportes e menos os resgates desde então.</p>

        <DialogFooter className="mt-2 flex items-center justify-between gap-2 sm:justify-between">
          <span className="text-xs text-muted-foreground">{`${preenchidas.length} de ${linhas.length} preenchidos`}</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="button" onClick={() => void salvar()} disabled={salvando || preenchidas.length === 0}>
              {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {rotuloSalvar}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
