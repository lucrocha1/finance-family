import { useState } from "react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useEnvioUnico } from "../hooks/useEnvioUnico";
import type { AlvoDaEntrega, DadosDaEntrega } from "../hooks/useSemestre";
import { lerDecimal, pesoSomado } from "../lib/medias";
import { dataInteira } from "../lib/montar";
import { LIMITES, numeroComVirgula, problemaDoPeso } from "../lib/tela";
import type { Avaliacao, Entrega, Materia, TipoDeAvaliacao } from "../lib/tipos";
import { Janela } from "./Janela";

// O título de uma tarefa vai até 200; o nome de uma avaliação, até 120 (LIMITES.nome).
const NOME_SEM_NOTA = 200;

type Props = {
  aberta: boolean;
  materias: Materia[];
  avaliacoes: Avaliacao[];
  /** `valeNota` abre uma tarefa que já existe com "Vale nota?" ligado. */
  inicial: { courseId?: string; avaliacao?: Avaliacao; tarefa?: Entrega; valeNota?: boolean };
  /** Projeto concluído em Tarefas: não se põe data no que ainda não tem tarefa, ou nasceria uma aberta lá. */
  projetoConcluido?: boolean;
  onSalvar(d: DadosDaEntrega, alvo: AlvoDaEntrega): Promise<boolean>;
  onFechar(): void;
};

const campo = "h-11 text-sm text-foreground";

// Só existe com a janela aberta: cada abertura recomeça de `inicial`, e uma releitura no meio não apaga o digitado.
const Corpo = ({ materias, avaliacoes, inicial, projetoConcluido, onSalvar, onFechar }: Omit<Props, "aberta">) => {
  const { avaliacao, tarefa } = inicial;
  const editando = !!(avaliacao || tarefa);
  const [courseId, setCourseId] = useState(
    avaliacao?.course_id ??
      (tarefa && materias.find((m) => !!m.deliverable_id && m.deliverable_id === tarefa.deliverable_id)?.id) ??
      inicial.courseId ??
      "",
  );
  const [nome, setNome] = useState(avaliacao?.name ?? tarefa?.title ?? "");
  // Quem manda na data é a tarefa; a da avaliação é a cópia.
  const [data, setData] = useState((tarefa ? tarefa.due_date : avaliacao?.due_date) ?? "");
  const [vale, setVale] = useState(!!avaliacao || !!inicial.valeNota);
  const [tipo, setTipo] = useState<TipoDeAvaliacao>(avaliacao?.kind ?? "prova");
  const [peso, setPeso] = useState(avaliacao ? numeroComVirgula(avaliacao.weight) : "");
  // Como a janela abriu: ao editar, só o que ele mexeu é gravado.
  const [aoAbrir] = useState({ nome, data });

  const materia = materias.find((m) => m.id === courseId);
  const temTarefa = !!(tarefa || avaliacao?.task_id);
  // Sem tarefa, desligar apagaria a prova inteira.
  const presa = !!avaliacao && !temTarefa;
  const foraDoEntregavel = !avaliacao && !!tarefa && (!materia?.deliverable_id || tarefa.deliverable_id !== materia.deliverable_id);
  const semData = !!projetoConcluido && !temTarefa;
  // Destrancada ela volta a poder; a que já vale nota continua como está.
  const trancada = !avaliacao && materia?.result === "trancada";
  const comNota = vale && !foraDoEntregavel && !trancada;

  const outros = pesoSomado(avaliacoes.filter((a) => a.course_id === courseId && a.id !== avaliacao?.id));
  const erro =
    // O ano ainda sendo digitado ("0027") o banco recusaria.
    (data && !dataInteira(data) ? "Confira a data." : null) ??
    (comNota && nome.trim().length > LIMITES.nome ? `O nome pode ter até ${LIMITES.nome} letras quando vale nota.` : null) ??
    (comNota && peso.trim() ? problemaDoPeso(peso, outros) : null);
  const falta = !courseId
    ? "Escolha a matéria."
    : !nome.trim()
      ? "Dê um nome."
      : comNota && !peso.trim()
        ? "Diga o peso."
        : !comNota && !data
          ? "Diga a data."
          : null;

  const { enviando, enviar } = useEnvioUnico();
  const salvar = () => {
    if (falta || erro) return;
    void enviar(async () => {
      const mudou = { nome: nome.trim() !== aoAbrir.nome.trim(), data: data !== aoAbrir.data };
      const salvou = await onSalvar(
        { courseId, nome: nome.trim(), data: data || null, nota: comNota ? { tipo, peso: lerDecimal(peso)! } : null, ...(editando && { mudou }) },
        avaliacao ? { avaliacaoId: avaliacao.id } : tarefa ? { tarefaId: tarefa.id } : {},
      );
      if (salvou) onFechar();
      return salvou;
    });
  };

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Matéria
        <select
          value={courseId}
          disabled={editando && !!courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="block h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60"
        >
          <option value="">Escolha</option>
          {materias
            .filter((m) => m.result !== "trancada" || m.id === courseId)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.short_name}
              </option>
            ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Nome
        <Input value={nome} maxLength={comNota ? LIMITES.nome : NOME_SEM_NOTA} onChange={(e) => setNome(e.target.value)} className={campo} />
      </label>
      <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        Data
        <Input type="date" value={data} disabled={semData} onChange={(e) => setData(e.target.value)} className={campo} />
      </label>
      {semData && <p className="text-xs text-muted-foreground">Reabra o projeto em Tarefas para dar data.</p>}

      <label className="flex min-h-11 items-center justify-between gap-3 text-sm text-foreground">
        Vale nota?
        <Switch checked={comNota} disabled={presa || foraDoEntregavel || trancada} onCheckedChange={setVale} />
      </label>
      {presa && <p className="text-xs text-muted-foreground">Sem tarefa, esta avaliação só existe enquanto vale nota.</p>}
      {trancada && <p className="text-xs text-muted-foreground">Matéria trancada: a entrega não vale nota.</p>}
      {foraDoEntregavel && !trancada && (
        <p className="text-xs text-muted-foreground">Só vale nota a tarefa que está no entregável da matéria.</p>
      )}
      {avaliacao && !comNota && <p className="text-xs text-warning">O peso e a nota desta avaliação se perdem.</p>}
      {comNota && (
        <div className="flex flex-wrap items-end gap-3">
          <SegmentedControl
            aria-label="Tipo"
            value={tipo}
            onChange={setTipo}
            options={[
              { value: "prova", label: "Prova" },
              { value: "trabalho", label: "Trabalho" },
            ]}
            className="[&>button]:min-h-11"
          />
          <label className="flex min-w-28 flex-1 flex-col gap-1.5 text-xs text-muted-foreground">
            Peso (%)
            <Input inputMode="decimal" value={peso} onChange={(e) => setPeso(e.target.value)} className={campo} />
          </label>
        </div>
      )}

      {(erro || falta) && (
        <p role="status" className={erro ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {erro ?? falta}
        </p>
      )}
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="submit" className="h-11" disabled={!!falta || !!erro || enviando}>
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
};

export const JanelaDaEntrega = ({ aberta, onFechar, ...props }: Props) => (
  <Janela
    aberta={aberta}
    titulo={props.inicial.avaliacao || props.inicial.tarefa ? "Editar prova ou entrega" : "Nova prova ou entrega"}
    descricao="Matéria, nome, data e, se vale nota, o tipo e o peso."
    onFechar={onFechar}
  >
    <Corpo {...props} onFechar={onFechar} />
  </Janela>
);
