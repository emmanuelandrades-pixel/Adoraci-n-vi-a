export interface Participaciones {
  /** Intérprete: quien canta la canción. */
  vocalista_principal: string;
  coristas: string[];
  /** Obsoleto: los músicos ahora se eligen una vez por evento (SetList.equipo). */
  instrumentistas: {
    guitarra?: string;
    bajo?: string;
    bateria?: string;
    teclado?: string;
    [key: string]: string | undefined;
  };
}

export interface NotasCancion {
  observaciones: string;
  arreglos_especiales: string;
}

export interface CancionSetList {
  orden: number;
  cancion_id: string;
  version_id: string;
  tonalidad_evento: string;
  duracion_segundos: number;
  participaciones: Participaciones;
  notas: NotasCancion;
}

export interface EventoDetalles {
  nombre: string;
  fecha: string;
  hora: string;
  lugar: string;
}

/** Equipo del evento: se elige una sola vez para todo el set list. */
export interface EquipoEvento {
  /** Músicos por instrumento (clave de INSTRUMENTOS_EVENTO → nombres). */
  musicos: Record<string, string[]>;
  sonido: string[];
  multimedia: string[];
}

export interface SetList {
  id: string;
  nombre: string;
  evento_id: string | null;
  evento_detalles: EventoDetalles;
  metadata: {
    creado: string;
    modificado: string;
    descripcion: string;
  };
  duracion_total_segundos: number;
  canciones: CancionSetList[];
  /** Ausente en set lists antiguos: se deduce de las participaciones por canción. */
  equipo?: EquipoEvento;
}
