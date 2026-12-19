"use client";

import { useIdioma } from "@/components/IdiomaProvider";
import { tituloVisible } from "@/lib/reyes";
import Insignia from "./Insignia";

// Título FIDE del jugador (GM, MI, MF...) junto a su nombre. No pinta nada si no tiene.
export default function TituloJugador({ titulo }: { titulo: string | null }) {
  const { locale } = useIdioma();
  const texto = tituloVisible(titulo, locale);
  return texto ? <Insignia>{texto}</Insignia> : null;
}
