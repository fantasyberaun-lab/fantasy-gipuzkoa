"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fetchReyesConfig } from "@/lib/supabase/reyesQueries";

// Interruptor del evento "Torneo de Reyes" (0148): si está activo (o la cuenta está en modo prueba)
// la pestaña Reyes sustituye a Plantilla y pasa a ser la primera. Nada se borra: al apagarlo, vuelve
// Plantilla. Se lee al entrar, al volver a la pestaña del navegador y cada 5 minutos.
// Presupuesto de Reyes que se enseña en la cabecera ("Saldo Reyes"). `borrador` lo publica la pantalla
// /reyes mientras está abierta (refleja la plantilla sin guardar); fuera de ella la cabecera lee la guardada.
export interface SaldoReyes {
  restante: number;
  presupuesto: number;
}

interface ReyesContexto {
  activo: boolean;
  cargado: boolean;
  borrador: SaldoReyes | null;
  fijarBorrador: (s: SaldoReyes | null) => void;
}

const Contexto = createContext<ReyesContexto>({
  activo: false,
  cargado: false,
  borrador: null,
  fijarBorrador: () => {},
});
const CLAVE = "reyes-config";

export function ReyesProvider({ children }: { children: ReactNode }) {
  const [activo, setActivo] = useState(false);
  const [cargado, setCargado] = useState(false);
  const [borrador, setBorrador] = useState<SaldoReyes | null>(null);

  useEffect(() => {
    try {
      if (sessionStorage.getItem(CLAVE) === "1") setActivo(true);
    } catch {
      /* sin almacenamiento */
    }
    const supabase = createClient();
    const recargar = async () => {
      const c = await fetchReyesConfig(supabase);
      setActivo(c.activo);
      setCargado(true);
      try {
        sessionStorage.setItem(CLAVE, c.activo ? "1" : "0");
      } catch {
        /* sin almacenamiento */
      }
    };
    recargar();
    const id = setInterval(recargar, 5 * 60 * 1000);
    const alVolver = () => {
      if (document.visibilityState === "visible") recargar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);

  return (
    <Contexto.Provider value={{ activo, cargado, borrador, fijarBorrador: setBorrador }}>
      {children}
    </Contexto.Provider>
  );
}

export function useReyes(): ReyesContexto {
  return useContext(Contexto);
}

// Para las pantallas que se ocultan durante el evento (Plantilla y Mercado): si Reyes está activo, llevan a
// /reyes. Devuelve true mientras tanto, para no pintar la pantalla. Igual que useRedirigirAMatch.
export function useRedirigirAReyes(): boolean {
  const { activo } = useReyes();
  const router = useRouter();
  useEffect(() => {
    if (activo) router.replace("/reyes");
  }, [activo, router]);
  return activo;
}
