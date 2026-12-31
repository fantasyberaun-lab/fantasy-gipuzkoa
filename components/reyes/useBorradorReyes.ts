"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useIdioma } from "@/components/IdiomaProvider";
import { guardarPlantillaReyes, type ReyesEstado, type ReyesJugador } from "@/lib/supabase/reyesQueries";

// Valor del equipo elegido: "" = sin elegir, otro = id del equipo. Hay que elegir siempre un equipo
// (no existe la opción «sin equipo»); los independientes se pueden fichar con cualquier equipo.
export const SIN_ELEGIR = "";

export interface MensajeReyes {
  ok: boolean;
  texto: string;
}

// Borrador de la plantilla (equipo, fichajes y capitán) compartido por las subpestañas
// "Fichajes" y "Mi plantilla". Solo se guarda al pulsar "Guardar": el servidor valida todo.
export function useBorradorReyes(estado: ReyesEstado, onGuardada: () => Promise<void>) {
  const { t } = useIdioma();
  const p = t.reyes.plantilla;
  const supabase = useMemo(() => createClient(), []);

  // Una plantilla antigua sin equipo obliga a elegir uno antes de volver a guardar.
  const inicialEquipo = estado.mi.equipoId ?? SIN_ELEGIR;
  const [equipo, setEquipo] = useState<string>(inicialEquipo);
  const [elegidos, setElegidos] = useState<string[]>(estado.mi.jugadores);
  const [capitan, setCapitan] = useState<string | null>(estado.mi.capitanId);
  const [guardando, setGuardando] = useState(false);
  const [msg, setMsg] = useState<MensajeReyes | null>(null);

  const porId = useMemo(() => new Map(estado.jugadores.map((j) => [j.id, j])), [estado.jugadores]);
  const equipoId = equipo === SIN_ELEGIR ? null : equipo;
  const gastado = elegidos.reduce((s, id) => s + (porId.get(id)?.precio ?? 0), 0);
  const restante = estado.presupuesto - gastado;
  const lleno = elegidos.length >= estado.maxJugadores;
  const seleccion = elegidos.map((id) => porId.get(id)).filter((j): j is ReyesJugador => !!j);

  const jugadoras = seleccion.filter((j) => j.sexo === "F").length;
  const cupoJugadoras = jugadoras >= estado.maxJugadoras;

  // Fichados de un equipo que no es el elegido (su club pasó a ser equipo después de ficharlos).
  const deOtroEquipo =
    equipo === SIN_ELEGIR ? [] : seleccion.filter((j) => j.equipoId !== null && j.equipoId !== equipoId);

  const sucio =
    equipo !== inicialEquipo ||
    capitan !== estado.mi.capitanId ||
    elegidos.length !== estado.mi.jugadores.length ||
    elegidos.some((id) => !estado.mi.jugadores.includes(id));

  function cambiarEquipo(valor: string) {
    if (valor === equipo) return;
    const nuevo = valor === SIN_ELEGIR ? null : valor;
    // Se quitan los jugadores que ya no son de este equipo ni independientes.
    const quedan = elegidos.filter((id) => {
      const j = porId.get(id);
      return j && (j.equipoId === null || j.equipoId === nuevo);
    });
    const quitados = elegidos.length - quedan.length;
    setEquipo(valor);
    setElegidos(quedan);
    if (capitan && !quedan.includes(capitan)) setCapitan(quedan[0] ?? null);
    setMsg(quitados > 0 ? { ok: false, texto: p.quitadosAlCambiar(quitados) } : null);
  }

  function alternar(j: ReyesJugador) {
    setMsg(null);
    if (elegidos.includes(j.id)) {
      const quedan = elegidos.filter((id) => id !== j.id);
      setElegidos(quedan);
      if (capitan === j.id) setCapitan(quedan[0] ?? null);
    } else {
      if (j.sexo === "F" && cupoJugadoras) return setMsg({ ok: false, texto: p.maxJugadorasAviso(estado.maxJugadoras) });
      setElegidos([...elegidos, j.id]);
      if (!capitan) setCapitan(j.id);
    }
  }

  function elegirCapitan(id: string) {
    setCapitan(id);
    setMsg(null);
  }

  async function guardar() {
    setMsg(null);
    if (equipo === SIN_ELEGIR) return setMsg({ ok: false, texto: p.falta.equipo });
    if (elegidos.length === 0) return setMsg({ ok: false, texto: p.falta.jugadores });
    if (!capitan) return setMsg({ ok: false, texto: p.falta.capitan });
    if (jugadoras > estado.maxJugadoras)
      return setMsg({ ok: false, texto: p.sobranJugadoras(jugadoras, estado.maxJugadoras) });
    if (deOtroEquipo.length > 0)
      return setMsg({ ok: false, texto: p.quitaDeOtroEquipo(deOtroEquipo.map((j) => j.nombre).join(", ")) });
    setGuardando(true);
    // Se guarda en la liga a la que se refiere el estado cargado (0156).
    const res = await guardarPlantillaReyes(supabase, equipoId, elegidos, capitan, estado.ligaId);
    setGuardando(false);
    if (res.ok) {
      setMsg({ ok: true, texto: p.guardada });
      await onGuardada();
    } else {
      setMsg({ ok: false, texto: res.mensaje });
    }
  }

  return {
    equipo, equipoId, elegidos, capitan, seleccion, porId,
    gastado, restante, lleno, jugadoras, cupoJugadoras, deOtroEquipo, sucio, guardando, msg,
    cambiarEquipo, alternar, elegirCapitan, guardar,
  };
}

export type BorradorReyes = ReturnType<typeof useBorradorReyes>;
