import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Layers, Plus, Target } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { hojeLocalIso, nomeDoMes } from "@/modules/financas/components/orcamento/formato";
import { GrupoDialog } from "@/modules/financas/components/orcamento/GrupoDialog";
import { LimiteDialog } from "@/modules/financas/components/orcamento/LimiteDialog";
import { OrcamentoLista } from "@/modules/financas/components/orcamento/OrcamentoLista";
import { OrcamentoResumo } from "@/modules/financas/components/orcamento/OrcamentoResumo";
import { useOrcamento } from "@/modules/financas/hooks/useOrcamento";
import { mesDe } from "@/modules/financas/lib/agenda";
import { activeStickyAmount } from "@/modules/financas/lib/budgetSticky";
import { somarMeses } from "@/modules/financas/lib/dividas";
import {
  historico,
  limiteNoMes,
  mediaDe3Meses,
  montarOrcamento,
  type Categoria,
  type ItemOrcamento,
  type SemLimite,
} from "@/modules/financas/lib/orcamento";
import { excluirGrupo, salvarGrupo, salvarLimite, tirarLimite } from "@/modules/financas/lib/orcamentoBanco";

type GrupoAberto = { id: string; name: string; teto: number | null; categorias: string[] };

// Orçamento: quanto gastar por categoria (e por grupo) no mês, o que já saiu, o que ainda vai sair e a sobra por dia.
// Desenho: docs/superpowers/specs/2026-12-21-flow-financas-orcamento-design.md.
const BudgetPage = () => {
  const { user } = useAuth();
  const hojeIso = hojeLocalIso();
  const [mesBase, setMesBase] = useState(hojeIso);
  const mes = useMemo(() => mesDe(mesBase), [mesBase]);
  const { carregando, atualizando, erro, dados, mesDosDados, recarregar } = useOrcamento(user?.id, mes);

  // As contas usam o mês dos dados carregados: ao trocar de mês, os números não misturam dois meses.
  const mesDasContas = mesDosDados ?? mes;
  const orcamento = useMemo(() => montarOrcamento(dados, mesDasContas, hojeIso), [dados, mesDasContas, hojeIso]);
  const medias = useMemo(() => mediaDe3Meses(dados, mesDasContas), [dados, mesDasContas]);
  const quando = mesDasContas.fim < hojeIso ? "passado" : mesDasContas.inicio > hojeIso ? "futuro" : "atual";
  // Só edita com os dados do mês pedido na tela: durante a carga (ou se ela falhou) os dados são de outro mês, e
  // gravar ali mudaria um mês que a pessoa não está vendo (até um mês passado).
  const carregado = mesDosDados?.inicio === mes.inicio;
  const editavel = carregado && !erro && mes.fim >= hojeIso;

  const [limiteAberto, setLimiteAberto] = useState<{ categoria: Categoria | null; atual: number | null } | null>(null);
  const [grupoAberto, setGrupoAberto] = useState<GrupoAberto | null | "novo">(null);

  const { year, month } = { year: Number(mesDasContas.inicio.slice(0, 4)), month: Number(mesDasContas.inicio.slice(5, 7)) };
  const nomeDe = useMemo(() => new Map(dados.grupos.map((g) => [g.id, g.name])), [dados.grupos]);
  const grupoDe = useMemo(
    () => new Map(dados.membros.map((m) => [m.category_id, { id: m.group_id, name: nomeDe.get(m.group_id) ?? "" }])),
    [dados.membros, nomeDe],
  );
  const comLimiteProprio = useMemo(
    () => new Set(dados.categorias.filter((c) => activeStickyAmount(dados.limites.filter((l) => l.category_id === c.id), year, month) != null).map((c) => c.id)),
    [dados.categorias, dados.limites, year, month],
  );
  const livres = useMemo(
    () =>
      [
        ...orcamento.semLimite.filter((s) => s.tipo === "categoria").map((s) => ({ id: s.id!, name: s.nome })),
        ...orcamento.semGasto,
      ].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [orcamento],
  );

  const mediaDe = (id: string) => medias.get(id) ?? 0;
  const historicoDe = (id: string) => historico(dados, mesDasContas, hojeIso, id);

  const abrirGrupo = (id: string, teto: number | null) =>
    setGrupoAberto({ id, name: nomeDe.get(id) ?? "", teto, categorias: dados.membros.filter((m) => m.group_id === id).map((m) => m.category_id) });

  const editar = (item: ItemOrcamento) => {
    if (item.tipo === "grupo") abrirGrupo(item.id, item.limite);
    else setLimiteAberto({ categoria: { id: item.id, name: item.nome }, atual: item.limite });
  };
  const definir = (linha: SemLimite) => {
    if (linha.tipo === "grupo" && linha.id) abrirGrupo(linha.id, null);
    else if (linha.tipo === "categoria" && linha.id) setLimiteAberto({ categoria: { id: linha.id, name: linha.nome }, atual: null });
  };

  const salvarOLimite = async (categoriaId: string, amount: number) => {
    if (!user?.id) return false;
    const registroDoMes = limiteNoMes(dados.limites.filter((l) => l.category_id === categoriaId), mesDasContas);
    const r = await salvarLimite({ userId: user.id, categoryId: categoriaId, amount, mes: mesDasContas, registroDoMes });
    if (r.error) {
      toast.error(`Não foi possível salvar o limite: ${r.error}`);
      return false;
    }
    toast.success("Limite salvo");
    await recarregar();
    return true;
  };

  const tirarOLimite = async (categoriaId: string) => {
    if (!user?.id) return false;
    const registroDoMes = limiteNoMes(dados.limites.filter((l) => l.category_id === categoriaId), mesDasContas);
    const r = await tirarLimite({ userId: user.id, categoryId: categoriaId, mes: mesDasContas, registroDoMes });
    if (r.error) {
      toast.error(`Não foi possível tirar o limite: ${r.error}`);
      return false;
    }
    toast.success("Limite tirado");
    await recarregar();
    return true;
  };

  const salvarOGrupo = async (g: { nome: string; teto: number; categorias: string[] }) => {
    if (!user?.id) return false;
    const grupo = grupoAberto === "novo" ? null : grupoAberto;
    const r = await salvarGrupo({
      userId: user.id,
      grupoId: grupo?.id ?? null,
      nome: g.nome,
      teto: g.teto,
      mes: mesDasContas,
      tetoDoMes: grupo ? limiteNoMes(dados.tetos.filter((t) => t.group_id === grupo.id), mesDasContas) : null,
      categorias: g.categorias,
      membrosAtuais: grupo ? dados.membros.filter((m) => m.group_id === grupo.id) : [],
    });
    if (r.parcial) {
      toast.error(`Nem todas as categorias foram salvas: ${r.error ?? "erro no banco"}. Abra o grupo e salve de novo.`);
      await recarregar();
      return true;
    }
    if (r.error) {
      toast.error(`Não foi possível salvar o grupo: ${r.error}`);
      return false;
    }
    toast.success("Grupo salvo");
    await recarregar();
    return true;
  };

  const excluirOGrupo = async () => {
    if (!grupoAberto || grupoAberto === "novo") return false;
    const r = await excluirGrupo(grupoAberto.id);
    if (r.error) {
      toast.error(`Não foi possível excluir o grupo: ${r.error}`);
      return false;
    }
    toast.success("Grupo excluído");
    await recarregar();
    return true;
  };

  const novoLimite = (
    <Button type="button" className="h-10 rounded-full px-4" onClick={() => setLimiteAberto({ categoria: null, atual: null })}>
      <Plus className="mr-1.5 h-4 w-4" />
      Novo limite
    </Button>
  );
  const acoes = editavel ? (
    <>
      <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={() => setGrupoAberto("novo")}>
        <Layers className="mr-1.5 h-4 w-4" />
        Novo grupo
      </Button>
      {novoLimite}
    </>
  ) : null;

  const vazio = orcamento.itens.length === 0 && orcamento.semLimite.length === 0;

  const barraDoMes = (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        aria-label="Mês anterior"
        onClick={() => setMesBase(somarMeses(mes.inicio, -1))}
        className="grid h-9 w-9 place-items-center rounded-full border border-white/9 bg-white/4 text-foreground transition-colors hover:bg-white/8"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <h2 className="min-w-[160px] text-center text-[15px] font-medium text-foreground">{nomeDoMes(mes)}</h2>
      <button
        type="button"
        aria-label="Próximo mês"
        onClick={() => setMesBase(somarMeses(mes.inicio, 1))}
        className="grid h-9 w-9 place-items-center rounded-full border border-white/9 bg-white/4 text-foreground transition-colors hover:bg-white/8"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
      <Button type="button" variant="outline" size="sm" className="h-9 rounded-full px-3.5" onClick={() => setMesBase(hojeIso)}>
        Este mês
      </Button>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader description="Quanto você pode gastar em cada categoria no mês, o que já saiu e o que ainda vai sair." actions={acoes} />

      {carregando ? (
        <PageSkeleton rows={3} />
      ) : erro ? (
        <>
          {barraDoMes}
          <EmptyState
            icon={Target}
            title="Não foi possível carregar o orçamento"
            description="Verifique a conexão e tente de novo."
            action={
              <Button type="button" variant="outline" className="h-10 rounded-full px-4" onClick={() => void recarregar()}>
                Tentar de novo
              </Button>
            }
          />
        </>
      ) : (
        <>
          {!vazio && <OrcamentoResumo resumo={orcamento.resumo} mes={mesDasContas} quando={quando} />}
          {barraDoMes}
          {mes.fim < hojeIso && <p className="px-1 text-[12.5px] text-muted-foreground">Mês fechado: os limites mudam do mês atual em diante.</p>}
          {vazio ? (
            <EmptyState
              icon={Target}
              title="Nenhum limite ainda"
              description="Defina quanto quer gastar por categoria para acompanhar o mês."
              action={editavel ? novoLimite : undefined}
            />
          ) : (
            <div className={cn("transition-opacity", atualizando && "opacity-60")}>
              <OrcamentoLista
                orcamento={{ ...orcamento, editavel: orcamento.editavel && editavel }}
                onEditar={editar}
                onDefinir={definir}
                onDefinirCategoria={(c) => setLimiteAberto({ categoria: c, atual: null })}
              />
            </div>
          )}
          <p className="px-1 text-xs leading-relaxed text-muted-foreground">
            Já gasto: o que saiu da conta e as compras no cartão (na data da compra). Previsto: transações pendentes e compromissos da Agenda do mês nessa
            categoria. A linha fina marca o dia de hoje: barra passando dela é gasto mais rápido que o mês. O celular avisa aos 80% e ao estourar.
          </p>
        </>
      )}

      <LimiteDialog
        open={limiteAberto !== null}
        onOpenChange={(open) => !open && setLimiteAberto(null)}
        categoria={limiteAberto?.categoria ?? null}
        livres={livres}
        limiteAtual={limiteAberto?.atual ?? null}
        mes={mesDasContas}
        mediaDe={mediaDe}
        historicoDe={historicoDe}
        onSalvar={salvarOLimite}
        onTirar={tirarOLimite}
      />

      <GrupoDialog
        open={grupoAberto !== null}
        onOpenChange={(open) => !open && setGrupoAberto(null)}
        grupo={grupoAberto === "novo" ? null : grupoAberto}
        categorias={dados.categorias}
        grupoDe={grupoDe}
        comLimiteProprio={comLimiteProprio}
        mediaDe={mediaDe}
        mes={mesDasContas}
        onSalvar={salvarOGrupo}
        onExcluir={excluirOGrupo}
      />
    </div>
  );
};

export default BudgetPage;
