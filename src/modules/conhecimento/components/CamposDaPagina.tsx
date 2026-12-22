import { format, parseISO } from "date-fns";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FONTE_LABEL, FONTES, statusLabel } from "../lib/nomes";
import type { Assunto, CamposDaPagina as Campos, Fonte, Pagina, Status } from "../lib/tipos";
import { CampoAssunto } from "./campos/CampoAssunto";
import { CampoLink } from "./campos/CampoLink";
import { CampoTags } from "./campos/CampoTags";
import { CHIP, GATILHO_DO_SELECT } from "./campos/estilos";
import { Linha } from "./campos/Linha";
import { ChipDeStatus } from "./ChipDeStatus";

type Props = {
  pagina: Pagina;
  assuntos: Assunto[];
  onCriarAssunto(nome: string): Promise<Assunto | null>;
  onAtualizar(campos: Partial<Campos>): Promise<boolean>;
};

const STATUS: Status[] = ["quero", "em_andamento", "concluido"];

// Os campos do topo da página, editáveis no lugar como no Notion (desenho, "A página" › Campos):
// na nota, Assunto e Tags; no conteúdo, também Fonte, Status e Link. Criado em é só leitura.
export function CamposDaPagina({ pagina, assuntos, onCriarAssunto, onAtualizar }: Props) {
  const conteudo = pagina.kind === "conteudo";
  return (
    <div role="group" aria-label="Campos da página" className="flex flex-col gap-0.5">
      <Linha rotulo="Assunto">
        <CampoAssunto
          valor={pagina.subject_id}
          assuntos={assuntos}
          onEscolher={(id) => void onAtualizar({ subject_id: id })}
          onCriar={onCriarAssunto}
        />
      </Linha>
      {conteudo && (
        <Linha rotulo="Fonte">
          <Select value={pagina.source ?? ""} onValueChange={(v) => void onAtualizar({ source: v as Fonte })}>
            <SelectTrigger aria-label="Fonte" className={GATILHO_DO_SELECT}>
              <SelectValue placeholder="Vazio">{pagina.source ? <span className={CHIP}>{FONTE_LABEL[pagina.source]}</span> : null}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {FONTES.map((f) => (
                <SelectItem key={f} value={f}>
                  {FONTE_LABEL[f]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Linha>
      )}
      {conteudo && (
        <Linha rotulo="Status">
          <Select value={pagina.status ?? ""} onValueChange={(v) => void onAtualizar({ status: v as Status })}>
            <SelectTrigger aria-label="Status" className={GATILHO_DO_SELECT}>
              <SelectValue placeholder="Vazio">
                {pagina.status ? <ChipDeStatus kind={pagina.kind} status={pagina.status} /> : null}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUS.map((s) => (
                <SelectItem key={s} value={s}>
                  {statusLabel(pagina.kind, s)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Linha>
      )}
      {conteudo && (
        <Linha rotulo="Link">
          <CampoLink url={pagina.url} onGravar={(url) => onAtualizar({ url })} />
        </Linha>
      )}
      <Linha rotulo="Tags">
        <CampoTags tags={pagina.tags} onGravar={(tags) => onAtualizar({ tags })} />
      </Linha>
      <Linha rotulo="Criado em">
        <span className="px-1.5 text-[13px] tabular-nums text-foreground/90">{format(parseISO(pagina.created_at), "dd/MM/yyyy")}</span>
      </Linha>
    </div>
  );
}
