import VistasAdmin from "@/components/admin/VistasAdmin";
import TorneosPanel from "@/components/admin/TorneosPanel";
import ResultadosPanel from "@/components/admin/ResultadosPanel";

// Torneos y resultados en una sola pestaña: la lista de torneos (crear,
// editar, borrar) y, en la otra subpestaña, las rondas y los resultados.
export default function AdminTorneosPage() {
  return (
    <VistasAdmin
      vistas={[
        { id: "torneos", label: "Torneos", contenido: <TorneosPanel /> },
        { id: "resultados", label: "Resultados", contenido: <ResultadosPanel /> },
      ]}
    />
  );
}
