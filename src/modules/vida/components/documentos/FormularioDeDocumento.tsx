import { useRef, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { Button } from "@/components/ui/button";
import type { GravacaoDeDocumento } from "../../hooks/useGravacaoDeDocumento";
import { Janela, Pergunta } from "../cofre/Janela";

const Situacao = ({ g, onSalvar }: { g: GravacaoDeDocumento; onSalvar: () => void }) => {
  if (g.situacao.tipo === "parado") return null;
  if (g.situacao.tipo !== "conflito") {
    return (
      <p role="alert" className="text-sm text-warning">
        {g.situacao.tipo === "problema" ? g.situacao.texto : g.duvida}
      </p>
    );
  }
  return (
    <div role="alert" className="glass-inner space-y-3 p-3.5 text-sm">
      <p className="text-warning">
        {g.excluido
          ? "Este documento foi excluído em outro aparelho, com os arquivos que tinha."
          : "Este documento mudou em outro aparelho desde que você abriu aqui. Nada foi salvo ainda."}
      </p>
      {g.sairam.length > 0 && <p>{`Já não está lá: ${g.sairam.map((a) => `“${a.nome}”`).join(", ")}.`}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={g.abrindo || g.preparando} onClick={onSalvar}>
          {g.excluido ? "Salvar de novo" : "Salvar por cima"}
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={g.descartar}>
          {g.excluido ? "Descartar" : "Descartar e ver o atual"}
        </Button>
      </div>
    </div>
  );
};

/** A moldura de Novo, Editar e Já renovei: a janela, o que deu errado, os botões e a pergunta ao fechar. */
export const FormularioDeDocumento = ({
  titulo,
  descricao,
  salvar,
  g,
  onSalvar,
  children,
}: {
  titulo: string;
  descricao: string;
  /** O nome do botão. */
  salvar: string;
  g: GravacaoDeDocumento;
  /** Confere os campos e grava. Falso se um campo tem problema: o foco vai para ele. */
  onSalvar: () => boolean;
  children: ReactNode;
}) => {
  const formulario = useRef<HTMLFormElement>(null);
  const tentar = () => {
    let foi = true;
    // Já na tela, para levar ao primeiro campo com problema: no celular ele pode estar fora da vista.
    flushSync(() => void (foi = onSalvar()));
    if (!foi) formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  };
  const ocupado = !!g.enviando || g.preparando;
  return (
    <>
      <Janela titulo={titulo} descricao={descricao} escondida={g.perguntando} cheia onFechar={g.fechar}>
        <form
          ref={formulario}
          autoComplete="off"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!ocupado && g.situacao.tipo !== "conflito") tentar();
          }}
          className="space-y-4"
        >
          {children}
          <Situacao g={g} onSalvar={tentar} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" disabled={!!g.enviando} onClick={g.fechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={ocupado || g.situacao.tipo === "conflito"}>
              {g.enviando ?? salvar}
            </Button>
          </div>
        </form>
      </Janela>
      {g.perguntando && (
        <Pergunta
          titulo={g.duvida ? "Sair agora?" : "Descartar o que mudou?"}
          texto={g.duvida ?? "O que você preencheu ainda não foi salvo."}
          acao={g.duvida ? "Sair assim mesmo" : "Descartar"}
          onVoltar={g.voltar}
          onConfirmar={g.descartar}
        />
      )}
    </>
  );
};
