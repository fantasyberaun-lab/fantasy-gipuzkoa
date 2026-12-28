"use client";

import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export interface VistaAdmin {
  id: string;
  label: string;
  /** Globo con un recuento (p. ej. sugerencias sin leer). 0 o ausente: sin globo. */
  badge?: number;
  contenido: ReactNode;
}

export function Globo({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-1.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
      {n > 9 ? "9+" : n}
    </span>
  );
}

// Subpestañas de una pestaña del panel. La vista activa va en la URL
// (?vista=<id>) para poder enlazarla y para que las rutas antiguas
// (/admin/resultados, /admin/mundial…) redirijan a la vista correcta. Solo se
// monta la vista activa: las demás no hacen ninguna consulta hasta abrirse.
function Contenido({ vistas }: { vistas: VistaAdmin[] }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pedida = params.get("vista");
  const activa = vistas.find((v) => v.id === pedida) ?? vistas[0];

  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" className="flex flex-wrap gap-2">
        {vistas.map((v) => {
          const esActiva = v.id === activa.id;
          return (
            <Link
              key={v.id}
              role="tab"
              aria-selected={esActiva}
              href={`${pathname}?vista=${v.id}`}
              replace
              scroll={false}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium transition-colors ${
                esActiva
                  ? "border-accent bg-accent text-white"
                  : "border-neutral-300 text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:text-neutral-300"
              }`}
            >
              {v.label}
              {v.badge ? (
                <span
                  className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                    esActiva ? "bg-white text-accent" : "bg-accent text-white"
                  }`}
                >
                  {v.badge > 9 ? "9+" : v.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </div>
      <div key={activa.id}>{activa.contenido}</div>
    </div>
  );
}

export default function VistasAdmin({ vistas }: { vistas: VistaAdmin[] }) {
  // useSearchParams exige un límite de Suspense para poder compilar la página.
  return (
    <Suspense fallback={<p className="text-sm text-neutral-500">Cargando…</p>}>
      <Contenido vistas={vistas} />
    </Suspense>
  );
}
