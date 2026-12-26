import { useEffect, useRef, useState, type ReactNode } from "react";
import { Calculator, Trash2 } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";
import { useEnvioUnico } from "../../hooks/useEnvioUnico";
import { precisaTirar, simular, type OQueFalta, type Simulacao } from "../../lib/medias";
import { SEM_RASCUNHO, type Envios, type Rascunho } from "../../lib/rascunhoDaNota";
import { diaEMes, esperaTarefa, lerNota, notaComVirgula, numeroComVirgula } from "../../lib/tela";
import type { Avaliacao, Entrega } from "../../lib/tipos";
import { CampoDaNota } from "./CampoDaNota";
import { ExcluirAvaliacaoDialog } from "./ExcluirAvaliacaoDialog";

type Props = {
  avaliacoes: Avaliacao[];
  tarefas: Entrega[];
  reprovaPorFalta: boolean;
  projetoConcluido: boolean;
  trancada: boolean;
  onEditar(avaliacaoId: string): void;
  onLancar(avaliacaoId: string, nota: number | null): Promise<boolean>;
  onVoltar(tarefaId: string): Promise<boolean>;
  onExcluir(avaliacaoId: string, comTarefa: boolean): Promise<boolean>;
};

const Quadro = ({ rotulo, valor, texto, cor }: { rotulo: string; valor: string; texto: string; cor?: string }) => (
  <div className="glass-inner flex min-w-44 flex-1 flex-col gap-1 rounded-lg p-3">
    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{rotulo}</span>
    {/* A fonte mono é só dos números. */}
    <span className={cn("text-[22px] text-foreground", /^\d/.test(valor) && "tabular-nums", cor)}>{valor}</span>
    <span className="text-xs text-muted-foreground">{texto}</span>
  </div>
);

const Precisa = ({ o }: { o: OQueFalta }) => {
  if (o.tipo === "fechou") {
    return (
      <Quadro
        rotulo="Fechou em"
        valor={notaComVirgula(o.media)}
        texto={o.passa ? "passou por nota" : "não passou: a média é 5,0"}
        cor={o.passa ? "text-success" : "text-destructive"}
      />
    );
  }
  const [valor, texto, cor] =
    o.tipo === "passou"
      ? ["Já passou por nota", "nem precisa do que falta", "text-base text-success"]
      : o.tipo === "recuperacao"
        ? ["Só com a recuperação", "nem um 10 no que falta fecha 5,0", "text-base text-destructive"]
        : [notaComVirgula(o.nota), "no que ainda não tem nota, para fechar 5,0", undefined];
  return <Quadro rotulo="Precisa tirar, na média" valor={valor!} texto={texto!} cor={cor} />;
};

const FechaEm = ({ s }: { s: Simulacao }) => {
  const [valor, texto, cor] =
    s.tipo === "fecha"
      ? [notaComVirgula(s.media), s.passa ? "passa" : "não passa: a média é 5,0", s.passa ? "text-success" : "text-destructive"]
      : s.tipo === "falta-nota"
        ? ["—", "preencha o “e se” do que não tem nota", undefined]
        : ["—", `Faltam ${numeroComVirgula(s.peso)}% para cadastrar`, undefined];
  return <Quadro rotulo="Com essas notas, fecha em" valor={valor!} texto={texto!} cor={cor} />;
};

const COLUNAS = ["Peso", "Data", "Nota"];
const selo = "rounded-full bg-white/8 px-2 py-0.5 text-xs text-warning";

// As avaliações, a nota de cada uma e o "e se", que não grava nada.
export const NotasDaMateria = ({
  avaliacoes, tarefas, reprovaPorFalta, projetoConcluido, trancada, onEditar, onLancar, onVoltar, onExcluir,
}: Props) => {
  const celular = useIsMobile();
  const [eSe, setESe] = useState<Record<string, string>>({});
  // Como estava ao abrir: ela sai da lista antes de o banco responder, e a janela não pode fechar junto.
  const [excluindo, setExcluindo] = useState<Avaliacao | null>(null);
  const volta = useEnvioUnico();
  const [rascunhos, setRascunhos] = useState<Record<string, Rascunho>>({});
  const envios = useRef(new Map<string, Envios>());
  const enviosDe = (id: string) => {
    const dele = envios.current.get(id) ?? { ultimo: 0, aCaminho: null };
    envios.current.set(id, dele);
    return dele;
  };

  // O teclado do iPhone não tem Enter, e voltar pelo gesto não tira o foco: ao sair da tela, o digitado é gravado.
  const aoSair = useRef(() => {});
  aoSair.current = () => {
    for (const a of avaliacoes) {
      const texto = rascunhos[a.id]?.texto ?? null;
      const envio = enviosDe(a.id);
      // Vazio aqui é quem limpou para digitar outra: apagar a nota é sair do campo, onde ele vê.
      if (texto === null || !texto.trim() || texto === envio.aCaminho) continue;
      const lido = lerNota(texto);
      if ("problema" in lido || (lido.nota === a.grade && envio.aCaminho === null)) continue;
      envio.aCaminho = texto;
      void onLancar(a.id, lido.nota);
    }
  };
  useEffect(() => () => aoSair.current(), []);

  const simuladas = avaliacoes.filter((a) => a.grade === null).map((a) => ({ id: a.id, lido: lerNota(eSe[a.id] ?? "") }));
  const problemaDoESe = simuladas.map(({ lido }) => ("problema" in lido ? lido.problema : null)).find(Boolean);
  const notasDoESe = new Map(
    simuladas.flatMap(({ id, lido }): [string, number][] => ("nota" in lido && lido.nota !== null ? [[id, lido.nota]] : [])),
  );
  const oQueFalta = precisaTirar(avaliacoes);

  const linhas = avaliacoes.map((a) => {
    const tarefa = tarefas.find((t) => t.id === a.task_id);
    // Quem manda na data é a tarefa; a da avaliação é a cópia.
    const data = tarefa ? tarefa.due_date : a.due_date;
    const nome: ReactNode = (
      <div>
        <button
          type="button"
          onClick={() => onEditar(a.id)}
          className="min-h-11 min-w-11 text-left font-medium text-foreground [overflow-wrap:anywhere]"
        >
          {a.name}
        </button>
        {!a.task_id && esperaTarefa(a, { result: trancada ? "trancada" : "cursando" }) && (
          <div>
            <span className={selo}>sem tarefa</span>
          </div>
        )}
        {tarefa?.status === "cancelado" && (
          <div className="flex flex-wrap items-center gap-2">
            <span className={selo}>cancelada</span>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-full"
              disabled={projetoConcluido || trancada || volta.enviando}
              onClick={() => void volta.enviar(() => onVoltar(tarefa.id))}
            >
              Voltar a valer
            </Button>
            {trancada && !projetoConcluido && (
              <p className="text-xs text-muted-foreground">Destranque a matéria para fazer voltar a valer.</p>
            )}
          </div>
        )}
      </div>
    );
    const celulas: ReactNode[] = [
      <span className="tabular-nums">{numeroComVirgula(a.weight)}%</span>,
      <span className={data ? "tabular-nums" : undefined}>{data ? diaEMes(data) : "sem data"}</span>,
      <div className="flex flex-wrap items-start gap-3">
        <CampoDaNota
          nome={a.name}
          nota={a.grade}
          rascunho={rascunhos[a.id] ?? SEM_RASCUNHO}
          envios={enviosDe(a.id)}
          onRascunho={(mudar) => setRascunhos((r) => ({ ...r, [a.id]: mudar(r[a.id] ?? SEM_RASCUNHO) }))}
          onLancar={(nota) => onLancar(a.id, nota)}
        />
        {a.grade === null && (
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            e se
            <Input
              aria-label={`Simular a nota de ${a.name}`}
              inputMode="decimal"
              value={eSe[a.id] ?? ""}
              onChange={(e) => setESe({ ...eSe, [a.id]: e.target.value })}
              className="h-11 w-16 border-dashed text-sm tabular-nums text-foreground"
            />
          </label>
        )}
      </div>,
    ];
    const excluir = (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        aria-label={`Excluir ${a.name}`}
        onClick={() => setExcluindo(a)}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    );
    return { id: a.id, nome, celulas, excluir };
  });

  return (
    <section aria-label="Notas" className="glass min-w-0 space-y-3 rounded-2xl p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-2">
        <h3 className="text-[15px] font-semibold text-foreground">Notas</h3>
        <span className="text-sm text-muted-foreground">Passa com 5,0 e 70% de presença</span>
      </div>

      {linhas.length === 0 ? (
        <EmptyState compact icon={Calculator} title="Nenhuma avaliação cadastrada." />
      ) : celular ? (
        <ul className="space-y-2">
          {linhas.map(({ id, nome, celulas, excluir }) => (
            <li key={id} className="glass-inner space-y-2 rounded-lg p-3 text-sm text-foreground">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">{nome}</div>
                {excluir}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {celulas.map((celula, i) => (
                  <div key={COLUNAS[i]} className={cn(i === 2 && "col-span-2")}>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{COLUNAS[i]}</p>
                    {celula}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <table className="w-full table-fixed text-sm">
          <thead>
            <tr>
              {["Avaliação", ...COLUNAS, ""].map((coluna, i) => (
                <th
                  key={coluna || "acoes"}
                  scope="col"
                  className={cn(
                    "border-b border-white/8 px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                    i === 0 && "w-[30%]",
                    i === 3 && "w-[36%]",
                    i === 4 && "w-14",
                  )}
                >
                  {coluna || <span className="sr-only">Excluir</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ id, nome, celulas, excluir }) => (
              <tr key={id} className="border-b border-white/6 last:border-0">
                <th scope="row" className="px-2 py-2 text-left font-normal">
                  {nome}
                </th>
                {celulas.map((celula, i) => (
                  <td key={COLUNAS[i]} className="px-2 py-2 text-foreground">
                    {celula}
                  </td>
                ))}
                <td className="py-2">{excluir}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {linhas.length > 0 && (
        <div className="flex flex-wrap gap-3 px-2">
          <Precisa o={oQueFalta} />
          {oQueFalta.tipo !== "fechou" &&
            (problemaDoESe ? (
              <Quadro rotulo="Com essas notas, fecha em" valor="—" texto={problemaDoESe} />
            ) : (
              <FechaEm s={simular(avaliacoes, notasDoESe)} />
            ))}
        </div>
      )}
      {reprovaPorFalta && (
        <p className="px-2 pb-2 text-sm text-destructive">
          {avaliacoes.length === 0 ? "Reprova por falta." : "Reprova por falta, mesmo com essa nota."}
        </p>
      )}

      <ExcluirAvaliacaoDialog
        avaliacao={excluindo ?? undefined}
        onExcluir={(comTarefa) => onExcluir(excluindo!.id, comTarefa)}
        onFechar={() => setExcluindo(null)}
      />
    </section>
  );
};
