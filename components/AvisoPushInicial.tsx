"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/components/IdiomaProvider";
import { activarPush, estadoPush } from "@/lib/push";

// Aviso al entrar para activar las notificaciones push, a quien aún no las tiene
// activadas en ESTE dispositivo (antes solo estaban en Ajustes > Configuración y casi
// nadie las encontraba). Tres opciones:
//  - Activar: pide el permiso del navegador y guarda la suscripción (lib/push.ts).
//  - Preguntar más tarde: vuelve a salir pasados DIAS_MAS_TARDE días; a la segunda vez cuenta como "No".
//  - No, gracias: no vuelve a salir en este dispositivo y se explica dónde activarlos.
// Una vez activados se guarda "activado" y no se vuelve a preguntar en este dispositivo.
// La decisión se guarda en localStorage por usuario: es por dispositivo, como la
// propia suscripción. No sale si el navegador no admite avisos o ya los ha bloqueado.

const DIAS_MAS_TARDE = 14;
const MAX_APLAZAMIENTOS = 2;
const ESPERA_INICIAL_MS = 4000;
const REINTENTO_MS = 3000;
const MAX_ESPERA_MS = 120000; // si hay otra ventana abierta tanto tiempo, se deja para otra visita

type Decision = { decision: "no" | "luego" | "activado"; fecha: number; veces?: number };
type Paso = "pregunta" | "trabajando" | "hecho" | "rechazado" | "bloqueado" | "error";

const clave = (uid: string) => `aviso-push:${uid}`;

function leerDecision(uid: string): Decision | null {
  try {
    const crudo = localStorage.getItem(clave(uid));
    return crudo ? (JSON.parse(crudo) as Decision) : null;
  } catch {
    return null;
  }
}

function guardarDecision(uid: string, decision: Decision["decision"], prueba = false) {
  if (prueba) return;
  try {
    // "luego" cuenta cuántas veces se ha aplazado: a la segunda se trata como "no".
    const veces = decision === "luego" ? (leerDecision(uid)?.veces ?? 0) + 1 : undefined;
    const final = decision === "luego" && veces! >= MAX_APLAZAMIENTOS ? "no" : decision;
    localStorage.setItem(clave(uid), JSON.stringify({ decision: final, fecha: Date.now(), veces }));
  } catch {
    // Sin localStorage (modo privado estricto): volverá a preguntar, no pasa nada.
  }
}

// ¿Hay otra ventana modal abierta (resumen semanal, tutoriales, ajustes…)?
const hayOtraVentana = () => document.querySelector('[role="dialog"]') !== null;

export default function AvisoPushInicial() {
  const supabase = createClient();
  const t = useT();
  const tp = t.avisosPush.inicial;
  const [uid, setUid] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const [paso, setPaso] = useState<Paso>("pregunta");
  const [prueba, setPrueba] = useState(false);

  useEffect(() => {
    let vivo = true;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const inicio = Date.now();

    (async () => {
      const { data } = await supabase.auth.getUser();
      const id = data.user?.id;
      if (!id || !vivo) return;

      // Modo prueba: con ?probarAvisos=1 en la dirección sale siempre (para ver cómo
      // queda aunque ya los tengas activados). No guarda ninguna decisión.
      if (new URLSearchParams(window.location.search).has("probarAvisos")) {
        setPrueba(true);
        setUid(id);
        setVisible(true);
        return;
      }

      const previa = leerDecision(id);
      if (previa?.decision === "no" || previa?.decision === "activado") return;
      if (
        previa?.decision === "luego" &&
        Date.now() - previa.fecha < DIAS_MAS_TARDE * 24 * 60 * 60 * 1000
      ) {
        return;
      }
      const estado = await estadoPush();
      if (!vivo) return;
      if (estado === "activado") {
        // Ya está activado en este dispositivo: se recuerda para no volver a comprobarlo.
        guardarDecision(id, "activado");
        return;
      }
      if (estado !== "listo") return;
      // Permiso ya concedido pero sin suscripción (caducada o perdida): se renueva sin molestar.
      if (Notification.permission === "granted") {
        if ((await activarPush(supabase)) === "activado") guardarDecision(id, "activado");
        return;
      }

      const intentar = () => {
        if (!vivo) return;
        if (!hayOtraVentana()) {
          setUid(id);
          setVisible(true);
        } else if (Date.now() - inicio < MAX_ESPERA_MS) {
          temporizador = setTimeout(intentar, REINTENTO_MS);
        }
      };
      temporizador = setTimeout(intentar, ESPERA_INICIAL_MS);
    })();

    return () => {
      vivo = false;
      if (temporizador) clearTimeout(temporizador);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible || !uid) return null;

  async function activar() {
    setPaso("trabajando");
    // Modo prueba en local (npm run dev no registra el service worker): se simula,
    // porque si no se quedaría esperando para siempre.
    if (prueba && !(await navigator.serviceWorker?.getRegistration())) {
      setTimeout(() => setPaso("hecho"), 800);
      return;
    }
    const r = await activarPush(supabase);
    if (r === "activado") {
      guardarDecision(uid!, "activado", prueba);
      setPaso("hecho");
    }
    else if (r === "bloqueado") setPaso("bloqueado");
    else if (r === "listo") {
      // Cerró el diálogo del navegador sin elegir: como "más tarde".
      guardarDecision(uid!, "luego", prueba);
      setVisible(false);
    } else setPaso("error");
  }

  function masTarde() {
    guardarDecision(uid!, "luego", prueba);
    setVisible(false);
  }

  function no() {
    guardarDecision(uid!, "no", prueba);
    setPaso("rechazado");
  }

  const BOTON = "w-full rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors disabled:opacity-60";

  const contenido = (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={tp.titulo}
        className="relative w-full max-w-sm rounded-t-2xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl dark:bg-neutral-900 sm:rounded-2xl sm:pb-5"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent/10 text-accent">
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
            />
          </svg>
        </div>
        <h2 className="text-center font-display text-lg font-semibold">{tp.titulo}</h2>

        {(paso === "pregunta" || paso === "trabajando" || paso === "error") && (
          <>
            <p className="mt-2 text-center text-sm text-neutral-600 dark:text-neutral-400">{tp.texto}</p>
            {paso === "error" && (
              <p className="mt-2 text-center text-xs text-negative">{t.avisosPush.error}</p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={activar}
                disabled={paso === "trabajando"}
                className={`${BOTON} bg-accent text-white hover:opacity-90`}
              >
                {paso === "trabajando" ? t.avisosPush.activando : tp.activar}
              </button>
              <button
                type="button"
                onClick={masTarde}
                disabled={paso === "trabajando"}
                className={`${BOTON} border border-neutral-300 text-neutral-700 hover:border-accent dark:border-neutral-700 dark:text-neutral-300`}
              >
                {tp.masTarde}
              </button>
              <button
                type="button"
                onClick={no}
                disabled={paso === "trabajando"}
                className="mx-auto mt-1 text-xs text-neutral-500 underline underline-offset-2 hover:opacity-80"
              >
                {tp.no}
              </button>
            </div>
          </>
        )}

        {paso !== "pregunta" && paso !== "trabajando" && paso !== "error" && (
          <>
            <p className="mt-2 text-center text-sm text-neutral-600 dark:text-neutral-400">
              {paso === "hecho"
                ? tp.hecho
                : paso === "bloqueado"
                  ? tp.bloqueado
                  : tp.rechazado(t.ajustes.titulos.configuracion)}
            </p>
            <button
              type="button"
              onClick={() => setVisible(false)}
              className={`${BOTON} mt-4 bg-accent text-white hover:opacity-90`}
            >
              {tp.entendido}
            </button>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(contenido, document.body);
}
