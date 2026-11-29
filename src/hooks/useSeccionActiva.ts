"use client";

import { RefObject, useEffect, useState } from "react";

// Indica qué sección se está leyendo según el desplazamiento del contenedor
// (la última cuyo inicio pasó por el cuarto superior de la pantalla) y
// permite saltar a una sección. Cada sección se marca con data-seccion="id".
export function useSeccionActiva(contenedor: RefObject<HTMLElement | null>, ids: string[]) {
  const clave = ids.join(",");
  const [activa, setActiva] = useState<string | null>(ids[0] ?? null);

  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    const lista = clave ? clave.split(",") : [];
    let raf = 0;
    const calcular = () => {
      raf = 0;
      const arriba = el.getBoundingClientRect().top;
      const limite = el.clientHeight * 0.25;
      let actual = lista[0] ?? null;
      for (const id of lista) {
        const s = el.querySelector<HTMLElement>(`[data-seccion="${id}"]`);
        if (s && s.getBoundingClientRect().top - arriba <= limite) actual = id;
      }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2 && lista.length) actual = lista[lista.length - 1];
      setActiva(actual);
    };
    const programar = () => { if (!raf) raf = requestAnimationFrame(calcular); };
    programar();
    el.addEventListener("scroll", programar, { passive: true });
    return () => {
      el.removeEventListener("scroll", programar);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [contenedor, clave]);

  // Salto instantáneo: con el desplazamiento automático corriendo, un salto
  // animado se cortaría.
  const irASeccion = (id: string) => {
    const el = contenedor.current;
    const s = el?.querySelector<HTMLElement>(`[data-seccion="${id}"]`);
    if (!el || !s) return;
    const destino = el.scrollTop + s.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
    el.scrollTo({ top: destino, behavior: "instant" });
  };

  return { activa, irASeccion };
}
