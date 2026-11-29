import { Linea } from "@/types/cancion";

// Divide una línea en bloques (palabras y espacios), cada uno con los acordes
// que caen sobre él. Cada bloque se dibuja como una columna "acordes arriba,
// texto abajo", de modo que si la línea no cabe, la palabra baja al renglón
// siguiente junto con su acorde (igual que en ChordPro).
//
// Todas las medidas están en caracteres de la letra (fuente monoespaciada).

export interface AcordeEnBloque {
  texto: string;
  off: number; // desde el inicio del bloque
}

export interface BloqueLinea {
  texto: string;
  ancho: number;
  acordes: AcordeEnBloque[];
}

const SEPARACION = 1; // espacio mínimo entre dos acordes

export function dividirLineaEnBloques(
  linea: Linea,
  nombreAcorde: (a: string) => string,
  // Ancho de un carácter de acorde relativo a uno de la letra (los acordes
  // suelen ir en una fuente algo más chica).
  escalaAcorde = 1,
): BloqueLinea[] {
  const acordes = linea.acordes
    .map((a, i) => ({ ...a, i }))
    .sort((a, b) => a.pos - b.pos || a.i - b.i);
  const maxPos = acordes.length ? acordes[acordes.length - 1].pos : -1;
  const base = linea.texto.padEnd(Math.max(linea.texto.length, maxPos + 1), " ");
  if (!base) return [];

  const bloques: (BloqueLinea & { inicio: number; largos: number[] })[] = [];
  for (const m of base.matchAll(/\S+|\s+/g)) {
    bloques.push({ texto: m[0], inicio: m.index!, ancho: m[0].length, acordes: [], largos: [] });
  }

  let k = 0;
  for (const a of acordes) {
    while (k < bloques.length - 1 && a.pos >= bloques[k].inicio + bloques[k].texto.length) k++;
    let destino = k;
    // Un acorde sobre el único espacio entre dos palabras se pasa al inicio de
    // la palabra siguiente: así no abre un hueco en la letra.
    if (bloques[k].texto === " " && k + 1 < bloques.length) destino = k + 1;
    const nombre = nombreAcorde(a.acorde);
    bloques[destino].acordes.push({ texto: nombre, off: Math.max(0, a.pos - bloques[destino].inicio) });
    bloques[destino].largos.push(nombre.length * escalaAcorde);
  }

  // Los espacios sin acordes se pegan a la palabra anterior: así un renglón
  // que baja no empieza con un espacio, y un acorde algo más ancho que su
  // palabra puede ocupar ese espacio sin abrir un hueco en la letra.
  for (let b = bloques.length - 1; b > 0; b--) {
    if (bloques[b].texto.trim() === "" && bloques[b].acordes.length === 0) {
      bloques[b - 1].texto += bloques[b].texto;
      bloques[b - 1].ancho += bloques[b].ancho;
      bloques.splice(b, 1);
    }
  }

  // Recorre la línea evitando que un acorde pise al anterior. Si el choque es
  // con el primer acorde de un bloque, se ensancha el bloque previo (el acorde
  // sigue sobre su sílaba); si es dentro del mismo bloque, se corre el acorde.
  let x = 0;
  let finUltimo = -Infinity;
  for (let b = 0; b < bloques.length; b++) {
    const bloque = bloques[b];
    bloque.acordes.forEach((ac, j) => {
      const falta = finUltimo + SEPARACION - (x + ac.off);
      if (falta > 0) {
        if (j === 0 && b > 0) {
          bloques[b - 1].ancho += falta;
          x += falta;
        } else {
          ac.off += falta;
        }
      }
      finUltimo = x + ac.off + bloque.largos[j];
    });
    const finAcordes = bloque.acordes.reduce((m, ac, j) => Math.max(m, ac.off + bloque.largos[j]), 0);
    bloque.ancho = Math.max(bloque.ancho, finAcordes);
    x += bloque.ancho;
  }

  return bloques.map(({ texto, ancho, acordes }) => ({ texto, ancho, acordes }));
}
