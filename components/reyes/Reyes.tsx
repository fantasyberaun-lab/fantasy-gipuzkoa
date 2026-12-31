"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useIdioma } from "@/components/IdiomaProvider";
import { useReyes } from "@/components/ReyesProvider";
import { useGameState } from "@/components/GameStateProvider";
import { createClient } from "@/lib/supabase/client";
import { fetchReyesEstado, type ReyesEstado } from "@/lib/supabase/reyesQueries";
import { cuentaAtras } from "@/lib/mundial";
import AvisoPlantillaReyes from "@/components/reyes/AvisoPlantillaReyes";
import InfoReyes from "@/components/reyes/InfoReyes";
import FichajesReyes from "@/components/reyes/FichajesReyes";
import MiPlantillaReyes from "@/components/reyes/MiPlantillaReyes";
import { useBorradorReyes, type BorradorReyes } from "@/components/reyes/useBorradorReyes";

type Pestana = "info" | "fichar" | "plantilla";

// Evento "Torneo de Reyes" (0148). Carga todo el estado en una llamada y lo refresca cada minuto
// (durante el torneo llegan resultados nuevos). La clasificación vive en la pestaña Clasificación
// y los datos del torneo en Torneos; aquí hay tres subpestañas: información, fichajes y mi plantilla.
export default function Reyes() {
  const { t } = useIdioma();
  const r = t.reyes;
  const supabase = useMemo(() => createClient(), []);
  // La plantilla es por liga (0156): se carga la de la liga activa.
  const { equipo, cargando } = useGameState();
  const ligaId = cargando ? null : equipo.leagueId || null;
  // undefined = cargando, null = evento inactivo o error.
  const [estado, setEstado] = useState<ReyesEstado | null | undefined>(undefined);
  const [offset, setOffset] = useState(0); // reloj del servidor - reloj de la pantalla
  const [ahora, setAhora] = useState(() => Date.now());
  const [pestana, setPestana] = useState<Pestana>("info");

  const cargar = useCallback(async () => {
    const e = await fetchReyesEstado(supabase, ligaId);
    setEstado(e);
    if (e) setOffset(new Date(e.ahora).getTime() - Date.now());
  }, [supabase, ligaId]);

  useEffect(() => {
    // Hasta saber la liga no se pide nada: si no, se cargaría la plantilla de otra liga.
    if (cargando) return;
    setEstado(undefined);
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

  if (estado === undefined) return <p className="text-sm text-neutral-500">{r.cargando}</p>;
  if (estado === null) return <p className="text-sm text-neutral-500">{r.inactivo}</p>;
  return (
    // key: al cambiar de liga, el borrador empieza de cero con la plantilla de la nueva liga.
    <ReyesVista
      key={estado.ligaId ?? "sin-liga"}
      estado={estado}
      offset={offset}
      ahora={ahora}
      pestana={pestana}
      setPestana={setPestana}
      onGuardada={cargar}
    />
  );
}

function ReyesVista({
  estado,
  offset,
  ahora,
  pestana,
  setPestana,
  onGuardada,
}: {
  estado: ReyesEstado;
  offset: number;
  ahora: number;
  pestana: Pestana;
  setPestana: (p: Pestana) => void;
  onGuardada: () => Promise<void>;
}) {
  const { t, locale } = useIdioma();
  const r = t.reyes;
  // El borrador vive aquí para no perderse al cambiar de subpestaña.
  const b: BorradorReyes = useBorradorReyes(estado, onGuardada);
  // La cabecera ("Saldo Reyes") enseña el presupuesto que queda con la plantilla que estás montando.
  const { fijarBorrador } = useReyes();
  useEffect(() => {
    fijarBorrador({ restante: b.restante, presupuesto: estado.presupuesto });
  }, [b.restante, estado.presupuesto, fijarBorrador]);
  useEffect(() => () => fijarBorrador(null), [fijarBorrador]);

  const restanteMs = new Date(estado.cierre).getTime() - (ahora + offset);
  const cerrada = estado.cerrada || restanteMs <= 0;
  const fechaCierre = new Intl.DateTimeFormat(locale, {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  }).format(new Date(estado.cierre));

  const pestanas: { id: Pestana; texto: string }[] = [
    { id: "info", texto: r.pestanas.info },
    { id: "fichar", texto: r.pestanas.fichar },
    { id: "plantilla", texto: r.pestanas.plantilla },
  ];

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-xl font-bold">{r.titulo}</h1>
        <p className="text-sm text-neutral-500">{r.subtitulo}</p>
        <p
          className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${
            cerrada ? "bg-neutral-100 dark:bg-neutral-800" : "bg-gold/20"
          }`}
        >
          {cerrada ? (
            r.cerradas
          ) : (
            <>
              {r.cierraEn} <span className="font-bold tabular-nums">{cuentaAtras(restanteMs)}</span>
            </>
          )}
          <span className="block text-xs font-normal text-neutral-500">{r.cierreFecha(fechaCierre)}</span>
        </p>
      </header>

      {!cerrada && <AvisoPlantillaReyes estado={estado} b={b} />}

      <div role="tablist" className="flex gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-neutral-800">
        {pestanas.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setPestana(p.id)}
            className={`flex-1 rounded-md px-2 py-2 text-sm font-semibold transition-colors ${
              pestana === p.id
                ? "bg-white text-accent shadow-sm dark:bg-neutral-900"
                : "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      {pestana === "info" && <InfoReyes estado={estado} onVerFichajes={() => setPestana("fichar")} />}
      {pestana === "fichar" && (
        <FichajesReyes estado={estado} cerrada={cerrada} b={b} onIrAMiPlantilla={() => setPestana("plantilla")} />
      )}
      {pestana === "plantilla" && (
        <MiPlantillaReyes estado={estado} cerrada={cerrada} b={b} onIrAFichajes={() => setPestana("fichar")} />
      )}
    </div>
  );
}
