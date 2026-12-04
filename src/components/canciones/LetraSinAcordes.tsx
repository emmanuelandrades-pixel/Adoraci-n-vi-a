"use client";

import { Music } from "lucide-react";
import { Seccion } from "@/types/cancion";
import { cn } from "@/lib/utils";
import { esLineaDeLetra } from "@/lib/repeticiones";

// Vista solo letra, para quienes cantan: sin acordes, sin las líneas que solo
// tenían acordes y con letra proporcional, que se lee mejor.
export function LetraSinAcordes({ seccion }: { seccion: Seccion }) {
  // Fuera las líneas que solo tenían acordes (o solo las barras de repetición
  // de una progresión, "//      //").
  const lineas = seccion.lineas.filter((l) => esLineaDeLetra(l.texto) || (l.texto.trim() === "" && l.acordes.length === 0));
  if (!lineas.some((l) => esLineaDeLetra(l.texto))) {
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

// Botón pequeño con nota musical: azul = acordes visibles, tachada = solo letra.
export function BotonAcordes({ sinAcordes, onAlternar, className }: {
  sinAcordes: boolean;
  onAlternar: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={onAlternar}
      aria-pressed={!sinAcordes}
      title={sinAcordes ? "Mostrar acordes (A)" : "Ocultar acordes: solo letra (A)"}
      className={cn(
        "relative rounded-lg transition-colors flex-shrink-0",
        sinAcordes ? "bg-white/10 text-white/40 hover:bg-white/20" : "bg-blue-500/25 text-blue-300 hover:bg-blue-500/35",
        className ?? "p-1.5",
      )}
    >
      <Music className="w-3.5 h-3.5" />
      {sinAcordes && (
        <span className="absolute left-1/2 top-1/2 h-[1.5px] w-5 -translate-x-1/2 -translate-y-1/2 -rotate-45 bg-current rounded" />
      )}
    </button>
  );
}
