import type { Materia } from "./tipos";

// 30% das aulas do semestre (créditos-aula × 15 h ÷ 2 h), para baixo: na dúvida, o lado seguro.
// A conta é em inteiros (× 45 ÷ 20) para o ponto flutuante não comer uma falta.
export function limiteDeFaltas(m: Pick<Materia, "class_credits" | "absence_limit">): number | null {
  if (m.absence_limit !== null) return m.absence_limit;
  return m.class_credits > 0 ? Math.floor((m.class_credits * 45) / 20) : null;
}

export type ResumoDeFaltas = {
  faltas: number;
  limite: number | null;
  restam: number | null;
  noites: number | null;
  tom: "normal" | "atencao" | "estourou";
  curto: string;
  frase: string;
};

const aulas = (n: number) => `${n} ${n === 1 ? "aula" : "aulas"}`;
const noitesPorExtenso = (n: number) => `${n} ${n === 1 ? "noite" : "noites"}`;

// Só se fala em noites quando toda aula da matéria cai em dia com 2 aulas dela.
const emNoites = ({ slots }: Pick<Materia, "slots">) =>
  slots.length > 0 && slots.every((a) => slots.filter((b) => b.weekday === a.weekday).length === 2);

export function resumoDasFaltas(
  m: Pick<Materia, "class_credits" | "absence_limit" | "slots">,
  faltas: number,
): ResumoDeFaltas {
  const limite = limiteDeFaltas(m);
  const total = faltas === 0 ? "nenhuma" : aulas(faltas);
  if (limite === null) {
    const frase = faltas === 0 ? "Nenhuma falta" : `${faltas} ${faltas === 1 ? "falta" : "faltas"}`;
    return { faltas, limite, restam: null, noites: null, tom: "normal", curto: total, frase };
  }

  const restam = limite - faltas;
  const noites = emNoites(m) ? Math.floor(Math.max(restam, 0) / 2) : null;
  const tom = restam < 0 ? "estourou" : restam * 3 <= limite ? "atencao" : "normal";

  let resto: string;
  let frase: string;
  const soMais = tom === "atencao" ? "só mais " : "";
  if (restam < 0) {
    resto = `passou do limite por ${aulas(-restam)}`;
    frase = `Passou do limite por ${aulas(-restam)}`;
  } else if (restam === 0) {
    resto = "limite atingido";
    frase = "Limite atingido: mais uma falta reprova";
  } else if (noites === null) {
    resto = `${restam === 1 ? "resta" : "restam"} ${restam}`;
    frase = `Dá para faltar ${soMais}${aulas(restam)}`;
  } else if (noites === 0) {
    resto = `resta ${aulas(restam)}`;
    frase = `Só resta ${aulas(restam)}: nenhuma noite inteira`;
  } else {
    resto = `dá para faltar ${noitesPorExtenso(noites)}`;
    frase = `Dá para faltar ${soMais}${noitesPorExtenso(noites)}`;
  }

  return { faltas, limite, restam, noites, tom, curto: `${total} · ${resto}`, frase };
}
