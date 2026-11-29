"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useCancionesStore } from "@/store/cancionesStore";
import { Seccion } from "@/types/cancion";
import { transponerAcorde } from "@/lib/utils/transposicion";
import { etiquetaSeccion } from "@/lib/chordpro";
import { X, ChevronLeft, ChevronRight, Minus, Plus, Play, Pause, RotateCcw, Music } from "lucide-react";
import { cn } from "@/lib/utils";
import { LineaConAcordes } from "./LineaConAcordes";
import { BarraSecciones } from "./BarraSecciones";
import { useDesplazamientoAutomatico } from "@/hooks/useDesplazamientoAutomatico";
import { useSeccionActiva } from "@/hooks/useSeccionActiva";

const COLORES: Record<string, string> = {
  coro: "text-purple-400",
  "final-coro": "text-purple-400",
  puente: "text-green-400",
  "pre-coro": "text-orange-400",
  intro: "text-blue-400",
  outro: "text-blue-400",
  instrumental: "text-yellow-400",
};

const SIN_SECCIONES: Seccion[] = [];
const CLAVE_SIN_ACORDES = "ensayo-sin-acordes";

function leerSinAcordes() {
  try { return localStorage.getItem(CLAVE_SIN_ACORDES) === "1"; } catch { return false; }
}

// Vista solo letra, para quienes cantan: sin acordes, sin las líneas que solo
// tenían acordes y con letra proporcional, que se lee mejor.
function LetraSinAcordes({ seccion }: { seccion: Seccion }) {
  const lineas = seccion.lineas.filter((l) => l.texto.trim() !== "" || l.acordes.length === 0);
  if (!lineas.some((l) => l.texto.trim() !== "")) {
    return <p className="italic text-white/35" style={{ fontSize: "0.8em" }}>Solo música</p>;
  }
  return (
    <div style={{ lineHeight: 1.5 }}>
      {lineas.map((l, i) =>
        l.texto.trim() === ""
          ? <div key={i} style={{ height: "0.7em" }} />
          : <p key={i} className="whitespace-pre-wrap">{l.texto.trim()}</p>,
      )}
    </div>
  );
}

interface Props { id: string; }

export function ModoEnsayo({ id }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { cancionActiva, cargarCancionCompleta } = useCancionesStore();

  const semitonosUrl = parseInt(searchParams.get("semitonos") ?? "0", 10);
  const [ajuste, setAjuste] = useState(0);
  const semitonos = (Number.isNaN(semitonosUrl) ? 0 : semitonosUrl) + ajuste;
  const [fontSize, setFontSize] = useState(20);
  const [sinAcordes, setSinAcordes] = useState(leerSinAcordes);
  const alternarAcordes = useCallback(() => setSinAcordes((v) => !v), []);
  useEffect(() => {
    try { localStorage.setItem(CLAVE_SIN_ACORDES, sinAcordes ? "1" : "0"); } catch { /* sin almacenamiento */ }
  }, [sinAcordes]);
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => { cargarCancionCompleta(id); }, [id, cargarCancionCompleta]);

  const cancion = cancionActiva?.id === id ? cancionActiva : null;
  const versionId = searchParams.get("version");
  const version = cancion
    ? (versionId && cancion.versions.find((v) => v.id === versionId))
      || cancion.versions.find((v) => v.es_original)
      || cancion.versions[0]
    : null;
  const secciones = version?.secciones ?? SIN_SECCIONES;

  const { reproduciendo, alternar, pausar, velocidad, setVelocidad } = useDesplazamientoAutomatico(contenedor, fontSize);
  const { activa, irASeccion } = useSeccionActiva(contenedor, secciones.map((s) => s.id));
  const idxActiva = Math.max(0, secciones.findIndex((s) => s.id === activa));

  const reiniciar = () => {
    pausar();
    contenedor.current?.scrollTo({ top: 0 });
  };

  // Teclado: Espacio = play/pausa, flechas = sección anterior/siguiente, Esc = salir.
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === "Space") { e.preventDefault(); alternar(); }
      else if (e.key === "a" || e.key === "A") alternarAcordes();
      else if (e.key === "Escape") router.back();
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const s = secciones[Math.min(idxActiva + 1, secciones.length - 1)];
        if (s) irASeccion(s.id);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const s = secciones[Math.max(idxActiva - 1, 0)];
        if (s) irASeccion(s.id);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [alternar, router, secciones, idxActiva, irASeccion, alternarAcordes]);

  if (!cancion || !version) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center text-white">
        <div className="animate-pulse text-lg">Cargando...</div>
      </div>
    );
  }

  return (
    <div className="h-screen bg-[#0a0a0f] text-white flex flex-col overflow-hidden">
      {/* Barra superior */}
      <div className="flex-shrink-0 bg-black/85 border-b border-white/10 px-3 pt-2">
        <div className="flex items-center justify-between">
          <div className="min-w-0 flex-1 mr-2">
            <p className="font-bold text-sm truncate">{cancion.titulo}</p>
            <p className="text-xs text-white/50">{version.nombre} · {transponerAcorde(version.tonalidad, semitonos)}</p>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <button onClick={reiniciar} className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors" title="Volver al inicio">
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => router.back()} className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-2 flex-wrap">
          {/* Acordes sí / no (vista solo letra para quienes cantan) */}
          <button
            onClick={alternarAcordes}
            aria-pressed={!sinAcordes}
            title={sinAcordes ? "Mostrar acordes (A)" : "Ocultar acordes: solo letra (A)"}
            className={cn(
              "relative p-1.5 rounded-lg transition-colors",
              sinAcordes ? "bg-white/10 text-white/40 hover:bg-white/20" : "bg-blue-500/25 text-blue-300 hover:bg-blue-500/35",
            )}
          >
            <Music className="w-3.5 h-3.5" />
            {sinAcordes && (
              <span className="absolute left-1/2 top-1/2 h-[1.5px] w-5 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-current rounded" />
            )}
          </button>
          {/* Transposición (no hace falta sin acordes) */}
          {!sinAcordes && (
            <div className="flex items-center gap-1 bg-white/10 rounded-lg px-2 py-1">
              <button onClick={() => setAjuste((s) => s - 1)} className="p-0.5 hover:text-white/60 text-xs">−</button>
              <span className="text-xs font-mono w-6 text-center">{semitonos > 0 ? `+${semitonos}` : semitonos}</span>
              <button onClick={() => setAjuste((s) => s + 1)} className="p-0.5 hover:text-white/60 text-xs">+</button>
            </div>
          )}
          {/* Fuente */}
          <div className="flex items-center gap-1 bg-white/10 rounded-lg px-2 py-1">
            <button onClick={() => setFontSize((f) => Math.max(12, f - 2))} className="p-0.5 text-xs hover:text-white/60">A−</button>
            <button onClick={() => setFontSize((f) => Math.min(40, f + 2))} className="p-0.5 text-xs hover:text-white/60">A+</button>
          </div>
          {/* Desplazamiento automático */}
          <div className="flex items-center gap-1 bg-white/10 rounded-lg px-1.5 py-1">
            <button onClick={() => setVelocidad((v) => v - 1)} className="p-0.5 hover:text-white/60" title="Más lento">
              <Minus className="w-3 h-3" />
            </button>
            <button
              onClick={alternar}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium transition-colors",
                reproduciendo ? "bg-green-500/30 text-green-300" : "hover:bg-white/10",
              )}
              title="Play / pausa (Espacio)"
            >
              {reproduciendo ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span className="font-mono">{velocidad}</span>
            </button>
            <button onClick={() => setVelocidad((v) => v + 1)} className="p-0.5 hover:text-white/60" title="Más rápido">
              <Plus className="w-3 h-3" />
            </button>
          </div>
        </div>

        <BarraSecciones secciones={secciones} activa={activa} onSeleccionar={irASeccion} />
      </div>

      {/* Contenido */}
      <div ref={contenedor} className="flex-1 overflow-y-auto px-4 md:px-6 pt-4 pb-[40vh]">
        <div className="max-w-3xl mx-auto">
          {secciones.map((seccion) => {
            const esActual = seccion.id === activa;
            return (
              <div
                key={seccion.id}
                data-seccion={seccion.id}
                onClick={() => irASeccion(seccion.id)}
                className={cn(
                  "mb-6 p-5 rounded-xl border transition-all duration-200 cursor-pointer",
                  esActual ? "border-purple-500/50 bg-purple-500/5" : "border-white/5 opacity-60 hover:opacity-80",
                )}
              >
                <p className={cn("mb-3 text-xs font-bold tracking-widest uppercase", COLORES[seccion.tipo] ?? "text-white/50")}>
                  {etiquetaSeccion(seccion)}
                </p>
                <div className="text-white/90" style={{ fontSize: `${fontSize}px` }}>
                  {sinAcordes ? (
                    <LetraSinAcordes seccion={seccion} />
                  ) : (
                    seccion.lineas.map((linea, i) => (
                      <LineaConAcordes
                        key={i}
                        texto={linea.texto}
                        acordes={linea.acordes}
                        semitonos={semitonos}
                        tonalidad={version.tonalidad}
                      />
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navegación por secciones */}
      <div className="flex-shrink-0 bg-black/85 border-t border-white/10 px-4 py-2">
        <div className="flex items-center justify-between max-w-3xl mx-auto">
          <button
            onClick={() => secciones[idxActiva - 1] && irASeccion(secciones[idxActiva - 1].id)}
            disabled={idxActiva === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-sm disabled:opacity-30 hover:bg-white/20 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            Anterior
          </button>
          <span className="text-xs text-white/40">{idxActiva + 1} / {secciones.length}</span>
          <button
            onClick={() => secciones[idxActiva + 1] && irASeccion(secciones[idxActiva + 1].id)}
            disabled={idxActiva >= secciones.length - 1}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-sm disabled:opacity-30 hover:bg-white/20 transition-colors"
          >
            Siguiente
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
