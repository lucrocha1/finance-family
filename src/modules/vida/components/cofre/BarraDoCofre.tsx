import { useCallback, useImperativeHandle, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { KeyRound, Lock, LockOpen, MoreHorizontal, RefreshCw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { FormularioDaSenha, type Foco } from "./FormularioDaSenha";

const MOLDURA = "glass-card flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl px-4 py-3";

export type TextosDaBarra = {
  trancado: string;
  /** Na barra compacta, uma linha só. */
  trancadoCurto: string;
  destravado: string;
};
const DOS_LOGINS: TextosDaBarra = {
  trancado: "Você vê só o nome e o site. Conta, senha e notas estão cifradas.",
  trancadoCurto: "Conta, senha e notas estão cifradas.",
  destravado: "Tranca sozinho depois de 15 minutos sem uso, ao recarregar e ao sair do Flow.",
};

const Trancado = ({
  usarCofre,
  campo,
  textos,
  compacta,
  onEsqueci,
}: {
  usarCofre: UseCofreDaTela["usarCofre"];
  campo: RefObject<Foco>;
  textos: TextosDaBarra;
  compacta: boolean;
  onEsqueci: () => void;
}) => {
  const [mostrar, setMostrar] = useState(false);
  const formulario = useRef<Foco>(null);
  // O campo aparece antes de receber o foco: no iPhone, o teclado só abre dentro do toque.
  const focar = useCallback(() => {
    flushSync(() => setMostrar(true));
    formulario.current?.focus();
  }, []);
  useImperativeHandle(campo, () => ({ focus: focar }), [focar]);
  const umaLinha = compacta && !mostrar;

  return (
    <section aria-label="Cofre" className={MOLDURA}>
      <Lock aria-hidden="true" className="h-5 w-5 shrink-0" />
      <div className={umaLinha ? "min-w-0 flex-1" : "min-w-[200px] flex-1"}>
        <p className="text-sm font-semibold">Cofre trancado</p>
        <p className="text-xs text-muted-foreground">{umaLinha ? textos.trancadoCurto : textos.trancado}</p>
      </div>
      {umaLinha ? (
        <Button type="button" variant="outline" onClick={focar}>
          Destravar
        </Button>
      ) : (
        <FormularioDaSenha ref={formulario} usarCofre={usarCofre} onEsqueci={onEsqueci} className="md:w-auto" classeDoErro="md:text-right" />
      )}
    </section>
  );
};

export type AcaoDoCofre = "trocar" | "outro" | "apagar";

const Destravado = ({ texto, onAcao }: { texto: string; onAcao: (a: AcaoDoCofre) => void }) => {
  const { trancar } = useCofre();
  return (
    <section aria-label="Cofre" className={MOLDURA}>
      <LockOpen aria-hidden="true" className="h-5 w-5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Cofre destravado</p>
        <p className="text-xs text-muted-foreground">
          <span className="sm:hidden">Tranca em 15 min sem uso.</span>
          <span className="hidden sm:inline">{texto}</span>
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
  textos = DOS_LOGINS,
  compacta = false,
  onEsqueci,
  onAcao,
}: {
  usarCofre: UseCofreDaTela["usarCofre"];
  /** O campo da senha: a tela leva o foco para ele. */
  campo: RefObject<Foco>;
  textos?: TextosDaBarra;
  /** Trancada, uma linha só, que abre o campo ao tocar: para a tela que serve sem destravar, no celular. */
  compacta?: boolean;
  onEsqueci: () => void;
  onAcao: (a: AcaoDoCofre) => void;
}) => {
  const { sessao } = useCofre();
  return sessao ? (
    <Destravado texto={textos.destravado} onAcao={onAcao} />
  ) : (
    <Trancado usarCofre={usarCofre} campo={campo} textos={textos} compacta={compacta} onEsqueci={onEsqueci} />
  );
};
