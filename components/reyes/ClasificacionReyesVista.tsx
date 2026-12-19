"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import { useGameState } from "@/components/GameStateProvider";
import { createClient } from "@/lib/supabase/client";
import { fetchReyesEstado, type ReyesEstado } from "@/lib/supabase/reyesQueries";
import ClasificacionReyes from "@/components/reyes/ClasificacionReyes";

// La clasificación del Torneo de Reyes dentro de la pestaña Clasificación (como la del Mundial).
// Carga el estado del evento y lo refresca cada minuto.
export default function ClasificacionReyesVista() {
  const { t } = useIdioma();
  const supabase = useMemo(() => createClient(), []);
  // Clasificación de la liga activa (0156).
  const { equipo, cargando } = useGameState();
  const ligaId = cargando ? null : equipo.leagueId || null;
  const [estado, setEstado] = useState<ReyesEstado | null | undefined>(undefined);
  const [offset, setOffset] = useState(0);
  const [ahora, setAhora] = useState(() => Date.now());

  const cargar = useCallback(async () => {
    const e = await fetchReyesEstado(supabase, ligaId);
    setEstado(e);
    if (e) setOffset(new Date(e.ahora).getTime() - Date.now());
  }, [supabase, ligaId]);

  useEffect(() => {
    if (cargando) return;
    cargar();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") cargar();
    }, 60 * 1000);
    return () => clearInterval(id);
  }, [cargar, cargando]);

  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (estado === undefined) return <p className="text-sm text-neutral-500">{t.reyes.cargando}</p>;
  if (estado === null) return <p className="text-sm text-neutral-500">{t.reyes.inactivo}</p>;
  const cerrada = estado.cerrada || new Date(estado.cierre).getTime() - (ahora + offset) <= 0;
  return <ClasificacionReyes estado={estado} cerrada={cerrada} />;
}
