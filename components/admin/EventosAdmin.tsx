"use client";

import Link from "next/link";
import VistasAdmin from "@/components/admin/VistasAdmin";
import MundialPanel from "@/components/admin/MundialPanel";
import ReyesPanel from "@/components/admin/ReyesPanel";
import LigaEquiposPanel from "@/components/admin/LigaEquiposPanel";

// Eventos temporales del juego. El estado ("jugado" o no) y las descripciones
// se mantienen aquí a mano: cuando un evento termine, cambia `jugado` a true.
interface EventoInfo {
  id: string;
  nombre: string;
  jugado: boolean;
  fecha: string;
  descripcion: string;
  detalles: string[];
}

const EVENTOS: EventoInfo[] = [
  {
    id: "mundial",
    nombre: "Mundial (Gukesh vs Sindarov)",
    jugado: true,
    fecha: "Match por el título mundial, 2026",
    descripcion:
      "Evento temporal y reversible sobre el match del Campeonato del Mundo. Sustituye Plantilla por Match y oculta el Mercado mientras está encendido.",
    detalles: [
      "Pronósticos por partida (tablas, Gukesh o Sindarov) y voto final del campeón; los puntos se calculan al leer.",
      "Saldo especial del evento (500 M) con respaldo de los saldos previos y restauración al cerrar.",
      "Concesión de un icono especial a los participantes y archivo de la clasificación anterior.",
    ],
  },
  {
    id: "reyes",
    nombre: "Torneo de Reyes",
    jugado: false,
    fecha: "V Open Activo de Reyes Beraun Bera · 2 de enero de 2027 · 7 rondas",
    descripcion:
      "Evento aparte sin tocar saldos, plantillas ni mercado: la pestaña Reyes sustituye a Plantilla y oculta el Mercado mientras está activo.",
    detalles: [
      "Presupuesto de 600 M y hasta 6 jugadores por equipo, con capitán y tope de puntos por jugador.",
      "Precios del mercado normal, jugadoras x2 y premio por equipos de club (estrellas elegidas a mano).",
      "Participantes y resultados de cada ronda desde Chess-Results, con consulta a la FIDE; los menores se guardan sin nombre.",
    ],
  },
  {
    id: "liga-equipos",
    nombre: "Liga por Equipos",
    jugado: false,
    fecha: "Liga Gipuzkoana de ajedrez por equipos 2027 (Kirolak)",
    descripcion:
      "Lectura de equipos, emparejamientos y marcadores de la liga por equipos de Gipuzkoa para mostrarlos en la pestaña Torneos.",
    detalles: [
      "Cuatro divisiones: Preferente, Primera, Segunda y Tercera.",
      "Nada se guarda sin pulsar «Guardar»; reimportar es seguro porque actualiza lo que haya cambiado.",
    ],
  },
];

function Resumen() {
  return (
    <div className="grid gap-4">
      {EVENTOS.map((e) => (
        <article
          key={e.id}
          className="flex flex-col gap-2 rounded-xl border border-neutral-200 p-4 dark:border-neutral-800"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{e.nombre}</h2>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                e.jugado
                  ? "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300"
              }`}
            >
              {e.jugado ? "Jugado" : "Por jugar"}
            </span>
          </div>
          <p className="text-xs text-neutral-500">{e.fecha}</p>
          <p className="text-sm">{e.descripcion}</p>
          <ul className="list-disc pl-5 text-sm text-neutral-600 dark:text-neutral-400">
            {e.detalles.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
          <div>
            <Link
              href={`/admin/eventos?vista=${e.id}`}
              className="text-sm font-medium text-accent underline underline-offset-2"
            >
              Abrir la gestión de este evento
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function EventosAdmin() {
  return (
    <VistasAdmin
      vistas={[
        { id: "resumen", label: "Resumen", contenido: <Resumen /> },
        { id: "mundial", label: "Mundial", contenido: <MundialPanel /> },
        { id: "reyes", label: "Reyes", contenido: <ReyesPanel /> },
        { id: "liga-equipos", label: "Liga por Equipos", contenido: <LigaEquiposPanel /> },
      ]}
    />
  );
}
