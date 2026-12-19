"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/components/IdiomaProvider";
import { activarPush, estadoPush } from "@/lib/push";

type Estado =
  | "comprobando"
  | "listo"
  | "activado"
  | "trabajando"
  | "no-soportado"
  | "bloqueado"
  | "sin-config"
  | "error";

// Activar/desactivar las notificaciones push en ESTE navegador. La suscripción
// se guarda en push_suscripciones (RLS: cada manager la suya). El envío lo hace
// el servidor (/api/push/despachar). En desarrollo no hay service worker
// (PwaProvider solo lo registra en producción), así que allí no se puede probar.
export default function AvisosPush() {
  const supabase = createClient();
  const t = useT();
  const [estado, setEstado] = useState<Estado>("comprobando");

  useEffect(() => {
    let vivo = true;
    estadoPush().then((e) => {
      if (vivo) setEstado(e);
    });
    return () => {
      vivo = false;
    };
  }, []);

  async function activar() {
    setEstado("trabajando");
    setEstado(await activarPush(supabase));
  }

  async function desactivar() {
    setEstado("trabajando");
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        const endpoint = sub.endpoint;
        await sub.unsubscribe();
        await supabase.from("push_suscripciones").delete().eq("endpoint", endpoint);
      }
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }

  const BOTON =
    "mt-2 w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60";

  return (
    <div>
      <p className="text-sm text-neutral-600 dark:text-neutral-400">{t.avisosPush.intro}</p>

      {estado === "no-soportado" && (
        <p className="mt-2 text-xs text-neutral-500">{t.avisosPush.noSoportado}</p>
      )}
      {estado === "sin-config" && (
        <p className="mt-2 text-xs text-neutral-500">{t.avisosPush.sinConfigurar}</p>
      )}
      {estado === "bloqueado" && (
        <p className="mt-2 text-xs text-negative">{t.avisosPush.bloqueado}</p>
      )}
      {estado === "error" && <p className="mt-2 text-xs text-negative">{t.avisosPush.error}</p>}

      {(estado === "listo" || estado === "error") && (
        <button
          type="button"
          onClick={activar}
          className={`${BOTON} bg-accent text-white hover:opacity-90`}
        >
          {t.avisosPush.activar}
        </button>
      )}

      {estado === "trabajando" && (
        <button type="button" disabled className={`${BOTON} bg-accent text-white`}>
          {t.avisosPush.activando}
        </button>
      )}

      {estado === "activado" && (
        <button
          type="button"
          onClick={desactivar}
          className={`${BOTON} border border-neutral-300 text-neutral-700 hover:border-negative hover:text-negative dark:border-neutral-700 dark:text-neutral-300`}
        >
          {t.avisosPush.desactivar}
        </button>
      )}
    </div>
  );
}
