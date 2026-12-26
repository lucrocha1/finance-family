import { useState, type ReactNode } from "react";
import { format, parseISO } from "date-fns";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { diaDeSaoPaulo } from "../lib/dia";
import { rotuloDoLugar } from "../lib/frases";
import { MAX_AUTOR, MAX_LUGAR, MAX_PAGINAS } from "../lib/limites";
import { erroNasDatas } from "../lib/livros";
import { FONTE_LABEL, FONTES, STATUS, statusLabel } from "../lib/nomes";
import type { Assunto, CamposDaPagina as Campos, Fonte, MateriaResumo, Pagina, Status } from "../lib/tipos";
import { CampoAssunto } from "./campos/CampoAssunto";
import { CampoData } from "./campos/CampoData";
import { CampoLink } from "./campos/CampoLink";
import { CampoMateria } from "./campos/CampoMateria";
import { CampoNumero } from "./campos/CampoNumero";
import { CampoOrigem } from "./campos/CampoOrigem";
import { CampoStatus } from "./campos/CampoStatus";
import { CampoTags } from "./campos/CampoTags";
import { CampoTexto } from "./campos/CampoTexto";
import { CHIP, GATILHO_DO_SELECT } from "./campos/estilos";
import { Linha } from "./campos/Linha";
import { ChipDeStatus } from "./ChipDeStatus";
import { Estrelas } from "./Estrelas";

type Props = {
  pagina: Pagina;
  /** De onde a frase pode ter vindo. */
  paginas: Pagina[];
  /** O nome da frase, que nas outras páginas é o título grande. */
  nome?: ReactNode;
  assuntos: Assunto[];
  /** As da faculdade; sem nenhuma, o campo não existe. */
  materias: MateriaResumo[];
  onCriarAssunto(nome: string): Promise<Assunto | null>;
  onAtualizar(campos: Partial<Campos>): Promise<boolean>;
};

// O que só o livro tem. Começou aparece em Lendo e Lido, e Terminou em Lido: a data que o status esconde
// continua guardada. Uma data se confere com a outra: a recusada volta a ser conferida quando a outra muda, e
// Começou também quando o status esconde Terminou.
function CamposDoLivro({ pagina, onAtualizar }: Pick<Props, "pagina" | "onAtualizar">) {
  const hoje = diaDeSaoPaulo();
  const { started_on, finished_on } = pagina;
  const status = pagina.status ?? "quero";
  const validar = (data: Partial<Pick<Pagina, "started_on" | "finished_on">>) =>
    erroNasDatas({ status, started_on, finished_on, ...data }, hoje)?.erro ?? null;
  // O status e as datas a caminho: o valor na tela ainda pode voltar.
  const [aCaminho, setACaminho] = useState(0);
  const gravar = async (campos: Partial<Pick<Pagina, "status" | "started_on" | "finished_on">>) => {
    setACaminho((n) => n + 1);
    try {
      return await onAtualizar(campos);
    } finally {
      setACaminho((n) => n - 1);
    }
  };
  const gravando = aCaminho > 0;
  return (
    <>
      <Linha rotulo="Status">
        <CampoStatus kind={pagina.kind} valor={pagina.status} onEscolher={(s) => void gravar({ status: s })} />
      </Linha>
      <Linha rotulo="Sua nota">
        <Estrelas valor={pagina.rating} onMudar={(rating) => void onAtualizar({ rating })} />
      </Linha>
      <Linha rotulo="Páginas">
        <CampoNumero rotulo="Páginas" valor={pagina.pages} min={1} max={MAX_PAGINAS} onGravar={(pages) => onAtualizar({ pages })} />
      </Linha>
      {status !== "quero" && (
        <Linha rotulo="Começou">
          <CampoData
            rotulo="Começou"
            valor={started_on}
            max={hoje}
            validar={(dia) => validar({ started_on: dia })}
            onGravar={(dia) => gravar({ started_on: dia })}
            outro={{ valor: status === "concluido" ? finished_on : null, gravando }}
          />
        </Linha>
      )}
      {status === "concluido" && (
        <Linha rotulo="Terminou">
          <CampoData
            rotulo="Terminou"
            valor={finished_on}
            max={hoje}
            validar={(dia) => validar({ finished_on: dia })}
            onGravar={(dia) => gravar({ finished_on: dia })}
            outro={{ valor: started_on, gravando }}
          />
        </Linha>
      )}
    </>
  );
}

// O que só a frase tem, além do texto dela (CabecalhoDaFrase).
function CamposDaFrase({ pagina, paginas, nome, onAtualizar }: Pick<Props, "pagina" | "paginas" | "nome" | "onAtualizar">) {
  const origem = paginas.find((p) => p.id === pagina.source_note_id) ?? null;
  const lugar = rotuloDoLugar(origem);
  return (
    <>
      <Linha rotulo="Nome">{nome}</Linha>
      <Linha rotulo="De onde veio">
        <CampoOrigem valor={pagina.source_note_id} paginas={paginas} onEscolher={(id) => void onAtualizar({ source_note_id: id })} />
      </Linha>
      <Linha rotulo={lugar}>
        <CampoTexto rotulo={lugar} valor={pagina.place} max={MAX_LUGAR} onGravar={(place) => onAtualizar({ place })} />
      </Linha>
      <Linha rotulo="Quem disse">
        {/* Sem quem disse, vale o autor da origem: ele aparece apagado, como no formulário. */}
        <CampoTexto
          rotulo="Quem disse"
          valor={pagina.author}
          max={MAX_AUTOR}
          placeholder={origem?.author ?? undefined}
          onGravar={(author) => onAtualizar({ author })}
        />
      </Linha>
    </>
  );
}

// Os campos do topo da página, editáveis no lugar como no Notion (desenho, "A página" › Campos):
// na nota, Assunto, Autor e Tags; no conteúdo, também Fonte, Status e Link; no livro, os dele, e o autor fica
// embaixo do título (CabecalhoDoLivro); na frase, os dela. Criado em é só leitura.
export function CamposDaPagina({ pagina, paginas, nome, assuntos, materias, onCriarAssunto, onAtualizar }: Props) {
  const conteudo = pagina.kind === "conteudo";
  return (
    <div role="group" aria-label="Campos da página" className="flex flex-col gap-0.5">
      {pagina.kind === "livro" && <CamposDoLivro pagina={pagina} onAtualizar={onAtualizar} />}
      {pagina.kind === "frase" && <CamposDaFrase pagina={pagina} paginas={paginas} nome={nome} onAtualizar={onAtualizar} />}
      <Linha rotulo="Assunto">
        <CampoAssunto
          valor={pagina.subject_id}
          assuntos={assuntos}
          onEscolher={(id) => void onAtualizar({ subject_id: id })}
          onCriar={onCriarAssunto}
        />
      </Linha>
      {materias.length > 0 && pagina.kind !== "frase" && (
        <Linha rotulo="Matéria">
          <CampoMateria
            valor={pagina.college_course_id}
            materias={materias}
            // Sem matéria não há aula: o banco guardaria o dia, escondido.
            onEscolher={(id) => void onAtualizar(id ? { college_course_id: id } : { college_course_id: null, class_day: null })}
          />
        </Linha>
      )}
      {/* O conteúdo que nasceu de uma anotação guarda o dia: ele aparece, para não ficar escondido. */}
      {(pagina.kind === "nota" || (conteudo && pagina.class_day)) && materias.some((m) => m.id === pagina.college_course_id) && (
        <Linha rotulo="Aula de">
          <CampoData
            rotulo="Aula de"
            valor={pagina.class_day}
            className="h-11 md:h-7"
            validar={() => null}
            onGravar={(class_day) => onAtualizar({ class_day })}
          />
        </Linha>
      )}
      {(conteudo || pagina.kind === "nota") && (
        <Linha rotulo="Autor">
          <CampoTexto rotulo="Autor" valor={pagina.author} max={MAX_AUTOR} onGravar={(author) => onAtualizar({ author })} />
        </Linha>
      )}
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
