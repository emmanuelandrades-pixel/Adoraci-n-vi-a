"use client";

import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { FileDown, FileText, Loader2 } from "lucide-react";
import { SetList } from "@/types/setlist";
import { Cancion } from "@/types/cancion";
import { SetListDocument } from "./SetListDocument";
import { cargarCancion } from "@/lib/data-loader/cargarCanciones";

interface Props {
  setlist: SetList;
  className?: string;
  /** Sin acordes: solo la letra, para quienes cantan y para multimedia. */
  soloLetra?: boolean;
}

function nombreArchivo(setlist: SetList, soloLetra: boolean): string {
  const nombre = setlist.nombre.replace(/\s+/g, "-").replace(/[^a-zA-Z0-9\-áéíóúñÁÉÍÓÚÑ]/g, "");
  const fecha = setlist.evento_detalles.fecha
    ? setlist.evento_detalles.fecha.split("-").reverse().join("-")
    : "";
  const sufijo = soloLetra ? "-letras" : "";
  return fecha ? `${nombre}-${fecha}${sufijo}.pdf` : `${nombre}${sufijo}.pdf`;
}

export function BotonDescargarPDF({ setlist, className, soloLetra = false }: Props) {
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDescargar = async () => {
    setGenerando(true);
    setError(null);
    try {
      // Cargar todos los JSON de canciones en paralelo
      const resultados = await Promise.all(
        setlist.canciones.map(async (csl) => {
          try {
            return await cargarCancion(csl.cancion_id);
          } catch {
            return null;
          }
        })
      );
      const canciones = resultados.filter((c): c is Cancion => c !== null);

      // Generar el PDF
      const blob = await pdf(
        <SetListDocument setlist={setlist} canciones={canciones} soloLetra={soloLetra} />
      ).toBlob();

      // Descargar
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nombreArchivo(setlist, soloLetra);
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("Error generando PDF:", e);
      setError("No se pudo generar el PDF. Intenta nuevamente.");
    } finally {
      setGenerando(false);
    }
  };

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={handleDescargar}
        disabled={generando}
        className={className ?? [
          "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
          soloLetra
            ? "bg-purple-500/15 text-purple-400 border border-purple-500/30 hover:bg-purple-500/25"
            : "bg-blue-500/15 text-blue-400 border border-blue-500/30 hover:bg-blue-500/25",
          "disabled:opacity-50 disabled:cursor-not-allowed",
        ].join(" ")}
      >
        {generando ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : soloLetra ? (
          <FileText className="w-4 h-4" />
        ) : (
          <FileDown className="w-4 h-4" />
        )}
        {generando ? "Generando PDF…" : soloLetra ? "Descargar PDF solo letras" : "Descargar PDF completo"}
      </button>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
