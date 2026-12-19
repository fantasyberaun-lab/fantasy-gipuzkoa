// Nombres de jugador para mostrar: siempre "Nombre Apellidos".
// Los que entran leyendo Chess-Results (p. ej. desde Admin > Reyes) se guardan como
// "Apellidos, Nombre"; los dados de alta a mano ya van como "Nombre Apellidos".
// Se da la vuelta al leer, no en la base de datos, para que valga también para los que
// se carguen más adelante (y para no romper el emparejado por nombre del importador).
export function nombreNatural(nombre: string): string {
  if (!nombre) return nombre;
  const i = nombre.indexOf(",");
  if (i < 0) return nombre;
  const apellidos = nombre.slice(0, i).trim();
  const pila = nombre.slice(i + 1).trim();
  return pila && apellidos ? `${pila} ${apellidos}` : nombre.replace(",", "").trim();
}
