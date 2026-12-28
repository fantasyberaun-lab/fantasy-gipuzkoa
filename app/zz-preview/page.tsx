"use client";
/* eslint-disable */
// TEMPORAL: vista previa del aviso con datos inventados. No subir.
import AvisoPlantillaReyes from "@/components/reyes/AvisoPlantillaReyes";
import BarraPlantillaReyes from "@/components/reyes/BarraPlantillaReyes";

const j = (id: string, nombre: string, equipoId: string | null, sexo: string) => ({ id, nombre, equipoId, sexo });
const js = [j("1", "Irune Jimenez Legazkue", "g", "F"), j("2", "Juan David Becerra", "g", "M"), j("3", "Hugo Rodriguez Alvarez", "g", "M"), j("4", "Daylin Magarino", "c", "F"), j("5", "Mencia Montes", "c", "F")];
const estado: any = {
  equipos: [{ id: "g", nombre: "Gros Xake Taldea" }, { id: "c", nombre: "Corre Plátano" }],
  maxJugadores: 6, maxJugadoras: 2, presupuesto: 600,
  mi: { tiene: true, equipoId: "c", jugadores: js.map((x) => x.id) },
};
const b: any = {
  porId: new Map(js.map((x) => [x.id, x])), jugadoras: 3, deOtroEquipo: js.slice(0, 3), equipoId: "c",
  sucio: false, elegidos: js.map((x) => x.id), gastado: 512.3, restante: 87.7, guardando: false, msg: null, guardar() {},
};
export default function P() {
  return (
    <div className="mx-auto flex max-w-[390px] flex-col gap-5 p-4">
      <AvisoPlantillaReyes estado={estado} b={b} />
      <BarraPlantillaReyes estado={estado} b={b} />
    </div>
  );
}
