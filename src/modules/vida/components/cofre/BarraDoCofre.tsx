import { useState, type FormEvent, type RefObject } from "react";
import { KeyRound, Lock, LockOpen, MoreHorizontal, RefreshCw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { SegredoErrado, abrirComSenha, mensagemDoErro } from "../../lib/cofre";
import { UsuarioDoCofre } from "./CampoDaSenhaDoCofre";

const ERROS_ATE_LEMBRAR = 3;
const MOLDURA = "glass-card flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl px-4 py-3";

const Trancado = ({
  usarCofre,
  campo,
  onEsqueci,
}: {
  usarCofre: UseCofreDaTela["usarCofre"];
  campo: RefObject<HTMLInputElement>;
  onEsqueci: () => void;
}) => {
  const { abrir } = useCofre();
  const [senha, setSenha] = useState("");
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erradas, setErradas] = useState(0);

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
    <section aria-label="Cofre" className={MOLDURA}>
      <Lock aria-hidden="true" className="h-5 w-5 shrink-0" />
      <div className="min-w-[200px] flex-1">
        <p className="text-sm font-semibold">Cofre trancado</p>
        <p className="text-xs text-muted-foreground">Você vê só o nome e o site. Conta, senha e notas estão cifradas.</p>
      </div>
      <form onSubmit={(e) => void destravar(e)} className="flex w-full flex-wrap items-center gap-2 md:w-auto">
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
          aria-describedby={erro ? "erro-do-cofre" : undefined}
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
        <p id="erro-do-cofre" role="alert" className="w-full text-xs text-destructive md:text-right">
          {erro}
          {erradas >= ERROS_ATE_LEMBRAR && " Se não lembrar, o código de recuperação abre: use Esqueci a senha."}
        </p>
      )}
    </section>
  );
};

export type AcaoDoCofre = "trocar" | "outro" | "apagar";

const Destravado = ({ onAcao }: { onAcao: (a: AcaoDoCofre) => void }) => {
  const { trancar } = useCofre();
  return (
    <section aria-label="Cofre" className={MOLDURA}>
      <LockOpen aria-hidden="true" className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Cofre destravado</p>
        <p className="text-xs text-muted-foreground">
          <span className="sm:hidden">Tranca em 15 min sem uso.</span>
          <span className="hidden sm:inline">Tranca sozinho depois de 15 minutos sem uso, ao recarregar e ao sair do Flow.</span>
        </p>
      </div>
      <div className="flex items-center gap-1">
        <Button type="button" variant="outline" className="gap-1" onClick={trancar}>
          Trancar<span className="max-sm:hidden">agora</span>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Opções do cofre">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onAcao("trocar")}>
              <KeyRound className="mr-2 h-4 w-4" /> Trocar a senha do cofre
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onAcao("outro")}>
              <RefreshCw className="mr-2 h-4 w-4" /> Gerar outro código
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onSelect={() => onAcao("apagar")}>
              <Trash2 className="mr-2 h-4 w-4" /> Apagar o cofre
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </section>
  );
};

export const BarraDoCofre = ({
  usarCofre,
  campo,
  onEsqueci,
  onAcao,
}: {
  usarCofre: UseCofreDaTela["usarCofre"];
  /** O campo da senha: a tela leva o foco para ele. */
  campo: RefObject<HTMLInputElement>;
  onEsqueci: () => void;
  onAcao: (a: AcaoDoCofre) => void;
}) => {
  const { sessao } = useCofre();
  return sessao ? <Destravado onAcao={onAcao} /> : <Trancado usarCofre={usarCofre} campo={campo} onEsqueci={onEsqueci} />;
};
