"use client";

import { AcordePosicionado } from "@/types/cancion";
import { transponerAcorde } from "@/lib/utils/transposicion";
import { dividirLineaEnBloques } from "@/lib/utils/disposicionAcordes";

interface Props {
  texto: string;
  acordes: AcordePosicionado[];
  semitonos: number;
  tonalidad: string;
}

// Los acordes se dibujan al 90 % del tamaño de la letra (con transform, para
// que las unidades `ch` sigan siendo las de la letra).
const ESCALA_ACORDE = 0.9;

export function LineaConAcordes({ texto, acordes, semitonos, tonalidad }: Props) {
  const tieneAcordes = acordes.length > 0;
  const bloques = dividirLineaEnBloques(
    { texto, acordes },
    (a) => transponerAcorde(a, semitonos, tonalidad),
    ESCALA_ACORDE,
  );

  if (bloques.length === 0) return <div style={{ height: "0.9em" }} />;

  return (
    <div
      style={{
        fontFamily: "'Courier New', Courier, monospace",
        lineHeight: 1.45,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        marginBottom: tieneAcordes ? "0.15em" : 0,
      }}
    >
      {bloques.map((b, i) => (
        <span key={i} style={{ display: "inline-flex", flexDirection: "column", width: `${b.ancho}ch`, flexShrink: 0 }}>
          {b.acordes.length > 0 && (
            <span style={{ position: "relative", height: "1.3em" }}>
              {b.acordes.map((a, j) => (
                <span
                  key={j}
                  style={{
                    position: "absolute",
                    left: `${a.off}ch`,
                    color: "#60A5FA",
                    fontWeight: "bold",
                    transform: `scale(${ESCALA_ACORDE})`,
                    transformOrigin: "left center",
                    whiteSpace: "nowrap",
                  }}
                >
                  {a.texto}
                </span>
              ))}
            </span>
          )}
          {texto !== "" && <span style={{ whiteSpace: "pre" }}>{b.texto}</span>}
        </span>
      ))}
    </div>
  );
}
