"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { contarSugerenciasPendientes } from "@/lib/supabase/sugerenciasQueries";
import { contarDenunciasChatPendientes } from "@/lib/supabase/chatQueries";
import { contarDenunciasForoPendientes } from "@/lib/supabase/foroQueries";

// Recuentos pendientes del panel: sugerencias sin leer y denuncias (chat +
// foros, 0112). Se recuentan cuando cambia `clave` (p. ej. al cambiar de
// pestaña o de subpestaña, tras marcar varias como leídas). Cada recuento
// devuelve 0 si su función aún no existe.
export function useContadoresAdmin(clave: string) {
  const [sugerencias, setSugerencias] = useState(0);
  const [denuncias, setDenuncias] = useState(0);

  useEffect(() => {
    const supabase = createClient();
    contarSugerenciasPendientes(supabase).then(setSugerencias);
    Promise.all([
      contarDenunciasChatPendientes(supabase),
      contarDenunciasForoPendientes(supabase),
    ]).then(([chat, foro]) => setDenuncias(chat + foro));
  }, [clave]);

  return { sugerencias, denuncias };
}
