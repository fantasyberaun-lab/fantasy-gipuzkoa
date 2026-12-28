"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Globo } from "@/components/admin/VistasAdmin";
import { useContadoresAdmin } from "@/components/admin/useContadoresAdmin";

// Las pestañas con subpestañas (Torneos, Funciones extra, Eventos) llevan la
// vista en la URL (?vista=…). Las rutas antiguas (/admin/resultados,
// /admin/mundial…) redirigen a su subpestaña.
const TABS = [
  { href: "/admin", label: "Jugadores" },
  { href: "/admin/torneos", label: "Torneos" },
  { href: "/admin/actividad", label: "Actividad" },
  { href: "/admin/variables", label: "Variables" },
  { href: "/admin/funciones-extra", label: "Funciones extra" },
  { href: "/admin/eventos", label: "Eventos" },
];

export default function AdminNav() {
  const pathname = usePathname();
  // Pendientes (sugerencias sin leer + denuncias) para el globo de "Funciones
  // extra". Se recuentan al cambiar de pestaña.
  const { sugerencias, denuncias } = useContadoresAdmin(pathname);

  return (
    <nav className="flex gap-6 overflow-x-auto border-b border-neutral-200 dark:border-neutral-800">
      {TABS.map((tab) => {
        const isActive = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`-mb-px whitespace-nowrap border-b-2 pb-3 text-sm font-medium transition-colors ${
              isActive
                ? "border-accent text-accent"
                : "border-transparent text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
            }`}
          >
            {tab.label}
            {tab.href === "/admin/funciones-extra" && (
              <Globo n={sugerencias + denuncias} />
            )}
          </Link>
        );
      })}
    </nav>
  );
}
