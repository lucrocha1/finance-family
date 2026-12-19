import { useEffect, useRef, useState } from "react";
import { Plus, Repeat } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { GroupedList } from "@/components/base/GroupedList";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { useItemNaRota } from "@/hooks/useItemNaRota";
import { usePreferencia } from "@/hooks/usePreferencia";
import { useToday } from "@/hooks/useToday";
import { AbaMeditar } from "../components/AbaMeditar";
import { ListaDeHabitos } from "../components/ListaDeHabitos";
import { NovoHabitoInput } from "../components/NovoHabitoInput";
import { PainelHabito } from "../components/PainelHabito";
import { QuadroDeHabitos } from "../components/QuadroDeHabitos";
import { useCronometro } from "../hooks/useCronometro";
import { useHabitos } from "../hooks/useHabitos";
import { useRegistros } from "../hooks/useRegistros";
import { isoDoDia } from "../lib/dias";
import { habitoParaLigarAMeditacao, resumoDeHoje } from "../lib/habitos";
import { formatarDuracao, semanaDe, totalDoDia } from "../lib/metricas";
import type { Habit } from "../lib/tipos";

// Hábitos: o que fazer hoje, em lista ou quadro, e a aba Meditar.
// Desenho: docs/superpowers/specs/2026-12-18-flow-habitos-metricas-design.md ("Hábitos").

type Vista = "lista" | "quadro" | "meditar";
const VISTAS_NO_COMPUTADOR: { value: Vista; label: string }[] = [
  { value: "lista", label: "Lista" },
  { value: "quadro", label: "Quadro" },
  { value: "meditar", label: "Meditar" },
];
const VISTAS_NO_CELULAR = VISTAS_NO_COMPUTADOR.filter((v) => v.value !== "quadro");

const ehVista = (v: string | null): v is Vista => v === "lista" || v === "quadro" || v === "meditar";

const HabitosPage = () => {
  const hoje = isoDoDia(useToday());
  const isMobile = useIsMobile();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const habitosApi = useHabitos();
  const registrosApi = useRegistros(semanaDe(hoje));
  const { agoraMs } = useCronometro();
  const painel = useItemNaRota("habito");
  const [salva, salvar] = usePreferencia<string>("flow.habitos.vista", "lista");
  const [criando, setCriando] = useState(false);
  // Hábito recém-criado que abre quando o ?vista= sair do endereço (dois setParams juntos se atropelam).
  const abrirDepois = useRef<string | null>(null);

  const { habitos, arquivados, dias, loading, criar, atualizar, arquivar, desarquivar, apagar, marcar, contarFeitos } = habitosApi;

  const vistaNoEndereco = params.get("vista") === "meditar";
  const escolhida: Vista = ehVista(salva) ? salva : "lista";
  // Lista só desta vez (criar um hábito estando no Quadro): não vira a escolha guardada.
  const [listaSoDestaVez, setListaSoDestaVez] = useState(false);
  const vista: Vista = vistaNoEndereco
    ? "meditar"
    : listaSoDestaVez
      ? "lista"
      : isMobile && escolhida === "quadro"
        ? "lista"
        : escolhida;

  const tirarVistaDoEndereco = () => {
    if (!params.has("vista")) return;
    setParams(
      (atual) => {
        const novo = new URLSearchParams(atual);
        novo.delete("vista");
        return novo;
      },
      { replace: true },
    );
  };

  const mudarVista = (v: Vista) => {
    salvar(v);
    setListaSoDestaVez(false);
    tirarVistaDoEndereco();
  };

  // O "Meditar" da linha só leva à aba pelo endereço: não vira a escolha guardada e o Voltar traz a lista.
  const irParaMeditar = () =>
    setParams((atual) => {
      const novo = new URLSearchParams(atual);
      novo.set("vista", "meditar");
      return novo;
    });

  useEffect(() => {
    if (vistaNoEndereco || !abrirDepois.current) return;
    const id = abrirDepois.current;
    abrirDepois.current = null;
    painel.abrir(id);
  });

  const habitoAberto = painel.aberta ? ([...habitos, ...arquivados].find((h) => h.id === painel.aberta) ?? null) : null;
  const naoAchou = !loading && painel.aberta !== null && habitoAberto === null;
  const { tirar } = painel;
  useEffect(() => {
    if (naoAchou) tirar();
  }, [naoAchou, tirar]);

  if (loading) return <PageSkeleton />;

  const { feitos, total } = resumoDeHoje(habitos, dias, hoje);
  const temHabitoLigado = habitos.some((h) => h.metric === "meditacao");

  const abrirNovo = (id: string) => {
    if (vista !== "lista") {
      setListaSoDestaVez(true);
      tirarVistaDoEndereco();
    }
    if (vistaNoEndereco) abrirDepois.current = id;
    else painel.abrir(id);
  };

  // Se não gravar, o campo volta com o texto.
  const criarHabito = async (name: string) => {
    const novo = await criar({ name });
    if (!novo) throw new Error("O hábito não foi criado.");
    abrirNovo(novo.id);
  };

  // Já existe um "Meditar" solto: liga ele em vez de criar outro.
  const paraLigar = habitoParaLigarAMeditacao(habitos);
  const criarHabitoDeMeditacao = async () => {
    if (paraLigar) {
      if (await atualizar(paraLigar.id, { metric: "meditacao" })) painel.abrir(paraLigar.id);
      return;
    }
    const novo = await criar({ name: "Meditar", metric: "meditacao" });
    if (novo) painel.abrir(novo.id);
  };

  const infoDe = (h: Habit) => {
    if (h.metric !== "meditacao") return null;
    const seg = totalDoDia(registrosApi.registros, "meditacao", hoje, agoraMs);
    return seg > 0 ? `${formatarDuracao(seg)} hoje` : null;
  };

  const botaoNovo = (
    <Button size="pill" onClick={() => setCriando(true)}>
      <Plus aria-hidden="true" />
      Novo hábito
    </Button>
  );

  const semAtivos = habitos.length === 0;

  return (
    <div className="space-y-5">
      <PageHeader
        description={
          <>
            <span className="tabular-nums text-foreground">{feitos}</span> de <span className="tabular-nums text-foreground">{total}</span> feitos hoje
          </>
        }
        actions={
          <>
            <SegmentedControl<Vista>
              aria-label="Vista"
              value={vista}
              onChange={mudarVista}
              options={isMobile ? VISTAS_NO_CELULAR : VISTAS_NO_COMPUTADOR}
            />
            {botaoNovo}
          </>
        }
      />

      {criando && <NovoHabitoInput autoFocus onCriar={criarHabito} onFechar={() => setCriando(false)} />}

      {vista === "meditar" ? (
        <AbaMeditar hoje={hoje} registros={registrosApi.registros} temHabitoLigado={temHabitoLigado} nomeParaLigar={paraLigar?.name ?? null} onCriarHabito={() => void criarHabitoDeMeditacao()} />
      ) : (
        <>
          {semAtivos ? (
            <EmptyState icon={Repeat} title="Nenhum hábito ainda" action={!criando && botaoNovo} />
          ) : vista === "quadro" ? (
            <QuadroDeHabitos
              habitos={habitos}
              dias={dias}
              hoje={hoje}
              onMarcar={(h, situacao) => void marcar(h.id, hoje, situacao)}
              onAbrir={(h) => painel.abrir(h.id)}
            />
          ) : (
            <div className="glass-card rounded-xl p-3 md:p-4">
              <ListaDeHabitos
                habitos={habitos}
                dias={dias}
                hoje={hoje}
                infoDe={infoDe}
                onMarcar={(h, situacao) => void marcar(h.id, hoje, situacao)}
                onAbrir={(h) => painel.abrir(h.id)}
                onMeditar={() => irParaMeditar()}
                onAnotar={(h) => {
                  if (h.link_path) navigate(h.link_path);
                }}
              />
            </div>
          )}
          {vista !== "quadro" && arquivados.length > 0 && (
            <div className="glass-card rounded-xl p-3 md:p-4">
              <GroupedList
                sections={[{ id: "arquivados", title: "Arquivados", items: arquivados, collapsible: true, defaultCollapsed: true }]}
                getKey={(h) => h.id}
                renderItem={(h) => (
                  <button
                    type="button"
                    onClick={() => painel.abrir(h.id)}
                    className="w-full rounded-lg px-1 py-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-white/4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {h.name}
                  </button>
                )}
              />
            </div>
          )}
        </>
      )}

      <PainelHabito
        habito={habitoAberto}
        dias={dias}
        hoje={hoje}
        onChange={(patch) => (habitoAberto ? atualizar(habitoAberto.id, patch) : Promise.resolve(false))}
        onMarcar={(dia, situacao) => {
          if (habitoAberto) void marcar(habitoAberto.id, dia, situacao);
        }}
        onArquivar={() => {
          if (!habitoAberto) return;
          painel.fechar();
          void arquivar(habitoAberto.id);
        }}
        onDesarquivar={() => {
          if (habitoAberto) void desarquivar(habitoAberto.id);
        }}
        onApagar={() => {
          if (!habitoAberto) return;
          painel.fechar();
          void apagar(habitoAberto.id);
        }}
        onFechar={painel.fechar}
        contarFeitos={() => (habitoAberto ? contarFeitos(habitoAberto.id) : Promise.resolve(null))}
      />
    </div>
  );
};

export default HabitosPage;
