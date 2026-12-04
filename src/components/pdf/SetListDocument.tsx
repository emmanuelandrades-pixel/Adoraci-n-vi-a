"use client";

import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer";
import path from "path";
import { SetList, CancionSetList } from "@/types/setlist";
import { Cancion, Version, Seccion } from "@/types/cancion";
import { transponerAcorde, calcularSemitonos } from "@/lib/utils/transposicion";
import { dividirLineaEnBloques } from "@/lib/utils/disposicionAcordes";
import { equipoDelSetList, filasEquipo } from "@/lib/equipoEvento";
import { esLineaDeLetra } from "@/lib/repeticiones";

// Path absoluto al logo para react-pdf (funciona tanto en servidor como cliente via blob URL)
const LOGO_PATH =
  typeof window === "undefined"
    ? path.join(process.cwd(), "public", "logo.png")
    : "/logo.png";

const ETIQUETAS_SECCION: Record<string, string> = {
  intro: "INTRO", verso: "VERSO", "pre-coro": "PRE-CORO", coro: "CORO",
  puente: "PUENTE", "final-coro": "FINAL CORO", outro: "OUTRO", instrumental: "INSTRUMENTAL",
};

// Tamaños reducidos para caber en una hoja
const FS = { acordes: 12, letra: 14, secLabel: 7, titulo: 14, subtitulo: 8, tonalidad: 11, meta: 9 };

const s = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: FS.letra,
    paddingTop: 42,
    paddingBottom: 42,
    paddingHorizontal: 46,
    color: "#111111",
    backgroundColor: "#ffffff",
  },

  // ── Portada ───────────────────────────────────────────────────────────────
  portadaHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
    marginBottom: 30,
    paddingBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: "#2A2D3A",
  },
  portadaLogo: { width: 96, height: 96, borderRadius: 48 },
  portadaHeaderTexto: { flex: 1 },
  ministerioNombre: {
    fontFamily: "Helvetica-Bold",
    fontSize: 24,
    color: "#1F2430",
    marginBottom: 5,
  },
  eventoNombre: {
    fontFamily: "Helvetica-Bold",
    fontSize: 44,
    color: "#111111",
    marginBottom: 22,
  },
  ministerioUbicacion: { fontSize: 15, color: "#8B8FA8" },
  portadaMeta: { flexDirection: "row", flexWrap: "wrap", gap: 22, marginBottom: 14 },
  portadaMetaItem: { fontSize: 13, color: "#374151" },
  portadaMetaLabel: { color: "#9CA3AF" },
  separadorPortada: { borderBottomWidth: 2, borderBottomColor: "#E5E7EB", marginTop: 26 },

  // ── Cabecera canción ──────────────────────────────────────────────────────
  cancionHeader: { flexDirection: "row", alignItems: "flex-start", marginBottom: 5 },
  cancionNumero: {
    fontFamily: "Helvetica-Bold", fontSize: 18, color: "#D1D5DB", width: 32, flexShrink: 0,
  },
  cancionTituloWrap: { flex: 1 },
  cancionTitulo: {
    fontFamily: "Helvetica-Bold", fontSize: FS.titulo, color: "#111111", textTransform: "uppercase",
  },
  cancionSubtitulo: { fontSize: FS.subtitulo, color: "#6B7280", marginTop: 1 },
  tonalidad: {
    fontFamily: "Courier-Bold", fontSize: FS.tonalidad, color: "#3B82F6", marginLeft: 6, paddingTop: 2,
  },

  // ── Participaciones ───────────────────────────────────────────────────────
  participacionesWrap: {
    marginLeft: 32, marginBottom: 6, flexDirection: "row", flexWrap: "wrap", gap: 10,
  },
  participacionItem: { fontSize: 8, color: "#374151" },
  participacionLabel: { color: "#9CA3AF" },
  observaciones: { marginLeft: 32, marginBottom: 8, fontSize: 8, color: "#6B7280", fontStyle: "italic" },

  // ── Separador ─────────────────────────────────────────────────────────────
  separadorCancion: {
    borderBottomWidth: 0.5, borderBottomColor: "#D1D5DB", marginLeft: 32, marginBottom: 10,
  },

  // ── Columnas ──────────────────────────────────────────────────────────────
  columnasWrap: { flexDirection: "row", gap: 14 },
  columna: { flex: 1 },

  // ── Sección ───────────────────────────────────────────────────────────────
  seccionWrap: { marginBottom: 8 },
  seccionLabel: {
    fontFamily: "Courier", fontSize: FS.secLabel, color: "#9CA3AF", marginBottom: 2, letterSpacing: 1,
  },

  // ── Líneas ────────────────────────────────────────────────────────────────
  lineaAcordes: {
    fontFamily: "Courier-Bold", fontSize: FS.acordes, color: "#3B82F6", lineHeight: 1.15,
  },
  lineaTexto: {
    fontFamily: "Courier", fontSize: FS.letra, color: "#111111", lineHeight: 1.35,
  },
  // Solo letra: fuente proporcional, se lee mejor sin acordes.
  lineaLetra: { fontFamily: "Helvetica", fontSize: 14, color: "#111111", lineHeight: 1.4 },

  // ── Equipo en la portada ──────────────────────────────────────────────────
  equipoWrap: { flexDirection: "row", gap: 24, marginTop: 22 },
  equipoColumna: { flex: 1 },
  equipoTitulo: { fontFamily: "Helvetica-Bold", fontSize: 9, color: "#9CA3AF", letterSpacing: 1.2, marginBottom: 6 },
  equipoFila: { flexDirection: "row", marginBottom: 4 },
  equipoRol: { fontSize: 11, color: "#9CA3AF", width: 70 },
  equipoNombres: { fontSize: 11, color: "#1F2430", flex: 1 },
});

// ── Helpers ──────────────────────────────────────────────────────────────────

function formatearFecha(iso: string): string {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${d}/${m}/${iso.split("-")[0]}`;
}

function formatearDuracion(seg: number): string {
  return `${Math.floor(seg / 60)}:${(seg % 60).toString().padStart(2, "0")}`;
}

// react-pdf recorta los espacios iniciales de un Text, así que los acordes no
// se pueden alinear rellenando con espacios. La línea se divide en bloques
// (palabras/espacios) con sus acordes encima: si no cabe en la columna, la
// palabra baja al renglón siguiente junto con su acorde.
// Courier es monoespaciada con avance fijo de 0.6em en las fuentes estándar
// de PDF, por lo que el ancho de carácter es simplemente 0.6 * fontSize.
const ANCHO_CARACTER = FS.letra * 0.6;
const ESCALA_ACORDE = FS.acordes / FS.letra;

// Estima cuántas líneas ocupa una sección (acordes + texto, o solo la letra)
function pesoSeccion(sec: Seccion, soloLetra = false): number {
  if (soloLetra) return lineasDeLetra(sec).length + 2;
  return sec.lineas.reduce((acc, l) => acc + (l.acordes.length > 0 ? 2 : 1), 0) + 2; // +2 etiqueta+margen
}

// Letra sin acordes: sin las líneas que solo tenían acordes (o solo barras
// de repetición) ni líneas en blanco al inicio o al final.
function lineasDeLetra(sec: Seccion): string[] {
  const lineas = sec.lineas
    .filter((l) => esLineaDeLetra(l.texto) || (l.texto.trim() === "" && l.acordes.length === 0))
    .map((l) => l.texto.trim());
  while (lineas.length && lineas[0] === "") lineas.shift();
  while (lineas.length && lineas[lineas.length - 1] === "") lineas.pop();
  return lineas;
}

// Una sección más alta que esto se deja continuar en la página siguiente;
// forzarla entera en una página hace que react-pdf encime sus líneas.
const PESO_MAX_SECCION_SIN_CORTE = 24;
// Por encima de este peso total la canción no cabe en dos columnas de una
// página: se usa una sola columna que fluye a las páginas siguientes.
const PESO_MAX_DOS_COLUMNAS = 64;

// Divide las secciones en dos columnas equilibradas por peso
function dividirEnColumnas(secciones: Seccion[], soloLetra = false): [Seccion[], Seccion[]] {
  const pesos = secciones.map((sec) => pesoSeccion(sec, soloLetra));
  const total = pesos.reduce((a, b) => a + b, 0);
  if (total > PESO_MAX_DOS_COLUMNAS) return [secciones, []];
  let acum = 0;
  let corte = secciones.length;
  for (let i = 0; i < pesos.length; i++) {
    acum += pesos[i];
    if (acum >= total / 2) { corte = i + 1; break; }
  }
  return [secciones.slice(0, corte), secciones.slice(corte)];
}

// ── Componente línea ─────────────────────────────────────────────────────────

function LineaPDF({
  linea, semitonos, tonalidad,
}: {
  linea: { texto: string; acordes: { acorde: string; pos: number }[] };
  semitonos: number;
  tonalidad: string;
}) {
  const bloques = dividirLineaEnBloques(linea, (a) => transponerAcorde(a, semitonos, tonalidad), ESCALA_ACORDE);
  if (bloques.length === 0) return <View style={{ height: FS.letra * 0.6 }} />;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
      {bloques.map((b, i) => (
        // +0.5 pt de holgura para que react-pdf no parta la palabra por redondeo
        <View key={i} wrap={false} style={{ width: b.ancho * ANCHO_CARACTER + 0.5 }}>
          {b.acordes.length > 0 && (
            <View style={{ position: "relative", height: FS.acordes * 1.15 }}>
              {b.acordes.map((a, j) => (
                <Text
                  key={j}
                  style={{
                    position: "absolute",
                    left: a.off * ANCHO_CARACTER,
                    fontFamily: "Courier-Bold",
                    fontSize: FS.acordes,
                    color: "#3B82F6",
                  }}
                >
                  {a.texto}
                </Text>
              ))}
            </View>
          )}
          {linea.texto !== "" && <Text style={s.lineaTexto}>{b.texto.trim() === "" ? " " : b.texto}</Text>}
        </View>
      ))}
    </View>
  );
}

// ── Componente sección ───────────────────────────────────────────────────────

function SeccionPDF({
  seccion, semitonos, tonalidad, soloLetra,
}: {
  seccion: Seccion; semitonos: number; tonalidad: string; soloLetra: boolean;
}) {
  const etiqueta = ETIQUETAS_SECCION[seccion.tipo] ?? seccion.tipo.toUpperCase();
  const label = seccion.numero ? `${etiqueta} ${seccion.numero}` : etiqueta;
  return (
    <View style={s.seccionWrap} wrap={pesoSeccion(seccion, soloLetra) > PESO_MAX_SECCION_SIN_CORTE}>
      <Text style={s.seccionLabel}>{label}</Text>
      {soloLetra
        ? lineasDeLetra(seccion).map((texto, i) =>
            texto === ""
              ? <View key={i} style={{ height: 8 }} />
              : <Text key={i} style={s.lineaLetra}>{texto}</Text>)
        : seccion.lineas.map((linea, i) => (
            <LineaPDF key={i} linea={linea} semitonos={semitonos} tonalidad={tonalidad} />
          ))}
    </View>
  );
}

// ── Página de canción ────────────────────────────────────────────────────────

function PaginaCancion({ csl, cancion, soloLetra }: { csl: CancionSetList; cancion: Cancion; soloLetra: boolean }) {
  const version: Version =
    cancion.versions.find((v) => v.id === csl.version_id) ??
    cancion.versions.find((v) => v.es_original) ??
    cancion.versions[0];

  const semitonos = calcularSemitonos(version.tonalidad, csl.tonalidad_evento);
  const { participaciones, notas } = csl;

  // Sin acordes, las secciones solo instrumentales no aportan nada.
  const secciones = soloLetra ? version.secciones.filter((sec) => lineasDeLetra(sec).length > 0) : version.secciones;
  const [col1, col2] = dividirEnColumnas(secciones, soloLetra);
  const hayCol2 = col2.length > 0;

  return (
    <Page size="LETTER" style={s.page}>
      {/* Header */}
      <View style={s.cancionHeader}>
        <Text style={s.cancionNumero}>{String(csl.orden).padStart(2, "0")}</Text>
        <View style={s.cancionTituloWrap}>
          <Text style={s.cancionTitulo}>{cancion.titulo}</Text>
          <Text style={s.cancionSubtitulo}>{cancion.artista}</Text>
        </View>
        <Text style={s.tonalidad}>{csl.tonalidad_evento}</Text>
      </View>

      {/* Participaciones */}
      {(participaciones.vocalista_principal || participaciones.coristas.length > 0) && (
        <View style={s.participacionesWrap}>
          {participaciones.vocalista_principal && (
            <Text style={s.participacionItem}>
              <Text style={s.participacionLabel}>Intérprete  </Text>
              {participaciones.vocalista_principal}
            </Text>
          )}
          {participaciones.coristas.length > 0 && (
            <Text style={s.participacionItem}>
              <Text style={s.participacionLabel}>Coristas  </Text>
              {participaciones.coristas.join(", ")}
            </Text>
          )}
        </View>
      )}

      {/* Observaciones */}
      {notas.observaciones && (
        <Text style={s.observaciones}>"{notas.observaciones}"</Text>
      )}
      {notas.arreglos_especiales && (
        <Text style={s.observaciones}>Arreglos: {notas.arreglos_especiales}</Text>
      )}

      <View style={s.separadorCancion} />

      {/* Secciones en 2 columnas */}
      <View style={s.columnasWrap}>
        <View style={s.columna}>
          {col1.map((sec) => (
            <SeccionPDF key={sec.id} seccion={sec} semitonos={semitonos} tonalidad={version.tonalidad} soloLetra={soloLetra} />
          ))}
        </View>
        {hayCol2 && (
          <View style={s.columna}>
            {col2.map((sec) => (
              <SeccionPDF key={sec.id} seccion={sec} semitonos={semitonos} tonalidad={version.tonalidad} soloLetra={soloLetra} />
            ))}
          </View>
        )}
      </View>
    </Page>
  );
}

// ── Documento raíz ────────────────────────────────────────────────────────────

interface Props {
  setlist: SetList;
  canciones: Cancion[];
  /** Sin acordes: solo la letra. */
  soloLetra?: boolean;
}

export function SetListDocument({ setlist, canciones, soloLetra = false }: Props) {
  const cancionMap = new Map(canciones.map((c) => [c.id, c]));

  const items = setlist.canciones
    .map((csl) => ({ csl, cancion: cancionMap.get(csl.cancion_id) }))
    .filter((x): x is { csl: CancionSetList; cancion: Cancion } => !!x.cancion);

  const equipo = filasEquipo(equipoDelSetList(setlist));
  const musicos = equipo.filter((f) => f.grupo === "musicos");
  const tecnica = equipo.filter((f) => f.grupo === "tecnica");

  return (
    <Document
      title={soloLetra ? `${setlist.nombre} (letras)` : setlist.nombre}
      author="Adoración Viña Casa de Amor"
      creator="Set List App"
    >
      {/* Portada con índice */}
      <Page size="LETTER" style={s.page}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          {/* Header con logo */}
          <View style={s.portadaHeader}>
            <Image src={LOGO_PATH} style={s.portadaLogo} />
            <View style={s.portadaHeaderTexto}>
              <Text style={s.ministerioNombre}>Adoración Viña Casa de Amor</Text>
              <Text style={s.ministerioUbicacion}>Talca · Chile</Text>
            </View>
          </View>
          <Text style={s.eventoNombre}>{setlist.nombre}</Text>
          <View style={s.portadaMeta}>
            {setlist.evento_detalles.fecha && (
              <Text style={s.portadaMetaItem}>
                <Text style={s.portadaMetaLabel}>Fecha  </Text>
                {formatearFecha(setlist.evento_detalles.fecha)}
              </Text>
            )}
            {setlist.evento_detalles.hora && (
              <Text style={s.portadaMetaItem}>
                <Text style={s.portadaMetaLabel}>Hora  </Text>
                {setlist.evento_detalles.hora}
              </Text>
            )}
            {setlist.evento_detalles.lugar && (
              <Text style={s.portadaMetaItem}>
                <Text style={s.portadaMetaLabel}>Lugar  </Text>
                {setlist.evento_detalles.lugar}
              </Text>
            )}
            <Text style={s.portadaMetaItem}>
              <Text style={s.portadaMetaLabel}>Canciones  </Text>
              {setlist.canciones.length}
            </Text>
            {setlist.duracion_total_segundos > 0 && (
              <Text style={s.portadaMetaItem}>
                <Text style={s.portadaMetaLabel}>Duración aprox.  </Text>
                {formatearDuracion(setlist.duracion_total_segundos)}
              </Text>
            )}
          </View>
          <View style={s.separadorPortada} />

          {/* Índice: canción, intérprete y tono */}
          <View style={{ marginTop: 24 }}>
            {items.map(({ csl, cancion }) => (
              <View key={`${csl.orden}-${csl.cancion_id}`} style={{ flexDirection: "row", marginBottom: 9, alignItems: "flex-end" }} wrap={false}>
                <Text style={{ fontFamily: "Courier", fontSize: 12, color: "#9CA3AF", width: 30 }}>
                  {String(csl.orden).padStart(2, "0")}
                </Text>
                <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <Text style={{ fontSize: 16, color: "#111111", marginRight: 10 }}>{cancion.titulo}</Text>
                  {csl.participaciones.vocalista_principal ? (
                    <Text style={{ fontSize: 11, color: "#6B7280", paddingBottom: 1.5 }}>
                      Intérprete: {csl.participaciones.vocalista_principal}
                    </Text>
                  ) : null}
                </View>
                <Text style={{ fontFamily: "Courier-Bold", fontSize: 14, color: "#3B82F6", marginLeft: 10 }}>
                  {csl.tonalidad_evento}
                </Text>
              </View>
            ))}
          </View>

          {/* Equipo del evento */}
          {equipo.length > 0 && (
            <View style={s.equipoWrap} wrap={false}>
              {musicos.length > 0 && (
                <View style={s.equipoColumna}>
                  <Text style={s.equipoTitulo}>MÚSICOS</Text>
                  {musicos.map((f) => (
                    <View key={f.etiqueta} style={s.equipoFila}>
                      <Text style={s.equipoRol}>{f.etiqueta}</Text>
                      <Text style={s.equipoNombres}>{f.nombres.join(", ")}</Text>
                    </View>
                  ))}
                </View>
              )}
              {tecnica.length > 0 && (
                <View style={s.equipoColumna}>
                  <Text style={s.equipoTitulo}>SONIDO Y MULTIMEDIA</Text>
                  {tecnica.map((f) => (
                    <View key={f.etiqueta} style={s.equipoFila}>
                      <Text style={s.equipoRol}>{f.etiqueta}</Text>
                      <Text style={s.equipoNombres}>{f.nombres.join(", ")}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          )}
        </View>
      </Page>

      {/* Una página por canción */}
      {items.map(({ csl, cancion }) => (
        <PaginaCancion key={`${csl.orden}-${csl.cancion_id}`} csl={csl} cancion={cancion} soloLetra={soloLetra} />
      ))}
    </Document>
  );
}
