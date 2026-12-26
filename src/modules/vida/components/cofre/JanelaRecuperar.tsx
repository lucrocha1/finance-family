import { useId, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/sonner";
import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { useSenhaNova } from "../../hooks/useSenhaNova";
import { SegredoErrado, conferirCodigo, lerCodigo, mensagemDoErro, recuperar, type RegistroDoCofre } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { CamposDaSenhaNova } from "./CamposDaSenhaNova";
import { JanelaDoCodigo, type GravouOCodigo } from "./CodigoDeRecuperacao";
import { Janela } from "./Janela";

type Feito = Awaited<ReturnType<typeof recuperar>> & { base: RegistroDoCofre };

// Esqueci a senha: o código, a senha nova e um código novo. A senha e o código entram juntos no banco, e só
// depois de a pessoa confirmar que guardou o novo: até lá valem os antigos.
export const JanelaRecuperar = ({
  onFechar,
  usarCofre,
  mudarCofre,
  onApagar,
}: {
  onFechar: () => void;
  usarCofre: UseCofreDaTela["usarCofre"];
  mudarCofre: UseCofreDaTela["mudarCofre"];
  onApagar: () => void;
}) => {
  const id = useId();
  const { abrir, trancarOutras } = useCofre();
  const nova = useSenhaNova();
  const [texto, setTexto] = useState("");
  const [codigo, setCodigo] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<Feito | null>(null);

  const conferir = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    const lido = lerCodigo(texto);
    if ("problema" in lido) return setErro(lido.problema);
    setOcupado(true);
    try {
      await usarCofre((c) => conferirCodigo(lido.codigo, c));
      setCodigo(lido.codigo);
    } catch (x) {
      setErro(mensagemDoErro(x));
    } finally {
      setOcupado(false);
    }
  };

  const trocar = async (e: FormEvent) => {
    e.preventDefault();
    const senha = ocupado || !codigo ? null : nova.conferir();
    if (!senha || !codigo) return;
    setOcupado(true);
    try {
      setFeito(await usarCofre(async (base) => ({ ...(await recuperar(codigo, senha, base)), base })));
    } catch (x) {
      // O código foi trocado em outro aparelho enquanto a senha era digitada.
      if (x instanceof SegredoErrado) {
        setCodigo(null);
        setErro(x.message);
      } else toast.error(mensagemDoErro(x));
    } finally {
      setOcupado(false);
    }
  };

  const gravar = async (): Promise<GravouOCodigo> => {
    if (!feito) return "fim";
    const r = await mudarCofre(feito.base, feito.campos);
    avisarMudanca(r);
    if (r === "ok") {
      trancarOutras();
      abrir(feito.sessao);
      toast.success("Senha do cofre trocada. O código antigo não vale mais.");
    }
    return r === "erro" || r === "incerto" ? r : "fim";
  };

  if (feito) {
    return (
      <JanelaDoCodigo
        codigo={feito.codigo}
        sair="Sair sem trocar"
        aviso="A senha ainda não foi trocada. Se sair, continuam valendo a senha e o código antigos."
        perdido="A senha não foi trocada: continuam valendo a senha e o código antigos."
        duvida="A conexão caiu, e não dá para saber se a troca valeu. Guarde os dois códigos, o novo e o antigo: um deles abre."
        descricao="Este é o código novo. O antigo deixa de valer quando você confirmar."
        gravar={gravar}
        onFechar={onFechar}
      />
    );
  }
  if (codigo) {
    return (
      <Janela titulo="O código abriu o cofre" descricao="Agora escolha a senha nova." onFechar={onFechar}>
        <form onSubmit={(e) => void trocar(e)} className="grid grid-cols-1 gap-4">
          <UsuarioDoCofre />
          <CamposDaSenhaNova rotulo="Senha nova do cofre" nova={nova} autoFocus />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={ocupado}>
              {ocupado ? "Trocando…" : "Trocar e ver o código novo"}
            </Button>
          </div>
        </form>
      </Janela>
    );
  }
  return (
    <Janela titulo="Esqueci a senha" descricao="O código de recuperação abre o cofre, e aí você escolhe uma senha nova." onFechar={onFechar}>
      <form onSubmit={(e) => void conferir(e)} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
            Código de recuperação
          </label>
          <Textarea
            id={id}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setErro(null);
            }}
            rows={2}
            autoFocus
            placeholder="8 grupos de 4 letras e números"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            data-1p-ignore
            data-lpignore="true"
            data-gramm="false"
            aria-invalid={!!erro}
            aria-describedby={erro ? `${id}-erro` : undefined}
            className="min-h-0 resize-none font-mono"
          />
          {erro && (
            <p id={`${id}-erro`} role="alert" className="text-xs text-destructive">
              {erro}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button type="button" variant="ghost" className="-ml-3 text-muted-foreground" onClick={onApagar}>
            Perdi o código também
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? "Abrindo…" : "Continuar"}
          </Button>
        </div>
      </form>
    </Janela>
  );
};
