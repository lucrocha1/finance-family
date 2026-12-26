import { useRef, useState } from "react";

import { Input } from "@/components/ui/input";
import { useGravacaoDeDocumento } from "../../hooks/useGravacaoDeDocumento";
import type { UseDocumentos } from "../../hooks/useDocumentos";
import {
  dataDoCampo,
  montarRenovacao,
  textoDosAvisos,
  type CamposDaRenovacao,
  type DocumentoNaTela,
  type ProblemasDoDocumento,
} from "../../lib/documentos";
import { Campo, SEM_NAVEGADOR } from "../cofre/Campo";
import { CampoDeArquivos } from "./CampoDeArquivos";
import { FormularioDeDocumento } from "./FormularioDeDocumento";

/** "Frente e Verso"; de quatro em diante, "Frente, Verso e mais 3". */
const quais = (nomes: string[]) => {
  const partes = nomes.length > 3 ? [...nomes.slice(0, 2), `mais ${nomes.length - 2}`] : nomes;
  return [partes.slice(0, -1).join(", "), ...partes.slice(-1)].filter(Boolean).join(" e ");
};

// Já renovei: a data nova e, se vieram, os arquivos novos no lugar dos antigos. O resto fica como estava.
export const JanelaRenovar = ({
  documento,
  atual,
  hoje,
  api,
  onSalvo,
  onFechar,
}: {
  /** O documento como estava ao abrir. */
  documento: DocumentoNaTela;
  /** Como está agora na tela; sem ele, foi excluído em outro aparelho. */
  atual: DocumentoNaTela | undefined;
  hoje: Date;
  api: Pick<UseDocumentos, "salvar" | "desistir">;
  onSalvo: () => void;
  onFechar: () => void;
}) => {
  const [datas, setDatas] = useState({ vencimento: "", emissao: "" });
  /** Nulo enquanto ele não mexe: vale o que está guardado, também se mudar em outro aparelho. */
  const [numero, setNumero] = useState<string | null>(null);
  const [problemas, setProblemas] = useState<ProblemasDoDocumento>({});
  const [trocar, setTrocar] = useState(true);
  const vencimento = useRef<HTMLInputElement>(null);
  const emissao = useRef<HTMLInputElement>(null);
  const g = useGravacaoDeDocumento({
    id: documento.id,
    base: documento,
    atual,
    mexeu: !!datas.vencimento || !!datas.emissao || (numero !== null && numero !== documento.conteudo?.numero),
    salvou: "Documento renovado.",
    api,
    onSalvo,
    onFechar,
  });
  // Por cima do que está guardado agora, que pode ter mudado em outro aparelho.
  const porCimaDe = g.fonte?.conteudo ? g.fonte : documento;
  const f: CamposDaRenovacao = { ...datas, numero: numero ?? porCimaDe.conteudo?.numero ?? "" };
  // Só os que ele viu ao abrir: o que outro aparelho pôs depois fica.
  const antigos = g.guardados.filter((a) => documento.conteudo?.arquivos.some((b) => b.id === a.id));
  const podeTrocar = g.arquivos.postos.length > 0 && antigos.length > 0;

  const mudar = (campos: Partial<CamposDaRenovacao>) => {
    const { numero: novo, ...novas } = campos;
    setDatas((x) => ({ ...x, ...novas }));
    if (novo !== undefined) setNumero(novo);
    setProblemas((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !(k in campos))));
  };
  const salvar = () => {
    const r = montarRenovacao({ ...f, vencimento: dataDoCampo(vencimento.current), emissao: dataDoCampo(emissao.current) }, porCimaDe, hoje);
    const comNome = g.conferirNomes();
    setProblemas("problemas" in r ? r.problemas : {});
    if ("problemas" in r || !comNome) return false;
    void g.gravar(r.dados, podeTrocar && trocar ? antigos.map((a) => a.id) : []);
    return true;
  };

  return (
    <FormularioDeDocumento
      titulo={`Já renovei: ${documento.nome}`}
      descricao="Só a data nova é obrigatória. O resto continua como estava."
      salvar="Salvar"
      g={g}
      onSalvar={salvar}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Novo vencimento" erro={problemas.vencimento}>
          {(campo, texto) => (
            <Input
              ref={vencimento}
              id={campo}
              type="date"
              aria-describedby={texto}
              aria-invalid={!!problemas.vencimento}
              value={f.vencimento}
              onChange={(e) => mudar({ vencimento: e.target.value })}
              className="tabular-nums"
              {...SEM_NAVEGADOR}
            />
          )}
        </Campo>
        <Campo rotulo="Nova emissão (opcional)" erro={problemas.emissao}>
          {(campo, texto) => (
            <Input
              ref={emissao}
              id={campo}
              type="date"
              aria-describedby={texto}
              aria-invalid={!!problemas.emissao}
              value={f.emissao}
              onChange={(e) => mudar({ emissao: e.target.value })}
              className="tabular-nums"
              {...SEM_NAVEGADOR}
            />
          )}
        </Campo>
      </div>
      <Campo rotulo="Número, se mudou" erro={problemas.numero}>
        {(campo, texto) => (
          <Input
            id={campo}
            aria-describedby={texto}
            aria-invalid={!!problemas.numero}
            value={f.numero}
            autoCapitalize="characters"
            onChange={(e) => mudar({ numero: e.target.value })}
            className="tabular-nums"
            {...SEM_NAVEGADOR}
          />
        )}
      </Campo>
      <CampoDeArquivos g={g} guardados={[]} tipo={documento.tipo} rotulo="Arquivos novos (opcional)" />
      {podeTrocar && (
        <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={trocar} onChange={(e) => setTrocar(e.target.checked)} />
          {`${antigos.length === 1 ? "Apagar o antigo" : "Apagar os antigos"} (${quais(antigos.map((a) => a.nome))})`}
        </label>
      )}
      <p className="text-sm text-muted-foreground">
        {documento.avisos.length > 0 ? `Os avisos recomeçam: ${textoDosAvisos(documento.avisos)}.` : "O aviso do dia do vencimento recomeça."}
      </p>
    </FormularioDeDocumento>
  );
};
