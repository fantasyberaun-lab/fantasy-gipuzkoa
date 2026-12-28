import { Suspense } from "react";
import FuncionesExtra from "@/components/admin/FuncionesExtra";

export default function AdminFuncionesExtraPage() {
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
      <FuncionesExtra />
    </Suspense>
  );
}
