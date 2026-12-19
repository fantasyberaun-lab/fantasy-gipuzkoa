import type { Categoria } from "@/lib/types";

// Categoría que se ENSEÑA en Jugadores y en el Mercado de la liga pública: por Elo
// (+1900 = 1ª, +1700 = 2ª, resto 3ª), sin bajar nunca a quien ya esté en una superior.
// Solo es para mostrar, filtrar y ordenar: la categoría guardada (la de su torneo real)
// es la que usan las reglas (máximo de 3ª, bonus de 3ª). Se calcula aquí y no en la
// base de datos para que valga también para los jugadores que se den de alta después.
export const categoriaPorElo = (elo: number): Categoria => (elo >= 1900 ? 1 : elo >= 1700 ? 2 : 3);

export const categoriaVisible = (j: { categoria: Categoria; elo: number }): Categoria =>
  Math.min(j.categoria, categoriaPorElo(j.elo)) as Categoria;

// Para buscar sin que importen tildes ni eñes: Chess-Results las quita ("Larino",
// "Munoz") y la gente las escribe ("Lariño", "Muñoz").
export const sinTildes = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
