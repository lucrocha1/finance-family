import { useMemo, useState } from "react";
import { Plus, RefreshCw, TrendingUp } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { GroupedList } from "@/components/base/GroupedList";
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
import { supabase } from "@/integrations/supabase/client";
import { PlannedItemDialog } from "@/modules/financas/components/PlannedItemDialog";
import { SchedulePlannedDialog } from "@/modules/financas/components/SchedulePlannedDialog";
import { AtualizarValoresDialog } from "@/modules/financas/components/investimentos/AtualizarValoresDialog";
import { EvolucaoGrafico } from "@/modules/financas/components/investimentos/EvolucaoGrafico";
import { hojeLocalIso, plural } from "@/modules/financas/components/investimentos/formato";
import { InvestimentoLinha } from "@/modules/financas/components/investimentos/InvestimentoLinha";
import { NovoInvestimentoDialog, type NovoInvestimento } from "@/modules/financas/components/investimentos/NovoInvestimentoDialog";
import { PlanejadosLista } from "@/modules/financas/components/investimentos/PlanejadosLista";
import { PorTipo } from "@/modules/financas/components/investimentos/PorTipo";
import { ResumoCarteira } from "@/modules/financas/components/investimentos/ResumoCarteira";
import { campo } from "@/modules/financas/components/transacoes/formulario";
import { useInvestimentos } from "@/modules/financas/hooks/useInvestimentos";
import {
  desatualizado,
  diasSemConferir,
  encerrado,
  pontosConferidos,
  proximoAporte,
  resumoCarteira,
  resumoInvestimento,
  serieMensal,
  ultimoPonto,
  type Investimento,
  type Periodo,
} from "@/modules/financas/lib/carteira";
import { contribute, createInvestment, deleteInvestment, setValues } from "@/modules/financas/lib/invest";
import type { PlannedItemRow } from "@/modules/financas/lib/plannedItems";
import { cn } from "@/lib/utils";

type Ordem = "valor" | "rendimento" | "atualizado" | "nome";

// Investimentos: resumo, evolução investido × valor, distribuição por tipo e a lista; Planejados na outra aba.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md.
const InvestmentsPage = () => {
  const { user } = useAuth();
  const dados = useInvestimentos(user?.id);
  const { investimentos, movimentos, pontos, fotos, recorrencias, contas, planejados, semPontos, recarregar } = dados;
  const hojeIso = hojeLocalIso();

  const [aba, setAba] = useState<"atuais" | "planejados">("atuais");
  const [periodo, setPeriodo] = useState<Periodo>("12m");
  const [ordem, setOrdem] = useState<Ordem>("valor");
  const [atualizarAberto, setAtualizarAberto] = useState(false);
  const [novoAberto, setNovoAberto] = useState(false);
  const [planejadoAberto, setPlanejadoAberto] = useState(false);
  const [planejadoEditando, setPlanejadoEditando] = useState<PlannedItemRow | null>(null);
  const [agendando, setAgendando] = useState<PlannedItemRow | null>(null);
  const [excluindoPlanejado, setExcluindoPlanejado] = useState<PlannedItemRow | null>(null);

  const abertos = useMemo(() => investimentos.filter((i) => !encerrado(i, movimentos)), [investimentos, movimentos]);
  const encerrados = useMemo(() => investimentos.filter((i) => encerrado(i, movimentos)), [investimentos, movimentos]);
  const pontosDe = (id: string) => pontos.filter((p) => p.investment_id === id);
  const diasDe = (id: string) => diasSemConferir(pontosDe(id), movimentos.filter((m) => m.investment_id === id), hojeIso);

  const resumo = useMemo(() => resumoCarteira(investimentos, movimentos), [investimentos, movimentos]);
  const serie = useMemo(() => serieMensal(investimentos, movimentos, pontos, fotos, hojeIso, periodo), [investimentos, movimentos, pontos, fotos, hojeIso, periodo]);
  const ativas = recorrencias.filter((r) => r.active);
  const proximos = ativas.map((r) => proximoAporte(r, hojeIso)).filter((d): d is string => d !== null).sort();

  const ordenados = useMemo(() => {
    const comResumo = abertos.map((i) => ({
      i,
      r: resumoInvestimento(i, movimentos),
      dias: diasSemConferir(
        pontos.filter((p) => p.investment_id === i.id),
        movimentos.filter((m) => m.investment_id === i.id),
        hojeIso,
      ),
    }));
    return comResumo.sort((a, b) => {
      if (ordem === "nome") return a.i.name.localeCompare(b.i.name, "pt-BR");
      if (ordem === "rendimento") return (b.r.pct ?? Number.NEGATIVE_INFINITY) - (a.r.pct ?? Number.NEGATIVE_INFINITY);
      if (ordem === "atualizado") return (b.dias ?? Number.POSITIVE_INFINITY) - (a.dias ?? Number.POSITIVE_INFINITY);
      return b.r.valor - a.r.valor;
    });
  }, [abertos, movimentos, pontos, hojeIso, ordem]);

  const linha = (i: Investimento) => (
    <InvestimentoLinha
      investimento={i}
      resumo={resumoInvestimento(i, movimentos)}
      dias={diasDe(i.id)}
      ultimoPontoEm={ultimoPonto(pontosConferidos(pontosDe(i.id)))?.valor_em ?? null}
      recorrencia={ativas.find((r) => r.investment_id === i.id) ?? null}
      href={`/investments/${i.id}`}
    />
  );

  const salvarValores = async (data: string, itens: { investmentId: string; valor: number }[]) => {
    const res = await setValues(data, itens);
    if (res.error) {
      toast.error(res.error);
      return false;
    }
    toast.success(itens.length === 1 ? "Valor atualizado" : "Valores atualizados");
    await recarregar();
    return true;
  };

  const criar = async (n: NovoInvestimento) => {
    const comum = { name: n.nome, type: n.tipo, institution: n.instituicao, targetValue: n.metaValor, targetDate: n.metaData, notes: n.notas };
    const criado =
      n.origem === "aplicado"
        ? await createInvestment({ ...comum, aplicado: n.aplicado, valeHoje: n.valeHoje, data: n.desde, hoje: hojeIso })
        : await createInvestment({ ...comum, aplicado: 0, valeHoje: null, data: hojeIso, hoje: hojeIso });
    if (criado.error || !criado.id) {
      toast.error(criado.error ?? "Não foi possível criar o investimento");
      return false;
    }
    if (n.origem === "conta") {
      const aporte = await contribute({ investmentId: criado.id, accountId: n.contaId, amount: n.valor, date: n.data });
      if (aporte.error) {
        // Sem o aporte, o investimento vazio sai de novo (como no Agendar de um planejado).
        await deleteInvestment(criado.id);
        toast.error(`Não foi possível registrar o aporte: ${aporte.error}`);
        return false;
      }
    }
    toast.success("Investimento criado");
    await recarregar();
    return true;
  };

  const excluirPlanejado = async (item: PlannedItemRow) => {
    const { error } = await supabase.from("planned_items").delete().eq("id", item.id);
    if (error) {
      toast.error("Não foi possível excluir o planejado");
      return;
    }
    toast.success("Planejado excluído");
    await recarregar();
  };

  const mesAtual = serie[serie.length - 1];
  const aviso = semPontos ? "O histórico dos valores ainda não está no banco: aplique a alteração do banco e recarregue a página." : undefined;
  const rodape =
    !semPontos && mesAtual && !mesAtual.conferido && abertos.length > 0 ? (
      <span>
        Este mês ainda não foi conferido: o fim da linha soma os aportes ao último valor.{" "}
        <button type="button" className="font-medium text-foreground hover:opacity-80" onClick={() => setAtualizarAberto(true)}>
          Atualizar valores
        </button>
      </span>
    ) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        description="Quanto vale o que você investiu e como cresceu."
        actions={
          <>
            <Button type="button" variant="outline" className="h-10 rounded-full px-4" disabled={semPontos || abertos.length === 0} onClick={() => setAtualizarAberto(true)}>
              <RefreshCw className="mr-1.5 h-4 w-4" />
              Atualizar valores
            </Button>
            <Button type="button" className="h-10 rounded-full px-4" disabled={semPontos} onClick={() => setNovoAberto(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Novo investimento
            </Button>
          </>
        }
      >
        <SegmentedControl
          value={aba}
          onChange={setAba}
          aria-label="Ver"
          options={[
            { value: "atuais", label: "Atuais" },
            {
              value: "planejados",
              label: (
                <>
                  Planejados {planejados.length > 0 && <span className="ml-1 opacity-70">{planejados.length}</span>}
                </>
              ),
            },
          ]}
        />
      </PageHeader>

      {dados.carregando ? (
        <PageSkeleton rows={3} />
      ) : dados.erro ? (
        <EmptyState icon={TrendingUp} title="Não foi possível carregar os investimentos" description="Recarregue a página para tentar de novo." />
      ) : aba === "planejados" ? (
        <PlanejadosLista
          itens={planejados}
          onNovo={() => {
            setPlanejadoEditando(null);
            setPlanejadoAberto(true);
          }}
          onEditar={(item) => {
            setPlanejadoEditando(item);
            setPlanejadoAberto(true);
          }}
          onAgendar={setAgendando}
          onExcluir={setExcluindoPlanejado}
        />
      ) : investimentos.length === 0 ? (
        <EmptyState
          icon={TrendingUp}
          title="Nenhum investimento"
          description="Cadastre o que você já tem aplicado ou faça o primeiro aporte."
          action={
            <Button type="button" className="h-10 rounded-full px-4" disabled={semPontos} onClick={() => setNovoAberto(true)}>
              <Plus className="mr-1.5 h-4 w-4" />
              Novo investimento
            </Button>
          }
        />
      ) : (
        <>
          <ResumoCarteira
            resumo={resumo}
            desatualizados={abertos.filter((i) => desatualizado(diasDe(i.id))).length}
            recorrenteMes={ativas.reduce((sum, r) => sum + r.amount, 0)}
            recorrentes={new Set(ativas.map((r) => r.investment_id)).size}
            proximoAporte={proximos[0] ?? null}
          />

          <div className="flex flex-wrap items-stretch gap-3.5">
            <EvolucaoGrafico className="flex-[999_1_560px]" serie={serie} periodo={periodo} onPeriodo={setPeriodo} aviso={aviso} rodape={rodape} />
            <PorTipo investimentos={abertos} />
          </div>

          <section aria-label="Investimentos" className="glass overflow-hidden rounded-xl pt-1.5">
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <h2 className="text-[15px] font-medium text-foreground">{plural(abertos.length, "investimento", "investimentos")}</h2>
              <div className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
                <label htmlFor="investimentos-ordem">Ordenar</label>
                <select id="investimentos-ordem" value={ordem} onChange={(e) => setOrdem(e.target.value as Ordem)} className={cn(campo, "h-9 rounded-full border px-3")}>
                  <option value="valor">Maior valor</option>
                  <option value="rendimento">Maior rendimento</option>
                  <option value="atualizado">Atualizado há mais tempo</option>
                  <option value="nome">Nome</option>
                </select>
              </div>
            </div>
            {ordenados.map(({ i }) => (
              <div key={i.id}>{linha(i)}</div>
            ))}
            {encerrados.length > 0 && (
              <GroupedList
                className="border-t border-white/6 px-5 py-3"
                sections={[{ id: "encerrados", title: "Encerrados", items: encerrados, collapsible: true, defaultCollapsed: true }]}
                getKey={(i) => i.id}
                renderItem={linha}
              />
            )}
          </section>

          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            O rendimento soma o que o investimento ganhou e o que você já resgatou com ganho. Investimentos ficam fora do saldo das contas e entram no patrimônio
            da Visão geral.
          </p>
        </>
      )}

      <AtualizarValoresDialog
        open={atualizarAberto}
        onOpenChange={setAtualizarAberto}
        investimentos={investimentos}
        movimentos={movimentos}
        pontos={pontos}
        fotos={fotos}
        hojeIso={hojeIso}
        onSalvar={salvarValores}
      />
      <NovoInvestimentoDialog open={novoAberto} onOpenChange={setNovoAberto} contas={contas} hojeIso={hojeIso} onCriar={criar} />
      <PlannedItemDialog open={planejadoAberto} kind="investment" editing={planejadoEditando} onClose={() => setPlanejadoAberto(false)} onSaved={() => void recarregar()} />
      <SchedulePlannedDialog open={agendando !== null} item={agendando} onClose={() => setAgendando(null)} onScheduled={() => void recarregar()} />
      <AlertDialog open={excluindoPlanejado !== null} onOpenChange={(open) => !open && setExcluindoPlanejado(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir planejado?</AlertDialogTitle>
            <AlertDialogDescription>{excluindoPlanejado ? `"${excluindoPlanejado.description}" sai da lista de planejados.` : ""}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => {
                const alvo = excluindoPlanejado;
                setExcluindoPlanejado(null);
                if (alvo) void excluirPlanejado(alvo);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default InvestmentsPage;
