import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import type { UseCofreDaTela } from "../../hooks/useLinhasDoCofre";
import { useSenhaNova } from "../../hooks/useSenhaNova";
import { criarCofre as gerarCofre, mensagemDoErro } from "../../lib/cofre";
import { avisarMudanca } from "./avisoDoCofre";
import { UsuarioDoCofre } from "./CampoDaSenhaDoCofre";
import { CamposDaSenhaNova } from "./CamposDaSenhaNova";
import { JanelaDoCodigo, type GravouOCodigo } from "./CodigoDeRecuperacao";
import { Janela } from "./Janela";

// A senha, depois o código. O cofre só é gravado quando a pessoa confirma que guardou o código.
export const JanelaCriarCofre = ({ onFechar, criarCofre }: { onFechar: () => void; criarCofre: UseCofreDaTela["criarCofre"] }) => {
  const nova = useSenhaNova();
  const [ocupado, setOcupado] = useState(false);
  const [feito, setFeito] = useState<Awaited<ReturnType<typeof gerarCofre>> | null>(null);

  const gerar = async (e: FormEvent) => {
    e.preventDefault();
    const senha = ocupado ? null : nova.conferir();
    if (!senha) return;
    setOcupado(true);
    try {
      setFeito(await gerarCofre(senha));
    } catch (erro) {
      toast.error(mensagemDoErro(erro));
    } finally {
      setOcupado(false);
    }
  };

  const gravar = async (): Promise<GravouOCodigo> => {
    if (!feito) return "fim";
    const r = await criarCofre(feito.registro, feito.sessao);
    if (r === "erro" || r === "incerto") {
      avisarMudanca(r);
      return r;
    }
    if (r === "existe") toast.error("Já existe um cofre, e este não foi gravado: o código dele não abre nada.");
    return "fim";
  };

  if (feito) {
    return (
      <JanelaDoCodigo
        codigo={feito.codigo}
        sair="Sair sem criar"
        aviso="O cofre ainda não foi criado. Se sair, este código não serve para nada."
        perdido="O cofre não foi criado: o código que apareceu não abre nada."
        duvida="A conexão caiu, e não dá para saber se o cofre foi criado. Guarde a senha e este código: eles podem já valer."
        gravar={gravar}
        onFechar={onFechar}
      />
    );
  }
  return (
    <Janela titulo="Criar o cofre" descricao="Uma senha só para os logins e os documentos. Ela é diferente da senha do Flow." onFechar={onFechar}>
      <form onSubmit={(e) => void gerar(e)} className="grid grid-cols-1 gap-4">
        <UsuarioDoCofre />
        <CamposDaSenhaNova rotulo="Senha do cofre" nova={nova} autoFocus />
        <div className="glass-inner space-y-2 p-3.5 text-sm">
          <p>
            <strong className="font-semibold">O Flow nunca recebe esta senha.</strong> Por isso ninguém consegue recuperar para você. No próximo
            passo você ganha um código para o caso de esquecer.
          </p>
          <p className="text-muted-foreground">
            O navegador pode oferecer guardar a senha do cofre: no seu iPhone, tudo bem. Num computador que outra pessoa usa, recuse.
          </p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={ocupado}>
            {ocupado ? "Criando…" : "Criar e ver o código"}
          </Button>
        </div>
      </form>
    </Janela>
  );
};
