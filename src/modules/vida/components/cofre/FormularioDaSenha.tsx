import { forwardRef, useId, useImperativeHandle, useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { SegredoErrado, abrirComSenha, mensagemDoErro } from "../../lib/cofre";
import { UsuarioDoCofre } from "./CampoDaSenhaDoCofre";

const ERROS_ATE_LEMBRAR = 3;

/** Quem recebe o foco quando a tela precisa da senha. */
export type Foco = { focus(): void };

/** O campo que destrava, com o erro embaixo: na barra do cofre e no painel de um item, no celular. */
export const FormularioDaSenha = forwardRef<
  Foco,
  { usarCofre: UseCofreDaTela["usarCofre"]; onEsqueci: () => void; className?: string; classeDoErro?: string }
>(({ usarCofre, onEsqueci, className, classeDoErro }, ref) => {
  const { abrir } = useCofre();
  const idDoErro = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [senha, setSenha] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erradas, setErradas] = useState(0);
  useImperativeHandle(ref, () => ({ focus: () => campo.current?.focus() }), []);

  const destravar = async (e: FormEvent) => {
    e.preventDefault();
    if (abrindo) return;
    if (!senha) return campo.current?.focus();
    setAbrindo(true);
    setErro(null);
    try {
      abrir(await usarCofre((c) => abrirComSenha(senha, c)));
    } catch (x) {
      setErro(mensagemDoErro(x));
      if (x instanceof SegredoErrado) setErradas((n) => n + 1);
      campo.current?.focus();
      campo.current?.select();
    } finally {
      setAbrindo(false);
    }
  };

  return (
    <>
      <form onSubmit={(e) => void destravar(e)} className={cn("flex w-full flex-wrap items-center gap-2", className)}>
        <UsuarioDoCofre />
        <Input
          ref={campo}
          type="password"
          autoComplete="current-password"
          aria-label="Senha do cofre"
          placeholder="Senha do cofre"
          value={senha}
          onChange={(e) => {
            setSenha(e.target.value);
            setErro(null);
          }}
          aria-invalid={!!erro}
          aria-describedby={erro ? idDoErro : undefined}
          className="min-w-0 flex-1 basis-40 md:w-60 md:flex-none"
        />
        <Button type="submit" disabled={abrindo}>
          {abrindo ? "Abrindo…" : "Destravar"}
        </Button>
        <Button type="button" variant="ghost" className="text-muted-foreground max-md:-ml-4" onClick={onEsqueci}>
          Esqueci a senha
        </Button>
      </form>
      {erro && (
        <p id={idDoErro} role="alert" className={cn("w-full text-xs text-destructive", classeDoErro)}>
          {erro}
          {erradas >= ERROS_ATE_LEMBRAR && " Se não lembrar, o código de recuperação abre: use Esqueci a senha."}
        </p>
      )}
    </>
  );
});
FormularioDaSenha.displayName = "FormularioDaSenha";
