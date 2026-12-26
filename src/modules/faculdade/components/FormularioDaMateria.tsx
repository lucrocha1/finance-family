import { useRef, useState, type ComponentProps } from "react";
import { Plus, X } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { turmasDe, type MateriaNova } from "../lib/montar";
import { HORARIO_PENDENTE, LIMITES, problemaDoHorario, turmaMarcada } from "../lib/tela";
import type { Bloco, Materia, TipoDeMateria } from "../lib/tipos";
import { EditorDeHorario } from "./EditorDeHorario";

export type MateriaDoFormulario = MateriaNova & Partial<Pick<Materia, "professor" | "room" | "links">>;

type Props = {
  aberta: boolean;
  /** Para editar: preenche os campos e mostra professor, sala e links. */
  inicial?: Materia;
  starts_on: string;
  onSalvar(m: MateriaDoFormulario): Promise<boolean>;
  onFechar(): void;
};

const TIPOS: { value: TipoDeMateria; label: string }[] = [
  { value: "obrigatoria", label: "Obrigatória" },
  { value: "eletiva", label: "Eletiva" },
  { value: "livre", label: "Livre" },
  { value: "extra", label: "Extra (fora do curso)" },
];

const Campo = ({ rotulo, ...props }: ComponentProps<typeof Input> & { rotulo: string }) => (
  <label className="block space-y-1 text-xs text-muted-foreground">
    {rotulo}
    <Input {...props} className="h-11 text-sm text-foreground" />
  </label>
);

const creditos = (texto: string) => (/^\d+$/.test(texto) && Number(texto) <= 20 ? Number(texto) : null);

// O conteúdo só existe com a janela aberta: cada abertura recomeça de `inicial`, e uma releitura no meio não
// apaga o que foi digitado.
const Corpo = ({ inicial, starts_on, onSalvar, onFechar, mexeu }: Omit<Props, "aberta"> & { mexeu: () => void }) => {
  const [nome, setNome] = useState(inicial?.name ?? "");
  const [curto, setCurto] = useState(inicial?.short_name ?? "");
  const [codigo, setCodigo] = useState(inicial?.code ?? "");
  const [tipo, setTipo] = useState<TipoDeMateria>(inicial?.kind ?? "eletiva");
  const [aula, setAula] = useState(String(inicial?.class_credits ?? 4));
  const [trabalho, setTrabalho] = useState(String(inicial?.work_credits ?? 0));
  const [turma, setTurma] = useState(inicial?.class_code ?? "");
  const [slots, setSlots] = useState<Bloco[]>(inicial?.slots ?? []);
  const [professor, setProfessor] = useState(inicial?.professor ?? "");
  const [sala, setSala] = useState(inicial?.room ?? "");
  const [links, setLinks] = useState(inicial?.links ?? []);

  const [pendente, setPendente] = useState(false);
  const code = codigo.trim().toUpperCase();
  const turmas = turmasDe(code, starts_on);
  const publicadas = Object.keys(turmas);
  // "Outra": nenhuma turma publicada, ou o horário foi mudado à mão.
  const [outra, setOutra] = useState(() => !turmaMarcada(turmas, turma, slots));
  const escolhida = (!outra && turmaMarcada(turmas, turma, slots)) || "outra";
  // Com horário pendente o editor não sai da tela, ou o digitado se perderia.
  const aMao = pendente || publicadas.length === 0 || escolhida === "outra";

  const escolher = (valor: string) => {
    setOutra(valor === "outra");
    if (valor === "outra") {
      // O código digitado à mão fica.
      if (escolhida !== "outra") setTurma("");
      return;
    }
    setTurma(valor);
    setSlots(turmas[valor]);
  };

  const preenchidos = links.filter((l) => l.label.trim() || l.url.trim());
  const falta = !nome.trim() || !curto.trim() ? "Preencha o nome e o nome curto." : null;
  const erro =
    (creditos(aula) === null || creditos(trabalho) === null ? "Os créditos vão de 0 a 20." : null) ??
    problemaDoHorario(slots) ??
    (preenchidos.some((l) => !/^https?:\/\//i.test(l.url.trim())) ? "O link precisa começar com http:// ou https://." : null);

  const [enviando, setEnviando] = useState(false);
  const enviandoRef = useRef(false);
  const salvar = async () => {
    if (falta || erro || pendente || enviandoRef.current) return;
    enviandoRef.current = true;
    setEnviando(true);
    try {
      const salvou = await onSalvar({
        code: code || null,
        name: nome.trim(),
        short_name: curto.trim(),
        kind: tipo,
        class_credits: Number(aula),
        work_credits: Number(trabalho),
        class_code: turma.trim() || null,
        slots,
        ...(inicial && {
          professor: professor.trim() || null,
          room: sala.trim() || null,
          links: preenchidos.map((l) => ({ label: l.label.trim() || l.url.trim(), url: l.url.trim() })),
        }),
      });
      if (salvou) onFechar();
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  };

  const mudarLink = (i: number, campos: Partial<(typeof links)[number]>) =>
    setLinks(links.map((l, j) => (j === i ? { ...l, ...campos } : l)));

  // Digitar ou tocar num botão (turma, horário, link) conta como mexer; tocar no vazio não.
  return (
    <div className="space-y-3" onChange={mexeu} onClick={(e) => (e.target as Element).closest("button") && mexeu()}>
      <Campo rotulo="Nome" value={nome} maxLength={LIMITES.nome} onChange={(e) => setNome(e.target.value)} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome curto" value={curto} maxLength={LIMITES.curto} onChange={(e) => setCurto(e.target.value)} />
        <Campo rotulo="Código" value={codigo} maxLength={LIMITES.codigo} onChange={(e) => setCodigo(e.target.value)} />
      </div>
      <label className="block space-y-1 text-xs text-muted-foreground">
        Tipo
        <select
          value={tipo}
          onChange={(e) => setTipo(e.target.value as TipoDeMateria)}
          className="block h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
        >
          {TIPOS.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Créditos-aula" type="number" min={0} max={20} value={aula} onChange={(e) => setAula(e.target.value)} />
        <Campo rotulo="Créditos-trabalho" type="number" min={0} max={20} value={trabalho} onChange={(e) => setTrabalho(e.target.value)} />
      </div>

      {publicadas.length > 0 && (
        <div role="group" aria-label="Turmas publicadas">
          <SegmentedControl
            value={escolhida}
            onChange={escolher}
            options={[...publicadas.map((t) => ({ value: t, label: t })), { value: "outra", label: "Outra" }]}
            className="[&>button]:min-h-11 [&>button]:min-w-11"
            disabled={pendente}
          />
          {pendente && <p className="mt-1 text-xs text-destructive">{HORARIO_PENDENTE}</p>}
        </div>
      )}
      {aMao && (
        <>
          <Campo rotulo="Turma" value={turma} maxLength={LIMITES.turma} onChange={(e) => setTurma(e.target.value)} />
          <div role="group" aria-label="Horário da matéria">
            <EditorDeHorario slots={slots} onMudar={setSlots} onPendente={setPendente} />
          </div>
        </>
      )}

      {inicial && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Professor" value={professor} maxLength={LIMITES.professor} onChange={(e) => setProfessor(e.target.value)} />
            <Campo rotulo="Sala" value={sala} maxLength={LIMITES.sala} onChange={(e) => setSala(e.target.value)} />
          </div>
          {links.map((l, i) => (
            <div key={i} className="glass-inner flex flex-wrap items-end gap-2 rounded-lg p-3">
              <div className="min-w-40 flex-1 space-y-2">
                <Campo rotulo={`Nome do link ${i + 1}`} value={l.label} onChange={(e) => mudarLink(i, { label: e.target.value })} />
                <Campo rotulo={`Endereço do link ${i + 1}`} type="url" value={l.url} onChange={(e) => mudarLink(i, { url: e.target.value })} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0"
                aria-label={`Tirar o link ${i + 1}`}
                onClick={() => setLinks(links.filter((_, j) => j !== i))}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" className="h-11" onClick={() => setLinks([...links, { label: "", url: "" }])}>
            <Plus aria-hidden="true" />
            Acrescentar link
          </Button>
        </>
      )}

      {(erro || pendente || falta) && (
        <p role="status" className={erro || pendente ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {erro ?? (pendente ? HORARIO_PENDENTE : falta)}
        </p>
      )}
      <DialogFooter className="gap-2">
        <Button type="button" variant="ghost" className="h-11" onClick={onFechar}>
          Cancelar
        </Button>
        <Button type="button" className="h-11" disabled={!!falta || !!erro || pendente || enviando} onClick={() => void salvar()}>
          {inicial ? "Salvar" : "Acrescentar"}
        </Button>
      </DialogFooter>
    </div>
  );
};

export const FormularioDaMateria = ({ aberta, onFechar, ...props }: Props) => {
  // Um toque fora não fecha a janela com algo digitado; fechar é pelo X, Cancelar ou Esc.
  const mexido = useRef(false);
  if (!aberta) mexido.current = false;
  return (
    <Dialog open={aberta} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent
        onInteractOutside={(e) => mexido.current && e.preventDefault()}
        className="max-h-[90dvh] overflow-y-auto sm:max-w-md [&>*]:min-w-0 [&>button]:right-2 [&>button]:top-2 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center"
      >
        <DialogHeader>
          <DialogTitle>{props.inicial ? "Editar matéria" : "Acrescentar matéria"}</DialogTitle>
          <DialogDescription className="sr-only">Nome, créditos, turma e horário da matéria.</DialogDescription>
        </DialogHeader>
        <Corpo {...props} onFechar={onFechar} mexeu={() => (mexido.current = true)} />
      </DialogContent>
    </Dialog>
  );
};
