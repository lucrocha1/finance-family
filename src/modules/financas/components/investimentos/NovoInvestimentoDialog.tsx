import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import type { TipoInvestimento } from "@/modules/financas/lib/carteira";

import { CampoDinheiro, TipoPilulas } from "./campos";
import { valorDe } from "./dinheiro";

export type NovoInvestimento = {
  nome: string;
  tipo: TipoInvestimento;
  instituicao: string | null;
  metaValor: number | null;
  metaData: string | null;
  notas: string | null;
} & ({ origem: "aplicado"; aplicado: number; valeHoje: number; desde: string } | { origem: "conta"; contaId: string; valor: number; data: string });

type NovoInvestimentoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contas: { id: string; name: string }[];
  hojeIso: string;
  onCriar: (n: NovoInvestimento) => Promise<boolean>;
};

// Novo investimento: o dinheiro já está aplicado (vira abertura, sem mexer em conta) ou sai de uma conta agora
// (vira um aporte; com data futura, fica agendado).
export const NovoInvestimentoDialog = ({ open, onOpenChange, contas, hojeIso, onCriar }: NovoInvestimentoDialogProps) => {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoInvestimento>("fixed_income");
  const [instituicao, setInstituicao] = useState("");
  const [origem, setOrigem] = useState<"aplicado" | "conta">("aplicado");
  const [aplicado, setAplicado] = useState("");
  const [valeHoje, setValeHoje] = useState("");
  const [valeEditado, setValeEditado] = useState(false);
  const [desde, setDesde] = useState(hojeIso);
  const [contaId, setContaId] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeIso);
  const [meta, setMeta] = useState("");
  const [metaData, setMetaData] = useState("");
  const [notas, setNotas] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setNome("");
    setTipo("fixed_income");
    setInstituicao("");
    setOrigem("aplicado");
    setAplicado("");
    setValeHoje("");
    setValeEditado(false);
    setDesde(hojeIso);
    setContaId(contas[0]?.id ?? "");
    setValor("");
    setData(hojeIso);
    setMeta("");
    setMetaData("");
    setNotas("");
    setErro(null);
  }, [open, hojeIso, contas]);

  const validar = (): string | null => {
    if (nome.trim().length < 2) return "Dê um nome com pelo menos 2 letras";
    if (origem === "aplicado") {
      if (valorDe(aplicado) <= 0) return "Informe quanto já está aplicado";
      if (valeEditado && !valeHoje) return "Informe quanto vale hoje";
      if (!desde || desde > hojeIso) return "A data não pode ser depois de hoje";
    } else {
      if (!contaId) return "Escolha a conta";
      if (valorDe(valor) <= 0) return "Informe o valor do aporte";
      if (!data) return "Informe a data do aporte";
    }
    if (valorDe(meta) > 0 && !metaData) return "Informe a data da meta";
    return null;
  };

  const criar = async () => {
    const problema = validar();
    if (problema) {
      setErro(problema);
      return;
    }
    setErro(null);
    const base = {
      nome: nome.trim(),
      tipo,
      instituicao: instituicao.trim() || null,
      metaValor: valorDe(meta) > 0 ? valorDe(meta) : null,
      metaData: valorDe(meta) > 0 ? metaData : null,
      notas: notas.trim() || null,
    };
    setSalvando(true);
    const ok = await onCriar(
      origem === "aplicado"
        ? { ...base, origem, aplicado: valorDe(aplicado), valeHoje: valorDe(valeEditado ? valeHoje : aplicado), desde }
        : { ...base, origem, contaId, valor: valorDe(valor), data },
    );
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
        <DialogHeader>
          <DialogTitle>Novo investimento</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className={campoBloco}>
            <Label htmlFor="novo-nome" className={rotulo}>
              Nome
            </Label>
            <Input id="novo-nome" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Tesouro Selic 2029, PETR4, Bitcoin" maxLength={120} className={campo} />
          </div>
          <TipoPilulas value={tipo} onChange={setTipo} />
          <div className={campoBloco}>
            <Label htmlFor="novo-instituicao" className={rotulo}>
              Instituição (opcional)
            </Label>
            <Input id="novo-instituicao" value={instituicao} onChange={(e) => setInstituicao(e.target.value)} placeholder="Ex.: Nubank, XP" maxLength={100} className={campo} />
          </div>

          <div className={campoBloco}>
            <p className={rotulo}>De onde vem o dinheiro</p>
            <SegmentedControl
              size="sm"
              aria-label="De onde vem o dinheiro"
              value={origem}
              onChange={setOrigem}
              options={[
                { value: "aplicado", label: "Já está aplicado" },
                { value: "conta", label: "Sai de uma conta agora" },
              ]}
            />
          </div>

          {origem === "aplicado" ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <CampoDinheiro
                  id="novo-aplicado"
                  rotulo="Quanto aplicou"
                  digitos={aplicado}
                  onChange={(d) => {
                    setAplicado(d);
                    if (!valeEditado) setValeHoje(d);
                  }}
                />
                <CampoDinheiro
                  id="novo-vale"
                  rotulo="Quanto vale hoje"
                  digitos={valeHoje}
                  onChange={(d) => {
                    setValeHoje(d);
                    setValeEditado(true);
                  }}
                />
              </div>
              <div className={campoBloco}>
                <Label htmlFor="novo-desde" className={rotulo}>
                  Desde
                </Label>
                <Input id="novo-desde" type="date" value={desde} max={hojeIso} onChange={(e) => setDesde(e.target.value)} className={campo} />
                <p className={dica}>Não mexe em conta: registra o que já estava aplicado.</p>
              </div>
            </>
          ) : (
            <>
              <div className={campoBloco}>
                <Label htmlFor="novo-conta" className={rotulo}>
                  Conta
                </Label>
                <Select value={contaId} onValueChange={setContaId}>
                  <SelectTrigger id="novo-conta" className={campo}>
                    <SelectValue placeholder="Escolha a conta" />
                  </SelectTrigger>
                  <SelectContent>
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <CampoDinheiro id="novo-valor" rotulo="Valor do aporte" digitos={valor} onChange={setValor} />
                <div className={campoBloco}>
                  <Label htmlFor="novo-data" className={rotulo}>
                    Data do aporte
                  </Label>
                  <Input id="novo-data" type="date" value={data} onChange={(e) => setData(e.target.value)} className={campo} />
                </div>
              </div>
              <p className={dica}>Data futura fica agendada: o dinheiro só sai quando você confirmar.</p>
            </>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <CampoDinheiro id="novo-meta" rotulo="Meta (opcional)" digitos={meta} onChange={setMeta} />
            {valorDe(meta) > 0 && (
              <div className={campoBloco}>
                <Label htmlFor="novo-meta-data" className={rotulo}>
                  Até quando
                </Label>
                <Input id="novo-meta-data" type="date" value={metaData} min={hojeIso} onChange={(e) => setMetaData(e.target.value)} className={campo} />
              </div>
            )}
          </div>
          <div className={campoBloco}>
            <Label htmlFor="novo-notas" className={rotulo}>
              Notas (opcional)
            </Label>
            <Input id="novo-notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} className={campo} />
          </div>

          {erro && <p className="text-sm text-destructive">{erro}</p>}
        </div>

        <DialogFooter className="mt-2 gap-2">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" onClick={() => void criar()} disabled={salvando}>
            {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Criar investimento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
