import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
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
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { usePreferencia } from "@/hooks/usePreferencia";
import { AgendaCalendario } from "@/modules/financas/components/agenda/AgendaCalendario";
import { AgendaLista } from "@/modules/financas/components/agenda/AgendaLista";
import { AgendaPainel } from "@/modules/financas/components/agenda/AgendaPainel";
import { AgendaResumo } from "@/modules/financas/components/agenda/AgendaResumo";
import { CompromissoDialog, type DadosCompromisso } from "@/modules/financas/components/agenda/CompromissoDialog";
import { brl, dataCompleta, hojeLocalIso, nomeDoMes, plural, tituloDoDia } from "@/modules/financas/components/agenda/formato";
import { PagarCompromissoDialog, type NovoPagamentoCompromisso } from "@/modules/financas/components/agenda/PagarCompromissoDialog";
import { PagarFaturaDialog } from "@/modules/financas/components/cartoes/PagarFaturaDialog";
import { PagamentoDialog, type NovoPagamento } from "@/modules/financas/components/dividas/PagamentoDialog";
import { useAgenda } from "@/modules/financas/hooks/useAgenda";
import {
  gruposDaLista,
  itensDoDia,
  mesDe,
  montarItens,
  proximoVencimento,
  resumoDoMes,
  type Compromisso,
  type ItemAgenda,
} from "@/modules/financas/lib/agenda";
import { desfazerCompromisso, excluirCompromisso, marcarTransacaoPaga, pagarCompromisso, salvarCompromisso } from "@/modules/financas/lib/agendaBanco";
import type { Divida } from "@/modules/financas/lib/dividas";
import { somarMeses } from "@/modules/financas/lib/dividas";
import { pagarDivida } from "@/modules/financas/lib/dividasBanco";
import type { Fatura } from "@/modules/financas/lib/faturas";

type Vista = "calendario" | "lista";
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

// Agenda de pagamentos: tudo o que vence no mês (compromissos, transações pendentes, parcelas de dívida e faturas),
// com o pagamento de cada um a um clique. Desenho: docs/superpowers/specs/2026-12-21-flow-financas-agenda-design.md.
const SchedulePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const hojeIso = hojeLocalIso();
  const diaDaRota = params.get("dia");
  const diaInicial = diaDaRota && DATA_ISO.test(diaDaRota) ? diaDaRota : hojeIso;

  const [diaEscolhido, setDiaEscolhido] = useState(diaInicial);
  const [mesBase, setMesBase] = useState(diaInicial);
  // Vindo de Transações com ?dia=, abre naquele dia mesmo com a tela já aberta.
  useEffect(() => {
    setDiaEscolhido(diaInicial);
    setMesBase(diaInicial);
  }, [diaInicial]);
  const mes = useMemo(() => mesDe(mesBase), [mesBase]);

  const celular = useIsMobile();
  const [vistaSalva, salvarVista] = usePreferencia<Vista | null>("flow.agenda.vista", null);
  const vista: Vista = vistaSalva ?? (celular ? "lista" : "calendario");

  const { carregando, erro, dados, recarregar } = useAgenda(user?.id, mes, hojeIso);
  const itens = useMemo(() => montarItens(dados, hojeIso, mes), [dados, hojeIso, mes]);
  const resumo = useMemo(() => resumoDoMes(itens, hojeIso, mes), [itens, hojeIso, mes]);
  const grupos = useMemo(() => gruposDaLista(itens, hojeIso, mes), [itens, hojeIso, mes]);
  const doDia = itensDoDia(itens, diaEscolhido);

  const [pagandoCompromisso, setPagandoCompromisso] = useState<Compromisso | null>(null);
  const [editando, setEditando] = useState<Compromisso | null>(null);
  const [formAberto, setFormAberto] = useState(false);
  const [desfazendo, setDesfazendo] = useState<Compromisso | null>(null);
  const [fazendo, setFazendo] = useState(false);
  const [pagandoDivida, setPagandoDivida] = useState<Divida | null>(null);
  const [pagandoFatura, setPagandoFatura] = useState<{ cartao: { id: string; name: string }; fatura: Fatura } | null>(null);

  const irParaMes = (delta: number) => {
    const inicio = somarMeses(mes.inicio, delta);
    setMesBase(inicio);
    setDiaEscolhido(mesDe(inicio).inicio === mesDe(hojeIso).inicio ? hojeIso : inicio);
  };
  const escolherDia = (dia: string) => {
    setDiaEscolhido(dia);
    if (dia < mes.inicio || dia > mes.fim) setMesBase(dia);
  };
  const irParaHoje = () => {
    setMesBase(hojeIso);
    setDiaEscolhido(hojeIso);
  };

  // Item com uma ação imediata em andamento: um segundo clique não manda de novo.
  const emAndamento = useRef(new Set<string>());

  const onAcao = async (item: ItemAgenda) => {
    switch (item.acao) {
      case "pagar_compromisso":
        if (item.compromisso) setPagandoCompromisso(item.compromisso);
        return;
      case "desfazer_compromisso":
        if (item.compromisso) setDesfazendo(item.compromisso);
        return;
      case "pagar_transacao":
      case "confirmar_aporte": {
        if (!item.transacao || emAndamento.current.has(item.chave)) return;
        emAndamento.current.add(item.chave);
        const r = await marcarTransacaoPaga(item.transacao, hojeIso).finally(() => emAndamento.current.delete(item.chave));
        if (r.error) {
          toast.error(`Não foi possível registrar: ${r.error}`);
          return;
        }
        toast.success(item.acao === "confirmar_aporte" ? "Aporte confirmado" : item.sentido === "receber" ? "Recebido" : "Pago");
        await recarregar();
        return;
      }
      case "pagar_parcela":
        if (item.divida) setPagandoDivida(item.divida);
        return;
      case "ver_divida":
        if (item.divida) navigate(`/debts/${item.divida.id}`);
        return;
      case "pagar_fatura":
        if (item.cartao && item.fatura) setPagandoFatura({ cartao: item.cartao, fatura: item.fatura });
        return;
      case "ver_fatura":
        if (item.cartao) navigate(`/cards/${item.cartao.id}`);
        return;
      default:
        return;
    }
  };

  const pagar = async (p: NovoPagamentoCompromisso): Promise<boolean> => {
    if (!pagandoCompromisso) return false;
    const r = await pagarCompromisso({ id: pagandoCompromisso.id, ...p });
    if (r.error) {
      toast.error(`Não foi possível registrar: ${r.error}`);
      return false;
    }
    const proximo = proximoVencimento(pagandoCompromisso);
    const feito = pagandoCompromisso.type === "receivable" ? "Recebido" : "Pago";
    toast.success(proximo ? `${feito}. O próximo vence em ${dataCompleta(proximo)}.` : feito);
    await recarregar();
    return true;
  };

  const desfazer = async () => {
    if (!desfazendo) return;
    setFazendo(true);
    const r = await desfazerCompromisso(desfazendo.id);
    setFazendo(false);
    if (r.error) {
      toast.error(`Não foi possível desfazer: ${r.error}`);
      return;
    }
    setDesfazendo(null);
    toast.success(desfazendo.type === "receivable" ? "Recebimento desfeito" : "Pagamento desfeito");
    await recarregar();
  };

  const efeitoDoDesfazer = (c: Compromisso) => {
    if (!c.transaction_id) return "Nenhuma conta muda.";
    const conta = dados.contas.find((x) => x.id === c.conta_id)?.name;
    if (!conta) return "A transação sai de Transações.";
    return c.type === "receivable"
      ? `O dinheiro sai da conta ${conta} e a transação sai de Transações.`
      : `O dinheiro volta para a conta ${conta} e a transação sai de Transações.`;
  };

  const pagarParcela = async (p: NovoPagamento): Promise<boolean> => {
    if (!pagandoDivida) return false;
    const r = await pagarDivida({ debtId: pagandoDivida.id, ...p });
    if (r.error) {
      toast.error(`Não foi possível registrar: ${r.error}`);
      return false;
    }
    toast.success(`${pagandoDivida.direction === "they_owe" ? "Recebimento" : "Pagamento"} de ${brl(p.amount)} registrado`);
    await recarregar();
    return true;
  };

  const abrirNovo = () => {
    setEditando(null);
    setFormAberto(true);
  };
  const abrirEdicao = (c: Compromisso) => {
    setEditando(c);
    setFormAberto(true);
  };

  const salvar = async (d: DadosCompromisso): Promise<boolean> => {
    if (!user?.id) return false;
    const r = await salvarCompromisso({ id: editando?.id ?? null, userId: user.id, ...d });
    if (r.error) {
      toast.error(`Não foi possível salvar: ${r.error}`);
      return false;
    }
    toast.success(editando ? "Compromisso salvo" : "Compromisso criado");
    await recarregar();
    return true;
  };

  const excluir = async (): Promise<boolean> => {
    if (!editando) return false;
    const r = await excluirCompromisso(editando.id);
    if (r.error) {
      toast.error(`Não foi possível excluir: ${r.error}`);
      return false;
    }
    toast.success("Compromisso excluído");
    await recarregar();
    return true;
  };

  const novo = (
    <Button type="button" className="h-10 rounded-full px-4" onClick={abrirNovo}>
      <Plus className="mr-1.5 h-4 w-4" />
      Novo compromisso
    </Button>
  );

  const nadaNaLista = Object.values(grupos).every((g) => g.length === 0);

  return (
    <div className="space-y-4">
      <PageHeader description="Tudo o que vence no mês: contas, parcelas, faturas e o que você tem a receber." actions={novo} />

      {carregando ? (
        <PageSkeleton rows={3} />
      ) : erro ? (
        <EmptyState icon={CalendarClock} title="Não foi possível carregar a agenda" description="Recarregue a página para tentar de novo." />
      ) : (
        <>
          <AgendaResumo resumo={resumo} mes={mes} />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => irParaMes(-1)}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/9 bg-white/4 text-foreground transition-colors hover:bg-white/8"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <h2 className="min-w-[160px] text-center text-[15px] font-medium text-foreground">{nomeDoMes(mes)}</h2>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => irParaMes(1)}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/9 bg-white/4 text-foreground transition-colors hover:bg-white/8"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-3.5" onClick={irParaHoje}>
                Hoje
              </Button>
            </div>
            <SegmentedControl
              aria-label="Ver como"
              value={vista}
              onChange={salvarVista}
              options={[
                { value: "calendario", label: "Calendário" },
                { value: "lista", label: "Lista" },
              ]}
            />
          </div>

          {vista === "calendario" ? (
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-[3_1_560px]">
                <AgendaCalendario mes={mes} itens={itens} hojeIso={hojeIso} diaEscolhido={diaEscolhido} onEscolher={escolherDia} />
              </div>
              <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-4">
                <AgendaPainel
                  titulo={`Atrasados · ${grupos.atrasados.length}`}
                  tom={grupos.atrasados.length > 0 ? "destructive" : undefined}
                  direita={grupos.atrasados.length > 0 ? brl(resumo.atrasados.valor) : undefined}
                  itens={grupos.atrasados}
                  hojeIso={hojeIso}
                  vazio="Nada atrasado."
                  onAcao={(i) => void onAcao(i)}
                  onEditar={abrirEdicao}
                />
                <AgendaPainel
                  titulo={tituloDoDia(diaEscolhido, hojeIso)}
                  direita={plural(doDia.length, "item", "itens")}
                  itens={doDia}
                  hojeIso={hojeIso}
                  vazio="Nada vence neste dia."
                  onAcao={(i) => void onAcao(i)}
                  onEditar={abrirEdicao}
                  rodape={
                    <button
                      type="button"
                      onClick={() => salvarVista("lista")}
                      className="w-full border-t border-white/6 px-4 py-2.5 text-left text-[12.5px] text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Ver o mês em lista
                    </button>
                  }
                />
              </div>
            </div>
          ) : nadaNaLista ? (
            <EmptyState icon={CalendarClock} title="Nada vence neste mês" description="Cadastre um compromisso para acompanhar contas que vencem numa data." action={novo} />
          ) : (
            <AgendaLista grupos={grupos} hojeIso={hojeIso} onAcao={(i) => void onAcao(i)} onEditar={abrirEdicao} />
          )}

          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Pagar um compromisso tira o dinheiro da conta escolhida (ou marca como pago fora do app) e vira uma transação paga em Transações.
            Parcelas de dívida e faturas abrem a janela de pagamento delas.
          </p>
        </>
      )}

      <PagarCompromissoDialog
        open={pagandoCompromisso !== null}
        onOpenChange={(open) => !open && setPagandoCompromisso(null)}
        compromisso={pagandoCompromisso}
        contas={dados.contas}
        categorias={dados.categorias}
        hojeIso={hojeIso}
        onPagar={pagar}
      />

      <CompromissoDialog
        open={formAberto}
        onOpenChange={setFormAberto}
        compromisso={editando}
        categorias={dados.categorias}
        hojeIso={hojeIso}
        onSalvar={salvar}
        onExcluir={excluir}
      />

      <PagamentoDialog
        open={pagandoDivida !== null}
        onOpenChange={(open) => !open && setPagandoDivida(null)}
        divida={pagandoDivida}
        contas={dados.contas}
        hojeIso={hojeIso}
        onPagar={pagarParcela}
      />

      {pagandoFatura && (
        <PagarFaturaDialog
          open
          onOpenChange={(open) => !open && setPagandoFatura(null)}
          cartao={pagandoFatura.cartao}
          fatura={pagandoFatura.fatura}
          contas={dados.contas}
          hojeIso={hojeIso}
          onPago={() => void recarregar()}
        />
      )}

      <AlertDialog open={desfazendo !== null} onOpenChange={(open) => !open && setDesfazendo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {desfazendo ? `Desfazer o ${desfazendo.type === "receivable" ? "recebimento" : "pagamento"} de ${desfazendo.description}?` : ""}
            </AlertDialogTitle>
            <AlertDialogDescription>{desfazendo ? efeitoDoDesfazer(desfazendo) : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={fazendo}
              onClick={(event) => {
                event.preventDefault();
                void desfazer();
              }}
            >
              Desfazer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SchedulePage;
