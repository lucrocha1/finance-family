import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, Pencil, RefreshCw, TrendingUp } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { InvestmentMovementDialog } from "@/modules/financas/components/InvestmentMovementDialog";
import { AporteRecorrenteCard } from "@/modules/financas/components/investimentos/AporteRecorrenteCard";
import { AtualizarValoresDialog } from "@/modules/financas/components/investimentos/AtualizarValoresDialog";
import { EditarInvestimentoDialog, type CamposInvestimento } from "@/modules/financas/components/investimentos/EditarInvestimentoDialog";
import { EvolucaoGrafico } from "@/modules/financas/components/investimentos/EvolucaoGrafico";
import { brl, corDoSinal, dataCompleta, diaMes, hojeLocalIso, sinalBrl, sinalPct } from "@/modules/financas/components/investimentos/formato";
import { MetaCard } from "@/modules/financas/components/investimentos/MetaCard";
import { MovimentacoesLista } from "@/modules/financas/components/investimentos/MovimentacoesLista";
import { iconeTipo, rotuloTipo } from "@/modules/financas/components/investimentos/tipos";
import { useInvestimentos } from "@/modules/financas/hooks/useInvestimentos";
import {
  desatualizado,
  diasSemConferir,
  encerrado,
  historico,
  pontosConferidos,
  resumoInvestimento,
  serieMensal,
  ultimoPonto,
  type Periodo,
} from "@/modules/financas/lib/carteira";
import { deleteInvestment, deleteMovementTx, deleteValue, setValues, settleMovement } from "@/modules/financas/lib/invest";
import { cn } from "@/lib/utils";

const Numero = ({ rotulo, valor, children }: { rotulo: string; valor: ReactNode; children: ReactNode }) => (
  <div className="min-w-0 flex-[1_1_220px] border-white/7 px-5 py-1 sm:border-l sm:first:border-l-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">{rotulo}</p>
    <p className="mt-2 text-[22px] font-light tabular-nums text-foreground">{valor}</p>
    <div className="mt-1 text-[12.5px] text-muted-foreground">{children}</div>
  </div>
);

// Tela de um investimento: ações, resumo, evolução, aporte recorrente, meta e movimentações (com desfazer).
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-investimentos-design.md.
const InvestmentDetailPage = () => {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const dados = useInvestimentos(user?.id);
  const hojeIso = hojeLocalIso();
  const [periodo, setPeriodo] = useState<Periodo>("12m");
  const [movimento, setMovimento] = useState<"aporte" | "resgate" | null>(null);
  const [atualizarAberto, setAtualizarAberto] = useState(false);
  const [editarAberto, setEditarAberto] = useState(false);

  const inv = dados.investimentos.find((i) => i.id === id) ?? null;
  const movs = useMemo(() => dados.movimentos.filter((m) => m.investment_id === id), [dados.movimentos, id]);
  const pontos = useMemo(() => dados.pontos.filter((p) => p.investment_id === id), [dados.pontos, id]);
  const fotos = useMemo(() => dados.fotos.filter((f) => f.investment_id === id), [dados.fotos, id]);
  const serie = useMemo(() => (inv ? serieMensal([inv], movs, pontos, fotos, hojeIso, periodo) : []), [inv, movs, pontos, fotos, hojeIso, periodo]);
  const recorrencias = dados.recorrencias.filter((r) => r.investment_id === id && r.active);

  const voltar = (
    <Link to="/investments" className="inline-flex min-h-8 w-fit items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground">
      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      Investimentos
    </Link>
  );

  if (dados.carregando) return <PageSkeleton rows={3} />;
  if (dados.erro) return <EmptyState icon={TrendingUp} title="Não foi possível carregar o investimento" description="Recarregue a página para tentar de novo." />;
  if (!inv)
    return (
      <EmptyState
        icon={TrendingUp}
        title="Investimento não encontrado"
        action={
          <Link to="/investments" className="text-sm font-medium text-foreground hover:opacity-80">
            Voltar para Investimentos
          </Link>
        }
      />
    );

  const resumo = resumoInvestimento(inv, movs);
  const ponto = ultimoPonto(pontosConferidos(pontos));
  const dias = diasSemConferir(pontos, movs, hojeIso);
  // Encerrado, ou ainda sem aporte pago: não há valor para conferir.
  const semValorParaConferir = encerrado(inv, movs) || !movs.some((m) => m.consolidated);
  const inicio = movs.filter((m) => m.consolidated).map((m) => m.date).sort()[0] ?? inv.created_at.slice(0, 10);
  const depois = ponto
    ? movs.filter((m) => m.consolidated && (m.date > ponto.valor_em || (m.date === ponto.valor_em && Date.parse(m.consolidado_em ?? "") > Date.parse(ponto.updated_at))))
    : [];
  const atualizacao = ponto
    ? `atualizado ${diaMes(ponto.valor_em)} (há ${dias} ${dias === 1 ? "dia" : "dias"})${
        depois.length === 1 ? `, mais o ${depois[0].kind === "resgate" ? "resgate" : "aporte"} de ${diaMes(depois[0].date)}` : depois.length > 1 ? `, mais ${depois.length} movimentos depois` : ""
      }`
    : "sem valor conferido";
  const emAberto = resumo.valor - inv.amount_invested;
  const Icone = iconeTipo(inv.type);

  const executar = async (acao: Promise<{ error?: string }>, sucesso: string) => {
    const res = await acao;
    if (res.error) {
      toast.error(res.error);
      return false;
    }
    toast.success(sucesso);
    await dados.recarregar();
    return true;
  };

  const salvarEdicao = async (campos: CamposInvestimento) => {
    const { error } = await supabase.from("investments").update(campos).eq("id", inv.id);
    if (error) {
      toast.error("Não foi possível salvar o investimento");
      return false;
    }
    toast.success("Investimento atualizado");
    await dados.recarregar();
    return true;
  };

  const excluir = async () => {
    const res = await deleteInvestment(inv.id);
    if (res.error) {
      toast.error(res.error);
      return false;
    }
    toast.success("Investimento excluído");
    navigate("/investments");
    return true;
  };

  return (
    <div className="space-y-4">
      {voltar}

      <section aria-label="Investimento" className="glass flex items-start gap-3.5 rounded-xl p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/6 text-foreground">
          <Icone className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
        </span>
        <PageHeader
          className="min-w-0 flex-1"
          title={inv.name}
          description={[rotuloTipo(inv.type), inv.institution, `desde ${dataCompleta(inicio)}`].filter(Boolean).join(" · ")}
          actions={
            <>
              <Button type="button" className="h-10 rounded-full px-4" onClick={() => setMovimento("aporte")}>
                Aportar
              </Button>
              <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={() => setMovimento("resgate")}>
                Resgatar
              </Button>
              <Button type="button" variant="outline" className="h-10 rounded-full px-4" disabled={dados.semPontos || semValorParaConferir} onClick={() => setAtualizarAberto(true)}>
                <RefreshCw className="mr-1.5 h-4 w-4" />
                Atualizar valor
              </Button>
              <Button type="button" variant="outline" size="icon" className="h-10 w-10 rounded-full" aria-label="Editar investimento" onClick={() => setEditarAberto(true)}>
                <Pencil className="h-4 w-4" />
              </Button>
            </>
          }
        />
      </section>

      <section aria-label="Resumo do investimento" className="glass flex flex-wrap gap-y-4 rounded-xl py-4">
        <Numero rotulo="Valor atual" valor={brl(resumo.valor)}>
          <span className={desatualizado(dias) ? "text-warning" : undefined}>{atualizacao}</span>
        </Numero>
        <Numero rotulo="Investido" valor={brl(resumo.investido)}>
          o que saiu da conta, menos o que voltou
        </Numero>
        <Numero rotulo="Rendimento" valor={<span className={corDoSinal(resumo.rendimento)}>{sinalBrl(resumo.rendimento)}</span>}>
          {resumo.pct !== null && <span className={corDoSinal(resumo.pct)}>{sinalPct(resumo.pct)}</span>}
          {resumo.ganhoResgatado > 0.004 && <span>{` · ${brl(emAberto)} em aberto e ${brl(resumo.ganhoResgatado)} já resgatado`}</span>}
        </Numero>
      </section>

      <div className="flex flex-wrap items-stretch gap-3.5">
        <EvolucaoGrafico
          className="flex-[999_1_520px]"
          serie={serie}
          periodo={periodo}
          onPeriodo={setPeriodo}
          aviso={dados.semPontos ? "O histórico dos valores ainda não está no banco: aplique a alteração do banco e recarregue a página." : undefined}
        />
        {(recorrencias.length > 0 || (inv.target_value && inv.target_date)) && (
          <div className={cn("flex min-w-0 flex-[1_1_280px] flex-col gap-3.5")}>
            {recorrencias.length > 0 && (
              <AporteRecorrenteCard recorrencias={recorrencias} contas={dados.contas} hojeIso={hojeIso} onEditar={dados.editarRecorrencia} onParar={dados.pararRecorrencia} />
            )}
            {inv.target_value && inv.target_date ? <MetaCard valor={resumo.valor} meta={inv.target_value} data={inv.target_date} hojeIso={hojeIso} /> : null}
          </div>
        )}
      </div>

      <MovimentacoesLista
        itens={historico(movs, pontos)}
        contas={dados.contas}
        onDesfazer={(m) => (m.transaction_id ? executar(deleteMovementTx(m.transaction_id), m.kind === "resgate" ? "Resgate desfeito" : "Aporte desfeito") : Promise.resolve(false))}
        onConfirmar={(m) => (m.transaction_id ? executar(settleMovement(m.transaction_id), "Aporte confirmado") : Promise.resolve(false))}
        onCancelar={(m) => (m.transaction_id ? executar(deleteMovementTx(m.transaction_id), "Aporte cancelado") : Promise.resolve(false))}
        onApagar={(p) => executar(deleteValue(p.id), "Valor apagado")}
      />

      <p className="px-1 text-xs leading-relaxed text-muted-foreground">
        Desfazer um aporte devolve o dinheiro à conta e tira do investido; desfazer um resgate faz o caminho de volta. Apagar um valor tira o ponto do gráfico.
        {inv.notes ? ` Notas: ${inv.notes}` : ""}
      </p>

      <InvestmentMovementDialog
        open={movimento !== null}
        mode={movimento ?? "aporte"}
        investment={inv}
        accounts={dados.contas}
        onClose={() => setMovimento(null)}
        onDone={() => void dados.recarregar()}
      />
      <AtualizarValoresDialog
        open={atualizarAberto}
        onOpenChange={setAtualizarAberto}
        investimentos={[inv]}
        movimentos={movs}
        pontos={pontos}
        fotos={fotos}
        hojeIso={hojeIso}
        somente={inv.id}
        onSalvar={(data, itens) => executar(setValues(data, itens), "Valor atualizado")}
      />
      <EditarInvestimentoDialog
        open={editarAberto}
        onOpenChange={setEditarAberto}
        investimento={inv}
        podeExcluir={!movs.some((m) => m.kind === "aporte" || m.kind === "resgate")}
        onSalvar={salvarEdicao}
        onExcluir={excluir}
      />
    </div>
  );
};

export default InvestmentDetailPage;
