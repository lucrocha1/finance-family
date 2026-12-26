import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { gerarOutroCodigo, mensagemDoErro, type RegistroDoCofre } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { CampoDaSenhaDoCofre, UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { JanelaDoCodigo, type GravouOCodigo } from "./CodigoDeRecuperacao";
import { Janela } from "./Janela";

// Pede a senha mesmo com o cofre aberto: a chave em memória não pode ser copiada para outro embrulho.
export const JanelaOutroCodigo = ({
  onFechar,
  usarCofre,
  mudarCofre,
}: {
  onFechar: () => void;
  usarCofre: UseCofreDaTela["usarCofre"];
  mudarCofre: UseCofreDaTela["mudarCofre"];
}) => {
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<(Awaited<ReturnType<typeof gerarOutroCodigo>> & { base: RegistroDoCofre }) | null>(null);

  const gerar = async (e: FormEvent) => {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    try {
      setFeito(await usarCofre(async (base) => ({ ...(await gerarOutroCodigo(senha, base)), base })));
    } catch (x) {
      setErro(mensagemDoErro(x));
    } finally {
      setOcupado(false);
    }
  };

  const gravar = async (): Promise<GravouOCodigo> => {
    if (!feito) return "fim";
    const r = await mudarCofre(feito.base, feito.campos);
    avisarMudanca(r);
    if (r === "ok") toast.success("Código trocado. O antigo não vale mais.");
    return r === "erro" || r === "incerto" ? r : "fim";
  };

  if (feito) {
    return (
      <JanelaDoCodigo
        codigo={feito.codigo}
        sair="Sair sem trocar"
        aviso="O código ainda não foi trocado. Se sair, continua valendo o antigo."
        perdido="O código novo não foi gravado: continua valendo o antigo."
        duvida="A conexão caiu, e não dá para saber qual código vale. Guarde os dois, o novo e o antigo."
        descricao="Este é o código novo. O antigo deixa de valer quando você confirmar."
        gravar={gravar}
        onFechar={onFechar}
      />
    );
  }
  return (
    <Janela titulo="Gerar outro código" descricao="Para quando o papel sumiu ou alguém viu. A senha do cofre não muda." onFechar={onFechar}>
      <form onSubmit={(e) => void gerar(e)} className="grid grid-cols-1 gap-4">
        <UsuarioDoCofre />
        <CampoDaSenhaDoCofre
          rotulo="Senha do cofre"
          tipo="atual"
          valor={senha}
          onChange={(v) => {
            setSenha(v);
            setErro(null);
          }}
          autoFocus
          erro={erro}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? "Gerando…" : "Gerar o código"}
          </Button>
        </div>
      </form>
    </Janela>
  );
};
