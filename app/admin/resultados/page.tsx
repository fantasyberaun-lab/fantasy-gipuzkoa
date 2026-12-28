import { redirect } from "next/navigation";

// Ruta antigua: ahora vive como subpestaña de Torneos.
export default function Page() {
  redirect("/admin/torneos?vista=resultados");
}
