import { useRef, useState } from "react";
import { Check } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useGravacaoDeDocumento } from "../../hooks/useGravacaoDeDocumento";
import type { UseDocumentos } from "../../hooks/useDocumentos";
import {
  ANTECEDENCIAS,
  SUGESTAO,
  TIPOS,
  dataDoCampo,
  jaVenceu,
  montarDocumento,
  nomeDoTipo,
  type Antecedencia,
  type CamposDoDocumento,
  type DocumentoNaTela,
  type ProblemasDoDocumento,
  type TipoDeDocumento,
} from "../../lib/documentos";
import { Campo, ROTULO, SEM_NAVEGADOR } from "../cofre/Campo";
import { CampoDeArquivos } from "./CampoDeArquivos";
import { FormularioDeDocumento } from "./FormularioDeDocumento";

const sugeridos = (tipo: TipoDeDocumento) => ({ nome: tipo === "outro" ? "" : nomeDoTipo(tipo), ...SUGESTAO[tipo] });
const camposDe = (d: DocumentoNaTela | undefined): CamposDoDocumento => {
  if (!d) return { tipo: "identidade", ...sugeridos("identidade"), vencimento: "", onde: "", numero: "", emissao: "", notas: "" };
  const { tipo, nome, vencimento, avisos, onde, conteudo: c } = d;
  return {
    tipo, nome, vencimento: vencimento ?? "", naoVence: !vencimento, avisos, onde: onde ?? "",
    numero: c?.numero ?? "", emissao: c?.emissao ?? "", notas: c?.notas ?? "",
  };
};

// Novo e Editar. Montada só quando abre: fechou ou trancou, o que foi digitado some da memória.
export const JanelaDocumento = ({
  id,
  documento,
  atual,
  hoje,
  api,
  onSalvo,
  onFechar,
}: {
  id: string;
  /** O documento como estava ao abrir; sem ele, é um novo. */
  documento?: DocumentoNaTela;
  /** Como está agora na tela. */
  atual: DocumentoNaTela | undefined;
  hoje: Date;
  api: Pick<UseDocumentos, "salvar" | "desistir">;
  onSalvo: () => void;
  onFechar: () => void;
}) => {
  const [inicial] = useState(() => camposDe(documento));
  const [f, setF] = useState(inicial);
  const [problemas, setProblemas] = useState<ProblemasDoDocumento>({});
  // Mexeu num campo, ele para de seguir o tipo. Num documento que já existe, nada segue.
  const [mexidos, setMexidos] = useState<(keyof CamposDoDocumento)[]>(documento ? ["nome", "avisos", "naoVence"] : []);
  const vencimento = useRef<HTMLInputElement>(null);
  const emissao = useRef<HTMLInputElement>(null);
  const g = useGravacaoDeDocumento({
    id,
    base: documento,
    atual,
    mexeu: JSON.stringify(f) !== JSON.stringify(inicial),
    salvou: "Documento salvo.",
    api,
    onSalvo,
    onFechar,
  });

  const mudar = (campos: Partial<CamposDoDocumento>) => {
    const quais = Object.keys(campos) as (keyof CamposDoDocumento)[];
    setF((x) => ({ ...x, ...campos }));
    setMexidos((m) => [...m, ...quais]);
    setProblemas((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !quais.includes(k as keyof CamposDoDocumento))));
  };
  const mudarTipo = (tipo: TipoDeDocumento) => {
    const { nome, avisos, naoVence } = sugeridos(tipo);
    setF((x) => ({
      ...x,
      tipo,
      nome: mexidos.includes("nome") ? x.nome : nome,
      avisos: mexidos.includes("avisos") ? x.avisos : avisos,
      // Quem já disse a data disse que vence.
      naoVence: mexidos.includes("naoVence") || x.vencimento ? x.naoVence : naoVence,
    }));
    setProblemas({});
  };
  const mudarNaoVence = (naoVence: boolean) => {
    mudar({ naoVence });
    setProblemas(({ vencimento: _, ...resto }) => resto);
    // Voltou a vencer sem aviso nenhum: entram os do tipo.
    if (!naoVence) setF((x) => (x.avisos.length > 0 ? x : { ...x, avisos: SUGESTAO[x.tipo].avisos }));
  };
  const virar = (a: Antecedencia) => mudar({ avisos: f.avisos.includes(a) ? f.avisos.filter((x) => x !== a) : [...f.avisos, a] });

  const salvar = () => {
    const r = montarDocumento({ ...f, vencimento: dataDoCampo(vencimento.current), emissao: dataDoCampo(emissao.current) }, hoje);
    const comNome = g.conferirNomes();
    setProblemas("problemas" in r ? r.problemas : {});
    if ("problemas" in r || !comNome) return false;
    void g.gravar(r.dados);
    return true;
  };

  return (
    <FormularioDeDocumento
      titulo={documento ? "Editar documento" : "Novo documento"}
      descricao="O número, os arquivos e as notas são cifrados no aparelho antes de salvar."
      salvar="Salvar documento"
      g={g}
      onSalvar={salvar}
    >
      <div className="space-y-1.5">
        <p className={ROTULO}>Tipo</p>
        <SegmentedControl
          aria-label="Tipo"
          value={f.tipo}
          onChange={mudarTipo}
          options={TIPOS}
          // Sete não cabem numa linha no celular.
          className="w-auto max-w-full shrink flex-wrap rounded-2xl [&>button]:px-3"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" erro={problemas.nome}>
          {(campo, texto) => (
            <Input
              id={campo}
              aria-describedby={texto}
              aria-invalid={!!problemas.nome}
              value={f.nome}
              onChange={(e) => mudar({ nome: e.target.value })}
              {...SEM_NAVEGADOR}
            />
          )}
        </Campo>
        <Campo rotulo="Número (opcional)" erro={problemas.numero}>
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
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Emissão (opcional)" erro={problemas.emissao}>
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
        <div className="space-y-2">
          <Campo rotulo="Vencimento" erro={problemas.vencimento}>
            {(campo, texto) => (
              <Input
                ref={vencimento}
                id={campo}
                type="date"
                aria-describedby={texto}
                aria-invalid={!!problemas.vencimento}
                disabled={f.naoVence}
                value={f.vencimento}
                onChange={(e) => mudar({ vencimento: e.target.value })}
                className="tabular-nums"
                {...SEM_NAVEGADOR}
              />
            )}
          </Campo>
          {!f.naoVence && jaVenceu(f.vencimento, hoje) && (
            <p role="status" className="text-xs text-warning">
              Este documento já venceu.
            </p>
          )}
          <label className="flex min-h-9 w-fit cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4 accent-primary" checked={f.naoVence} onChange={(e) => mudarNaoVence(e.target.checked)} />
            Este documento não vence
          </label>
        </div>
      </div>
      {!f.naoVence && (
        <div className="space-y-1.5">
          <p className={ROTULO}>Avisar antes</p>
          <div role="group" aria-label="Avisar antes" className="flex flex-wrap gap-2">
            {ANTECEDENCIAS.map(({ value, label }) => {
              const sim = f.avisos.includes(value);
              return (
                <Button
                  key={value}
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-pressed={sim}
                  onClick={() => virar(value)}
                  className={sim ? "border-white/30 bg-white/15 hover:bg-white/20" : "text-muted-foreground"}
                >
                  {sim && <Check />}
                  {label}
                </Button>
              );
            })}
          </div>
          {f.tipo === "passaporte" && f.avisos.includes("8m") && (
            <p className="text-xs text-muted-foreground">
              Para passaporte já vem com 8 meses, porque muitos países pedem 6 meses de validade na viagem.
            </p>
          )}
        </div>
      )}
      <Campo rotulo="Onde está o original (opcional)" erro={problemas.onde}>
        {(campo, texto) => (
          <Input
            id={campo}
            aria-describedby={texto}
            aria-invalid={!!problemas.onde}
            value={f.onde}
            placeholder="Na carteira, na pasta azul…"
            onChange={(e) => mudar({ onde: e.target.value })}
            {...SEM_NAVEGADOR}
          />
        )}
      </Campo>
      <CampoDeArquivos g={g} guardados={g.guardados} tipo={f.tipo} />
      <Campo rotulo="Notas (opcional)" erro={problemas.notas}>
        {(campo, texto) => (
          <Textarea
            id={campo}
            aria-describedby={texto}
            aria-invalid={!!problemas.notas}
            value={f.notas}
            rows={3}
            placeholder="Telefone da seguradora, categoria, número do protocolo"
            onChange={(e) => mudar({ notas: e.target.value })}
            {...SEM_NAVEGADOR}
          />
        )}
      </Campo>
    </FormularioDeDocumento>
  );
};
