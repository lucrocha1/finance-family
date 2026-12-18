import { useState } from "react";
import { CalendarIcon, Loader2 } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { campo, campoBloco, dica, rotulo, trilhoCheio } from "@/modules/financas/components/transacoes/formulario";
import { ParcelasInput } from "@/modules/financas/components/transacoes/ParcelasInput";
import { dicaDevolucoes, mesSeguinte, PESSOAS_FAMILIA, type Devolve, type NovoRepasse } from "@/modules/financas/lib/repasses";

type Opcao = { id: string; name: string };

export type RepasseSalvo = Omit<NovoRepasse, "userId" | "repasseId" | "todayIso">;

type RepasseDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: Opcao[];
  cards: Opcao[];
  /** Os amigos já usados, do mais recente: tocar num preenche o nome. */
  amigos: string[];
  todayIso: string;
  /** Grava; devolve false se não deu (o formulário fica aberto). */
  onSave: (input: RepasseSalvo) => Promise<boolean>;
};

type ParaQuem = "Mãe" | "Pai" | "Irmã" | "Amigo";

const valorFormatado = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const isoDe = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const dataDe = (iso: string) => new Date(`${iso}T00:00:00`);

const CampoData = ({ id, label, value, onChange, prefixo }: { id: string; label: string; value: string; onChange: (iso: string) => void; prefixo?: string }) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button id={id} type="button" variant="outline" aria-label={label} className={cn(campo, "w-full justify-start gap-2 px-3.5 font-normal")}>
        <CalendarIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
        {prefixo && <span className="whitespace-nowrap text-xs text-muted-foreground">{prefixo}</span>}
        <span className="tabular-nums">{dataDe(value).toLocaleDateString("pt-BR")}</span>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className="popover-solido w-auto border-border p-0">
      <Calendar mode="single" selected={dataDe(value)} onSelect={(date) => date && onChange(isoDe(date))} initialFocus className="pointer-events-auto p-3" />
    </PopoverContent>
  </Popover>
);

// O corpo do formulário fica num componente à parte: o Dialog desmonta o conteúdo ao fechar, então cada
// abertura começa do zero (Mãe, hoje, a primeira conta, de uma vez daqui a um mês).
const RepasseForm = ({ onOpenChange, accounts, cards, amigos, todayIso, onSave }: Omit<RepasseDialogProps, "open">) => {
  const [paraQuem, setParaQuem] = useState<ParaQuem>("Mãe");
  const [amigoNome, setAmigoNome] = useState("");
  const [amountDigits, setAmountDigits] = useState("");
  const [descricao, setDescricao] = useState("");
  const [dataGasto, setDataGasto] = useState(todayIso);
  const [pagarCom, setPagarCom] = useState<"account" | "card">("account");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [cardId, setCardId] = useState(cards[0]?.id ?? "");
  const [modo, setModo] = useState<Devolve["modo"]>("uma");
  const [quantidade, setQuantidade] = useState(2);
  const [dataVolta, setDataVolta] = useState(() => mesSeguinte(todayIso));
  // Enquanto não for escolhida, a conta da volta acompanha a do gasto (a primeira, se o gasto foi no cartão).
  const [contaVoltaEscolhida, setContaVoltaEscolhida] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const amountCents = Number(amountDigits || "0");
  const pessoa = paraQuem === "Amigo" ? amigoNome.trim() : paraQuem;
  const usaCartao = pagarCom === "card" && cards.length > 0;
  const contaVolta = contaVoltaEscolhida ?? (usaCartao ? accounts[0]?.id : accountId) ?? "";
  const devolve: Devolve = modo === "uma" ? { modo: "uma", data: dataVolta } : { modo: "parcelas", quantidade, primeira: dataVolta };
  const cartao = cards.find((card) => card.id === cardId);

  const canSave =
    amountCents > 0 &&
    descricao.trim().length >= 2 &&
    pessoa.length >= 1 &&
    pessoa.length <= 60 &&
    Boolean(contaVolta) &&
    (usaCartao ? Boolean(cardId) : Boolean(accountId));

  const salvar = async () => {
    if (!canSave || saving) return;
    setSaving(true);
    const ok = await onSave({
      pessoa,
      descricao: descricao.trim(),
      amountCents,
      dataGasto,
      pagarCom: usaCartao ? { tipo: "card", cardId } : { tipo: "account", accountId },
      devolve,
      contaVolta,
    });
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  return (
    <div className="min-w-0 space-y-4.5">
      <div className={campoBloco}>
        <p className={rotulo}>Para quem</p>
        <SegmentedControl
          aria-label="Para quem"
          className={trilhoCheio}
          value={paraQuem}
          onChange={setParaQuem}
          options={[...PESSOAS_FAMILIA, "Amigo"].map((nome) => ({ value: nome as ParaQuem, label: nome }))}
        />
        {paraQuem === "Amigo" && (
          <div className="mt-1 space-y-2">
            <Input aria-label="Nome do amigo" value={amigoNome} onChange={(e) => setAmigoNome(e.target.value.slice(0, 60))} placeholder="Nome do amigo" className={campo} />
            {amigos.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={dica}>Já usados:</span>
                {amigos.map((nome) => (
                  <button
                    key={nome}
                    type="button"
                    aria-pressed={amigoNome.trim() === nome}
                    onClick={() => setAmigoNome(nome)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                      amigoNome.trim() === nome ? "border-white/20 bg-white/10 text-foreground" : "border-white/9 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {nome}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <div className={campoBloco}>
        <Label htmlFor="repasse-valor" className={rotulo}>Valor</Label>
        <div className="flex h-[60px] items-center gap-2.5 rounded-lg border border-white/9 bg-white/4 px-4 focus-within:border-white/30">
          <span className="text-[15px] font-medium text-muted-foreground">R$</span>
          <input
            id="repasse-valor"
            inputMode="numeric"
            value={valorFormatado.format(amountCents / 100)}
            onChange={(e) => setAmountDigits(e.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 12))}
            className="min-w-0 flex-1 bg-transparent text-[28px] font-light tracking-tight text-foreground tabular-nums outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-3.5">
        <div className={cn(campoBloco, "min-w-0")}>
          <Label htmlFor="repasse-descricao" className={rotulo}>O que foi</Label>
          <Input id="repasse-descricao" value={descricao} onChange={(e) => setDescricao(e.target.value.slice(0, 120))} placeholder="Ex.: Moletom, jantar, passagem" className={campo} />
        </div>
        <div className={cn(campoBloco, "min-w-0")}>
          <Label htmlFor="repasse-data" className={rotulo}>Data do gasto</Label>
          <CampoData id="repasse-data" label="Data do gasto" value={dataGasto} onChange={setDataGasto} />
        </div>
      </div>

      <div className={campoBloco}>
        <p className={rotulo}>Pagar com</p>
        {cards.length > 0 && (
          <SegmentedControl
            aria-label="Pagar com"
            className={trilhoCheio}
            value={pagarCom}
            onChange={setPagarCom}
            options={[
              { value: "account", label: "Conta" },
              { value: "card", label: "Cartão" },
            ]}
          />
        )}
        {usaCartao ? (
          <>
            <Select value={cardId} onValueChange={setCardId}>
              <SelectTrigger aria-label="Cartão" className={campo}><SelectValue /></SelectTrigger>
              <SelectContent className="border-border bg-card text-card-foreground">{cards.map((card) => <SelectItem key={card.id} value={card.id}>{card.name}</SelectItem>)}</SelectContent>
            </Select>
            <p className={dica}>{`Entra na fatura do ${cartao?.name ?? "cartão"}, como qualquer compra no cartão.`}</p>
          </>
        ) : (
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger aria-label="Conta" className={campo}><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
            <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>

      <div className={campoBloco}>
        <p className={rotulo}>Quando devolve</p>
        <SegmentedControl
          aria-label="Quando devolve"
          className={trilhoCheio}
          value={modo}
          onChange={setModo}
          options={[
            { value: "uma", label: "De uma vez" },
            { value: "parcelas", label: "Em parcelas" },
          ]}
        />
        {modo === "uma" ? (
          <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-3">
            <CampoData id="repasse-volta" label="Data da devolução" value={dataVolta} onChange={setDataVolta} />
            {amountCents > 0 && <p className={dica}>{dicaDevolucoes(amountCents, devolve)}</p>}
          </div>
        ) : (
          <>
            <div className="mt-1 grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] gap-3">
              <ParcelasInput value={quantidade} onChange={setQuantidade} />
              <CampoData id="repasse-volta" label="Primeira devolução" value={dataVolta} onChange={setDataVolta} prefixo="a partir de" />
            </div>
            {amountCents > 0 && <p className={dica}>{dicaDevolucoes(amountCents, devolve)}</p>}
          </>
        )}
      </div>

      <div className={campoBloco}>
        <Label htmlFor="repasse-conta-volta" className={rotulo}>Cai na conta</Label>
        <Select value={contaVolta} onValueChange={setContaVoltaEscolhida}>
          <SelectTrigger id="repasse-conta-volta" className={campo}><SelectValue placeholder="Selecione a conta" /></SelectTrigger>
          <SelectContent className="border-border bg-card text-card-foreground">{accounts.map((account) => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
        </Select>
        <p className={dica}>Cada devolução entra como pendente nessa conta e aparece no saldo previsto e na Agenda.</p>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button variant="outline" className="h-10 px-[18px] text-muted-foreground" onClick={() => onOpenChange(false)}>Cancelar</Button>
        <Button className="h-10 px-[18px] font-semibold" onClick={() => void salvar()} disabled={!canSave || saving}>
          {saving ? <><Loader2 className="h-4 w-4 animate-spin" />Salvando...</> : "Salvar"}
        </Button>
      </div>
    </div>
  );
};

// Novo repasse: o gasto que o Lucas pagou por alguém e as devoluções, num formulário só.
// Desenho: docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md.
export const RepasseDialog = ({ open, onOpenChange, ...rest }: RepasseDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="max-h-[90vh] max-w-[520px] overflow-y-auto rounded-2xl p-6">
      <DialogHeader>
        <DialogTitle className="text-lg font-semibold text-foreground">Novo repasse</DialogTitle>
        <DialogDescription className="text-[12.5px] leading-snug text-muted-foreground">
          Um gasto que você pagou por alguém e que vai voltar para você. Fica fora do resultado do mês.
        </DialogDescription>
      </DialogHeader>
      <RepasseForm onOpenChange={onOpenChange} {...rest} />
    </DialogContent>
  </Dialog>
);
