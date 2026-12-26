import { useState, type Ref } from "react";
import { FileText, Image as ImageIcon, Lock, X } from "lucide-react";

import { DetailPanel } from "@/components/base/DetailPanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAoEsconder } from "../../hooks/useAoEsconder";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import type { ArquivoGuardado, ConteudoDoDocumento } from "../../lib/cofre";
import { copiarSegredo } from "../../lib/copiar";
import { dataBr, nomeDoTipo, quandoVence, situacao, textoDosAvisos, type DocumentoNaTela } from "../../lib/documentos";
import { Par, Segredo } from "../cofre/Blocos";
import { FormularioDaSenha, type Foco } from "../cofre/FormularioDaSenha";
import { COR_DA_SITUACAO } from "./corDaSituacao";
import { IconeDoTipo } from "./IconeDoTipo";

type Props = {
  documento: DocumentoNaTela;
  hoje: Date;
  largo: boolean;
  trancado: boolean;
  usarCofre: UseCofreDaTela["usarCofre"];
  /** O campo da senha do painel, no celular: a tela leva o foco para ele. */
  campo: Ref<Foco>;
  /** No computador, o campo da senha é o da barra. */
  onDestravar: () => void;
  onEsqueci: () => void;
  onEditar: () => void;
  onRenovar: () => void;
  onExcluir: () => void;
  onFechar: () => void;
};

const Arquivos = ({ arquivos }: { arquivos: ArquivoGuardado[] }) => (
  <ul aria-label="Arquivos" className="grid grid-cols-2 gap-2.5">
    {arquivos.map((a) => (
      <li key={a.id} className="glass-inner flex min-w-0 items-center gap-2 p-3 text-sm">
        {a.tipo === "application/pdf" ? (
          <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        ) : (
          <ImageIcon aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
        )}
        <span className="truncate">{a.nome}</span>
      </li>
    ))}
  </ul>
);

// O que só aparece com o cofre aberto. Trancou, sai da tela inteiro, com o que estava à mostra.
const Dentro = ({ conteudo: c }: { conteudo: ConteudoDoDocumento }) => {
  const [vendo, setVendo] = useState(false);
  useAoEsconder(() => setVendo(false));
  return (
    <>
      {c.numero && (
        <Segredo
          rotulo="Número"
          nome="o número"
          valor={c.numero}
          vendo={vendo}
          onVer={setVendo}
          onCopiar={() => void copiarSegredo(c.numero, "Número copiado.")}
        />
      )}
      {c.arquivos.length > 0 && <Arquivos arquivos={c.arquivos} />}
    </>
  );
};

const Corpo = (p: Props) => {
  const { documento: d, hoje, trancado } = p;
  const c = d.conteudo;
  const sit = situacao(d, hoje);
  return (
    <div className="space-y-3">
      {d.vencimento && (
        <div className="glass-inner flex items-center gap-3 px-3.5 py-2.5">
          <div className="min-w-0 flex-1">
            <p className={cn("text-sm font-semibold", COR_DA_SITUACAO[sit])}>{quandoVence(d.vencimento, hoje).frase}</p>
            <p className="text-xs text-muted-foreground">
              Vencimento: <span className="tabular-nums">{dataBr(d.vencimento)}</span>
            </p>
          </div>
          {!d.falhou && (
            <Button type="button" size="sm" onClick={p.onRenovar}>
              Já renovei
            </Button>
          )}
        </div>
      )}
      {trancado ? (
        <div className="glass-inner space-y-3 p-3.5">
          <div className="flex items-center gap-3">
            <Lock aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">Destrave o cofre para ver o número, os arquivos e as notas.</p>
            {p.largo && (
              <Button type="button" variant="outline" size="sm" onClick={p.onDestravar}>
                Destravar
              </Button>
            )}
          </div>
          {!p.largo && <FormularioDaSenha ref={p.campo} usarCofre={p.usarCofre} onEsqueci={p.onEsqueci} />}
        </div>
      ) : c ? (
        <Dentro conteudo={c} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {d.falhou ? "Este documento não abriu: o que está guardado foi danificado ou trocado fora do Flow." : "Abrindo…"}
        </p>
      )}
      <dl className="space-y-2.5 pt-1">
        {d.onde && <Par nome="Onde está" valor={d.onde} />}
        {d.vencimento && <Par nome="Avisar" valor={textoDosAvisos(d.avisos)} />}
        {c?.emissao && <Par nome="Emissão" valor={<span className="tabular-nums">{dataBr(c.emissao)}</span>} />}
        {c?.notas && <Par nome="Notas" valor={c.notas} />}
      </dl>
      <div className="border-t border-border pt-2">
        <Button type="button" variant="ghost" className="-ml-4 text-destructive" onClick={p.onExcluir}>
          Excluir documento
        </Button>
      </div>
    </div>
  );
};

// O documento aberto: uma coluna ao lado da lista na tela larga; no celular, a tela inteira. Abre trancado: o aviso
// de vencimento traz para cá, e quando vence não é segredo.
export const PainelDoDocumento = (p: Props) => {
  const { documento: d, largo } = p;
  const editar = !d.falhou && (
    <Button type="button" variant="outline" size="sm" onClick={p.onEditar}>
      Editar
    </Button>
  );
  const corpo = <Corpo key={d.id} {...p} />;

  if (!largo) {
    return (
      <DetailPanel open onOpenChange={(o) => !o && p.onFechar()} title={d.nome}>
        <div className="mb-3 flex min-h-10 items-center gap-1">
          <p className="min-w-0 flex-1 text-xs text-muted-foreground">{nomeDoTipo(d.tipo)}</p>
          {editar}
        </div>
        {corpo}
      </DetailPanel>
    );
  }
  return (
    <aside aria-label={d.nome} className="glass-card space-y-4 rounded-xl p-5">
      <div className="flex items-center gap-1">
        <IconeDoTipo tipo={d.tipo} />
        <div className="ml-2 min-w-0 flex-1">
          <h2 className="truncate text-base font-semibold">{d.nome}</h2>
          <p className="text-xs text-muted-foreground">{nomeDoTipo(d.tipo)}</p>
        </div>
        {editar}
        <Button type="button" variant="ghost" size="icon" aria-label="Fechar" onClick={p.onFechar} className="-mr-2 text-muted-foreground">
          <X />
        </Button>
      </div>
      {corpo}
    </aside>
  );
};
