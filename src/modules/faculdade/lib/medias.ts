import type { Avaliacao } from "./tipos";

const APROVACAO = 5;
// Falta menor que meio ponto de peso não é falta: três provas de 33,33% contam como 100%.
const SOBRA_DE_PESO = 0.5;

const umaCasa = (n: number) => Math.round(n * 10 + 1e-9) / 10;
const duasCasas = (n: number) => Math.round(n * 100) / 100;
// Quem decide é a média sem arredondar; a folga é para os pesos quebrados não tirarem um 5,0.
const passa = (media: number) => media >= APROVACAO - 1e-9;

export function lerDecimal(texto: string): number | null {
  const limpo = texto.trim();
  return /^\d+([.,]\d+)?$/.test(limpo) ? Number(limpo.replace(",", ".")) : null;
}

export function pesoSomado(avs: Pick<Avaliacao, "weight">[]): number {
  return duasCasas(avs.reduce((soma, a) => soma + a.weight, 0));
}

const lancadas = (avs: Pick<Avaliacao, "weight" | "grade">[]) =>
  avs.filter((a): a is { weight: number; grade: number } => a.grade !== null);

const pontos = (avs: { weight: number; grade: number }[]) => avs.reduce((soma, a) => soma + a.weight * a.grade, 0);

// Pela soma dos pesos, e não por 100: vale para a média parcial e para as três provas de 33,33%.
const mediaExata = (avs: { weight: number; grade: number }[]) => pontos(avs) / pesoSomado(avs);

// A que não passa nunca aparece como 5,0: 4,95 é 4,9.
function paraMostrar(exata: number): number {
  const n = umaCasa(exata);
  return !passa(exata) && n >= APROVACAO ? APROVACAO - 0.1 : n;
}

export function mediaAteAgora(avs: Pick<Avaliacao, "weight" | "grade">[]): number | null {
  const comNota = lancadas(avs);
  return comNota.length ? paraMostrar(mediaExata(comNota)) : null;
}

export type OQueFalta =
  | { tipo: "tirar"; nota: number }
  | { tipo: "passou" }
  | { tipo: "recuperacao" }
  | { tipo: "fechou"; media: number; passa: boolean };

// O peso ainda não cadastrado conta como sem nota. Com tudo cadastrado, a conta é sobre a soma (três de 33,33%).
export function precisaTirar(avs: Pick<Avaliacao, "weight" | "grade">[]): OQueFalta {
  const comNota = lancadas(avs);
  const cadastrado = pesoSomado(avs);
  const total = duasCasas(100 - cadastrado) < SOBRA_DE_PESO ? cadastrado : 100;
  const semNota = duasCasas(total - pesoSomado(comNota));
  if (semNota < SOBRA_DE_PESO) {
    const final = mediaExata(comNota);
    return { tipo: "fechou", media: paraMostrar(final), passa: passa(final) };
  }
  // Para cima na primeira casa; a folga é para 4,0000000001 não virar 4,1.
  const nota = Math.ceil(((APROVACAO * total - pontos(comNota)) / semNota) * 10 - 1e-9) / 10;
  if (nota <= 0) return { tipo: "passou" };
  return nota > 10 ? { tipo: "recuperacao" } : { tipo: "tirar", nota };
}

export type Simulacao =
  | { tipo: "fecha"; media: number; passa: boolean }
  | { tipo: "falta-nota" }
  | { tipo: "falta-peso"; peso: number };

// O "e se": preenche só o que não tem nota, sem gravar. Peso por cadastrar vem antes de nota por digitar.
export function simular(
  avs: Pick<Avaliacao, "id" | "weight" | "grade">[],
  eSe: ReadonlyMap<string, number>,
): Simulacao {
  const semCadastro = duasCasas(100 - pesoSomado(avs));
  if (semCadastro >= SOBRA_DE_PESO) return { tipo: "falta-peso", peso: semCadastro };
  const preenchidas = lancadas(avs.map((a) => ({ weight: a.weight, grade: a.grade ?? eSe.get(a.id) ?? null })));
  if (preenchidas.length < avs.length) return { tipo: "falta-nota" };
  const final = mediaExata(preenchidas);
  return { tipo: "fecha", media: paraMostrar(final), passa: passa(final) };
}
