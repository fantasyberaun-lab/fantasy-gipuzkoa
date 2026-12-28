"use client";

import { useIdioma } from "@/components/IdiomaProvider";
import type { ReyesEstado, ReyesJugador } from "@/lib/supabase/reyesQueries";
import type { BorradorReyes } from "./useBorradorReyes";

// Aviso fijo arriba de la pestaña Reyes, solo para quien tiene una plantilla que no cumple las
// reglas (jugadores de un equipo que no es el suyo, p. ej. porque su club pasó a ser equipo después
// de ficharlos, o más jugadoras del máximo). Si no hay errores, no se pinta nada.
export default function AvisoPlantillaReyes({ estado, b }: { estado: ReyesEstado; b: BorradorReyes }) {
  const { t } = useIdioma();
  const p = t.reyes.plantilla;
  const nombreEquipo = (id: string | null) => estado.equipos.find((e) => e.id === id)?.nombre ?? p.equipoSin;

  const guardada = estado.mi.jugadores.map((id) => b.porId.get(id)).filter((j): j is ReyesJugador => !!j);
  const malGuardada =
    estado.mi.tiene &&
    (guardada.some((j) => j.equipoId !== null && j.equipoId !== estado.mi.equipoId) ||
      guardada.filter((j) => j.sexo === "F").length > estado.maxJugadoras);
  const sobranJugadoras = b.jugadoras > estado.maxJugadoras;
  const hayErrores = b.deOtroEquipo.length > 0 || sobranJugadoras;

  // Corregida en pantalla pero sin guardar: la que cuenta sigue siendo la antigua.
  if (!hayErrores && !(malGuardada && b.sucio)) return null;

  return (
    <div
      role="alert"
      className="flex flex-col gap-1.5 rounded-xl border-2 border-red-500 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-200"
    >
      {hayErrores ? (
        <>
          <p className="font-bold">{p.avisoTitulo}</p>
          {b.deOtroEquipo.length > 0 && (
            <div>
              <p>{p.otroEquipo(nombreEquipo(b.equipoId))}</p>
              <ul className="my-1 list-disc pl-5">
                {b.deOtroEquipo.map((j) => (
                  <li key={j.id}>
                    <span className="font-semibold">{j.nombre}</span> · {nombreEquipo(j.equipoId)}
                  </li>
                ))}
              </ul>
              <p>{p.otroEquipoAyuda}</p>
            </div>
          )}
          {sobranJugadoras && <p>{p.sobranJugadoras(b.jugadoras, estado.maxJugadoras)}</p>}
        </>
      ) : (
        <p className="font-bold">{p.faltaGuardar}</p>
      )}
    </div>
  );
}
