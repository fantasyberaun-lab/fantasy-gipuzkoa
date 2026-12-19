"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import { createClient } from "@/lib/supabase/client";
import { fetchReyesEstado, type ReyesEstado } from "@/lib/supabase/reyesQueries";
import ClasificacionReyes from "@/components/reyes/ClasificacionReyes";

// La clasificación del Torneo de Reyes dentro de la pestaña Clasificación (como la del Mundial).
// Carga el estado del evento y lo refresca cada minuto.
export default function ClasificacionReyesVista() {
  const { t } = useIdioma();
  const supabase = useMemo(() => createClient(), []);
  const [estado, setEstado] = useState<ReyesEstado | null | undefined>(undefined);
  const [offset, setOffset] = useState(0);
  const [ahora, setAhora] = useState(() => Date.now());

  const cargar = useCallback(async () => {
    const e = await fetchReyesEstado(supabase);
    setEstado(e);
    if (e) setOffset(new Date(e.ahora).getTime() - Date.now());
  }, [supabase]);

  useEffect(() => {
    cargar();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") cargar();
    }, 60 * 1000);
    return () => clearInterval(id);
  }, [cargar]);

  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (estado === undefined) return <p className="text-sm text-neutral-500">{t.reyes.cargando}</p>;
  if (estado === null) return <p className="text-sm text-neutral-500">{t.reyes.inactivo}</p>;
  const cerrada = estado.cerrada || new Date(estado.cierre).getTime() - (ahora + offset) <= 0;
  return <ClasificacionReyes estado={estado} cerrada={cerrada} />;
}
