// Utilidades de notificaciones push (Web Push / PWA). Lado cliente.
//
// La clave pública VAPID es pública por diseño (va en el navegador). La privada
// solo vive en el servidor (/api/push/despachar). Ver 0115/0116 y CLAUDE.md.

import type { createClient } from "@/lib/supabase/client";

type SupabaseClient = ReturnType<typeof createClient>;

export const VAPID_PUBLICA = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

// ¿Soporta este navegador las notificaciones push?
export function soportaPush(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export type EstadoPush = "listo" | "activado" | "no-soportado" | "bloqueado" | "sin-config";

// Estado de los avisos en ESTE navegador (lo usan Ajustes y el aviso de la primera entrada).
export async function estadoPush(): Promise<EstadoPush> {
  if (!soportaPush()) return "no-soportado";
  if (!VAPID_PUBLICA) return "sin-config";
  if (Notification.permission === "denied") return "bloqueado";
  try {
    // Se espera al service worker (con un tope): nada más abrir la app aún puede no estar listo y
    // getRegistration() devolvería vacío aunque ya haya suscripción (el aviso volvería a salir).
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<undefined>((r) => setTimeout(() => r(undefined), 3000)),
    ]);
    const sub = reg ? await reg.pushManager.getSubscription() : null;
    return sub ? "activado" : "listo";
  } catch {
    return "listo";
  }
}

// Pide permiso, suscribe este navegador y guarda la suscripción en push_suscripciones
// (RLS: cada manager la suya). "listo" = el usuario cerró el diálogo sin decidir.
export async function activarPush(
  supabase: SupabaseClient
): Promise<"activado" | "bloqueado" | "listo" | "error"> {
  try {
    const permiso = await Notification.requestPermission();
    if (permiso !== "granted") return permiso === "denied" ? "bloqueado" : "listo";

    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        // Cast explícito: según la versión exacta de TypeScript que resuelva
        // el rango "^5.5.3" del proyecto, el genérico por defecto de
        // Uint8Array cambia (ArrayBufferLike vs ArrayBuffer) y puede no
        // encajar con el tipo BufferSource que pide esta API del navegador,
        // aunque en tiempo de ejecución siempre es un ArrayBuffer normal.
        applicationServerKey: base64UrlAUint8Array(VAPID_PUBLICA) as BufferSource,
      }));

    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;
    if (!userId) return "error";

    const json = sub.toJSON();
    const keys = (json.keys ?? {}) as { p256dh?: string; auth?: string };
    const { error } = await supabase.from("push_suscripciones").upsert(
      {
        user_id: userId,
        endpoint: json.endpoint,
        p256dh: keys.p256dh,
        auth: keys.auth,
        user_agent: navigator.userAgent,
        usada_en: new Date().toISOString(),
      },
      { onConflict: "endpoint" }
    );
    return error ? "error" : "activado";
  } catch {
    return "error";
  }
}

// La applicationServerKey de pushManager.subscribe debe ser un Uint8Array.
export function base64UrlAUint8Array(base64: string): Uint8Array {
  const relleno = "=".repeat((4 - (base64.length % 4)) % 4);
  const normal = (base64 + relleno).replace(/-/g, "+").replace(/_/g, "/");
  const binario = atob(normal);
  const salida = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) {
    salida[i] = binario.charCodeAt(i);
  }
  return salida;
}
