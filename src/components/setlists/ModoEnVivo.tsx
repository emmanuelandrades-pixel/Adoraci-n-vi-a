"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X, ChevronLeft, ChevronRight, Minus, Plus, Play, Pause } from "lucide-react";
import { useSetListStore } from "@/store/setlistStore";
import { cargarCancion } from "@/lib/data-loader/cargarCanciones";
import { calcularSemitonos } from "@/lib/utils/transposicion";
import { etiquetaSeccion } from "@/lib/chordpro";
import { Cancion } from "@/types/cancion";
import { LineaConAcordes } from "@/components/canciones/LineaConAcordes";
import { cn } from "@/lib/utils";
import { BarraSecciones } from "@/components/canciones/BarraSecciones";
import { LetraSinAcordes, BotonAcordes } from "@/components/canciones/LetraSinAcordes";
import { useSinAcordes } from "@/hooks/useSinAcordes";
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

// Pedales Bluetooth (AirTurn, PageFlip, etc.) se comportan como un teclado y
// suelen enviar flechas o Av/Re Pág. Pulsación corta: bajar/subir la pantalla
// (al llegar al final/inicio pasa de canción). Pulsación larga: cambia de
// canción directamente. Dos toques rápidos (de cualquier pedal): play/pausa.
const TECLAS_AVANZAR = new Set(["PageDown", "ArrowDown", " ", "Enter"]);
const TECLAS_RETROCEDER = new Set(["PageUp", "ArrowUp"]);
const PULSACION_LARGA_MS = 600;
const DOBLE_TOQUE_MS = 300;
const TECLAS_PLAY = new Set(["p", "P", "MediaPlayPause"]);

interface Props { id: string }

export function ModoEnVivo({ id }: Props) {
  const router = useRouter();
  const { setlists, cargar } = useSetListStore();
  const setlist = setlists.find((s) => s.id === id);

  const items = useMemo(
    () => [...(setlist?.canciones ?? [])].sort((a, b) => a.orden - b.orden),
    [setlist],
  );
  const claveCanciones = items.map((c) => c.cancion_id).join(",");

  const [canciones, setCanciones] = useState<Record<string, Cancion | null>>({});
  const [idx, setIdx] = useState(0);
  const [fontSize, setFontSize] = useState(22);
  const { sinAcordes, alternarAcordes } = useSinAcordes();
  const contenedor = useRef<HTMLDivElement>(null);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!claveCanciones) return;
    const ids = claveCanciones.split(",");
    Promise.all(ids.map((cid) => cargarCancion(cid).catch(() => null))).then((lista) => {
      setCanciones(Object.fromEntries(ids.map((cid, i) => [cid, lista[i]])));
    });
  }, [claveCanciones]);

  // Mantener la pantalla encendida mientras se toca.
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const pedir = async () => {
      try {
        if ("wakeLock" in navigator) lock = await navigator.wakeLock.request("screen");
      } catch { /* no soportado o denegado */ }
    };
    const alVolver = () => { if (document.visibilityState === "visible") pedir(); };
    pedir();
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      lock?.release().catch(() => {});
    };
  }, []);

  const total = items.length;
  const csl = items[Math.min(idx, Math.max(0, total - 1))];
  const cancion = csl ? canciones[csl.cancion_id] : undefined;
  const version = cancion
    ? cancion.versions.find((v) => v.id === csl.version_id) ?? cancion.versions.find((v) => v.es_original) ?? cancion.versions[0]
    : undefined;
  const secciones = version?.secciones ?? [];

  const auto = useDesplazamientoAutomatico(contenedor, fontSize);
  const { pausar, alternar, reproduciendo } = auto;
  // El índice de la canción va en el id para que cambie al pasar de canción.
  const { activa, irASeccion } = useSeccionActiva(contenedor, secciones.map((s) => `${idx}-${s.id}`));

  const irA = useCallback((n: number) => {
    pausar();
    setIdx(Math.max(0, Math.min(total - 1, n)));
    contenedor.current?.scrollTo({ top: 0 });
  }, [total, pausar]);

  // Con el desplazamiento automático corriendo, un salto animado se cortaría.
  const comportamiento: ScrollBehavior = reproduciendo ? "auto" : "smooth";

  const avanzar = useCallback(() => {
    const el = contenedor.current;
    if (!el) return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 4) irA(idx + 1);
    else el.scrollBy({ top: el.clientHeight * 0.75, behavior: comportamiento });
  }, [idx, irA, comportamiento]);

  const retroceder = useCallback(() => {
    const el = contenedor.current;
    if (!el) return;
    if (el.scrollTop <= 4) irA(idx - 1);
    else el.scrollBy({ top: -el.clientHeight * 0.75, behavior: comportamiento });
  }, [idx, irA, comportamiento]);

  const salir = useCallback(() => router.push(`/set-lists/${id}`), [router, id]);

  const inicioPulsacion = useRef<{ tecla: string; t: number } | null>(null);
  const toquePendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const abajo = (e: KeyboardEvent) => {
      if (e.key === "Escape") return salir();
      if (TECLAS_PLAY.has(e.key)) { e.preventDefault(); return alternar(); }
      if (e.key === "a" || e.key === "A") return alternarAcordes();
      if (e.key === "ArrowRight") { e.preventDefault(); return irA(idx + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); return irA(idx - 1); }
      if (TECLAS_AVANZAR.has(e.key) || TECLAS_RETROCEDER.has(e.key)) {
        e.preventDefault();
        if (!e.repeat) inicioPulsacion.current = { tecla: e.key, t: performance.now() };
      }
    };
    const arriba = (e: KeyboardEvent) => {
      const p = inicioPulsacion.current;
      if (!p || p.tecla !== e.key) return;
      inicioPulsacion.current = null;
      e.preventDefault(); // que el pedal no "presione" un botón enfocado
      const larga = performance.now() - p.t >= PULSACION_LARGA_MS;
      const adelante = TECLAS_AVANZAR.has(e.key);
      if (larga) return irA(adelante ? idx + 1 : idx - 1);
      // Pulsación corta: se espera un instante por si es un doble toque.
      if (toquePendiente.current) {
        clearTimeout(toquePendiente.current);
        toquePendiente.current = null;
        return alternar();
      }
      toquePendiente.current = setTimeout(() => {
        toquePendiente.current = null;
        if (adelante) avanzar();
        else retroceder();
      }, DOBLE_TOQUE_MS);
    };
    window.addEventListener("keydown", abajo);
    window.addEventListener("keyup", arriba);
    return () => {
      window.removeEventListener("keydown", abajo);
      window.removeEventListener("keyup", arriba);
    };
  }, [idx, irA, avanzar, retroceder, salir, alternar, alternarAcordes]);

  if (!setlist) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center text-white">
        <div className="animate-pulse text-lg">Cargando set list...</div>
      </div>
    );
  }
  if (total === 0) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] flex flex-col items-center justify-center gap-4 text-white">
        <p>Este set list no tiene canciones.</p>
        <button onClick={salir} className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20">Volver</button>
      </div>
    );
  }

  const sig = items[idx + 1];
  const cancionSig = sig ? canciones[sig.cancion_id] : undefined;
  const semitonos = version && csl.tonalidad_evento ? calcularSemitonos(version.tonalidad, csl.tonalidad_evento) : 0;
  const tono = csl.tonalidad_evento || version?.tonalidad || "";
  const voz = csl.participaciones.vocalista_principal;

  return (
    <div className="h-screen bg-[#0a0a0f] text-white flex flex-col overflow-hidden">
      {/* Barra superior */}
      <div className="flex-shrink-0 bg-black/85 border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-white/50 flex-shrink-0">{idx + 1}/{total}</span>
          <div className="min-w-0 flex-1">
            <p className="font-bold text-sm truncate">
              {cancion?.titulo ?? (cancion === null ? "Canción no disponible" : "Cargando...")}
              {tono && <span className="ml-2 font-mono text-blue-400">{tono}</span>}
            </p>
            {voz && <p className="text-xs text-white/60 truncate">Voz: {voz}</p>}
          </div>
          <BotonAcordes sinAcordes={sinAcordes} onAlternar={alternarAcordes} className="p-2" />
          <div className="flex items-center gap-1 bg-white/10 rounded-lg px-1.5 py-1 flex-shrink-0">
            <button onClick={() => setFontSize((f) => Math.max(12, f - 2))} className="p-1 hover:text-white/60" title="Letra más chica">
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs w-5 text-center">A</span>
            <button onClick={() => setFontSize((f) => Math.min(44, f + 2))} className="p-1 hover:text-white/60" title="Letra más grande">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <button onClick={salir} className="p-2 rounded-lg bg-white/10 hover:bg-white/20 flex-shrink-0" title="Salir (Esc)">
            <X className="w-4 h-4" />
          </button>
        </div>
        {sig && (
          <p className="mt-1 text-xs text-white/40 truncate">
            Sigue: <span className="text-white/70">{cancionSig?.titulo ?? "..."}</span>
            {sig.tonalidad_evento && <span className="ml-1 font-mono text-blue-400/70">{sig.tonalidad_evento}</span>}
          </p>
        )}
        <BarraSecciones
          secciones={secciones.map((s) => ({ ...s, id: `${idx}-${s.id}` }))}
          activa={activa}
          onSeleccionar={irASeccion}
        />
      </div>

      {/* Canción */}
      <div ref={contenedor} className="flex-1 overflow-y-auto px-4 md:px-8 py-6">
        <div className="max-w-3xl mx-auto">
          {(csl.notas.observaciones || csl.notas.arreglos_especiales) && (
            <div className="mb-6 px-4 py-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20 text-sm text-yellow-200/90 space-y-1">
              {csl.notas.observaciones && <p>{csl.notas.observaciones}</p>}
              {csl.notas.arreglos_especiales && <p>Arreglos: {csl.notas.arreglos_especiales}</p>}
            </div>
          )}

          {cancion === undefined ? (
            <p className="text-white/50 animate-pulse">Cargando canción...</p>
          ) : !version ? (
            <p className="text-white/50">No se pudo cargar esta canción.</p>
          ) : (
            <div className="text-white/90" style={{ fontSize: `${fontSize}px` }}>
              {version.secciones.map((s) => (
                <div key={s.id} data-seccion={`${idx}-${s.id}`} className="mb-[1.2em]">
                  <p className={cn("text-[0.55em] font-bold tracking-widest mb-[0.4em] uppercase", COLORES[s.tipo] ?? "text-white/40")}>
                    {etiquetaSeccion(s)}
                  </p>
                  {sinAcordes ? (
                    <LetraSinAcordes seccion={s} />
                  ) : (
                    s.lineas.map((l, i) => (
                      <LineaConAcordes key={i} texto={l.texto} acordes={l.acordes} semitonos={semitonos} tonalidad={version.tonalidad} />
                    ))
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="mt-10 mb-24">
            {sig ? (
              <button
                onClick={() => irA(idx + 1)}
                className="w-full flex items-center justify-between px-5 py-4 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
              >
                <span className="text-left">
                  <span className="block text-xs text-white/40">Siguiente canción</span>
                  <span className="font-semibold">{cancionSig?.titulo ?? "..."}</span>
                  {sig.tonalidad_evento && <span className="ml-2 font-mono text-blue-400">{sig.tonalidad_evento}</span>}
                </span>
                <ChevronRight className="w-5 h-5 text-white/50" />
              </button>
            ) : (
              <p className="text-center text-white/40 text-sm">Fin del set list</p>
            )}
          </div>
        </div>
      </div>

      {/* Navegación inferior */}
      <div className="flex-shrink-0 bg-black/85 border-t border-white/10 px-4 py-2">
        <div className="flex items-center justify-between max-w-3xl mx-auto gap-2">
          <button
            onClick={() => irA(idx - 1)}
            disabled={idx === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-sm disabled:opacity-30 hover:bg-white/20 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Anterior</span>
          </button>
          <div className="flex items-center gap-1 bg-white/10 rounded-xl px-1.5 py-1">
            <button
              onClick={() => auto.setVelocidad((v) => v - 1)}
              className="p-1.5 rounded-lg hover:bg-white/10"
              title="Más lento"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={alternar}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors",
                reproduciendo ? "bg-green-500/30 text-green-300" : "bg-white/10 hover:bg-white/20",
              )}
              title="Play / pausa (doble toque del pedal o tecla P)"
            >
              {reproduciendo ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span className="font-mono text-xs">{auto.velocidad}</span>
            </button>
            <button
              onClick={() => auto.setVelocidad((v) => v + 1)}
              className="p-1.5 rounded-lg hover:bg-white/10"
              title="Más rápido"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <button
            onClick={() => irA(idx + 1)}
            disabled={idx === total - 1}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 text-sm disabled:opacity-30 hover:bg-white/20 transition-colors"
          >
            <span className="hidden sm:inline">Siguiente</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
