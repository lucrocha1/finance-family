import { useCofre } from "../../hooks/useCofre";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import type { RegistroDoCofre } from "../../lib/cofre";
import type { AcaoDoCofre } from "./BarraDoCofre";
import { JanelaApagarCofre, type QuantosNoCofre } from "./JanelaApagarCofre";
import { JanelaCriarCofre } from "./JanelaCriarCofre";
import { JanelaOutroCodigo } from "./JanelaOutroCodigo";
import { JanelaRecuperar } from "./JanelaRecuperar";
import { JanelaTrocarSenha } from "./JanelaTrocarSenha";

export type JanelaDoCofre = "criar" | "recuperar" | AcaoDoCofre;

// As janelas do próprio cofre, iguais em toda tela dele. `janela` pode ser uma da tela: aqui ela não abre nada.
export const JanelasDoCofre = ({
  janela,
  onJanela,
  api,
  quantos,
}: {
  janela: string | undefined;
  onJanela: (janela: JanelaDoCofre | null) => void;
  api: UseCofreDaTela & { cofre: RegistroDoCofre | null };
  /** O que vai junto ao apagar. */
  quantos: QuantosNoCofre;
}) => {
  const { sessao } = useCofre();
  const fechar = () => onJanela(null);
  if (janela === "criar") return <JanelaCriarCofre onFechar={fechar} criarCofre={api.criarCofre} />;
  if (!api.cofre) return null;
  if (janela === "recuperar") {
    return <JanelaRecuperar onFechar={fechar} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} onApagar={() => onJanela("apagar")} />;
  }
  if (janela === "apagar") return <JanelaApagarCofre onFechar={fechar} quantos={quantos} apagarCofre={api.apagarCofre} />;
  if (!sessao) return null;
  if (janela === "trocar") return <JanelaTrocarSenha onFechar={fechar} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} />;
  if (janela === "outro") return <JanelaOutroCodigo onFechar={fechar} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} />;
  return null;
};
