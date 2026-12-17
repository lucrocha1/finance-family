import { useState } from "react";
import { format, parseISO } from "date-fns";

import { DetailPanel } from "@/components/base/DetailPanel";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Area, ChecklistItem, Priority, Project, Task, TaskStatus } from "../lib/tipos";
import { PRIORITY_LABEL } from "../lib/tipos";
import { CampoData } from "./CampoData";
import { CampoRepeticao } from "./CampoRepeticao";
import { ChecklistEditor } from "./ChecklistEditor";

type PainelTarefaProps = {
  tarefa: Task | null;
  checklist: ChecklistItem[];
  areas: Area[];
  projetos: Project[];
  hoje: string;
  onOpenChange: (open: boolean) => void;
  onChange: (patch: Partial<Task>) => void;
  onCancelar: () => void;
  onApagar: () => void;
  onAdicionar: (content: string) => void;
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

const Corpo = ({ tarefa, checklist, areas, projetos, hoje, onChange, onAdicionar, onAlternar, onEditar, onMover, onRemover }: PainelTarefaProps & { tarefa: Task }) => {
  const projeto = projetos.find((p) => p.id === tarefa.project_id) ?? null;
  const areaDoProjeto = projeto ? (areas.find((a) => a.id === projeto.area_id)?.name ?? "Sem área") : null;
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
          className="h-9 text-base font-medium"
          onBlur={(e) => {
            const v = e.target.value.trim();
            if (!v) e.target.value = tarefa.title;
            else if (v !== tarefa.title) onChange({ title: v });
          }}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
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
            <Select value={tarefa.project_id ?? SEM} onValueChange={(v) => onChange({ project_id: v === SEM ? null : v })}>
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
            onBlur={(e) => {
              const v = e.target.value.trim();
              const novo = v === "" ? null : v;
              if (novo !== (tarefa.description ?? null)) onChange({ description: novo });
            }}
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
  return (
    <>
    <DetailPanel
      open={tarefa !== null}
      onOpenChange={onOpenChange}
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
      {tarefa && <Corpo {...props} tarefa={tarefa} />}
    </DetailPanel>
      <AlertDialog open={confirmando} onOpenChange={setConfirmando}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar esta tarefa?</AlertDialogTitle>
            <AlertDialogDescription>Apagar esta tarefa? Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={() => { setConfirmando(false); onApagar(); }}>Apagar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
