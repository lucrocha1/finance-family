import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

import { SegmentedControl } from "@/components/base/SegmentedControl";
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
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CampoDinheiro } from "@/modules/financas/components/investimentos/campos";
import { digitosDoValor, valorDe } from "@/modules/financas/components/investimentos/dinheiro";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import { proximoVencimento, type Compromisso, type Recorrencia } from "@/modules/financas/lib/agenda";

import { dataCompleta } from "./formato";

export type DadosCompromisso = {
  description: string;
  amount: number;
  dueDate: string;
  type: "payable" | "receivable";
  recurrence: Recorrencia;
  categoryId: string | null;
};

type CompromissoDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  compromisso: Compromisso | null;
  categorias: { id: string; name: string; type: string | null }[];
  hojeIso: string;
  onSalvar: (d: DadosCompromisso) => Promise<boolean>;
  onExcluir: () => Promise<boolean>;
};

const SEM_CATEGORIA = "none";
const TIPOS = [
  { value: "payable" as const, label: "A pagar" },
  { value: "receivable" as const, label: "A receber" },
];
const REPETICOES = [
  { value: "once" as const, label: "Uma vez" },
  { value: "weekly" as const, label: "Toda semana" },
  { value: "monthly" as const, label: "Todo mês" },
  { value: "yearly" as const, label: "Todo ano" },
];

// Novo compromisso ou editar: uma conta que vence numa data, uma vez ou repetindo. O pagamento não passa por aqui
// (é pela janela Pagar); editar um compromisso pago não mexe na transação já feita.
export const CompromissoDialog = ({ open, onOpenChange, compromisso, categorias, hojeIso, onSalvar, onExcluir }: CompromissoDialogProps) => {
  const [tipo, setTipo] = useState<"payable" | "receivable">("payable");
  const [descricao, setDescricao] = useState("");
  const [digitos, setDigitos] = useState("");
  const [vence, setVence] = useState(hojeIso);
  const [repete, setRepete] = useState<Recorrencia>("monthly");
  const [categoriaId, setCategoriaId] = useState(SEM_CATEGORIA);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [excluindo, setExcluindo] = useState(false);

  const jaAberta = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberta.current = false;
      return;
    }
    if (jaAberta.current) return;
    jaAberta.current = true;
    setTipo(compromisso?.type ?? "payable");
    setDescricao(compromisso?.description ?? "");
    setDigitos(compromisso ? digitosDoValor(compromisso.amount) : "");
    setVence(compromisso?.due_date ?? hojeIso);
    setRepete(compromisso?.recurrence ?? "monthly");
    setCategoriaId(compromisso?.category_id ?? SEM_CATEGORIA);
    setErro(null);
  }, [open, compromisso, hojeIso]);

  const doTipo = categorias.filter((c) => c.type === (tipo === "receivable" ? "income" : "expense"));
  const editando = compromisso !== null;
  const pago = compromisso?.is_paid ?? false;

  const escolherTipo = (t: "payable" | "receivable") => {
    setTipo(t);
    const tipoCategoria = t === "receivable" ? "income" : "expense";
    if (!categorias.some((c) => c.id === categoriaId && c.type === tipoCategoria)) setCategoriaId(SEM_CATEGORIA);
  };

  // O dia da repetição acompanha o vencimento (o banco faz o mesmo ao gravar).
  const diaDaRepeticao = compromisso && vence === compromisso.due_date ? compromisso.recurrence_day : Number(vence.slice(8, 10)) || null;
  const proximo = vence ? proximoVencimento({ due_date: vence, recurrence: repete, recurrence_day: diaDaRepeticao }) : null;

  const salvar = async () => {
    const valor = valorDe(digitos);
    if (!descricao.trim()) return setErro("Informe a descrição");
    if (valor <= 0) return setErro("Informe o valor");
    if (!vence) return setErro("Informe o vencimento");
    setErro(null);
    setSalvando(true);
    const ok = await onSalvar({
      description: descricao.trim(),
      amount: valor,
      dueDate: vence,
      type: tipo,
      recurrence: repete,
      categoryId: categoriaId === SEM_CATEGORIA ? null : categoriaId,
    });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const excluir = async () => {
    setExcluindo(true);
    const ok = await onExcluir();
    setExcluindo(false);
    if (ok) {
      setConfirmando(false);
      onOpenChange(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[540px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{editando ? "Editar compromisso" : "Novo compromisso"}</DialogTitle>
            <DialogDescription>
              Uma conta que vence numa data, uma vez ou repetindo. Com juros ou parcelas, use{" "}
              <Link to="/debts" className="text-foreground underline underline-offset-2">
                Dívidas &amp; Empréstimos
              </Link>
              .
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {pago && <p className="rounded-lg border border-white/9 bg-white/3 px-3.5 py-2.5 text-[12.5px] text-muted-foreground">Já foi pago: mudar aqui não mexe no pagamento feito.</p>}

            <div className={campoBloco}>
              <p className={rotulo}>Tipo</p>
              <SegmentedControl aria-label="Tipo" size="sm" value={tipo} onChange={escolherTipo} options={TIPOS} />
            </div>

            <div className={campoBloco}>
              <Label htmlFor="compromisso-descricao" className={rotulo}>
                Descrição
              </Label>
              <Input id="compromisso-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={120} placeholder="Ex.: Conta de luz" className={campo} />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <CampoDinheiro id="compromisso-valor" rotulo="Valor" digitos={digitos} onChange={setDigitos} />
              <div className={campoBloco}>
                <Label htmlFor="compromisso-vence" className={rotulo}>
                  Vence em
                </Label>
                <Input id="compromisso-vence" type="date" value={vence} onChange={(e) => setVence(e.target.value)} className={campo} />
              </div>
            </div>

            <div className={campoBloco}>
              <p className={rotulo}>Repete</p>
              <SegmentedControl aria-label="Repete" size="sm" value={repete} onChange={setRepete} options={REPETICOES} className="flex-wrap" />
              {proximo && <p className={dica}>{`Ao pagar, o próximo é criado sozinho para ${dataCompleta(proximo)}.`}</p>}
            </div>

            <div className={campoBloco}>
              <Label htmlFor="compromisso-categoria" className={rotulo}>
                Categoria
              </Label>
              <Select value={categoriaId} onValueChange={setCategoriaId}>
                <SelectTrigger id="compromisso-categoria" aria-label="Categoria" className={campo}>
                  <SelectValue placeholder="Sem categoria" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_CATEGORIA}>Sem categoria</SelectItem>
                  {doTipo.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className={dica}>É a categoria da transação que nasce quando você paga.</p>
            </div>

            <p className={dica}>Também avisa no celular.</p>

            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          <DialogFooter className="mt-2 flex-wrap items-center gap-2 sm:justify-between">
            <span>
              {editando && (
                <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmando(true)}>
                  Excluir
                </Button>
              )}
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => void salvar()} disabled={salvando}>
                {salvando ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editando ? "Salvar" : "Criar compromisso"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir compromisso?</AlertDialogTitle>
            <AlertDialogDescription>
              {`"${compromisso?.description ?? ""}" sai da Agenda.${pago && compromisso?.transaction_id ? " O pagamento já feito continua em Transações." : ""}`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={excluindo}
              className="bg-destructive-strong text-foreground hover:bg-destructive-strong/90"
              onClick={(event) => {
                event.preventDefault();
                void excluir();
              }}
            >
              Excluir compromisso
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
