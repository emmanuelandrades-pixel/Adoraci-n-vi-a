import { AcordePosicionado, Cancion, Linea, Seccion, TipoSeccion, Version } from "@/types/cancion";
import { transponerAcorde } from "@/lib/utils/transposicion";
import { aplicarRepeticiones, extraerRepeticion } from "@/lib/repeticiones";

// ChordPro: el acorde va entre corchetes justo antes de la sílaba donde cae,
// p. ej. "Tu [G]nombre po[D/F#]dría". Es el formato estándar que usan OnSong,
// WorshipTools, Planning Center y la mayoría de sitios de cifrados.

const ETIQUETA_TIPO: Record<TipoSeccion, string> = {
  intro: "Intro",
  verso: "Verso",
  "pre-coro": "Pre-Coro",
  coro: "Coro",
  puente: "Puente",
  "final-coro": "Final Coro",
  outro: "Outro",
  instrumental: "Instrumental",
};

// Entorno ChordPro estándar para cada tipo; el tipo exacto viaja en la etiqueta.
const ENTORNO_TIPO: Record<TipoSeccion, "verse" | "chorus" | "bridge"> = {
  intro: "verse",
  verso: "verse",
  "pre-coro": "verse",
  coro: "chorus",
  puente: "bridge",
  "final-coro": "chorus",
  outro: "verse",
  instrumental: "verse",
};

const ALIAS_TIPO: [RegExp, TipoSeccion][] = [
  [/^(pre[\s-]?coro|pre[\s-]?chorus)$/, "pre-coro"],
  [/^(final[\s-]?coro|final[\s-]?chorus|coro[\s-]?final)$/, "final-coro"],
  [/^(coro|chorus|estribillo)$/, "coro"],
  [/^(verso|verse|estrofa)$/, "verso"],
  [/^(puente|bridge)$/, "puente"],
  [/^intro$/, "intro"],
  [/^(outro|final|tag|cierre)$/, "outro"],
  [/^(instrumental|interludio|interlude)$/, "instrumental"],
];

export function etiquetaSeccion(s: Pick<Seccion, "tipo" | "numero">): string {
  const base = ETIQUETA_TIPO[s.tipo] ?? s.tipo;
  return s.numero ? `${base} ${s.numero}` : base;
}

export function tipoDesdeEtiqueta(etiqueta: string): { tipo: TipoSeccion; numero: number | null } | null {
  const m = etiqueta.trim().toLowerCase().match(/^(.*?)\s*(\d+)?$/);
  if (!m) return null;
  const nombre = m[1].trim();
  for (const [re, tipo] of ALIAS_TIPO) {
    if (re.test(nombre)) return { tipo, numero: m[2] ? parseInt(m[2], 10) : null };
  }
  return null;
}

// ── Línea ↔ ChordPro ─────────────────────────────────────────────────────────

export function lineaAChordPro(linea: Linea, nombreAcorde: (a: string) => string = (a) => a): string {
  const acordes = [...linea.acordes].sort((a, b) => a.pos - b.pos);
  const largo = Math.max(linea.texto.length, ...acordes.map((a) => a.pos));
  const texto = linea.texto.padEnd(largo, " ");
  let out = "";
  let i = 0;
  for (const a of acordes) {
    out += texto.slice(i, a.pos) + `[${nombreAcorde(a.acorde)}]`;
    i = a.pos;
  }
  return (out + texto.slice(i)).replace(/\s+$/, "");
}

export function chordProALinea(fila: string): Linea {
  const acordes: AcordePosicionado[] = [];
  let texto = "";
  const re = /\[([^\]]*)\]/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(fila))) {
    texto += fila.slice(ultimo, m.index);
    const acorde = m[1].trim();
    if (acorde) acordes.push({ acorde, pos: texto.length });
    ultimo = m.index + m[0].length;
  }
  texto += fila.slice(ultimo);
  return { texto: texto.replace(/\s+$/, ""), acordes };
}

// ── Canción ↔ ChordPro ───────────────────────────────────────────────────────

export function cancionAChordPro(cancion: Cancion, version: Version, semitonos = 0): string {
  const nombre = (a: string) => transponerAcorde(a, semitonos, version.tonalidad);
  const filas: string[] = [`{title: ${cancion.titulo}}`];
  if (cancion.artista) filas.push(`{artist: ${cancion.artista}}`);
  if (cancion.autor) filas.push(`{composer: ${cancion.autor}}`);
  if (version.tonalidad) filas.push(`{key: ${nombre(version.tonalidad)}}`);
  if (version.bpm > 0) filas.push(`{tempo: ${version.bpm}}`);
  if (version.compas) filas.push(`{time: ${version.compas}}`);

  for (const s of version.secciones) {
    const entorno = ENTORNO_TIPO[s.tipo] ?? "verse";
    filas.push("", `{start_of_${entorno}: ${etiquetaSeccion(s)}}`);
    for (const l of s.lineas) filas.push(lineaAChordPro(l, nombre));
    filas.push(`{end_of_${entorno}}`);
  }
  return filas.join("\n") + "\n";
}

export interface CancionChordPro {
  titulo: string;
  artista: string;
  autor: string;
  tonalidad: string;
  bpm: number;
  compas: string;
  secciones: Seccion[];
}

const ENTORNO_A_TIPO: Record<string, TipoSeccion> = { verse: "verso", chorus: "coro", bridge: "puente" };

// Acordes sueltos tipo "G", "C#m7", "D/F#", "Bbmaj7", "Asus4", "F4", "E7b9".
const RE_ACORDE = /^\(?[A-G][#b]?(?:maj|min|m|M|dim|aug|sus|add|°|º|\+)?\d*(?:(?:sus|add|maj|b|#)\d+)*(?:\/[A-G][#b]?)?\)?$/;
// Marcas que suelen acompañar a los acordes y no son letra.
const RE_RUIDO = /^(?:\||\/|-|–|x\d+|\(x\d+\)|N\.?C\.?)$/i;

export function esAcorde(t: string): boolean {
  return RE_ACORDE.test(t);
}

// Línea formada solo por acordes (formato "acordes sobre la letra").
function esLineaDeAcordes(fila: string): boolean {
  if (fila.includes("[") || fila.includes("{")) return false;
  const t = fila.trim().split(/\s+/).filter(Boolean);
  return t.some(esAcorde) && t.every((x) => esAcorde(x) || RE_RUIDO.test(x));
}

// Separa la marca de repetición de una etiqueta: "Coro (x2):" → "Coro", 2.
function etiquetaYVeces(etiqueta: string): { etiqueta: string; veces: number } {
  const limpia = etiqueta.trim().replace(/\s*:\s*$/, "");
  const rep = extraerRepeticion(limpia);
  return rep ? { etiqueta: rep.texto, veces: rep.veces } : { etiqueta: limpia, veces: 0 };
}

// Encabezados como "Coro:", "[CORO]", "VERSO 1", "Pre-coro (x2)", "Coro x2:".
function encabezado(fila: string): { tipo: TipoSeccion; numero: number | null; veces: number } | null {
  const { etiqueta, veces } = etiquetaYVeces(fila);
  const m = etiqueta.match(/^\[?\s*([^[\]:{}]+?)\s*\]?\s*:?\s*(?:\(.*\))?$/);
  if (!m || esAcorde(m[1].trim())) return null;
  const t = tipoDesdeEtiqueta(m[1]);
  return t ? { ...t, veces } : null;
}

// Progresión sin letra; un "x2" al final queda como texto para que
// aplicarRepeticiones la rodee con barras.
function lineaSoloAcordes(fila: string): Linea {
  const rep = extraerRepeticion(fila);
  return { texto: rep ? `x${rep.veces}` : "", acordes: acordesDeColumnas(fila) };
}

function acordesDeColumnas(fila: string): AcordePosicionado[] {
  const res: AcordePosicionado[] = [];
  for (const m of fila.matchAll(/\S+/g)) {
    if (esAcorde(m[0])) res.push({ acorde: m[0].replace(/^\(|\)$/g, ""), pos: m.index! });
  }
  return res;
}

// Lee una canción escrita en ChordPro, en "acordes sobre la letra" o en una
// mezcla de ambos. Las secciones se marcan con directivas ChordPro
// ({start_of_chorus: Coro}) o con encabezados como "Coro:" o "[VERSO 1]".
export function chordProACancion(fuente: string): CancionChordPro {
  const res: CancionChordPro = { titulo: "", artista: "", autor: "", tonalidad: "", bpm: 0, compas: "4/4", secciones: [] };
  let actual: Seccion | null = null;
  let implicita = false;
  // Secciones marcadas para repetirse completas ("Coro (x2)").
  const vecesSeccion = new Map<Seccion, number>();
  const nueva = (tipo: TipoSeccion, numero: number | null, veces = 0): Seccion => {
    const s: Seccion = { id: `s${String(res.secciones.length + 1).padStart(3, "0")}`, tipo, numero, lineas: [] };
    res.secciones.push(s);
    if (veces >= 2) vecesSeccion.set(s, veces);
    implicita = false;
    return s;
  };

  const filas = fuente.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n").map((f) => f.replace(/\s+$/, ""));
  for (let i = 0; i < filas.length; i++) {
    const fila = filas[i];
    if (fila.trimStart().startsWith("#")) continue;

    const dir = fila.trim().match(/^\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}$/);
    if (dir) {
      const clave = dir[1].toLowerCase();
      const valor = (dir[2] ?? "").trim();
      const inicio = clave.match(/^(?:start_of_|so)(\w+)$/);
      if (inicio) {
        const entorno = { c: "chorus", v: "verse", b: "bridge" }[inicio[1]] ?? inicio[1];
        const { etiqueta, veces } = etiquetaYVeces(valor);
        const desdeEtiqueta = etiqueta ? tipoDesdeEtiqueta(etiqueta) : null;
        actual = desdeEtiqueta
          ? nueva(desdeEtiqueta.tipo, desdeEtiqueta.numero, veces)
          : nueva(ENTORNO_A_TIPO[entorno] ?? tipoDesdeEtiqueta(entorno)?.tipo ?? "verso", null, veces);
      } else if (/^(?:end_of_\w+|eo[cvb])$/.test(clave)) {
        actual = null;
      } else if (clave === "title" || clave === "t") res.titulo = valor;
      else if (clave === "artist") res.artista = valor;
      else if (clave === "composer") res.autor = valor;
      else if (clave === "key") res.tonalidad = valor;
      else if (clave === "tempo") res.bpm = parseInt(valor, 10) || 0;
      else if (clave === "time") res.compas = valor || "4/4";
      else if ((clave === "comment" || clave === "c") && tipoDesdeEtiqueta(valor)) {
        const t = tipoDesdeEtiqueta(valor)!;
        actual = nueva(t.tipo, t.numero);
      }
      continue;
    }

    if (fila.trim() === "") {
      // Dentro de una sección declarada la línea en blanco se conserva;
      // en una sección implícita (sin encabezado) la cierra.
      if (actual && implicita) actual = null;
      else if (actual) actual.lineas.push({ texto: "", acordes: [] });
      continue;
    }

    const enc = encabezado(fila);
    if (enc) {
      actual = nueva(enc.tipo, enc.numero, enc.veces);
      continue;
    }

    // "INTRO: E  B  C#m  A" — encabezado y acordes en la misma línea.
    const encEnLinea = fila.match(/^\s*\[?([^[\]:{}]+?)\]?\s*:\s*(.+)$/);
    const etqEnLinea = encEnLinea ? etiquetaYVeces(encEnLinea[1]) : null;
    if (encEnLinea && etqEnLinea && tipoDesdeEtiqueta(etqEnLinea.etiqueta) && esLineaDeAcordes(encEnLinea[2])) {
      const t = tipoDesdeEtiqueta(etqEnLinea.etiqueta)!;
      actual = nueva(t.tipo, t.numero, etqEnLinea.veces);
      actual.lineas.push(lineaSoloAcordes(encEnLinea[2]));
      continue;
    }

    if (!actual) {
      actual = nueva("verso", null);
      implicita = true;
    }

    if (esLineaDeAcordes(fila)) {
      const acordes = acordesDeColumnas(fila);
      const sig = filas[i + 1];
      const sigEsLetra = sig !== undefined && sig.trim() !== "" && !sig.includes("[") && !sig.trim().startsWith("{")
        && !esLineaDeAcordes(sig) && !encabezado(sig);
      const rep = extraerRepeticion(fila);
      if (sigEsLetra) {
        // "G  D  x2" sobre la letra: se repite esa línea.
        actual.lineas.push({ texto: rep ? `${sig} x${rep.veces}` : sig, acordes });
        i++;
      } else {
        actual.lineas.push(lineaSoloAcordes(fila));
      }
      continue;
    }

    actual.lineas.push(chordProALinea(fila));
  }

  // Quitar líneas vacías sobrantes al final de cada sección, y secciones vacías.
  for (const s of res.secciones) {
    while (s.lineas.length && s.lineas[s.lineas.length - 1].texto === "" && s.lineas[s.lineas.length - 1].acordes.length === 0) {
      s.lineas.pop();
    }
  }
  res.secciones = res.secciones
    .filter((s) => s.lineas.length > 0)
    .map((s) => aplicarRepeticiones(s, vecesSeccion.get(s) ?? 0));
  res.secciones.forEach((s, i) => { s.id = `s${String(i + 1).padStart(3, "0")}`; });
  return res;
}

// Texto para el editor: encabezados "Coro:" y acordes en línea [G]. Es
// ChordPro simplificado, más fácil de leer y escribir a mano.
export function versionATextoEditor(version: Pick<Version, "secciones">): string {
  return version.secciones
    .map((s) => [`${etiquetaSeccion(s)}:`, ...s.lineas.map((l) => lineaAChordPro(l))].join("\n"))
    .join("\n\n") + "\n";
}
