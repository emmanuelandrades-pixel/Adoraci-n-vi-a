import { Linea, Seccion } from "@/types/cancion";

// Repeticiones: "x2", "(x2)", "X 3", "/ x4", "2 veces"… se escriben como barras
// alrededor de lo que se repite: //texto// para 2 veces, ///texto/// para 3.

const MAX_VECES = 8;

// Marca al final del texto. La "x" debe ir sola (precedida de espacio, "(" o
// "/" o al inicio) para no confundirla con una palabra.
const RE_X_FINAL = /(^|[\s(/])\(?\s*[xX×]\s?(\d{1,2})\s*\)?\s*$/;
const RE_VECES_FINAL = /(^|[\s(/])\(?\s*(\d{1,2})\s+veces\s*\)?\s*$/i;

/** Quita una marca de repetición del final del texto. */
export function extraerRepeticion(texto: string): { texto: string; veces: number } | null {
  const m = texto.match(RE_X_FINAL) ?? texto.match(RE_VECES_FINAL);
  if (!m) return null;
  const veces = parseInt(m[2], 10);
  if (!(veces >= 2 && veces <= MAX_VECES)) return null;
  let resto = texto.slice(0, m.index! + m[1].length).replace(/\s+$/, "");
  // Separadores que quedan antes de la marca ("gobierna / x4", "fiel - x2"),
  // salvo el cierre de un bloque ya marcado ("…Jesús// x3").
  if (!/\/\/$/.test(resto)) resto = resto.replace(/[\s/\-–|]+$/, "");
  return { texto: resto, veces };
}

const barras = (veces: number) => "/".repeat(veces);

function finDeLinea(l: Linea): number {
  return Math.max(l.texto.length, ...l.acordes.map((a) => a.pos + a.acorde.length));
}

function conPrefijo(l: Linea, prefijo: string): Linea {
  return { texto: prefijo + l.texto, acordes: l.acordes.map((a) => ({ ...a, pos: a.pos + prefijo.length })) };
}

function conSufijo(l: Linea, sufijo: string): Linea {
  return { texto: l.texto + sufijo, acordes: l.acordes };
}

// En una línea solo de acordes el texto se rellena hasta el último acorde,
// para que las barras de cierre queden después de la progresión.
function rellenada(l: Linea): Linea {
  return l.texto.trim() === "" && l.acordes.length ? { ...l, texto: " ".repeat(finDeLinea(l) + 1) } : l;
}

const tieneContenido = (l: Linea) => l.texto.trim() !== "" || l.acordes.length > 0;

/** Rodea con barras desde la línea `desde` hasta la línea `hasta` (incluidas). */
function envolver(lineas: Linea[], desde: number, hasta: number, veces: number): void {
  const b = barras(veces);
  lineas[desde] = conPrefijo(rellenada(lineas[desde]), b);
  lineas[hasta] = conSufijo(desde === hasta ? lineas[hasta] : rellenada(lineas[hasta]), b);
}

/**
 * Convierte las marcas de repetición de una sección en barras.
 * - Línea que termina en "x2": //línea//.
 * - Línea que es solo "x2" con acordes encima: //progresión//.
 * - Línea que es solo "x2" sin acordes: se aplica a la línea anterior.
 * - Bloque "//… …// x3": pasa a ///… …///.
 * - `vecesSeccion` (de un encabezado "Coro (x2)"): envuelve la sección completa.
 */
export function aplicarRepeticiones(seccion: Seccion, vecesSeccion = 0): Seccion {
  const lineas: Linea[] = [];
  for (const original of seccion.lineas) {
    const rep = extraerRepeticion(original.texto);
    if (!rep) { lineas.push(original); continue; }
    const l: Linea = { texto: rep.texto, acordes: original.acordes };

    if (l.texto.trim() === "" && l.acordes.length === 0) {
      // "x2" suelto: repite la línea anterior con contenido.
      let j = lineas.length - 1;
      while (j >= 0 && !tieneContenido(lineas[j])) j--;
      // Si la línea anterior ya tiene barras se deja como está.
      if (j >= 0 && !/^\s*\/\//.test(lineas[j].texto) && !/\/\/$/.test(lineas[j].texto)) {
        envolver(lineas, j, j, rep.veces);
      }
      continue;
    }

    // "…// x3": el bloque que empieza con "//" más arriba pasa a ///.
    const cierre = l.texto.match(/(\/{2,})$/);
    if (cierre) {
      const n = cierre[1].length;
      const b = barras(rep.veces);
      l.texto = l.texto.slice(0, -n) + b;
      lineas.push(l);
      for (let j = lineas.length - 1; j >= 0; j--) {
        const abre = lineas[j].texto.match(/^(\s*)(\/{2,})/);
        if (abre) {
          const delta = b.length - abre[2].length;
          lineas[j] = {
            texto: abre[1] + b + lineas[j].texto.slice(abre[0].length),
            acordes: lineas[j].acordes.map((a) => ({ ...a, pos: a.pos >= abre[1].length ? a.pos + delta : a.pos })),
          };
          break;
        }
      }
      continue;
    }

    lineas.push(l);
    envolver(lineas, lineas.length - 1, lineas.length - 1, rep.veces);
  }

  if (vecesSeccion >= 2) {
    const primera = lineas.findIndex(tieneContenido);
    let ultima = lineas.length - 1;
    while (ultima >= 0 && !tieneContenido(lineas[ultima])) ultima--;
    if (primera >= 0) envolver(lineas, primera, ultima, vecesSeccion);
  }
  return { ...seccion, lineas };
}

/** ¿La línea tiene letra? (no solo espacios, barras de repetición o guiones). */
export function esLineaDeLetra(texto: string): boolean {
  return /[^\s/|\-–]/.test(texto);
}
