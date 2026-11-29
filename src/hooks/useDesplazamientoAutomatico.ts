"use client";

import { RefObject, useCallback, useEffect, useState } from "react";

// Velocidad en "tamaños de letra por segundo", así la sensación es la misma
// con letra chica o grande. Nivel 1 ≈ un renglón cada 3 segundos; cada nivel
// es ~25 % más rápido que el anterior.
const VELOCIDADES_EM_POR_S = [0.45, 0.57, 0.71, 0.89, 1.12, 1.41, 1.77, 2.22, 2.79, 3.5];
export const VELOCIDAD_MIN = 1;
export const VELOCIDAD_MAX = VELOCIDADES_EM_POR_S.length;

export function useDesplazamientoAutomatico(
  contenedor: RefObject<HTMLElement | null>,
  fontSize: number,
  velocidadInicial = 3,
) {
  const [reproduciendo, setReproduciendo] = useState(false);
  const [velocidad, setVelocidadEstado] = useState(velocidadInicial);

  useEffect(() => {
    if (!reproduciendo) return;
    let raf = 0;
    let previo = performance.now();
    let acumulado = 0;
    const pxPorSegundo = VELOCIDADES_EM_POR_S[velocidad - 1] * fontSize;
    const paso = (t: number) => {
      const el = contenedor.current;
      if (!el) return;
      acumulado += (pxPorSegundo * Math.min(100, t - previo)) / 1000;
      previo = t;
      const px = Math.floor(acumulado);
      if (px > 0) {
        el.scrollTop += px;
        acumulado -= px;
      }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) {
        setReproduciendo(false);
        return;
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [reproduciendo, velocidad, fontSize, contenedor]);

  const alternar = useCallback(() => setReproduciendo((r) => !r), []);
  const pausar = useCallback(() => setReproduciendo(false), []);
  const setVelocidad = useCallback(
    (v: number | ((v: number) => number)) =>
      setVelocidadEstado((actual) => {
        const n = typeof v === "function" ? v(actual) : v;
        return Math.max(VELOCIDAD_MIN, Math.min(VELOCIDAD_MAX, n));
      }),
    [],
  );

  return { reproduciendo, alternar, pausar, velocidad, setVelocidad };
}
