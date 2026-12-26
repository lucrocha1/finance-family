import { Paperclip } from "lucide-react";

import { GroupedList } from "@/components/base/GroupedList";
import { cn } from "@/lib/utils";
import { dataBr, nomeDoTipo, quandoVence, secoes, type DocumentoNaTela, type Situacao } from "../../lib/documentos";
import { COR_DA_SITUACAO } from "./corDaSituacao";
import { IconeDoTipo } from "./IconeDoTipo";

const Linha = ({
  documento: d,
  situacao,
  hoje,
  selecionado,
  onAbrir,
}: {
  documento: DocumentoNaTela;
  situacao: Situacao;
  hoje: Date;
  selecionado: boolean;
  onAbrir: () => void;
}) => (
  <button
    type="button"
    onClick={onAbrir}
    aria-current={selecionado || undefined}
    className={cn(
      // Sai da margem do painel: o conteúdo fica alinhado com o título da seção.
      "-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-md px-2 py-2.5 text-left transition-colors",
      "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring",
      selecionado ? "bg-white/8" : "hover:bg-white/4",
    )}
  >
    <IconeDoTipo tipo={d.tipo} />
    <span className="min-w-0 flex-1">
      <strong className="block truncate text-sm font-semibold">{d.nome}</strong>
      <span className="block truncate text-xs text-muted-foreground">{d.onde ?? nomeDoTipo(d.tipo)}</span>
    </span>
    {d.quantosArquivos > 0 && (
      <span className="hidden w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground @xl:flex">
        <Paperclip aria-hidden="true" className="h-3.5 w-3.5" />
        {d.quantosArquivos === 1 ? "1 arquivo" : `${d.quantosArquivos} arquivos`}
      </span>
    )}
    {/* Largura fixa: a coluna dos arquivos fica alinhada, com vencimento ou sem. */}
    <span className={cn("shrink-0 text-right @xl:w-28", !d.vencimento && "hidden @xl:block")}>
      {d.vencimento && (
        <>
          <span className={cn("block text-sm", COR_DA_SITUACAO[situacao])}>{quandoVence(d.vencimento, hoje).curto}</span>
          <span className="block text-xs tabular-nums text-muted-foreground">{dataBr(d.vencimento)}</span>
        </>
      )}
    </span>
  </button>
);

export const ListaDeDocumentos = ({
  documentos,
  hoje,
  selecionado,
  onAbrir,
}: {
  documentos: DocumentoNaTela[];
  hoje: Date;
  selecionado: string | null;
  onAbrir: (id: string) => void;
}) => (
  <GroupedList
    className="glass-card @container min-w-0 rounded-xl px-4 py-4"
    sections={secoes(documentos, hoje).map(({ id, titulo, itens }) => ({
      id,
      title: titulo,
      items: itens.map((documento) => ({ documento, situacao: id })),
    }))}
    getKey={({ documento }) => documento.id}
    renderItem={({ documento, situacao }) => (
      <Linha
        documento={documento}
        situacao={situacao}
        hoje={hoje}
        selecionado={selecionado === documento.id}
        onAbrir={() => onAbrir(documento.id)}
      />
    )}
  />
);
