import { toast } from "@/components/ui/sonner";

// Copia uma senha e, 30 segundos depois, tenta tirá-la da área de transferência. O navegador só deixa com a
// página em foco, e o Safari só dentro de um toque; como o normal é a pessoa estar no site, colando, a
// limpeza espera a volta ao Flow. Sem ler a área de transferência (o navegador pediria permissão) não dá para
// saber se ainda é a senha que está lá: por isso o limite de 5 minutos.

const LIMPA_DEPOIS_DE = 30_000;
const DESISTE_DEPOIS_DE = 5 * 60_000;
const VOLTAS = [
  ["focus", () => window],
  ["click", () => window],
  ["touchend", () => window],
  ["visibilitychange", () => document],
] as const;

type Pendente = { copiadoEm: number; timer: number };
let pendente: Pendente | null = null;

function largar() {
  if (!pendente) return;
  window.clearTimeout(pendente.timer);
  for (const [nome, alvo] of VOLTAS) alvo().removeEventListener(nome, aoVoltar);
  document.removeEventListener("copy", largar);
  document.removeEventListener("cut", largar);
  pendente = null;
}

async function limpar() {
  const atual = pendente;
  if (!atual) return;
  const passou = Date.now() - atual.copiadoEm;
  if (passou > DESISTE_DEPOIS_DE) return largar();
  if (passou < LIMPA_DEPOIS_DE) return;
  try {
    await navigator.clipboard.writeText("");
    if (pendente === atual) largar();
  } catch {
    // Sem foco ou fora de um toque: fica para a próxima volta.
  }
}

function aoVoltar(e: Event) {
  // O toque no botão de copiar vai pôr outra senha lá: não apagar por cima.
  if (e.target instanceof Element && e.target.closest("[data-copiar]")) return;
  void limpar();
}

function armar() {
  largar();
  pendente = { copiadoEm: Date.now(), timer: window.setTimeout(() => void limpar(), LIMPA_DEPOIS_DE) };
  for (const [nome, alvo] of VOLTAS) alvo().addEventListener(nome, aoVoltar);
  document.addEventListener("copy", largar);
  document.addEventListener("cut", largar);
}

// O writeText é chamado antes de qualquer espera: o Safari só aceita dentro do toque.
async function escrever(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

/** Para senha e código. O botão que chama leva `data-copiar`. */
export async function copiarSegredo(texto: string, aviso: string): Promise<boolean> {
  if (!(await escrever(texto))) {
    toast.error("Não deu para copiar. Deixe à mostra e copie à mão.");
    return false;
  }
  armar();
  toast.success(aviso, { description: "Sai da área de transferência em 30 segundos, quando o aparelho deixa." });
  return true;
}

/** Para o que não é segredo (a conta). */
export async function copiarComum(texto: string, aviso: string): Promise<boolean> {
  if (!(await escrever(texto))) {
    toast.error("Não deu para copiar.");
    return false;
  }
  largar();
  toast.success(aviso);
  return true;
}
