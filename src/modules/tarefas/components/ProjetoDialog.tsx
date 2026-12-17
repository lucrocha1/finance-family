import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { isoDoDia } from "../lib/datas";
import { enterQueConfirma } from "../lib/teclado";
import { PROJECT_STATUS_LABEL, type Area, type Project, type ProjectStatus } from "../lib/tipos";
import { CampoData } from "./CampoData";

const NOVA_AREA = "__nova__";

export type DadosDoProjeto = {
  name: string;
  area_id: string;
  status: ProjectStatus;
  due_date: string | null;
  description: string | null;
};

type ProjetoDialogProps = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  areas: Area[];
  inicial?: Project;
  onCriarArea: (name: string) => Promise<Area | null>;
  onSalvar: (p: DadosDoProjeto) => Promise<void>;
};

// Criar ou editar um projeto: nome, área (obrigatória), situação, prazo e descrição.
export const ProjetoDialog = ({ open, onOpenChange, areas, inicial, onCriarArea, onSalvar }: ProjetoDialogProps) => {
  const [name, setName] = useState("");
  const [areaId, setAreaId] = useState("");
  const [status, setStatus] = useState<ProjectStatus>("em_andamento");
  const [prazo, setPrazo] = useState<string | null>(null);
  const [descricao, setDescricao] = useState("");
  const [novaArea, setNovaArea] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  // Recomeça do projeto inicial (ou do formulário vazio) só ao abrir; enquanto
  // aberto, um novo objeto `inicial` (recarga da lista) não apaga o que foi digitado.
  const inicialRef = useRef(inicial);
  inicialRef.current = inicial;
  useEffect(() => {
    if (!open) return;
    const inicial = inicialRef.current;
    setName(inicial?.name ?? "");
    setAreaId(inicial?.area_id ?? "");
    setStatus(inicial?.status ?? "em_andamento");
    setPrazo(inicial?.due_date ?? null);
    setDescricao(inicial?.description ?? "");
    setNovaArea(null);
    setSalvando(false);
  }, [open]);

  const podeSalvar = name.trim() !== "" && areaId !== "" && !salvando;

  const criarArea = async () => {
    const nome = (novaArea ?? "").trim();
    if (!nome) return;
    const criada = await onCriarArea(nome);
    if (criada) {
      setAreaId(criada.id);
      setNovaArea(null);
    }
  };

  const salvar = async () => {
    if (!podeSalvar) return;
    setSalvando(true);
    try {
      await onSalvar({
        name: name.trim(),
        area_id: areaId,
        status,
        due_date: prazo,
        description: descricao.trim() === "" ? null : descricao.trim(),
      });
    } finally {
      setSalvando(false);
    }
  };

  const hoje = isoDoDia(new Date());

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{inicial ? "Editar projeto" : "Novo projeto"}</DialogTitle>
          <DialogDescription className="sr-only">Nome, área, situação, prazo e descrição do projeto.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1 text-xs text-muted-foreground">
            Nome
            <Input value={name} maxLength={120} onChange={(e) => setName(e.target.value)} className="text-sm text-foreground" />
          </label>
          <div className="space-y-1 text-xs text-muted-foreground">
            <span>Área</span>
            <Select
              value={areaId}
              onValueChange={(v) => (v === NOVA_AREA ? setNovaArea("") : setAreaId(v))}
            >
              <SelectTrigger aria-label="Área" className="h-9 text-sm text-foreground">
                <SelectValue placeholder="Escolha a área" />
              </SelectTrigger>
              <SelectContent>
                {areas.map((a) => (
                  <SelectItem key={a.id} value={a.id}>
                    {a.name}
                  </SelectItem>
                ))}
                <SelectItem value={NOVA_AREA}>+ Nova área</SelectItem>
              </SelectContent>
            </Select>
            {novaArea !== null && (
              <div className="flex items-center gap-2 pt-1">
                <Input
                  aria-label="Nome da nova área"
                  autoFocus
                  value={novaArea}
                  maxLength={40}
                  onChange={(e) => setNovaArea(e.target.value)}
                  onKeyDown={(e) => enterQueConfirma(e) && (e.preventDefault(), void criarArea())}
                  className="h-8 text-sm text-foreground"
                />
                <Button type="button" size="sm" className="h-8" disabled={novaArea.trim() === ""} onClick={() => void criarArea()}>
                  Criar área
                </Button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1 text-xs text-muted-foreground">
              <span>Situação</span>
              <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
                <SelectTrigger aria-label="Situação" className="h-9 text-sm text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PROJECT_STATUS_LABEL) as ProjectStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {PROJECT_STATUS_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 text-xs text-muted-foreground">
              <span>Prazo</span>
              <CampoData label="Prazo" valor={prazo} hoje={hoje} onChange={setPrazo} />
            </div>
          </div>
          <label className="block space-y-1 text-xs text-muted-foreground">
            Descrição
            <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} className="text-sm text-foreground" />
          </label>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="button" disabled={!podeSalvar} onClick={() => void salvar()}>
            {inicial ? "Salvar" : "Criar projeto"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
