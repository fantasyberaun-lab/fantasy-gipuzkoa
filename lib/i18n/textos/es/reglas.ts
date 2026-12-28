import type { Ancho } from "../../definir";

// Ventana "Cómo funciona el juego". Lo que va entre **dobles asteriscos**
// se pinta en negrita.

// "8:00, 17:00 y 23:00" (o "8:00etan, 17:00etan eta 23:00etan").
function listaHoras(horas: number[], y: string, sufijo = ""): string {
  const textos = horas.map((h) => `${h}:00${sufijo}`);
  if (textos.length <= 1) return textos.join("");
  return `${textos.slice(0, -1).join(", ")}${y}${textos[textos.length - 1]}`;
}

const es = {
  titulo: "Cómo funciona el juego",
  // Puntos
  puntosTitulo: "Puntos",
  puntosIntro:
    "Cada jornada puntúan tus 6 titulares (los suplentes no suman). Los puntos de cada partida dependen del resultado y de la diferencia de Elo con el rival (Elo del rival − tu Elo):",
  tablaDiferencia: "Diferencia de Elo",
  tablaResultados: "Victoria · Tablas · Derrota",
  tramo1: "29 o menos (incluye rivales con menos Elo)",
  tramo2: "De 30 a 99",
  tramo3: "De 100 a 199",
  tramo4: "De 200 a 299",
  tramo5: "300 o más",
  bonus:
    "**Bonus por victoria.** Según el torneo, ganar da puntos extra: Tercera y Cadete, **+1**; Segunda, Open de Gros y Superveteranos, **+2**; Absoluto, **+3**. Solo se aplica a las victorias (no a tablas ni derrotas). Los jugadores con 0 de Elo puntúan siempre 3 puntos por victoria (más el bonus del torneo).",
  descanso: (n: number) =>
    `**Descanso.** Si tu jugador queda sin emparejar en una jornada, suma ${n} punto. Cuenta igual si tiene un bye (no le toca rival) que si ha pedido que no le emparejen.`,
  finDeSemana:
    "**Tu plantilla del fin de semana.** El sábado a las 16:00 se guardan tus titulares y tu capitán. Esa plantilla vale para todas las rondas que se jueguen ese fin de semana, en cualquier torneo (aunque un torneo vaya por la ronda 1 y otro por la 2). Cuando acaba el fin de semana, tus puntos son la suma de lo que ha hecho cada titular.",
  unTorneo:
    "**Un jugador, un torneo.** Si un titular tuyo juega en más de un torneo el mismo fin de semana, solo te puntúa en el torneo donde más puntos haya hecho; en el otro suma 0. Por ejemplo: si saca 5 puntos en Segunda y 3 en el Open de Gros, te suma 5.",
  limite: (n: number) =>
    `Límite de titulares: como máximo ${n} de tus titulares pueden estar inscritos en el mismo torneo. En Plantilla ves cuántos llevas por torneo. Con el saldo en negativo no puntúas.`,
  automatico: (n: number) =>
    `**Titular automático.** Si tienes menos de ${n} titulares, los jugadores que fiches entran de titular directamente (si no se supera el límite por torneo). Puedes pasarlos a suplente cuando quieras.`,
  // Mercado
  mercadoTitulo: "Mercado y pujas (ligas privadas)",
  mercado:
    (horas: number[]) =>
      `El mercado de tu liga se renueva a las ${listaHoras(horas, " y ")} (hora de España; lo elige el administrador de la liga); el contador de la pantalla Mercado te dice cuánto falta. Al resolverse, el jugador es para quien haya hecho la puja más alta, que paga lo que pujó. Si hay empate, gana quien pujó antes.`,
  ventaMaquina:
    "**Vender.** En las ligas privadas los jugadores no se venden al momento: los pones a la venta y, en cada actualización del mercado, la máquina te hace una oferta de alrededor de su valor (entre un 10 % menos y un 10 % más, casi siempre cerca). Tú la aceptas o la rechazas; si la rechazas, en la siguiente te hace otra. Mientras, el jugador sigue en tu equipo y puntuando.",
  pujasOcultas:
    "**Pujas ocultas.** Durante las 2 últimas horas antes de que se actualice el mercado dejan de verse las pujas de los demás: solo ves cuánta gente ha pujado por cada jugador, no el precio ni quién. Tu propia puja sí la ves. En el Mercado hay un contador que te dice cuánto falta para que se oculten.",
  // Capitán
  capitanTitulo: "Capitán",
  capitan: (mult: number) =>
    `Elige a uno de tus titulares como capitán: todo lo que consiga esa jornada (puntos de la partida, bonus por victoria o punto de descanso) se multiplica por **${mult}**.`,
  capitanUnico:
    "Solo puede haber un capitán por equipo y tiene que ser titular: si lo pasas a suplente o lo vendes, pierde la capitanía.",
  // Clausulazos
  clausulazosTitulo: "Clausulazos (ligas privadas)",
  clausula: (pct: number) =>
    `Cada jugador tiene una cláusula: el ${pct} % de lo que pagó su dueño por él (o de su valor de mercado si lo recibió gratis en la plantilla inicial), redondeada al millón superior. Si la pagas, el jugador pasa a tu plantilla sin que el dueño pueda negarse (siempre que tengas saldo suficiente).`,
  subirClausula: (mult: number) =>
    `**Subir la cláusula.** Puedes pagar una cantidad por uno de tus jugadores para protegerlo: cada M que pagas sube su cláusula ${mult} M. Ese extra se pierde si el jugador sale de tu plantilla.`,
  candado:
    "**Candado.** Un jugador recién fichado (por puja o por clausulazo) no se puede clausular durante una semana desde el fichaje.",
  cierre:
    "**Cierre de clausulazos.** No se pueden hacer desde el viernes a las 16:00 hasta el sábado a las 18:00 (hora de España). Si lo intentas en ese tramo, la app te avisa y no se paga nada.",
  sinClausulazosPublica:
    "En la liga pública no hay clausulazos: fichas y vendes al instante en el Mercado.",
  // Blindaje
  blindajeTitulo: "Blindaje (ligas privadas)",
  blindaje: (pct: number) =>
    `Blindar a un jugador impide que le hagan un clausulazo durante una semana. Cuesta el ${pct} % de su valor de mercado, redondeado al millón superior.`,
  blindajeUno: "Solo puedes blindar a un jugador por jornada.",
  // Pestañas de la ventana
  tabIndividual: "Individual",
  tabEquipos: "Equipos",
  tabReyes: "Reyes",
  pestanaIndividual: "Torneos individuales",
  pestanaEquipos: "Liga por equipos",
  pestanaReyes: "Open de Reyes",
  // Liga por equipos (Liga Gipuzkoana 2027)
  equiposTitulo: "De qué va",
  equiposIntro:
    "En la Liga Gipuzkoana por equipos (de enero a abril) cada club tiene muchos jugadores, a veces más de 15, pero cada sábado solo juegan 4 por equipo. El juego se adapta para que no gane quien se entera antes de quién juega, sino quien elige mejor. Tu plantilla sigue siendo de 10 jugadores y los puntos de cada partida se calculan igual que en los campeonatos individuales (resultado y Elo del rival).",
  equiposArmarTitulo: "Cómo se arma el equipo",
  equiposArmar:
    "Tienes 10 jugadores en tu plantilla: 6 son titulares y los otros 4, tu banquillo. Ya no hay puntos por descanso: un titular que no juega lo cubre un suplente o el igualador.",
  equiposMaxEquipo:
    "**Máximo 2 titulares del mismo equipo.** El equipo A y el equipo B de un club cuentan como equipos distintos.",
  equiposSabadoTitulo: "Qué pasa cada sábado",
  equiposJuega: "**1. Tu titular juega.** Suma los puntos de su partida y el bonus de su equipo.",
  equiposSuplente:
    "**2. No juega, pero un suplente tuyo sí.** Lo sustituye el suplente de más valor de tu banquillo entre los que han jugado, y puntúa como titular: suma los puntos de su partida y el bonus de su equipo. Hay un máximo de 2 cambios por jornada.",
  equiposIgualador:
    "**3. No juega y ningún suplente tuyo ha jugado: entra el igualador.** Tu titular cobra la mitad de los puntos que han sacado de media los jugadores de su equipo ese sábado (si los 4 que han jugado suman de media 3 puntos, cobra 1,5) y el bonus del resultado de su equipo.",
  equiposConclusion: "Así saber quién juega ayuda mucho menos y tener un buen banquillo importa.",
  equiposBonusTitulo: "Bonus por el resultado del equipo",
  equiposBonusIntro: "Cada titular tuyo cobra el bonus de su equipo. Si juega, lo suma a los puntos de su partida. Si no juega y entra el igualador, también lo cobra. Si no juega y lo sustituye un suplente, el bonus lo cobra el suplente (el de su propio equipo) y el titular que sale no cobra nada.",
  equiposBonusGoleada: "Victoria por 2 o más puntos de tablero (3-1, 4-0)",
  equiposBonusVictoria: "Victoria normal",
  equiposBonusEmpate: "Empate",
  equiposCapitan: "El capitán funciona igual que en los campeonatos individuales.",
  equiposPendiente:
    "Estos valores son los de partida: se ajustarán con lo que veamos en los primeros sábados.",
  // Torneo de Reyes (torneo especial, edición 2027)
  reyesTitulo: "De qué va",
  reyesIntro:
    "Es un evento aparte, apagado el resto del año. El V Open Activo de Reyes lo organiza Beraun Bera Xake Taldea el 2 de enero de 2027 (7 rondas por sistema suizo, 10 minutos + 2 segundos por jugada). Mientras dura, la pestaña Reyes sustituye a Plantilla y el Mercado se oculta. No toca tu saldo, tu plantilla ni tu liga.",
  reyesEquipo:
    "**Un club y sus jugadores.** Eliges un club del torneo y fichas jugadores de dos grupos, mezclándolos como quieras: los de tu club y los que no tienen equipo. No puedes fichar a jugadores de otro club. El club no da puntos: los hacen tus jugadores.",
  reyesPresupuesto:
    "**Presupuesto.** 600 M para un máximo de 6 jugadores, **de los que como mucho 2 pueden ser jugadoras (chicas)**. El precio de cada jugador es su valor de mercado normal del juego.",
  reyesPuntos:
    "**Puntos.** Cada jugador puntúa lo que consigue en el torneo: 1 por victoria, ½ por tablas y 0 por derrota. Las jugadoras puntúan doble. Tu capitán multiplica sus puntos por 2 (si es una capitana, por 4 en total).",
  reyesTope: "Nadie puede sumar más de 14 puntos en todo el torneo.",
  reyesCierre:
    "**Cierre.** Las plantillas se cierran antes de la primera ronda y después no se pueden cambiar. Los puntos se calculan con los resultados reales de cada ronda.",
  reyesClasificacion:
    "Mientras dura el evento, su clasificación sale en Clasificación > Actual y las ligas pasan a Histórico. Los datos del torneo están en Torneos.",
  reyesPremioEquipos:
    "El torneo real tiene un premio por equipos (1.000 €): suma los puntos de todos los jugadores del club y los de las jugadoras cuentan doble. Solo optan los clubes con suficientes inscritos y Beraun Bera, como organizador, no opta.",
};

// Forma de la sección: euskera e inglés tienen que tener exactamente estas claves.
export type Seccion = Ancho<typeof es>;

export default es;
