"use client";

import { useState } from "react";
import { ChevronDown, Users } from "lucide-react";
import { EquipoEvento } from "@/types/setlist";
import { Integrante } from "@/types/ministerio";
import { INSTRUMENTOS_EVENTO, ROL_MULTIMEDIA, ROL_SONIDO, RolEquipo, filasEquipo, sugeridoPara } from "@/lib/equipoEvento";
import { cn } from "@/lib/utils";

interface FilaProps {
  rol: RolEquipo;
  integrantes: Integrante[];
  elegidos: string[];
  onCambiar: (nombres: string[]) => void;
}

// Fila de un rol: primero quienes tocan ese instrumento; "Otros" muestra al resto.
function FilaRol({ rol, integrantes, elegidos, onCambiar }: FilaProps) {
  const [todos, setTodos] = useState(false);
  const sugeridos = integrantes.filter((i) => sugeridoPara(i, rol)).map((i) => i.nombre);
  const resto = integrantes.map((i) => i.nombre).filter((n) => !sugeridos.includes(n));
  // Un elegido que no toca ese instrumento (o que ya no está en la lista) se sigue viendo.
  const visibles = todos
    ? [...sugeridos, ...resto]
    : [...sugeridos, ...elegidos.filter((n) => !sugeridos.includes(n))];
  const extra = elegidos.filter((n) => !visibles.includes(n));

  const alternar = (nombre: string) =>
    onCambiar(elegidos.includes(nombre) ? elegidos.filter((n) => n !== nombre) : [...elegidos, nombre]);

  return (
    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-3">
      <span className="text-xs font-medium text-muted-foreground sm:w-24 sm:pt-1.5 flex-shrink-0">{rol.etiqueta}</span>
      <div className="flex flex-wrap gap-1.5">
        {[...visibles, ...extra].map((nombre) => {
          const activo = elegidos.includes(nombre);
          return (
            <button
              key={nombre}
              type="button"
              onClick={() => alternar(nombre)}
              aria-pressed={activo}
              className={cn(
                "px-2.5 py-1 rounded-full text-xs border transition-colors",
                activo
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border hover:text-foreground",
              )}
            >
              {nombre}
            </button>
          );
        })}
        {resto.length > 0 && (
          <button
            type="button"
            onClick={() => setTodos((t) => !t)}
            className="px-2.5 py-1 rounded-full text-xs text-primary hover:underline"
          >
            {todos ? "Menos" : "Otros…"}
          </button>
        )}
      </div>
    </div>
  );
}

interface Props {
  equipo: EquipoEvento;
  integrantes: Integrante[];
  onChange: (equipo: EquipoEvento) => void;
}

export function EquipoEventoEditor({ equipo, integrantes, onChange }: Props) {
  const filas = filasEquipo(equipo);
  const [abierto, setAbierto] = useState(filas.length === 0);

  return (
    <div className="bg-card border border-border rounded-xl">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="w-full flex items-center gap-3 p-4 text-left"
      >
        <Users className="w-4 h-4 text-primary flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-foreground">Equipo del evento</p>
          <p className="text-xs text-muted-foreground truncate">
            {filas.length === 0
              ? "Músicos, sonido y multimedia: se eligen una vez para todo el set list"
              : filas.map((f) => `${f.etiqueta}: ${f.nombres.join(", ")}`).join(" · ")}
          </p>
        </div>
        <ChevronDown className={cn("w-4 h-4 text-muted-foreground transition-transform", abierto && "rotate-180")} />
      </button>

      {abierto && (
        <div className="px-4 pb-4 space-y-4 border-t border-border pt-4">
          {integrantes.length === 0 && (
            <p className="text-xs text-muted-foreground">Cargando integrantes…</p>
          )}
          <div className="space-y-2.5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground/70">Músicos</p>
            {INSTRUMENTOS_EVENTO.map((rol) => (
              <FilaRol
                key={rol.clave}
                rol={rol}
                integrantes={integrantes}
                elegidos={equipo.musicos[rol.clave] ?? []}
                onCambiar={(nombres) => onChange({ ...equipo, musicos: { ...equipo.musicos, [rol.clave]: nombres } })}
              />
            ))}
          </div>
          <div className="space-y-2.5">
            <p className="text-xs uppercase tracking-wider text-muted-foreground/70">Sonido y multimedia</p>
            <FilaRol rol={ROL_SONIDO} integrantes={integrantes} elegidos={equipo.sonido}
              onCambiar={(sonido) => onChange({ ...equipo, sonido })} />
            <FilaRol rol={ROL_MULTIMEDIA} integrantes={integrantes} elegidos={equipo.multimedia}
              onCambiar={(multimedia) => onChange({ ...equipo, multimedia })} />
          </div>
        </div>
      )}
    </div>
  );
}
