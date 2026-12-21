import { useEffect, useRef, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import type { Investimento, TipoInvestimento } from "@/modules/financas/lib/carteira";

import { CampoDinheiro, TipoPilulas } from "./campos";
import { digitosDoValor, valorDe } from "./dinheiro";

export type CamposInvestimento = {
  name: string;
  type: TipoInvestimento;
  institution: string | null;
  target_value: number | null;
  target_date: string | null;
  notes: string | null;
};

type EditarInvestimentoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  investimento: Investimento | null;
  /** Sem aporte nem resgate (só a abertura): pode excluir. */
  podeExcluir: boolean;
  onSalvar: (c: CamposInvestimento) => Promise<boolean>;
  onExcluir: () => Promise<boolean>;
};

// Editar: nome, tipo, instituição, meta e notas. Os valores saem dos aportes, resgates e pontos.
export const EditarInvestimentoDialog = ({ open, onOpenChange, investimento, podeExcluir, onSalvar, onExcluir }: EditarInvestimentoDialogProps) => {
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoInvestimento>("other");
  const [instituicao, setInstituicao] = useState("");
  const [meta, setMeta] = useState("");
  const [metaData, setMetaData] = useState("");
  const [notas, setNotas] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open || !investimento) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setNome(investimento.name);
    setTipo(investimento.type);
    setInstituicao(investimento.institution ?? "");
    setMeta(investimento.target_value ? digitosDoValor(investimento.target_value) : "");
    setMetaData(investimento.target_date ?? "");
    setNotas(investimento.notes ?? "");
    setErro(null);
  }, [open, investimento]);

  const salvar = async () => {
    if (nome.trim().length < 2) {
      setErro("Dê um nome com pelo menos 2 letras");
      return;
    }
    if (valorDe(meta) > 0 && !metaData) {
      setErro("Informe a data da meta");
      return;
    }
    setErro(null);
    setSalvando(true);
    const ok = await onSalvar({
      name: nome.trim(),
      type: tipo,
      institution: instituicao.trim() || null,
      target_value: valorDe(meta) > 0 ? valorDe(meta) : null,
      target_date: valorDe(meta) > 0 ? metaData : null,
      notes: notas.trim() || null,
    });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>Editar investimento</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className={campoBloco}>
              <Label htmlFor="editar-nome" className={rotulo}>
                Nome
              </Label>
              <Input id="editar-nome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} className={campo} />
            </div>
            <TipoPilulas value={tipo} onChange={setTipo} />
            <div className={campoBloco}>
              <Label htmlFor="editar-instituicao" className={rotulo}>
                Instituição (opcional)
              </Label>
              <Input id="editar-instituicao" value={instituicao} onChange={(e) => setInstituicao(e.target.value)} maxLength={100} className={campo} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <CampoDinheiro id="editar-meta" rotulo="Meta (opcional)" digitos={meta} onChange={setMeta} />
              {valorDe(meta) > 0 && (
                <div className={campoBloco}>
                  <Label htmlFor="editar-meta-data" className={rotulo}>
                    Até quando
                  </Label>
                  <Input id="editar-meta-data" type="date" value={metaData} onChange={(e) => setMetaData(e.target.value)} className={campo} />
                </div>
              )}
            </div>
            <div className={campoBloco}>
              <Label htmlFor="editar-notas" className={rotulo}>
                Notas (opcional)
              </Label>
              <Input id="editar-notas" value={notas} onChange={(e) => setNotas(e.target.value)} maxLength={500} className={campo} />
            </div>
            <p className={dica}>O valor muda pelo Aportar, Resgatar e Atualizar valor.</p>
            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          <DialogFooter className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col items-start gap-1">
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" disabled={!podeExcluir} onClick={() => setConfirmar(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
              {!podeExcluir && <p className={dica}>Tem aportes ou resgates: desfaça-os antes de excluir.</p>}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={salvando}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir investimento?</AlertDialogTitle>
            <AlertDialogDescription>Ele sai da lista com o histórico de valores. Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={async (event) => {
                event.preventDefault();
                const ok = await onExcluir();
                if (ok) {
                  setConfirmar(false);
                  onOpenChange(false);
                }
              }}
            >
              Excluir investimento
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
