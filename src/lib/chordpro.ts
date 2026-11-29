import { AcordePosicionado, Cancion, Linea, Seccion, TipoSeccion, Version } from "@/types/cancion";
import { transponerAcorde } from "@/lib/utils/transposicion";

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

function tipoDesdeEtiqueta(etiqueta: string): { tipo: TipoSeccion; numero: number | null } | null {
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

export function chordProACancion(fuente: string): CancionChordPro {
  const res: CancionChordPro = { titulo: "", artista: "", autor: "", tonalidad: "", bpm: 0, compas: "4/4", secciones: [] };
  let actual: Seccion | null = null;
  let implicita = false;
  const nueva = (tipo: TipoSeccion, numero: number | null): Seccion => {
    const s: Seccion = { id: `s${String(res.secciones.length + 1).padStart(3, "0")}`, tipo, numero, lineas: [] };
    res.secciones.push(s);
    implicita = false;
    return s;
  };

  for (const crudo of fuente.replace(/\r\n?/g, "\n").split("\n")) {
    const fila = crudo.replace(/\s+$/, "");
    if (fila.trimStart().startsWith("#")) continue;

    const dir = fila.trim().match(/^\{\s*([\w-]+)\s*(?::\s*(.*?))?\s*\}$/);
    if (dir) {
      const clave = dir[1].toLowerCase();
      const valor = (dir[2] ?? "").trim();
      const inicio = clave.match(/^(?:start_of_|so)(\w+)$/);
      if (inicio) {
        const entorno = { c: "chorus", v: "verse", b: "bridge" }[inicio[1]] ?? inicio[1];
        const desdeEtiqueta = valor ? tipoDesdeEtiqueta(valor) : null;
        actual = desdeEtiqueta
          ? nueva(desdeEtiqueta.tipo, desdeEtiqueta.numero)
          : nueva(ENTORNO_A_TIPO[entorno] ?? tipoDesdeEtiqueta(entorno)?.tipo ?? "verso", null);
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
      // en una sección implícita (sin directiva) la cierra.
      if (actual && implicita) actual = null;
      else if (actual) actual.lineas.push({ texto: "", acordes: [] });
      continue;
    }

    if (!actual) {
      actual = nueva("verso", null);
      implicita = true;
    }
    actual.lineas.push(chordProALinea(fila));
  }

  // Quitar líneas vacías sobrantes al final de cada sección.
  for (const s of res.secciones) {
    while (s.lineas.length && s.lineas[s.lineas.length - 1].texto === "" && s.lineas[s.lineas.length - 1].acordes.length === 0) {
      s.lineas.pop();
    }
  }
  return res;
}
