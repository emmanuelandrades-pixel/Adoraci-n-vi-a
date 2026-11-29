"use client";

import { useEffect, useRef } from "react";
import { Seccion } from "@/types/cancion";
import { etiquetaSeccion } from "@/lib/chordpro";
import { cn } from "@/lib/utils";

const COLOR_ACTIVA: Record<string, string> = {
  coro: "bg-purple-500/25 text-purple-200 border-purple-400/60",
  "final-coro": "bg-purple-500/25 text-purple-200 border-purple-400/60",
  puente: "bg-green-500/25 text-green-200 border-green-400/60",
  "pre-coro": "bg-orange-500/25 text-orange-200 border-orange-400/60",
  instrumental: "bg-yellow-500/25 text-yellow-100 border-yellow-400/60",
};

interface Props {
  secciones: Seccion[];
  activa: string | null;
  onSeleccionar: (id: string) => void;
}

export function BarraSecciones({ secciones, activa, onSeleccionar }: Props) {
  const barra = useRef<HTMLDivElement>(null);

  // Mantener visible el botón de la sección actual.
  useEffect(() => {
    const b = barra.current;
    const chip = b?.querySelector<HTMLElement>(`[data-chip="${activa}"]`);
    if (!b || !chip) return;
    const izq = chip.offsetLeft;
    if (izq < b.scrollLeft || izq + chip.offsetWidth > b.scrollLeft + b.clientWidth) {
      b.scrollTo({ left: izq - b.clientWidth / 2 + chip.offsetWidth / 2, behavior: "smooth" });
    }
  }, [activa]);

  if (secciones.length === 0) return null;

  return (
    <div ref={barra} className="relative flex gap-1.5 overflow-x-auto py-1.5 [scrollbar-width:none]">
      {secciones.map((s) => (
        <button
          key={s.id}
          data-chip={s.id}
          onClick={() => onSeleccionar(s.id)}
          className={cn(
            "flex-shrink-0 px-3 py-1 rounded-full border text-xs font-medium transition-colors whitespace-nowrap",
            s.id === activa
              ? COLOR_ACTIVA[s.tipo] ?? "bg-blue-500/25 text-blue-100 border-blue-400/60"
              : "bg-white/5 text-white/60 border-white/10 hover:bg-white/10",
          )}
        >
          {etiquetaSeccion(s)}
        </button>
      ))}
    </div>
  );
}
