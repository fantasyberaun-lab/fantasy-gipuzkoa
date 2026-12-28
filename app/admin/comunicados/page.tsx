import { redirect } from "next/navigation";

// Ruta antigua: ahora vive como subpestaña de Funciones extra.
export default function Page() {
  redirect("/admin/funciones-extra?vista=comunicados");
}
