"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Save, Wand2, EyeOff, Loader2 } from "lucide-react";
import { useCancionesStore } from "@/store/cancionesStore";
import { cargarCancion, siguienteIdLibre } from "@/lib/data-loader/cargarCanciones";
import { chordProACancion, etiquetaSeccion, versionATextoEditor } from "@/lib/chordpro";
import { Cancion, Version } from "@/types/cancion";
import { LineaConAcordes } from "./LineaConAcordes";

const TONOS = [
  "C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B",
  "Cm", "C#m", "Dm", "D#m", "Ebm", "Em", "Fm", "F#m", "Gm", "G#m", "Am", "A#m", "Bbm", "Bm",
];

const EJEMPLO = `Verso 1:
[G]Tu nombre po[D/F#]dría yo [Em]cantar
[C]toda mi [G]vida

Coro:
         G          D
Solo el nombre de Jesús
`;

const claseCampo =
  "w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50";

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{etiqueta}</span>
      {children}
    </label>
  );
}

interface Props { id?: string }

export function EditorCancion({ id }: Props) {
  const router = useRouter();
  const { cargarBiblioteca, guardarCancion } = useCancionesStore();

  const [base, setBase] = useState<Cancion | null>(null);
  const [cargando, setCargando] = useState(!!id);
  const [titulo, setTitulo] = useState("");
  const [artista, setArtista] = useState("");
  const [autor, setAutor] = useState("");
  const [genero, setGenero] = useState("Adoración");
  const [idioma, setIdioma] = useState("Español");
  const [tonalidad, setTonalidad] = useState("");
  const [bpm, setBpm] = useState("");
  const [compas, setCompas] = useState("4/4");
  const [texto, setTexto] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { cargarBiblioteca(); }, [cargarBiblioteca]);

  useEffect(() => {
    if (!id) return;
    cargarCancion(id).then((c) => {
      if (c) {
        const v = c.versions.find((x) => x.es_original) ?? c.versions[0];
        setBase(c);
        setTitulo(c.titulo);
        setArtista(c.artista);
        setAutor(c.autor);
        setGenero(c.genero || "Adoración");
        setIdioma(c.idioma || "Español");
        setTonalidad(v?.tonalidad ?? "");
        setBpm(v?.bpm ? String(v.bpm) : "");
        setCompas(v?.compas || "4/4");
        setTexto(v ? versionATextoEditor(v) : "");
      }
      setCargando(false);
    });
  }, [id]);

  const leida = useMemo(() => chordProACancion(texto), [texto]);
  const tonoVista = tonalidad.trim() || leida.tonalidad;

  const guardar = async () => {
    setError(null);
    const tit = titulo.trim() || leida.titulo;
    if (!tit) return setError("Falta el título de la canción.");
    if (leida.secciones.length === 0) return setError("La canción no tiene letra ni acordes.");

    setGuardando(true);
    const ahora = new Date().toISOString();
    const vBase = base?.versions.find((x) => x.es_original) ?? base?.versions[0];
    const version: Omit<Version, "id"> = {
      nombre: vBase?.nombre ?? "Original",
      duracion_segundos: vBase?.duracion_segundos ?? 0,
      es_original: vBase?.es_original ?? true,
      tonalidad: tonoVista,
      bpm: parseInt(bpm, 10) || leida.bpm || 0,
      compas: compas.trim() || "4/4",
      secciones: leida.secciones,
    };

    let nuevoId = base?.id ?? "";
    if (!base) {
      try {
        nuevoId = await siguienteIdLibre();
      } catch {
        setError("No se pudo conectar con la base de datos para asignar el número de la canción. Intenta de nuevo.");
        setGuardando(false);
        return;
      }
    }
    for (let intento = 0; intento < 5; intento++) {
      const cancion: Cancion = {
        id: nuevoId,
        titulo: tit,
        artista: artista.trim() || leida.artista,
        autor: autor.trim() || leida.autor,
        genero: genero.trim(),
        idioma: idioma.trim(),
        favorita: base?.favorita ?? false,
        activa: true,
        fecha_creacion: base?.fecha_creacion ?? ahora,
        fecha_actualizacion: ahora,
        versions: base && vBase
          ? base.versions.map((x) => (x.id === vBase.id ? { ...version, id: x.id } : x))
          : [{ ...version, id: `${nuevoId}-v001` }],
      };
      const r = await guardarCancion(cancion, !base);
      if (r.ok) {
        router.push(`/canciones/${nuevoId}`);
        return;
      }
      // Otra persona creó una canción con el mismo número justo antes: probar el siguiente.
      if (!base && r.duplicado) {
        try {
          nuevoId = await siguienteIdLibre();
          continue;
        } catch { /* cae al mensaje de error */ }
      }
      setError(`No se pudo guardar: ${r.error}`);
      break;
    }
    setGuardando(false);
  };

  const ocultar = async () => {
    if (!base) return;
    if (!confirm(`¿Ocultar "${base.titulo}" de la biblioteca? Podrá recuperarse desde la base de datos.`)) return;
    setGuardando(true);
    const r = await guardarCancion({ ...base, activa: false, fecha_actualizacion: new Date().toISOString() }, false);
    if (r.ok) router.push("/canciones");
    else {
      setError(`No se pudo ocultar: ${r.error}`);
      setGuardando(false);
    }
  };

  if (cargando) {
    return <div className="max-w-6xl mx-auto h-96 bg-card rounded-xl border border-border animate-pulse" />;
  }
  if (id && !base) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
        <p>Canción no encontrada</p>
        <Link href="/canciones" className="mt-2 text-primary hover:underline text-sm">Volver a la biblioteca</Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <Link
        href={id ? `/canciones/${id}` : "/canciones"}
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        {id ? "Volver a la canción" : "Volver a la biblioteca"}
      </Link>

      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-bold text-foreground">{id ? "Editar canción" : "Nueva canción"}</h1>
        <div className="flex items-center gap-2">
          {base && (
            <button
              onClick={ocultar}
              disabled={guardando}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 disabled:opacity-50 transition-colors"
            >
              <EyeOff className="w-4 h-4" />
              Ocultar
            </button>
          )}
          <button
            onClick={guardar}
            disabled={guardando}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {guardando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Guardar
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-lg border border-red-500/40 bg-red-500/10 text-sm text-red-400">{error}</div>
      )}

      {/* Datos */}
      <div className="bg-card border border-border rounded-xl p-4 grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="col-span-2">
          <Campo etiqueta="Título *">
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} className={claseCampo} placeholder={leida.titulo || "Ej: Viene Un Rey"} />
          </Campo>
        </div>
        <div className="col-span-2">
          <Campo etiqueta="Artista">
            <input value={artista} onChange={(e) => setArtista(e.target.value)} className={claseCampo} placeholder={leida.artista} />
          </Campo>
        </div>
        <div className="col-span-2">
          <Campo etiqueta="Autor">
            <input value={autor} onChange={(e) => setAutor(e.target.value)} className={claseCampo} placeholder={leida.autor} />
          </Campo>
        </div>
        <Campo etiqueta="Tono">
          <input value={tonalidad} onChange={(e) => setTonalidad(e.target.value)} list="tonos" className={claseCampo} placeholder={leida.tonalidad || "Ej: G"} />
          <datalist id="tonos">{TONOS.map((t) => <option key={t} value={t} />)}</datalist>
        </Campo>
        <Campo etiqueta="BPM">
          <input value={bpm} onChange={(e) => setBpm(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className={claseCampo} placeholder={leida.bpm ? String(leida.bpm) : "Ej: 72"} />
        </Campo>
        <Campo etiqueta="Compás">
          <input value={compas} onChange={(e) => setCompas(e.target.value)} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Género">
          <input value={genero} onChange={(e) => setGenero(e.target.value)} className={claseCampo} />
        </Campo>
        <Campo etiqueta="Idioma">
          <input value={idioma} onChange={(e) => setIdioma(e.target.value)} className={claseCampo} />
        </Campo>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Texto */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">Letra y acordes</span>
            <button
              onClick={() => setTexto(versionATextoEditor(leida))}
              disabled={leida.secciones.length === 0}
              title="Reescribe el texto con los acordes entre corchetes, tal como se guardará"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 transition-colors"
            >
              <Wand2 className="w-3.5 h-3.5" />
              Pasar a ChordPro
            </button>
          </div>
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            spellCheck={false}
            wrap="off"
            placeholder={EJEMPLO}
            className="w-full min-h-[28rem] font-mono text-sm leading-relaxed bg-card border border-border rounded-xl p-4 text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary/50 resize-y"
          />
          <div className="text-xs text-muted-foreground space-y-1 bg-card border border-border rounded-lg p-3">
            <p className="font-medium text-foreground">Cómo escribir la canción</p>
            <p>• <b>Secciones:</b> una línea como <code>Verso 1:</code>, <code>Coro:</code>, <code>Puente:</code>, <code>Intro:</code> o <code>[CORO]</code>.</p>
            <p>• <b>Acordes en línea:</b> entre corchetes justo antes de la sílaba, ej. <code>Tu [G]nombre po[D/F#]dría</code>.</p>
            <p>• <b>Acordes sobre la letra:</b> también puedes pegar una línea de acordes encima de la línea de letra, como en Word o en sitios de cifrados.</p>
          </div>
        </div>

        {/* Vista previa */}
        <div className="space-y-2">
          <span className="text-sm font-medium text-foreground">
            Vista previa {tonoVista && <span className="font-mono text-blue-400 ml-1">{tonoVista}</span>}
          </span>
          <div className="bg-card border border-border rounded-xl p-5 space-y-6 min-h-[28rem]">
            {leida.secciones.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-16">La vista previa aparecerá aquí mientras escribes.</p>
            ) : (
              leida.secciones.map((s) => (
                <div key={s.id} className="space-y-2">
                  <span className="inline-block text-xs font-semibold px-2.5 py-1 rounded-full border bg-secondary text-muted-foreground border-border">
                    {etiquetaSeccion(s)}
                  </span>
                  <div>
                    {s.lineas.map((l, i) => (
                      <LineaConAcordes key={i} texto={l.texto} acordes={l.acordes} semitonos={0} tonalidad={tonoVista} />
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
