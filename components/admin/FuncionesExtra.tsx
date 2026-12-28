"use client";

import { useSearchParams } from "next/navigation";
import VistasAdmin from "@/components/admin/VistasAdmin";
import ComunicadosPanel from "@/components/admin/ComunicadosPanel";
import SugerenciasPanel from "@/components/admin/SugerenciasPanel";
import ChatPanel from "@/components/admin/ChatPanel";
import { useContadoresAdmin } from "@/components/admin/useContadoresAdmin";

// Funciones extra: comunicados, sugerencias de los usuarios y moderación del
// chat/foros. Cada subpestaña lleva su globo de pendientes.
export default function FuncionesExtra() {
  const vista = useSearchParams().get("vista") ?? "";
  const { sugerencias, denuncias } = useContadoresAdmin(vista);

  return (
    <VistasAdmin
      vistas={[
        { id: "comunicados", label: "Comunicados", contenido: <ComunicadosPanel /> },
        { id: "sugerencias", label: "Sugerencias", badge: sugerencias, contenido: <SugerenciasPanel /> },
        { id: "chat", label: "Chat", badge: denuncias, contenido: <ChatPanel /> },
      ]}
    />
  );
}
