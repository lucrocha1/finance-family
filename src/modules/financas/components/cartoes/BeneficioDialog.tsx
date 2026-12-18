import { useEffect, useRef, useState } from "react";
import { Loader2, Plus, Trash2, X } from "lucide-react";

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
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { campo, campoBloco, dica, rotulo } from "@/modules/financas/components/transacoes/formulario";
import {
  dadosSchema,
  lerAnuidade,
  lerPontos,
  lerSalaVip,
  linhasSchema,
  ROTULO_BENEFICIO,
  saldoEmAoSalvar,
  type Beneficio,
  type LinhaBeneficio,
  type TipoBeneficio,
} from "@/modules/financas/lib/beneficios";

import { ptCurrency } from "./cartao";

export type BeneficioSalvo = { id?: string; tipo: TipoBeneficio; dados: Record<string, unknown>; linhas: LinhaBeneficio[]; observacao: string | null };

type BeneficioDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null = novo benefício. */
  beneficio: Beneficio | null;
  /** Tipos que o cartão ainda não tem (só no novo). */
  tiposLivres: TipoBeneficio[];
  hojeIso: string;
  onSalvar: (b: BeneficioSalvo) => Promise<boolean>;
  onExcluir: (id: string) => Promise<boolean>;
};

const texto = (value: string) => (value.trim() ? value.trim() : undefined);
const inteiro = (value: string) => (value.trim() === "" ? undefined : Number(value));

// Novo benefício e editar benefício: o tipo (só no novo), os campos do tipo, as linhas livres e a observação.
export const BeneficioDialog = ({ open, onOpenChange, beneficio, tiposLivres, hojeIso, onSalvar, onExcluir }: BeneficioDialogProps) => {
  const [tipo, setTipo] = useState<TipoBeneficio>("sala_vip");
  const [programa, setPrograma] = useState("");
  const [acessos, setAcessos] = useState("");
  const [convidados, setConvidados] = useState("");
  const [convidadoGasta, setConvidadoGasta] = useState(false);
  const [valor, setValor] = useState("");
  const [minimoDigits, setMinimoDigits] = useState("");
  const [acumulo, setAcumulo] = useState("");
  const [validade, setValidade] = useState("");
  const [saldo, setSaldo] = useState("");
  const [linhas, setLinhas] = useState<LinhaBeneficio[]>([]);
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);

  // Ao abrir: os valores do benefício em edição, ou o primeiro tipo livre no novo. Só na abertura: ao salvar,
  // o hook recarrega a lista antes de o formulário fechar, o primeiro tipo livre muda e o formulário
  // trocava de tipo e se apagava na frente do Lucas (o piscar).
  const primeiroLivre = tiposLivres[0] ?? "outros";
  const jaAberto = useRef(false);
  useEffect(() => {
    if (!open) {
      jaAberto.current = false;
      return;
    }
    if (jaAberto.current) return;
    jaAberto.current = true;
    setErro(null);
    const t = beneficio?.tipo ?? primeiroLivre;
    setTipo(t);
    const sala = lerSalaVip(beneficio?.tipo === "sala_vip" ? beneficio.dados : null);
    const anuidade = lerAnuidade(beneficio?.tipo === "anuidade" ? beneficio.dados : null);
    const pontos = lerPontos(beneficio?.tipo === "pontos" ? beneficio.dados : null);
    setPrograma((beneficio?.tipo === "sala_vip" ? sala.programa : pontos.programa) ?? "");
    setAcessos(beneficio?.tipo === "sala_vip" ? String(sala.acessosPorAno) : "");
    setConvidados(sala.convidadosPorAno != null && beneficio?.tipo === "sala_vip" ? String(sala.convidadosPorAno) : "");
    setConvidadoGasta(beneficio?.tipo === "sala_vip" ? sala.convidadoGastaAcesso : false);
    setValor(anuidade.valor ?? "");
    setMinimoDigits(anuidade.isencaoMinimo ? String(Math.round(anuidade.isencaoMinimo * 100)) : "");
    setAcumulo(pontos.acumulo ?? "");
    setValidade(pontos.validade ?? "");
    setSaldo(pontos.saldo != null ? String(pontos.saldo) : "");
    setLinhas(beneficio?.linhas ?? []);
    setObservacao(beneficio?.observacao ?? "");
  }, [open, beneficio, primeiroLivre]);

  const montarDados = (): Record<string, unknown> => {
    if (tipo === "sala_vip")
      return { programa: texto(programa), acessosPorAno: inteiro(acessos), convidadosPorAno: inteiro(convidados), convidadoGastaAcesso: convidadoGasta };
    if (tipo === "anuidade") return { valor: texto(valor), isencaoMinimo: minimoDigits ? Number(minimoDigits) / 100 : undefined };
    if (tipo === "pontos") {
      const anterior = beneficio?.tipo === "pontos" ? lerPontos(beneficio.dados) : null;
      return saldoEmAoSalvar(
        { programa: texto(programa), acumulo: texto(acumulo), validade: texto(validade), saldo: inteiro(saldo), saldoEm: anterior?.saldoEm },
        anterior,
        hojeIso,
      );
    }
    return {};
  };

  const salvar = async () => {
    const dados = dadosSchema(tipo).safeParse(montarDados());
    if (!dados.success) {
      setErro(dados.error.issues[0]?.message ?? "Confira os campos");
      return;
    }
    const linhasOk = linhasSchema.safeParse(linhas);
    if (!linhasOk.success) {
      setErro(linhasOk.error.issues[0]?.message ?? "Confira as linhas");
      return;
    }
    if (observacao.trim().length > 280) {
      setErro("Observação com até 280 caracteres");
      return;
    }
    // Sem as chaves vazias: o jsonb guarda só o que foi preenchido.
    const limpos = Object.fromEntries(Object.entries(dados.data as Record<string, unknown>).filter(([, v]) => v !== undefined));
    setSalvando(true);
    const ok = await onSalvar({
      ...(beneficio ? { id: beneficio.id } : {}),
      tipo,
      dados: limpos,
      linhas: linhasOk.data as LinhaBeneficio[],
      observacao: observacao.trim() || null,
    });
    setSalvando(false);
    if (ok) onOpenChange(false);
  };

  const mudarLinha = (i: number, campoLinha: keyof LinhaBeneficio, value: string) =>
    setLinhas((atual) => atual.map((l, j) => (j === i ? { ...l, [campoLinha]: value } : l)));

  const tiposDoNovo = beneficio ? [] : tiposLivres;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto rounded-2xl p-6">
          <DialogHeader>
            <DialogTitle>{beneficio ? `Editar · ${ROTULO_BENEFICIO[beneficio.tipo]}` : "Novo benefício"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            {!beneficio && (
              <div className={campoBloco}>
                <p className={rotulo}>Tipo</p>
                <div role="group" aria-label="Tipo" className="flex flex-wrap gap-1.5">
                  {tiposDoNovo.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={tipo === t}
                      onClick={() => setTipo(t)}
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-[13px] transition-colors",
                        tipo === t ? "border-white/20 bg-white/10 text-foreground" : "border-white/9 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {ROTULO_BENEFICIO[t]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(tipo === "sala_vip" || tipo === "pontos") && (
              <div className={campoBloco}>
                <Label htmlFor="beneficio-programa" className={rotulo}>
                  Programa
                </Label>
                <Input
                  id="beneficio-programa"
                  value={programa}
                  onChange={(event) => setPrograma(event.target.value)}
                  placeholder={tipo === "sala_vip" ? "Ex.: LoungeKey" : "Ex.: Livelo"}
                  maxLength={40}
                  className={campo}
                />
              </div>
            )}

            {tipo === "sala_vip" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className={campoBloco}>
                    <Label htmlFor="beneficio-acessos" className={rotulo}>
                      Acessos grátis por ano
                    </Label>
                    <Input id="beneficio-acessos" value={acessos} onChange={(event) => setAcessos(event.target.value.replace(/\D/g, "").slice(0, 2))} inputMode="numeric" className={campo} />
                  </div>
                  <div className={campoBloco}>
                    <Label htmlFor="beneficio-convidados" className={rotulo}>
                      Convidados grátis por ano
                    </Label>
                    <Input
                      id="beneficio-convidados"
                      value={convidados}
                      onChange={(event) => setConvidados(event.target.value.replace(/\D/g, "").slice(0, 2))}
                      inputMode="numeric"
                      placeholder="Opcional"
                      className={campo}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="beneficio-convidado-gasta" className="text-sm text-foreground">
                    Convidado gasta um acesso meu
                  </Label>
                  <Switch id="beneficio-convidado-gasta" checked={convidadoGasta} onCheckedChange={setConvidadoGasta} />
                </div>
                <p className={dica}>A contagem é por ano: renova em 1º de janeiro.</p>
              </>
            )}

            {tipo === "anuidade" && (
              <>
                <div className={campoBloco}>
                  <Label htmlFor="beneficio-valor" className={rotulo}>
                    Valor
                  </Label>
                  <Input id="beneficio-valor" value={valor} onChange={(event) => setValor(event.target.value)} placeholder="Ex.: 12× R$ 85,00" maxLength={60} className={campo} />
                </div>
                <div className={campoBloco}>
                  <Label htmlFor="beneficio-isencao" className={rotulo}>
                    Isenta quando a fatura passa de
                  </Label>
                  <Input
                    id="beneficio-isencao"
                    value={minimoDigits ? ptCurrency.format(Number(minimoDigits) / 100) : ""}
                    onChange={(event) => setMinimoDigits(event.target.value.replace(/\D/g, "").slice(0, 9))}
                    placeholder="Opcional"
                    inputMode="numeric"
                    className={campo}
                  />
                  <p className={dica}>Com esse valor, o app mostra quanto falta na fatura aberta.</p>
                </div>
              </>
            )}

            {tipo === "pontos" && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className={campoBloco}>
                    <Label htmlFor="beneficio-acumulo" className={rotulo}>
                      Acúmulo
                    </Label>
                    <Input id="beneficio-acumulo" value={acumulo} onChange={(event) => setAcumulo(event.target.value)} placeholder="Ex.: 2,2 pontos por US$" maxLength={60} className={campo} />
                  </div>
                  <div className={campoBloco}>
                    <Label htmlFor="beneficio-validade" className={rotulo}>
                      Validade
                    </Label>
                    <Input id="beneficio-validade" value={validade} onChange={(event) => setValidade(event.target.value)} placeholder="Ex.: 24 meses" maxLength={60} className={campo} />
                  </div>
                </div>
                <div className={campoBloco}>
                  <Label htmlFor="beneficio-saldo" className={rotulo}>
                    Saldo de pontos
                  </Label>
                  <Input
                    id="beneficio-saldo"
                    value={saldo}
                    onChange={(event) => setSaldo(event.target.value.replace(/\D/g, "").slice(0, 10))}
                    inputMode="numeric"
                    placeholder="Opcional"
                    className={campo}
                  />
                  <p className={dica}>Ao mudar o saldo, a data de hoje fica anotada.</p>
                </div>
              </>
            )}

            <div className={campoBloco}>
              <p className={rotulo}>Linhas</p>
              {linhas.map((linha, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input
                    aria-label={`Nome da linha ${i + 1}`}
                    value={linha.nome}
                    onChange={(event) => mudarLinha(i, "nome", event.target.value)}
                    placeholder="Ex.: Seguro viagem"
                    maxLength={60}
                    className={cn(campo, "flex-[1_1_40%]")}
                  />
                  <Input
                    aria-label={`Detalhe da linha ${i + 1}`}
                    value={linha.detalhe}
                    onChange={(event) => mudarLinha(i, "detalhe", event.target.value)}
                    placeholder="Ex.: pagar a passagem com o cartão"
                    maxLength={120}
                    className={cn(campo, "flex-[1_1_60%]")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0 rounded-full text-muted-foreground"
                    aria-label={`Tirar a linha ${i + 1}`}
                    onClick={() => setLinhas((atual) => atual.filter((_, j) => j !== i))}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {linhas.length < 20 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-9 w-fit rounded-full px-3 text-muted-foreground"
                  onClick={() => setLinhas((atual) => [...atual, { nome: "", detalhe: "" }])}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Adicionar linha
                </Button>
              )}
            </div>

            <div className={campoBloco}>
              <Label htmlFor="beneficio-observacao" className={rotulo}>
                Observação
              </Label>
              <Input
                id="beneficio-observacao"
                value={observacao}
                onChange={(event) => setObservacao(event.target.value)}
                placeholder="Opcional"
                maxLength={280}
                className={campo}
              />
            </div>

            {erro && <p className="text-sm text-destructive">{erro}</p>}
          </div>

          <DialogFooter className="mt-2 flex items-center justify-between gap-2 sm:justify-between">
            {beneficio ? (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setConfirmar(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                Excluir
              </Button>
            ) : (
              <span />
            )}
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
            <AlertDialogTitle>{`Excluir o bloco ${beneficio ? ROTULO_BENEFICIO[beneficio.tipo] : ""}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {beneficio?.tipo === "sala_vip" ? "Ele sai do cartão e leva os usos junto." : "Ele sai do cartão; dá para anotar de novo depois."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={async (event) => {
                event.preventDefault();
                if (!beneficio) return;
                const ok = await onExcluir(beneficio.id);
                if (ok) {
                  setConfirmar(false);
                  onOpenChange(false);
                }
              }}
            >
              Excluir bloco
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
