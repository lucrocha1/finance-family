import { useId, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { isIosDevice, isStandalonePwa } from "@/lib/pwa";
import { avisarEFicar, useAvisoSeSumir } from "../../hooks/useAvisoSeSumir";
import { gruposDoCodigo } from "../../lib/cofre";
import { copiarSegredo } from "../../lib/copiar";
import { Janela, Pergunta } from "./Janela";

// O papel: fora da tela, aparece só na impressão (regra em index.css).
const Folha = ({ grupos }: { grupos: string[] }) =>
  createPortal(
    <div className="folha-do-codigo" aria-hidden="true">
      <h1 className="text-xl font-semibold">Flow · código de recuperação do cofre</h1>
      <p className="my-6 font-mono text-2xl leading-relaxed">
        {grupos.slice(0, 4).join(" ")}
        <br />
        {grupos.slice(4).join(" ")}
      </p>
      <p>Abre o cofre se a senha for esquecida. Quem tiver este papel e a sua conta do Flow lê os seus logins e os seus documentos.</p>
    </div>,
    document.body,
  );

/** O código, os jeitos de guardar e a confirmação de que ele foi guardado. */
export const CodigoDeRecuperacao = ({
  codigo,
  gravando,
  onConfirmado,
}: {
  codigo: string;
  gravando: boolean;
  onConfirmado: () => void;
}) => {
  const id = useId();
  const grupos = gruposDoCodigo(codigo);
  const [digitado, setDigitado] = useState("");
  const [errado, setErrado] = useState(false);
  // No app instalado do iPhone o window.print pode não fazer nada.
  const imprime = !(isStandalonePwa() && isIosDevice());

  const confirmar = (e: FormEvent) => {
    e.preventDefault();
    if (gravando) return;
    const certo = digitado.replace(/\s/g, "").toUpperCase() === grupos[grupos.length - 1];
    setErrado(!certo);
    if (certo) onConfirmado();
  };

  return (
    <form onSubmit={confirmar} className="space-y-4">
      <div className="glass-inner space-y-4 p-4">
        <p data-testid="codigo-de-recuperacao" className="grid grid-cols-4 gap-y-3 text-center font-mono text-lg tracking-wide sm:text-xl">
          {grupos.map((g, i) => (
            <span key={i}>{g} </span>
          ))}
        </p>
        <div className="flex justify-center gap-2">
          <Button type="button" variant="outline" data-copiar onClick={() => void copiarSegredo(grupos.join(" "), "Código copiado.")}>
            Copiar
          </Button>
          {imprime && (
            <Button type="button" variant="outline" onClick={() => window.print()}>
              Imprimir
            </Button>
          )}
        </div>
      </div>
      {imprime && <Folha grupos={grupos} />}
      <p className="text-sm">
        Guarde fora do Flow: no papel, com seus documentos, ou no gerenciador de senhas do iPhone.{" "}
        <span className="text-warning">Sem a senha e sem o código, os logins e os documentos se perdem.</span>
      </p>
      <div className="space-y-1.5">
        <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
          Para confirmar, digite o último grupo do código
        </label>
        <Input
          id={id}
          value={digitado}
          onChange={(e) => {
            setDigitado(e.target.value);
            setErrado(false);
          }}
          placeholder="4 letras ou números"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          data-gramm="false"
          aria-invalid={errado}
          aria-describedby={errado ? `${id}-erro` : undefined}
          className="max-w-[220px] font-mono"
        />
        {errado && (
          <p id={`${id}-erro`} role="alert" className="text-xs text-destructive">
            Não é o último grupo. Confira no que você guardou.
          </p>
        )}
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={gravando}>
          Já guardei
        </Button>
      </div>
    </form>
  );
};

/** "fim": gravou, ou o código da tela já não serve; a janela fecha. */
export type GravouOCodigo = "fim" | "erro" | "incerto";

// O passo do código em uma janela. Nada foi gravado ainda: sair pergunta antes, e se a janela sumir sozinha (o
// cofre trancou) fica um aviso, porque a pessoa pode já ter o código no papel.
export const JanelaDoCodigo = ({
  codigo,
  sair,
  aviso,
  perdido,
  duvida,
  descricao = "Se esquecer a senha do cofre, só este código abre. Ele aparece uma vez.",
  gravar,
  onFechar,
}: {
  codigo: string;
  /** O botão de sair ("Sair sem criar") e o que se perde ao sair. */
  sair: string;
  aviso: string;
  /** O que dizer se a janela sumiu sem gravar. */
  perdido: string;
  /** O que dizer se a conexão caiu e não dá para saber se gravou. */
  duvida: string;
  descricao?: string;
  gravar: () => Promise<GravouOCodigo>;
  onFechar: () => void;
}) => {
  const [perguntando, setPerguntando] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [incerto, setIncerto] = useState(false);
  const saida = useAvisoSeSumir(gravando ? null : incerto ? duvida : perdido);

  const confirmar = async () => {
    setGravando(true);
    const r = await gravar();
    if (saida.sumiu()) {
      if (r !== "fim") avisarEFicar(r === "incerto" ? duvida : perdido);
      return;
    }
    setGravando(false);
    setIncerto(r === "incerto");
    if (r === "fim") fechar();
  };
  const fechar = () => {
    saida.decidir();
    onFechar();
  };

  return (
    <>
      <Janela
        titulo="Guarde o código de recuperação"
        descricao={descricao}
        escondida={perguntando}
        onFechar={() => !gravando && setPerguntando(true)}
      >
        <CodigoDeRecuperacao codigo={codigo} gravando={gravando} onConfirmado={() => void confirmar()} />
      </Janela>
      {perguntando && (
        <Pergunta
          titulo="Sair agora?"
          texto={incerto ? duvida : aviso}
          acao={incerto ? "Sair assim mesmo" : sair}
          onVoltar={() => setPerguntando(false)}
          onConfirmar={fechar}
        />
      )}
    </>
  );
};
