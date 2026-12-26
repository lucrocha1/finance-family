import { useEffect, useRef, useState } from "react";
import { format } from "date-fns";
import { ChevronRight, CloudOff, Plus, X } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { EmptyState } from "@/components/base/EmptyState";
import { PageHeader } from "@/components/base/PageHeader";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToday } from "@/hooks/useToday";
import { DiasSemAula } from "../components/DiasSemAula";
import { EditorDeHorario } from "../components/EditorDeHorario";
import { FormularioDaMateria } from "../components/FormularioDaMateria";
import { GradeDaSemana } from "../components/GradeDaSemana";
import { useSemestre } from "../hooks/useSemestre";
import { choques, textoDoHorario } from "../lib/horario";
import {
  PROBLEMA_DOS_DIAS,
  problemaDoRascunho,
  rascunhoDoSemestre,
  turmasDe,
  type MateriaNova,
  type Rascunho,
} from "../lib/montar";
import { HORARIO_PENDENTE, LIMITES, contar, problemaDoHorario, turmaMarcada } from "../lib/tela";
import type { DiaDaSemana } from "../lib/tipos";

// Desenho: docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md ("Montar o semestre").

// Nem a chave nem `turmaDoApp` (a turma que o app pôs, e não ele digitou) vão para o banco.
type Linha = MateriaNova & { chave: number; turmaDoApp: string | null };
type Escolhas = Omit<Rascunho, "materias"> & { materias: Linha[] };

const DIAS = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const painel = "glass min-w-0 space-y-4 rounded-2xl p-4 sm:p-5";
const campo = "h-11 text-sm text-foreground";

const MontarPage = () => {
  const hoje = format(useToday(), "yyyy-MM-dd");
  const navigate = useNavigate();
  const { carregando, erro, recarregar, semestres, comecar } = useSemestre();
  const [escolhas, setEscolhas] = useState<Escolhas | null>(null);
  const [horarioAberto, setHorarioAberto] = useState<number[]>([]);
  const [pendentes, setPendentes] = useState<number[]>([]);
  const [diasAbertos, setDiasAbertos] = useState(false);
  const [acrescentando, setAcrescentando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const proximaChave = useRef(100);

  // Abre quando o aviso é dos dias sem aula e fica aberta depois do conserto: ele ainda está mexendo ali.
  const diasErrados = !!escolhas && problemaDoRascunho(escolhas) === PROBLEMA_DOS_DIAS;
  useEffect(() => {
    if (diasErrados) setDiasAbertos(true);
  }, [diasErrados]);

  // O rascunho nasce uma vez, da primeira leitura que deu certo. Depois disso, nem releitura nem erro mexem nele.
  if (!escolhas && !carregando && !erro) {
    const r = rascunhoDoSemestre(semestres, hoje);
    setEscolhas({ ...r, materias: r.materias.map((m, chave) => ({ ...m, chave, turmaDoApp: m.class_code })) });
  }
  if (!escolhas) {
    // Sem saber o que já existe, ele montaria outro semestre por cima.
    if (!erro) return <PageSkeleton />;
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir o semestre."
        action={
          <Button type="button" variant="outline" className="h-11" onClick={() => void recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }

  const { materias } = escolhas;
  const mudar = (campos: Partial<Escolhas>) => setEscolhas({ ...escolhas, ...campos });
  const mudarMateria = (chave: number, campos: Partial<Linha>) =>
    mudar({ materias: materias.map((m) => (m.chave === chave ? { ...m, ...campos } : m)) });

  const horarioTorto = materias
    .map((m) => {
      const p = problemaDoHorario(m.slots);
      return p && `${m.short_name}: ${p}`;
    })
    .find(Boolean);
  const comPendente = materias.find((m) => pendentes.includes(m.chave));
  const doRascunho = problemaDoRascunho(escolhas);
  // Choque entre duas turmas publicadas se resolve trocando a turma.
  const [choque] = choques(materias);
  const entreTurmas =
    doRascunho?.endsWith("caem no mesmo horário.") &&
    choque?.every((nome) =>
      materias.some((m) => m.short_name === nome && turmaMarcada(turmasDe(m.code, escolhas.starts_on), m.class_code, m.slots)),
    );
  const problema =
    (comPendente && `${comPendente.short_name}: ${HORARIO_PENDENTE}`) ??
    (entreTurmas ? `${doRascunho} Escolha a mesma turma nas duas.` : doRascunho) ??
    horarioTorto ??
    null;

  const creditos = materias.reduce((soma, m) => soma + m.class_credits, 0);
  const aulas = materias.reduce((soma, m) => soma + m.slots.length, 0);
  const ultimoDia = Math.max(5, ...materias.flatMap((m) => m.slots.map((b) => b.weekday))) as DiaDaSemana;
  const colunas = DIAS.slice(0, ultimoDia).map((rotulo, i) => ({
    rotulo,
    aulas: materias.flatMap((m) =>
      m.slots
        .filter((b) => b.weekday === i + 1)
        .map((b) => ({ courseId: String(m.chave), curto: m.short_name, start: b.start, end: b.end })),
    ),
  }));

  const enviar = async () => {
    if (problema || enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    const id = await comecar({
      ...escolhas,
      name: escolhas.name.trim(),
      // Conferido só aqui: apagar uma data por um instante não pode perder a turma escolhida.
      materias: materias.map(({ chave: _, turmaDoApp, ...m }) =>
        m.class_code && m.class_code === turmaDoApp && !turmasDe(m.code, escolhas.starts_on)[m.class_code]
          ? { ...m, class_code: null }
          : m,
      ),
    });
    if (id) return navigate(`/fea?semestre=${id}`);
    enviandoRef.current = false;
    setEnviando(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title={escolhas.name.trim() ? `Montar o ${escolhas.name.trim()}` : "Montar o semestre"}
        description="As matérias já vêm da grade. Você só confirma a turma em que foi matriculado."
        actions={
          <p className="text-sm tabular-nums text-muted-foreground">
            {contar(creditos, "crédito-aula", "créditos-aula")} · {contar(aulas, "aula", "aulas")} por semana
          </p>
        }
      />

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <div className="flex min-w-0 flex-col gap-4 xl:flex-1">
          <section aria-label="O semestre" className={painel}>
            <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              Nome do semestre
              <Input value={escolhas.name} maxLength={LIMITES.semestre} onChange={(e) => mudar({ name: e.target.value })} className={campo} />
            </label>
            <div className="flex flex-wrap gap-3">
              <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
                Começa em
                <Input type="date" value={escolhas.starts_on} onChange={(e) => mudar({ starts_on: e.target.value })} className={campo} />
              </label>
              <label className="flex min-w-36 flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
                Termina em
                <Input type="date" value={escolhas.ends_on} onChange={(e) => mudar({ ends_on: e.target.value })} className={campo} />
              </label>
            </div>
            <details className="group" open={diasAbertos} onToggle={(e) => setDiasAbertos(e.currentTarget.open)}>
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                <ChevronRight aria-hidden="true" className="h-4 w-4 transition-transform group-open:rotate-90" />
                Dias sem aula ({escolhas.days_off.length})
              </summary>
              <DiasSemAula dias={escolhas.days_off} onMudar={(days_off) => mudar({ days_off })} />
            </details>
          </section>

          <section aria-label="Matérias e turmas" className={painel}>
            <ul className="divide-y divide-white/8">
              {materias.map((m) => {
                const turmas = turmasDe(m.code, escolhas.starts_on);
                const publicadas = Object.keys(turmas);
                const escolhida = turmaMarcada(turmas, m.class_code, m.slots) ?? "outra";
                const pendente = pendentes.includes(m.chave);
                // Com horário pendente o editor não sai da tela, ou o digitado se perderia.
                const aberto = pendente || (publicadas.length ? escolhida === "outra" : horarioAberto.includes(m.chave));
                return (
                  <li key={m.chave} className="space-y-2 py-3 first:pt-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="min-w-0 flex-1 basis-48">
                        <p className="text-sm font-medium text-foreground">{m.name}</p>
                        <p className="text-xs tabular-nums text-muted-foreground">
                          {m.slots.length ? textoDoHorario(m.slots) : "sem horário"}
                        </p>
                      </div>
                      {publicadas.length > 0 ? (
                        <div role="group" aria-label={`Turma de ${m.short_name}`}>
                          <SegmentedControl
                            value={escolhida}
                            onChange={(t) => {
                              if (t !== "outra") mudarMateria(m.chave, { class_code: t, slots: turmas[t], turmaDoApp: t });
                              // Já em "Outra", o código digitado à mão fica.
                              else if (escolhida !== "outra") mudarMateria(m.chave, { class_code: null });
                            }}
                            disabled={pendente}
                            options={[...publicadas.map((t) => ({ value: t, label: t })), { value: "outra", label: "Outra" }]}
                            className="[&>button]:min-h-11 [&>button]:min-w-11"
                          />
                        </div>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          className="h-11"
                          aria-expanded={aberto}
                          disabled={pendente}
                          onClick={() =>
                            setHorarioAberto(aberto ? horarioAberto.filter((c) => c !== m.chave) : [...horarioAberto, m.chave])
                          }
                        >
                          {m.slots.length ? "mudar horário" : "definir horário"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 shrink-0"
                        aria-label={`Tirar ${m.short_name}`}
                        onClick={() => mudar({ materias: materias.filter((x) => x.chave !== m.chave) })}
                      >
                        <X aria-hidden="true" />
                      </Button>
                    </div>
                    {aberto && (
                      <div role="group" aria-label={`Horário de ${m.short_name}`}>
                        <EditorDeHorario
                          slots={m.slots}
                          onMudar={(slots) => mudarMateria(m.chave, { slots })}
                          onPendente={(sim) =>
                            setPendentes((atual) =>
                              sim ? [...atual.filter((c) => c !== m.chave), m.chave] : atual.filter((c) => c !== m.chave),
                            )
                          }
                        />
                      </div>
                    )}
                    {pendente && <p className="text-xs text-destructive">{HORARIO_PENDENTE}</p>}
                  </li>
                );
              })}
            </ul>
            <Button type="button" variant="outline" className="h-11" onClick={() => setAcrescentando(true)}>
              <Plus aria-hidden="true" />
              Acrescentar matéria
            </Button>
          </section>
        </div>

        <section aria-label="Como fica a semana" className={`${painel} xl:flex-[2]`}>
          <h2 className="text-base font-semibold text-foreground">Como fica a semana</h2>
          <GradeDaSemana colunas={colunas} />
          <p role="status" className={problema ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {problema ?? "Nenhuma matéria bate com a outra."}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" className="h-11" disabled={!!problema || enviando} onClick={() => void enviar()}>
              Começar o semestre
            </Button>
            <span className="text-sm text-muted-foreground">
              Cria {materias.length === 1 ? "a matéria" : `as ${materias.length} matérias`} e o projeto do semestre em Tarefas.
            </span>
          </div>
        </section>
      </div>

      <FormularioDaMateria
        aberta={acrescentando}
        starts_on={escolhas.starts_on}
        onFechar={() => setAcrescentando(false)}
        onSalvar={async (m) => {
          const turmaDoApp = turmaMarcada(turmasDe(m.code, escolhas.starts_on), m.class_code, m.slots);
          mudar({ materias: [...materias, { ...m, chave: proximaChave.current++, turmaDoApp }] });
          return true;
        }}
      />
    </div>
  );
};

export default MontarPage;
