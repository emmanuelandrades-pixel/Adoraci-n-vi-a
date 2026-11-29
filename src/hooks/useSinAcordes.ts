"use client";

import { useCallback, useEffect, useState } from "react";

// Preferencia "solo letra" (sin acordes), recordada en el dispositivo y
// compartida entre el modo ensayo y el modo en vivo.
const CLAVE = "ensayo-sin-acordes";

function leer() {
  try { return localStorage.getItem(CLAVE) === "1"; } catch { return false; }
}

export function useSinAcordes() {
  const [sinAcordes, setSinAcordes] = useState(leer);
  const alternarAcordes = useCallback(() => setSinAcordes((v) => !v), []);
  useEffect(() => {
    try { localStorage.setItem(CLAVE, sinAcordes ? "1" : "0"); } catch { /* sin almacenamiento */ }
  }, [sinAcordes]);
  return { sinAcordes, alternarAcordes };
}
