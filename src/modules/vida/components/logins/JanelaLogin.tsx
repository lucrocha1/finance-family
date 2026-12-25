import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { format } from "date-fns";
import { Copy, Eye, EyeOff, Star } from "lucide-react";

import { SegmentedControl } from "@/components/base/SegmentedControl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { Textarea } from "@/components/ui/textarea";
import { useAoEsconder } from "../../hooks/useAoEsconder";
import { avisarEFicar, useAvisoSeSumir } from "../../hooks/useAvisoSeSumir";
import type { UseLogins } from "../../hooks/useLogins";
import type { JeitoDeEntrar } from "../../lib/cofre";
import { copiarSegredo } from "../../lib/copiar";
import { gerarCaracteres, gerarPalavras } from "../../lib/gerador";
import { montarConteudo, situacaoDaSenha, type CamposDoLogin, type LoginNaTela, type ProblemasDoLogin } from "../../lib/logins";
import { CampoSecreto } from "./CampoSecreto";
import { Janela, Pergunta } from "./Janela";

type Formulario = CamposDoLogin & { favorito: boolean };
type TipoDeSenha = "palavras" | "caracteres";

const VAZIO: Formulario = { nome: "", site: "", conta: "", entra: "senha", senha: "", duasEtapas: "", deQuem: "", notas: "", favorito: false };
const doLogin = (l: LoginNaTela | undefined): Formulario => {
  if (!l?.conteudo) return VAZIO;
  const { nome, site, conta, entra, senha, duasEtapas, deQuem, notas } = l.conteudo;
  return { nome, site: site ?? "", conta, entra, senha, duasEtapas, deQuem, notas, favorito: l.favorito };
};
const ENTRA: { value: JeitoDeEntrar; label: string }[] = [
  { value: "senha", label: "Senha" },
  { value: "google", label: "Google" },
  { value: "apple", label: "Apple" },
  { value: "outro", label: "Outro" },
];
const GERAR: Record<TipoDeSenha, () => string> = { palavras: gerarPalavras, caracteres: gerarCaracteres };
const PERDIDO = "O login que você estava preenchendo não foi salvo.";
const ROTULO = "block text-xs font-medium text-muted-foreground";

const Campo = ({ rotulo, erro, dica, children }: { rotulo: string; erro?: string; dica?: string; children: (id: string, texto?: string) => ReactNode }) => {
  const id = useId();
  const texto = erro || dica ? `${id}-texto` : undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={ROTULO}>
        {rotulo}
      </label>
      {children(id, texto)}
      {texto && (
        <p id={texto} role={erro ? "alert" : undefined} className={`text-xs ${erro ? "text-destructive" : "text-muted-foreground"}`}>
          {erro || dica}
        </p>
      )}
    </div>
  );
};

// Novo login e editar. Montada só quando abre: fechou ou trancou, o que foi digitado some da memória.
export const JanelaLogin = ({
  login,
  logins,
  criar,
  salvar,
  onSalvo,
  onFechar,
}: {
  /** O login como está agora no banco; sem ele, é um novo. */
  login?: LoginNaTela;
  logins: LoginNaTela[];
  criar: UseLogins["criar"];
  salvar: UseLogins["salvar"];
  onSalvo: () => void;
  onFechar: () => void;
}) => {
  // De onde o formulário saiu: uma releitura com ele aberto não muda o que foi digitado.
  const [base] = useState(login);
  const [inicial] = useState(() => doLogin(login));
  // Um por formulário, não por tentativa: se a resposta se perder, salvar de novo não cria outro.
  const [idNovo] = useState(() => crypto.randomUUID());
  const [f, setF] = useState(inicial);
  const [problemas, setProblemas] = useState<ProblemasDoLogin>({});
  const [mostrar, setMostrar] = useState(!base);
  const [tipo, setTipo] = useState<TipoDeSenha>("palavras");
  const [gerada, setGerada] = useState<string | null>(null);
  const [conflito, setConflito] = useState(false);
  const [perguntando, setPerguntando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const ocupado = useRef(false);
  const formulario = useRef<HTMLFormElement>(null);
  useAoEsconder(() => setMostrar(false));

  const mudar = (campos: Partial<Formulario>) => {
    setF((x) => ({ ...x, ...campos }));
    setProblemas((p) => {
      const resto = { ...p };
      for (const k of Object.keys(campos)) delete resto[k as keyof ProblemasDoLogin];
      return resto;
    });
  };
  const gerar = (t: TipoDeSenha) => {
    const senha = GERAR[t]();
    setGerada(senha);
    setMostrar(true);
    mudar({ senha });
  };
  const trocarTipo = (t: TipoDeSenha) => {
    setTipo(t);
    // Só troca a senha se ela saiu do gerador: a digitada fica.
    if (gerada && f.senha === gerada) gerar(t);
  };

  const sujo = JSON.stringify(f) !== JSON.stringify(inicial);
  // Ele pode já ter usado no site a senha que só estava aqui.
  const saida = useAvisoSeSumir(sujo && !salvando ? PERDIDO : null);
  const descartar = () => {
    saida.decidir();
    onFechar();
  };
  const fechar = () => {
    if (ocupado.current) return;
    if (sujo) setPerguntando(true);
    else onFechar();
  };
  const copiar = () => {
    const salva = f.senha === base?.conteudo?.senha;
    void copiarSegredo(f.senha, salva ? "Senha copiada." : "Senha copiada. Salve o login antes de usar no site.");
  };

  /** `sobre` é o login por cima do qual grava; sem ele, cria um. */
  const gravar = async (sobre: LoginNaTela | undefined) => {
    if (ocupado.current) return;
    const { favorito, ...campos } = f;
    // Sem `sobre` mas com `base`, ele foi excluído em outro aparelho: a senha de antes ainda vale guardar.
    const r = montarConteudo(campos, sobre?.conteudo ?? base?.conteudo ?? null, format(new Date(), "yyyy-MM-dd"));
    if ("problemas" in r) {
      // Já na tela, para levar ao primeiro campo com problema: no celular ele pode estar fora da vista.
      flushSync(() => setProblemas(r.problemas));
      return formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    }
    // O ref, e não o estado: o segundo toque chega antes do próximo desenho.
    ocupado.current = true;
    setSalvando(true);
    const feito = await (sobre ? salvar(sobre.id, sobre.version, r.conteudo, favorito) : criar(idNovo, r.conteudo, favorito));
    ocupado.current = false;
    if (feito === "ok") toast.success("Login salvo.");
    if (saida.sumiu()) {
      if (feito !== "ok") avisarEFicar(PERDIDO);
      return;
    }
    setSalvando(false);
    if (feito === "conflito") setConflito(true);
    if (feito !== "ok") return;
    saida.decidir();
    onSalvo();
  };

  const situacao = f.entra === "senha" ? situacaoDaSenha(f.senha, f.nome, f.conta, logins.filter((l) => l.id !== base?.id)) : null;
  const semNavegador = { autoComplete: "off", autoCorrect: "off", spellCheck: false, "data-1p-ignore": "", "data-lpignore": "true", "data-gramm": "false" };

  return (
    <>
      <Janela
        titulo={base ? "Editar login" : "Novo login"}
        descricao="A conta, a senha e as notas são cifradas no aparelho antes de salvar."
        escondida={perguntando}
        cheia
        onFechar={fechar}
      >
        <form
          ref={formulario}
          autoComplete="off"
          noValidate
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (!conflito) void gravar(base);
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Nome" erro={problemas.nome}>
              {(id, texto) => (
                <Input
                  id={id}
                  aria-describedby={texto}
                  aria-invalid={!!problemas.nome}
                  value={f.nome}
                  autoFocus={!base}
                  onChange={(e) => mudar({ nome: e.target.value })}
                  {...semNavegador}
                />
              )}
            </Campo>
            <Campo rotulo="Site" erro={problemas.site}>
              {(id, texto) => (
                <Input
                  id={id}
                  aria-describedby={texto}
                  aria-invalid={!!problemas.site}
                  value={f.site}
                  inputMode="url"
                  autoCapitalize="none"
                  placeholder="netflix.com"
                  onChange={(e) => mudar({ site: e.target.value })}
                  {...semNavegador}
                />
              )}
            </Campo>
          </div>
          <Campo rotulo="Conta" erro={problemas.conta} dica="E-mail, usuário ou CPF: o que você digita para entrar.">
            {(id, texto) => (
              <Input
                id={id}
                aria-describedby={texto}
                aria-invalid={!!problemas.conta}
                value={f.conta}
                autoCapitalize="none"
                onChange={(e) => mudar({ conta: e.target.value })}
                {...semNavegador}
              />
            )}
          </Campo>
          <div className="space-y-1.5">
            <p className={ROTULO}>Como entra</p>
            <SegmentedControl aria-label="Como entra" value={f.entra} onChange={(entra) => mudar({ entra })} options={ENTRA} />
          </div>
          {f.entra === "senha" && (
            <div className="glass-inner space-y-3 p-3.5">
              <Campo rotulo="Senha" erro={problemas.senha}>
                {(id, texto) => (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative min-w-0 flex-1 basis-56">
                      <CampoSecreto
                        id={id}
                        aria-describedby={texto}
                        aria-invalid={!!problemas.senha}
                        mostrar={mostrar}
                        value={f.senha}
                        onChange={(e) => mudar({ senha: e.target.value })}
                        className="pr-20"
                      />
                      <div className="absolute inset-y-0 right-1 flex items-center">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground"
                          aria-label={mostrar ? "Esconder a senha digitada" : "Ver a senha digitada"}
                          onClick={() => setMostrar(!mostrar)}
                        >
                          {mostrar ? <EyeOff /> : <Eye />}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          data-copiar=""
                          disabled={!f.senha}
                          className="h-8 w-8 text-muted-foreground"
                          aria-label="Copiar a senha digitada"
                          onClick={copiar}
                        >
                          <Copy />
                        </Button>
                      </div>
                    </div>
                    <Button type="button" variant="outline" onClick={() => gerar(tipo)}>
                      {gerada && f.senha === gerada ? "Gerar outra" : "Gerar senha"}
                    </Button>
                  </div>
                )}
              </Campo>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SegmentedControl
                  size="sm"
                  aria-label="Tipo de senha a gerar"
                  value={tipo}
                  onChange={trocarTipo}
                  options={[
                    { value: "palavras", label: "Palavras" },
                    { value: "caracteres", label: "Letras e números" },
                  ]}
                />
                {situacao && <p className={`text-xs ${situacao.ok ? "text-success" : "text-warning"}`}>{situacao.texto}</p>}
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Código de duas etapas (opcional)" erro={problemas.duasEtapas}>
              {(id, texto) => (
                <Input
                  id={id}
                  aria-describedby={texto}
                  aria-invalid={!!problemas.duasEtapas}
                  value={f.duasEtapas}
                  placeholder="Onde chega: SMS, app…"
                  onChange={(e) => mudar({ duasEtapas: e.target.value })}
                  {...semNavegador}
                />
              )}
            </Campo>
            <Campo rotulo="De quem é a conta (opcional)" erro={problemas.deQuem}>
              {(id, texto) => (
                <Input
                  id={id}
                  aria-describedby={texto}
                  aria-invalid={!!problemas.deQuem}
                  value={f.deQuem}
                  placeholder="Minha"
                  onChange={(e) => mudar({ deQuem: e.target.value })}
                  {...semNavegador}
                />
              )}
            </Campo>
          </div>
          <Campo rotulo="Notas secretas (opcional)" erro={problemas.notas}>
            {(id, texto) => (
              <Textarea
                id={id}
                aria-describedby={texto}
                aria-invalid={!!problemas.notas}
                value={f.notas}
                rows={3}
                placeholder="Códigos de reserva, PIN, resposta de segurança"
                onChange={(e) => mudar({ notas: e.target.value })}
                {...semNavegador}
              />
            )}
          </Campo>
          {conflito && (
            <div role="alert" className="glass-inner space-y-3 p-3.5 text-sm">
              <p className="text-warning">
                {login
                  ? "Este login mudou em outro aparelho desde que você abriu aqui. Nada foi salvo ainda."
                  : "Este login foi excluído em outro aparelho desde que você abriu aqui. Nada foi salvo ainda."}
              </p>
              <div className="flex flex-wrap gap-2">
                {/* Espera a versão nova abrir: a senha dela vira a anterior. */}
                <Button type="button" size="sm" disabled={salvando || (!!login && !login.conteudo && !login.falhou)} onClick={() => void gravar(login)}>
                  {login ? "Salvar por cima" : "Salvar como novo"}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={salvando} onClick={descartar}>
                  {login ? "Descartar e ver o atual" : "Descartar"}
                </Button>
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="button" variant="ghost" className="-ml-4" aria-pressed={f.favorito} onClick={() => mudar({ favorito: !f.favorito })}>
              <Star className={f.favorito ? "fill-current" : "text-muted-foreground"} /> Favorito
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={fechar}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando || conflito}>
                {salvando ? "Salvando…" : "Salvar login"}
              </Button>
            </div>
          </div>
        </form>
      </Janela>
      {perguntando && (
        <Pergunta
          titulo="Descartar o que mudou?"
          texto="O que você digitou ainda não foi salvo."
          acao="Descartar"
          onVoltar={() => setPerguntando(false)}
          onConfirmar={descartar}
        />
      )}
    </>
  );
};
