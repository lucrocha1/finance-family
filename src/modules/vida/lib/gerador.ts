import { PALAVRAS } from "./palavras";

// Gera senhas no aparelho, com o sorteio do navegador próprio para isso.

const MAIUSCULAS = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const MINUSCULAS = "abcdefghijkmnopqrstuvwxyz";
const NUMEROS = "23456789";
const SIMBOLOS = "-_!@#$%*";
const TODOS = MAIUSCULAS + MINUSCULAS + NUMEROS + SIMBOLOS;
const TAMANHO = 20;

/** Inteiro de 0 a n-1. Descarta a sobra do fim: um resto de divisão direto favoreceria os primeiros. */
export function sortear(n: number): number {
  const limite = 2 ** 32 - (2 ** 32 % n);
  const [x] = crypto.getRandomValues(new Uint32Array(1));
  return x < limite ? x % n : sortear(n);
}
const um = <T>(de: ArrayLike<T>): T => de[sortear(de.length)];

/** Quatro palavras e um número: boa de lembrar e de digitar na TV. Ex.: varanda-Pinho-83-sereno-lagoa. */
export function gerarPalavras(): string {
  const palavras = Array.from({ length: 4 }, () => um(PALAVRAS));
  const i = sortear(4);
  palavras[i] = palavras[i][0].toUpperCase() + palavras[i].slice(1);
  return [palavras[0], palavras[1], String(10 + sortear(90)), palavras[2], palavras[3]].join("-");
}

/** Vinte caracteres com maiúscula, minúscula, número e símbolo, sem os que se confundem (I, l, O, 0, 1). */
export function gerarCaracteres(): string {
  const letras = [um(MAIUSCULAS), um(MINUSCULAS), um(NUMEROS), um(SIMBOLOS)];
  while (letras.length < TAMANHO) letras.push(um(TODOS));
  // Embaralha para as quatro garantidas não ficarem sempre no começo.
  for (let i = letras.length - 1; i > 0; i -= 1) {
    const j = sortear(i + 1);
    [letras[i], letras[j]] = [letras[j], letras[i]];
  }
  return letras.join("");
}
