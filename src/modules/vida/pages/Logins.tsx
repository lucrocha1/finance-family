import { useEffect, useMemo, useRef, useState } from "react";
import { CloudOff, KeyRound, Plus, SearchX } from "lucide-react";

import { EmptyState } from "@/components/base/EmptyState";
import { PageSkeleton } from "@/components/base/PageSkeleton";
import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useItemNaRota } from "@/hooks/useItemNaRota";
import { cn } from "@/lib/utils";
import { BarraDoCofre, type AcaoDoCofre } from "../components/logins/BarraDoCofre";
import { Cortina } from "../components/logins/Cortina";
import { JanelaApagarCofre } from "../components/logins/JanelaApagarCofre";
import { JanelaCriarCofre } from "../components/logins/JanelaCriarCofre";
import { JanelaLogin } from "../components/logins/JanelaLogin";
import { JanelaOutroCodigo } from "../components/logins/JanelaOutroCodigo";
import { JanelaRecuperar } from "../components/logins/JanelaRecuperar";
import { JanelaTrocarSenha } from "../components/logins/JanelaTrocarSenha";
import { ListaDeLogins } from "../components/logins/ListaDeLogins";
import { PainelDoLogin } from "../components/logins/PainelDoLogin";
import { useCofre } from "../hooks/useCofre";
import { useLargo } from "../hooks/useLargo";
import { useLogins } from "../hooks/useLogins";
import { copiarSegredo } from "../lib/copiar";
import { avisos, filtrar, type Filtro, type LoginNaTela } from "../lib/logins";

// Logins: as senhas num cofre que só abre neste aparelho, com uma senha que o Flow nunca recebe.
// Desenho: docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md. Nada daqui vai para log, cache,
// armazenamento do aparelho ou endereço (só o id do login aberto).

type JanelaAberta = { tipo: "criar" | "recuperar" | AcaoDoCofre | "novo" } | { tipo: "editar"; id: string };
/** O que a pessoa ia fazer quando encontrou o cofre trancado. */
type Depois = { abrir: string } | "novo";

const LoginsPage = () => {
  const api = useLogins();
  const { sessao } = useCofre();
  const painel = useItemNaRota("login");
  const largo = useLargo();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [janela, setJanela] = useState<JanelaAberta | null>(null);
  const [depois, setDepois] = useState<Depois | null>(null);
  const campoDaSenha = useRef<HTMLInputElement>(null);

  const { aberto, logins, cofre } = api;
  const paraRevisar = useMemo(() => avisos(logins), [logins]);
  // "Para revisar" some quando não há o que revisar (e com o cofre trancado).
  const filtroQueVale = filtro === "revisar" && paraRevisar.size === 0 ? "todos" : filtro;
  const visiveis = useMemo(() => filtrar(logins, busca, filtroQueVale, paraRevisar), [logins, busca, filtroQueVale, paraRevisar]);
  const selecionado = aberto && painel.aberta ? logins.find((l) => l.id === painel.aberta) : undefined;

  // Trancou: fecha tudo, sem salvar. O que é secreto já saiu da tela no mesmo desenho, porque depende de
  // `aberto` ou `sessao`; aqui sai o que sobrou no estado e no endereço.
  const { tirar, abrir: abrirPainel } = painel;
  const estavaAberto = useRef(false);
  useEffect(() => {
    if (sessao) {
      estavaAberto.current = true;
      return;
    }
    if (!estavaAberto.current) return;
    estavaAberto.current = false;
    setJanela(null);
    setBusca("");
    setDepois(null);
    tirar();
  }, [sessao, tirar]);

  // Destravou: segue o que ia fazer.
  useEffect(() => {
    if (!aberto || !depois) return;
    setDepois(null);
    if (depois === "novo") setJanela({ tipo: "novo" });
    else abrirPainel(depois.abrir);
  }, [aberto, depois, abrirPainel]);

  // O login do endereço não existe mais (excluído aqui ou em outro aparelho).
  const sumiu = aberto && !!painel.aberta && !selecionado;
  useEffect(() => {
    if (sumiu) tirar();
  }, [sumiu, tirar]);

  const comOCofreAberto = (d: Depois, fazer: () => void) => {
    if (aberto) return fazer();
    setDepois(d);
    campoDaSenha.current?.focus();
  };
  const abrirLogin = (id: string) => comOCofreAberto({ abrir: id }, () => abrirPainel(id));
  const novoLogin = () => comOCofreAberto("novo", () => setJanela({ tipo: "novo" }));
  const copiar = (l: LoginNaTela) => {
    if (!l.conteudo) return;
    void copiarSegredo(l.conteudo.senha, "Senha copiada.").then((foi) => foi && api.marcarCopia(l.id));
  };
  const fecharJanela = () => setJanela(null);
  const limpar = () => {
    setBusca("");
    setFiltro("todos");
  };

  if (api.carregando) return <PageSkeleton withHeader={false} />;
  if (api.erro) {
    return (
      <EmptyState
        icon={CloudOff}
        title="Não deu para abrir os logins. Eles precisam de internet."
        action={
          <Button type="button" variant="outline" onClick={() => void api.recarregar()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }

  const janelas = (
    <>
      <Cortina />
      {janela?.tipo === "criar" && <JanelaCriarCofre onFechar={fecharJanela} criarCofre={api.criarCofre} />}
      {cofre && janela?.tipo === "recuperar" && (
        <JanelaRecuperar onFechar={fecharJanela} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} onApagar={() => setJanela({ tipo: "apagar" })} />
      )}
      {cofre && janela?.tipo === "apagar" && <JanelaApagarCofre onFechar={fecharJanela} quantos={logins.length} apagarCofre={api.apagarCofre} />}
      {cofre && sessao && janela?.tipo === "trocar" && <JanelaTrocarSenha onFechar={fecharJanela} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} />}
      {cofre && sessao && janela?.tipo === "outro" && <JanelaOutroCodigo onFechar={fecharJanela} usarCofre={api.usarCofre} mudarCofre={api.mudarCofre} />}
      {aberto && (janela?.tipo === "novo" || janela?.tipo === "editar") && (
        <JanelaLogin
          key={janela.tipo === "editar" ? janela.id : "novo"}
          login={janela.tipo === "editar" ? logins.find((l) => l.id === janela.id) : undefined}
          logins={logins}
          criar={api.criar}
          salvar={api.salvar}
          onFechar={fecharJanela}
          onSalvo={() => {
            // O novo aparece na lista, mesmo com uma busca aberta.
            if (janela.tipo === "novo") limpar();
            fecharJanela();
          }}
        />
      )}
    </>
  );

  if (!cofre) {
    return (
      <>
        <EmptyState
          icon={KeyRound}
          title="Crie o cofre para guardar os seus logins"
          description="As senhas são cifradas no aparelho antes de salvar. Só a senha do cofre abre."
          action={
            <Button type="button" onClick={() => setJanela({ tipo: "criar" })}>
              Criar o cofre
            </Button>
          }
        />
        {janelas}
      </>
    );
  }

  return (
    <div className="space-y-4">
      <BarraDoCofre
        usarCofre={api.usarCofre}
        campo={campoDaSenha}
        onEsqueci={() => setJanela({ tipo: "recuperar" })}
        onAcao={(tipo) => setJanela({ tipo })}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          aria-label="Buscar logins"
          placeholder={aberto ? "Buscar por nome, site ou conta" : "Buscar por nome ou site"}
          autoComplete="off"
          // No celular ocupa a linha com o "+", e os filtros ficam embaixo.
          className="min-w-0 flex-1 rounded-full px-4 max-sm:basis-2/3 sm:max-w-[340px]"
        />
        <SegmentedControl
          className="max-sm:order-last"
          aria-label="Quais logins"
          value={filtroQueVale}
          onChange={setFiltro}
          options={[
            { value: "todos", label: "Todos" },
            { value: "favoritos", label: "Favoritos" },
            ...(paraRevisar.size > 0 ? [{ value: "revisar" as const, label: `Para revisar · ${paraRevisar.size}` }] : []),
          ]}
        />
        <Button type="button" className="max-sm:w-10 max-sm:px-0 sm:ml-auto" onClick={novoLogin}>
          <Plus /> <span className="max-sm:sr-only">Novo login</span>
        </Button>
      </div>
      <div className={cn(selecionado && largo && "grid grid-cols-[minmax(0,1fr)_360px] items-start gap-4")}>
        {logins.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title="Nenhum login ainda"
            description="Comece pelos que você mais usa."
            action={
              <Button type="button" variant="outline" onClick={novoLogin}>
                Guardar o primeiro
              </Button>
            }
          />
        ) : visiveis.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="Nenhum login encontrado"
            action={
              <Button type="button" variant="outline" onClick={limpar}>
                Limpar busca
              </Button>
            }
          />
        ) : (
          <ListaDeLogins
            logins={visiveis}
            avisos={paraRevisar}
            aberto={aberto}
            selecionado={selecionado?.id ?? null}
            onAbrir={abrirLogin}
            onCopiar={copiar}
          />
        )}
        {selecionado && (
          <PainelDoLogin
            login={selecionado}
            aviso={paraRevisar.get(selecionado.id)}
            largo={largo}
            api={api}
            onEditar={() => setJanela({ tipo: "editar", id: selecionado.id })}
            onFechar={painel.fechar}
          />
        )}
      </div>
      {janelas}
    </div>
  );
};

export default LoginsPage;
