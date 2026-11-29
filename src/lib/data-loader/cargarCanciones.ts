import { Cancion, CancionResumen } from "@/types/cancion";
import { supabase } from "@/lib/supabase";

// Las canciones originales viven como archivos estáticos (public/data/songs).
// Las canciones nuevas o editadas desde la app se guardan en la tabla
// `canciones` de Supabase y tienen prioridad sobre el archivo del mismo id.
// Si Supabase no responde, la biblioteca sigue funcionando con los archivos.

const ESPERA_MAX_MS = 4000;

function conLimite<T>(p: PromiseLike<T>): Promise<T | null> {
  return Promise.race([
    Promise.resolve(p),
    new Promise<null>((r) => setTimeout(() => r(null), ESPERA_MAX_MS)),
  ]);
}

export function resumenDesdeCancion(c: Cancion): CancionResumen {
  const v = c.versions.find((x) => x.es_original) ?? c.versions[0];
  return {
    id: c.id,
    titulo: c.titulo,
    artista: c.artista,
    autor: c.autor,
    genero: c.genero,
    idioma: c.idioma,
    favorita: c.favorita,
    activa: c.activa,
    tonalidad: v?.tonalidad ?? "",
    bpm: v?.bpm ?? 0,
    versions_count: c.versions.length,
    versions_nombres: c.versions.map((x) => x.nombre),
  };
}

async function cancionesEditadas(): Promise<Cancion[]> {
  try {
    const r = await conLimite(supabase.from("canciones").select("id, data"));
    if (!r || r.error) return [];
    return (r.data ?? [])
      .filter((row) => Array.isArray((row.data as Cancion | null)?.versions))
      .map((row) => ({ ...(row.data as Cancion), id: row.id as string }));
  } catch {
    return [];
  }
}

// Paso 1: carga rápida de la biblioteca
export async function cargarResumenes(): Promise<CancionResumen[]> {
  const [estaticas, editadas] = await Promise.all([
    fetch("/data/songs/songs_summary.json")
      .then((r) => (r.ok ? (r.json() as Promise<CancionResumen[]>) : []))
      .catch(() => {
        console.warn("No se pudo cargar songs_summary.json");
        return [] as CancionResumen[];
      }),
    cancionesEditadas(),
  ]);
  const porId = new Map(estaticas.map((r) => [r.id, r]));
  for (const c of editadas) porId.set(c.id, resumenDesdeCancion(c));
  return [...porId.values()];
}

// Paso 2: carga completa de una canción individual (bajo demanda)
export async function cargarCancion(id: string): Promise<Cancion | null> {
  try {
    const r = await conLimite(supabase.from("canciones").select("data").eq("id", id).maybeSingle());
    if (r && !r.error && r.data) return { ...(r.data.data as Cancion), id };
  } catch { /* seguir con el archivo */ }
  try {
    const res = await fetch(`/data/songs/${id}.json`);
    if (res.ok) return res.json();
  } catch {
    console.warn(`No se pudo cargar ${id}.json`);
  }
  return null;
}

// Primer id libre para una canción nueva. Considera los archivos estáticos y
// la base de datos: si alguno no responde, no se arriesga a reutilizar un id
// (eso reemplazaría una canción existente).
export async function siguienteIdLibre(): Promise<string> {
  const [estaticas, db] = await Promise.all([
    fetch("/data/songs/songs_summary.json").then((r) => {
      if (!r.ok) throw new Error("no se pudo leer la lista de canciones");
      return r.json() as Promise<CancionResumen[]>;
    }),
    conLimite(supabase.from("canciones").select("id")),
  ]);
  if (!db || db.error) throw new Error("Supabase no respondió");
  const ocupados = new Set([...estaticas.map((r) => r.id), ...(db.data ?? []).map((r) => r.id as string)]);
  const numero = (id: string) => parseInt(id.replace(/^song-/, ""), 10);
  let n = Math.max(0, ...[...ocupados].map(numero).filter(Number.isFinite)) + 1;
  while (ocupados.has(`song-${String(n).padStart(3, "0")}`)) n++;
  return `song-${String(n).padStart(3, "0")}`;
}

export type ResultadoGuardado = { ok: true } | { ok: false; error: string; duplicado?: boolean };

export async function guardarCancionRemota(cancion: Cancion, esNueva: boolean): Promise<ResultadoGuardado> {
  const fila = { id: cancion.id, data: cancion };
  const r = await conLimite(
    esNueva ? supabase.from("canciones").insert(fila) : supabase.from("canciones").upsert(fila, { onConflict: "id" }),
  );
  if (!r) return { ok: false, error: "Supabase no respondió. Revisa tu conexión e intenta de nuevo." };
  if (r.error) return { ok: false, error: r.error.message, duplicado: r.error.code === "23505" };
  return { ok: true };
}
