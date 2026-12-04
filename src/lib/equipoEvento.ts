import { EquipoEvento, SetList } from "@/types/setlist";
import { Integrante } from "@/types/ministerio";

export interface RolEquipo {
  clave: string;
  etiqueta: string;
  /** Instrumentos del integrante (principal o secundarios) que lo sugieren para el rol. */
  sugiere: string[];
}

export const INSTRUMENTOS_EVENTO: RolEquipo[] = [
  { clave: "guitarra", etiqueta: "Guitarra", sugiere: ["guitarra"] },
  { clave: "bajo", etiqueta: "Bajo", sugiere: ["bajo"] },
  { clave: "bateria", etiqueta: "Batería", sugiere: ["bateria"] },
  { clave: "teclado", etiqueta: "Teclado", sugiere: ["teclado", "piano"] },
];
export const ROL_SONIDO: RolEquipo = { clave: "sonido", etiqueta: "Sonido", sugiere: ["sonido"] };
export const ROL_MULTIMEDIA: RolEquipo = { clave: "multimedia", etiqueta: "Multimedia", sugiere: ["multimedia"] };

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** ¿El integrante toca o maneja algo de este rol? */
export function sugeridoPara(integrante: Integrante, rol: RolEquipo): boolean {
  const suyos = [integrante.instrumento_principal, ...(integrante.instrumentos_secundarios ?? [])].map(normalizar);
  return rol.sugiere.some((s) => suyos.includes(s));
}

export const EQUIPO_VACIO: EquipoEvento = { musicos: {}, sonido: [], multimedia: [] };

const unicos = (xs: (string | undefined)[]) => [...new Set(xs.filter((x): x is string => !!x && !!x.trim()))];

/**
 * Equipo del set list. Los set lists antiguos guardaban músicos, sonido y
 * multimedia en cada canción: se reúnen para no perder lo ya elegido.
 */
export function equipoDelSetList(setlist: SetList): EquipoEvento {
  if (setlist.equipo) {
    return {
      musicos: setlist.equipo.musicos ?? {},
      sonido: setlist.equipo.sonido ?? [],
      multimedia: setlist.equipo.multimedia ?? [],
    };
  }
  const porRol = (clave: string) => unicos(setlist.canciones.map((c) => c.participaciones?.instrumentistas?.[clave]));
  const musicos: Record<string, string[]> = {};
  for (const { clave } of INSTRUMENTOS_EVENTO) {
    const nombres = porRol(clave);
    if (nombres.length) musicos[clave] = nombres;
  }
  return { musicos, sonido: porRol("sonido"), multimedia: porRol("multimedia") };
}

/** Filas "Guitarra: Ana, Pedro" con solo los roles que tienen a alguien. */
export function filasEquipo(equipo: EquipoEvento): { etiqueta: string; nombres: string[]; grupo: "musicos" | "tecnica" }[] {
  const filas: { etiqueta: string; nombres: string[]; grupo: "musicos" | "tecnica" }[] = [];
  for (const rol of INSTRUMENTOS_EVENTO) {
    const nombres = equipo.musicos[rol.clave] ?? [];
    if (nombres.length) filas.push({ etiqueta: rol.etiqueta, nombres, grupo: "musicos" });
  }
  if (equipo.sonido.length) filas.push({ etiqueta: ROL_SONIDO.etiqueta, nombres: equipo.sonido, grupo: "tecnica" });
  if (equipo.multimedia.length) filas.push({ etiqueta: ROL_MULTIMEDIA.etiqueta, nombres: equipo.multimedia, grupo: "tecnica" });
  return filas;
}
