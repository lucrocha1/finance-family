import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import { format, parseISO } from "date-fns";

import { DetailPanel } from "@/components/base/DetailPanel";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Area, ChecklistItem, Deliverable, Priority, Project, Task, TaskStatus } from "../lib/tipos";
import { PRIORITY_LABEL } from "../lib/tipos";
import { enterQueConfirma } from "../lib/teclado";
import { CampoData } from "./CampoData";
import { CampoRepeticao } from "./CampoRepeticao";
import { ChecklistEditor } from "./ChecklistEditor";

type PainelTarefaProps = {
  tarefa: Task | null;
  checklist: ChecklistItem[];
  areas: Area[];
  projetos: Project[];
  /** Os entregáveis dos projetos (o campo mostra os do projeto da tarefa). */
  entregaveis: Deliverable[];
  hoje: string;
  onOpenChange: (open: boolean) => void;
  /** `id` é a tarefa a que o patch pertence (importa quando o rascunho é gravado ao trocar de tarefa). */
  onChange: (patch: Partial<Task>, id?: string) => void;
  onCancelar: () => void;
  onApagar: () => void;
  /** Devolve se o item foi gravado (se não, o campo volta com o texto). */
  onAdicionar: (content: string) => Promise<boolean> | void;
  onAlternar: (id: string) => void;
  onEditar: (id: string, content: string) => void;
  onMover: (id: string, direcao: "cima" | "baixo") => void;
  onRemover: (id: string) => void;
};

const SEM = "__sem__";

const Linha = ({ rotulo, children }: { rotulo: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[6.5rem_1fr] items-start gap-3">
    <span className="pt-1.5 text-xs text-muted-foreground">{rotulo}</span>
    <div className="min-w-0">{children}</div>
  </div>
);

const Corpo = ({ tarefa, checklist, areas, projetos, entregaveis, hoje, onChange, onAdicionar, onAlternar, onEditar, onMover, onRemover, descarregarRef }: PainelTarefaProps & { tarefa: Task; descarregarRef: MutableRefObject<(() => void) | null> }) => {
  // Rascunhos de título e descrição: gravados uma só vez ao sair do campo, ao fechar o painel ou ao trocar de tarefa.
  const rascunho = useRef<{ title?: string; description?: string }>({});
  const atual = useRef({ tarefa, onChange });
  useEffect(() => {
    atual.current = { tarefa, onChange };
  });
  const descarregar = useCallback(() => {
    const { tarefa: t, onChange: salvar } = atual.current;
    const r = rascunho.current;
    rascunho.current = {};
    if (r.title !== undefined) {
      const v = r.title.trim();
      if (v && v !== t.title) salvar({ title: v }, t.id);
    }
    if (r.description !== undefined) {
      const v = r.description.trim();
      const novo = v === "" ? null : v;
      if (novo !== (t.description ?? null)) salvar({ description: novo }, t.id);
    }
  }, []);
  useEffect(() => {
    const ref = descarregarRef;
    ref.current = descarregar;
    return () => {
      descarregar();
      ref.current = null;
    };
  }, [descarregar, descarregarRef]);

  const projeto = projetos.find((p) => p.id === tarefa.project_id) ?? null;
  const areaDoProjeto = projeto ? (areas.find((a) => a.id === projeto.area_id)?.name ?? "Sem área") : null;
  const doProjeto = entregaveis.filter((e) => e.project_id === tarefa.project_id);
  const cancelada = tarefa.status === "cancelado";
  const situacao: TaskStatus = tarefa.status;
  const atrasoDoFazer = !!tarefa.do_date && !!tarefa.due_date && tarefa.do_date > tarefa.due_date;

  return (
    <>
      <div className="space-y-4">
        <Input
          key={tarefa.title}
          defaultValue={tarefa.title}
          aria-label="Título"
          maxLength={200}
          className="h-9 text-base font-medium"
          onChange={(e) => {
            rascunho.current.title = e.target.value;
          }}
          onBlur={(e) => {
            if (!e.target.value.trim()) {
              e.target.value = tarefa.title;
              delete rascunho.current.title;
            } else descarregar();
          }}
          onKeyDown={(e) => enterQueConfirma(e) && e.currentTarget.blur()}
        />

        <div className="space-y-3">
          <Linha rotulo="Situação">
            {cancelada && <p className="mb-1 text-xs text-muted-foreground">Cancelada</p>}
            <SegmentedControl<TaskStatus>
              size="sm"
              aria-label="Situação"
              value={situacao}
              onChange={(status) => onChange({ status })}
              options={[
                { value: "a_fazer", label: "A fazer" },
                { value: "fazendo", label: "Fazendo" },
                { value: "feito", label: "Feito" },
              ]}
            />
          </Linha>
          <Linha rotulo="Prioridade">
            <SegmentedControl<Priority>
              size="sm"
              aria-label="Prioridade"
              value={tarefa.priority}
              onChange={(priority) => onChange({ priority })}
              options={(Object.keys(PRIORITY_LABEL) as Priority[]).map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
            />
          </Linha>
          <Linha rotulo="Quando fazer">
            <CampoData label="Quando fazer" valor={tarefa.do_date} hoje={hoje} onChange={(do_date) => onChange({ do_date })} />
          </Linha>
          <Linha rotulo="Prazo">
            <CampoData label="Prazo" valor={tarefa.due_date} hoje={hoje} onChange={(due_date) => onChange({ due_date })} />
            {atrasoDoFazer && <p className="mt-1 text-xs text-warning">O quando fazer está depois do prazo.</p>}
          </Linha>
          <Linha rotulo="Repetir">
            <CampoRepeticao every={tarefa.repeat_every} unit={tarefa.repeat_unit} onChange={(repeat_every, repeat_unit) => onChange({ repeat_every, repeat_unit })} />
          </Linha>
          <Linha rotulo="Projeto">
            <Select value={tarefa.project_id ?? SEM} onValueChange={(v) => onChange({ project_id: v === SEM ? null : v, deliverable_id: null })}>
              <SelectTrigger aria-label="Projeto" className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={SEM}>Sem projeto</SelectItem>
                {projetos.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Linha>
          {doProjeto.length > 0 && (
            <Linha rotulo="Entregável">
              <Select value={tarefa.deliverable_id ?? SEM} onValueChange={(v) => onChange({ deliverable_id: v === SEM ? null : v })}>
                <SelectTrigger aria-label="Entregável" className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM}>Nenhum</SelectItem>
                  {doProjeto.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Linha>
          )}
          <Linha rotulo="Área">
            {projeto ? (
              <Select value="projeto" disabled>
                <SelectTrigger aria-label="Área" className="h-8">
                  <SelectValue>{`${areaDoProjeto} (do projeto)`}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="projeto">{`${areaDoProjeto} (do projeto)`}</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Select value={tarefa.area_id ?? SEM} onValueChange={(v) => onChange({ area_id: v === SEM ? null : v })}>
                <SelectTrigger aria-label="Área" className="h-8">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM}>Sem área</SelectItem>
                  {areas.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Linha>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-sm font-medium">Descrição</h3>
          <Textarea
            key={tarefa.description ?? ""}
            defaultValue={tarefa.description ?? ""}
            aria-label="Descrição"
            placeholder="Acrescente detalhes"
            className="glass-inner min-h-24"
            onChange={(e) => {
              rascunho.current.description = e.target.value;
            }}
            onBlur={descarregar}
          />
        </div>

        <ChecklistEditor itens={checklist} onAdicionar={onAdicionar} onAlternar={onAlternar} onEditar={onEditar} onMover={onMover} onRemover={onRemover} />
      </div>

    </>
  );
};

export const PainelTarefa = (props: PainelTarefaProps) => {
  const { tarefa, onOpenChange, onCancelar, onApagar } = props;
  const [confirmando, setConfirmando] = useState(false);
  const descarregarRef = useRef<(() => void) | null>(null);
  return (
    <>
    <DetailPanel
      open={tarefa !== null}
      onOpenChange={(aberto) => {
        if (!aberto) descarregarRef.current?.();
        onOpenChange(aberto);
      }}
      title="Tarefa"
      footer={
        tarefa && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">Criada em {format(parseISO(tarefa.created_at), "dd/MM/yyyy")}</span>
            <div className="flex gap-2">
              {tarefa.status !== "cancelado" && (
                <Button type="button" variant="ghost" size="sm" onClick={onCancelar}>
                  Cancelar tarefa
                </Button>
              )}
              <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmando(true)}>
                Apagar
              </Button>
            </div>
          </div>
        )
      }
    >
      {tarefa && <Corpo key={tarefa.id} {...props} tarefa={tarefa} descarregarRef={descarregarRef} />}
    </DetailPanel>
      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar esta tarefa?</AlertDialogTitle>
            <AlertDialogDescription>Apagar esta tarefa? Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive-strong text-white hover:bg-destructive-strong/90"
              onClick={() => { setConfirmando(false); onApagar(); }}
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
