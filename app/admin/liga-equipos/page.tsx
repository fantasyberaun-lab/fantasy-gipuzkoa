import { redirect } from "next/navigation";

// Ruta antigua: ahora vive como subpestaña de Eventos.
export default function Page() {
  redirect("/admin/eventos?vista=liga-equipos");
}
