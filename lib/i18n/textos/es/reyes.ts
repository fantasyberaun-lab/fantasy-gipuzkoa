import type { Ancho } from "../../definir";

// Evento temporal "Torneo de Reyes" (V Open Activo de Reyes Beraun Bera, 2 de enero de 2027).
// Ver 0148_torneo_reyes.sql.

const es = {
  titulo: "Torneo de Reyes",
  subtitulo: "V Open Activo de Reyes Beraun Bera · sábado 2 de enero de 2027",
  cargando: "Cargando el evento…",
  inactivo: "El evento del Torneo de Reyes no está activo ahora mismo.",
  error: "No se pudo cargar el evento. Inténtalo de nuevo.",
  pestanas: {
    info: "Información",
    fichar: "Fichajes",
    plantilla: "Mi plantilla",
  },
  cierraEn: "Las plantillas se cierran en",
  saldoReyes: "Saldo Reyes",
  cerradas: "Plantillas cerradas",
  cierreFecha: (fecha: string) => `Cierre: ${fecha} (hora de Madrid)`,

  // Pestaña "El torneo"
  info: {
    introTitulo: "Un Fantasy para el torneo de nuestro club",
    intro:
      "El Torneo de Reyes lo organiza Beraun Bera Xake Taldea y se juega en un solo día, a ritmo rápido. Aquí lo vives desde el Fantasy: eliges un equipo, fichas a sus jugadores con un presupuesto y puntúan los puntos reales del torneo.",
    datosTitulo: "Datos del torneo",
    fechaEtiqueta: "Fecha",
    fecha: "Sábado, 2 de enero de 2027",
    lugarEtiqueta: "Lugar",
    lugar: "Centro cultural Merkatuzar, Pablo Iglesias Hiribidea 11, Errenteria",
    ritmoEtiqueta: "Ritmo",
    ritmo: "10 minutos + 2 segundos por jugada",
    sistemaEtiqueta: "Sistema",
    sistema: "Suizo a 7 rondas, abierto a todas las categorías",
    horarioEtiqueta: "Horario",
    horario: "Acreditación 9:00–9:30 · 1.ª ronda 9:45 · entrega de premios 14:30",
    premiosEtiqueta: "Premios",
    premios: "750 € + txapela para el campeón o la campeona, y premios por Elo, edades y especiales",
    inscripcionEtiqueta: "Inscripción",
    inscripcion: "Hasta el 1 de enero a las 18:00, en las bases del torneo",
    verChessResults: "Ver el torneo en Chess-Results",
    equiposTitulo: "Premio por equipos: 1.000 €",
    equipos:
      "Además de la clasificación individual hay un gran premio por equipos. Cada equipo suma los puntos de todos sus jugadores y los de las jugadoras cuentan doble. Solo optan los equipos con al menos 15 inscritos el 20 de diciembre. Beraun Bera, como club organizador, está representado pero no opta al premio.",
    clasificacionEquiposTitulo: "Clasificación por equipos del torneo (en directo)",
    clasificacionEquiposVacia: "Todavía no hay puntos. Aquí verás la carrera por el premio durante el torneo.",
    integrantes: (n: number) => `${n} jugador${n === 1 ? "" : "es"}`,
    optaPremio: "Opta al premio",
    noOptaPremio: "No opta al premio",
    estrellasTitulo: "Estrellas del torneo",
    estrellasIntro: "Jugadores a los que merece la pena seguir. Si los quieres, elige su equipo y ficha en Fichajes.",
    sinEstrellas: "Pronto anunciaremos a las estrellas del torneo.",
    sinEquipo: "Sin equipo",
    precio: (p: string) => `${p} M`,
    elo: (n: number) => `Elo ${n}`,
    sinElo: "Sin Elo",
    ficharEstrella: "Ir a Fichajes",
    reglasTitulo: "Cómo se juega",
    reglas: {
      equipo:
        "Primero eliges un club del torneo. Después puedes fichar jugadores de dos grupos, mezclándolos como quieras: los de tu club y los que no tienen equipo. Lo que no puedes es fichar jugadores de otro club. El club no da puntos: los puntos los hacen tus jugadores.",
      puntos:
        "Cada jugador que fichas puntúa lo que consiga en el torneo: 1 punto por victoria, ½ por tablas y 0 por derrota.",
      // m: multiplicador del capitán; t: tope de puntos por jugador.
      mujeres: (m: number) =>
        `Las jugadoras puntúan doble: una victoria vale 2 puntos y unas tablas, 1. Si además es tu capitana, se multiplica otra vez por ${m}: una victoria vale ${2 * m}.`,
      capitan: (m: number) => `Tu capitán multiplica sus puntos por ${m}: una victoria vale ${m}.`,
      maxJugadoras: (n: number) => `Máximo ${n} jugadoras por plantilla (chicas), sea cual sea su club. Cuenta también la capitana.`,
      tope: (t: number) => `Nadie (ni jugador ni jugadora) puede sumar más de ${t} puntos en todo el torneo.`,
      limite: (n: number, presupuesto: string) => `Máximo ${n} jugadores por plantilla para un presupuesto de ${presupuesto} M.`,
      cierre: "No se puede cambiar la plantilla una vez cerrado el plazo: elige bien antes de la primera ronda.",
    },
    jugarFantasy: "Jugar al Fantasy del torneo",
    jugarFantasyAyuda: "Elige equipo, ficha a tus jugadores y compite con el resto de managers.",
  },

  // Subpestañas "Fichajes" y "Mi plantilla"
  plantilla: {
    equipoTitulo: "1. Elige tu equipo",
    equipoAyuda:
      "Podrás fichar jugadores de este club y también jugadores sin equipo, mezclados como quieras; de otros clubes, no. El club no da puntos: puntúan tus jugadores. Puedes cambiarlo hasta el cierre (se quitarán los fichajes de tu club anterior).",
    equipoSin: "Sin equipo",
    equipoSinAyuda: "Solo jugadores independientes",
    equipoJugadores: (n: number) => `${n} jugador${n === 1 ? "" : "es"}`,
    equipoOpta: "Opta al premio",
    equipoElegido: "Tu equipo",
    quitadosAlCambiar: (n: number) =>
      `Al cambiar de equipo se han quitado ${n} jugador${n === 1 ? "" : "es"} que ya no puedes fichar.`,
    jugadoresTitulo: "2. Ficha a tus jugadores",
    elegirEquipoPrimero: "Elige primero un equipo para ver los jugadores que puedes fichar.",
    buscar: "Buscar jugador o club",
    ordenarAria: "Ordenar jugadores",
    orden: {
      precioDesc: "Precio: de mayor a menor",
      precioAsc: "Precio: de menor a mayor",
      eloDesc: "Elo: de mayor a menor",
      eloAsc: "Elo: de menor a mayor",
      nombre: "Nombre (A-Z)",
    },
    filtros: {
      todos: "Todos los jugadores",
      equipo: "De mi equipo",
      sin: "Sin equipo",
      jugadoras: "Solo jugadoras",
      asequibles: "Solo los que me caben",
    },
    mostrarMas: (n: number) => `Mostrar más (${n})`,
    vacio: "No hay jugadores que mostrar con estos filtros.",
    fichar: "Fichar",
    quitar: "Quitar",
    ficharAria: (nombre: string) => `Fichar a ${nombre}`,
    quitarAria: (nombre: string) => `Quitar a ${nombre}`,
    noCabe: "No cabe en el presupuesto",
    lleno: "Plantilla completa",
    limiteJugadoras: (n: number) => `Ya tienes ${n} jugadoras, el máximo`,
    avisoTitulo: "Tu plantilla no cumple las reglas. Corrígela y guarda antes del cierre.",
    otroEquipo: (equipo: string) => `Estos jugadores no son de tu equipo (${equipo}):`,
    otroEquipoAyuda: "Puede que su club haya pasado a ser equipo después de que los ficharas. Quítalos o cambia de equipo.",
    quitaDeOtroEquipo: (jugadores: string) => `No puedes guardar: ${jugadores} no son de tu equipo.`,
    faltaGuardar: "Ya cumple las reglas, pero falta pulsar «Guardar plantilla».",
    maxJugadorasAviso: (n: number) => `Máximo ${n} jugadoras por plantilla.`,
    sobranJugadoras: (tienes: number, max: number) =>
      `Tu plantilla tiene ${tienes} jugadoras y el máximo es ${max}. Quita ${tienes - max} y vuelve a guardar antes del cierre.`,
    enPlantilla: "En tu plantilla",
    jugadora: "Jugadora: puntúa doble (con el tope de puntos por jugador)",
    irAMiPlantilla: "Ver mi plantilla y elegir capitán",
    irAFichajes: "Ir a Fichajes",
    miTitulo: "Tu plantilla",
    miVacia: "Todavía no has fichado a nadie.",
    capitanTitulo: "Tu capitán",
    capitanAyuda: (m: number, t: number) =>
      `Sus puntos se multiplican por ${m}: una victoria vale ${m} (y si es una jugadora, ${2 * m}). Máximo ${t} puntos en todo el torneo. Pulsa a un jugador para nombrarlo capitán.`,
    capitanAria: (nombre: string) => `Capitán: ${nombre}`,
    capitanBadge: "C",
    resumen: (n: number, max: number) => `${n} de ${max} jugadores`,
    resumenJugadoras: (n: number, max: number) => `Jugadoras: ${n} de ${max}`,
    presupuesto: (gastado: string, total: string) => `${gastado} de ${total} M`,
    restante: (r: string) => `Te quedan ${r} M`,
    guardar: "Guardar plantilla",
    guardando: "Guardando…",
    guardada: "Plantilla guardada.",
    yaGuardada: "Tu plantilla está guardada. Puedes cambiarla hasta el cierre.",
    cambiosSinGuardar: "Tienes cambios sin guardar.",
    cerradaAviso: "Las plantillas están cerradas. Esta es tu plantilla.",
    sinPlantillaCerrada: "No guardaste plantilla a tiempo.",
    falta: {
      equipo: "Elige un equipo o «Sin equipo».",
      jugadores: "Ficha al menos un jugador.",
      capitan: "Elige un capitán.",
    },
    tusPuntos: "Tus puntos",
    ptsJugador: (n: string) => `${n} pts`,
    rondasJugadas: (j: number, r: number) => `${j} de ${r} rondas jugadas`,
  },

  // Pestaña "Clasificación"
  clasificacion: {
    titulo: "Clasificación del Fantasy",
    vacia: "Todavía no hay plantillas guardadas.",
    manager: "Manager",
    puntos: "Puntos",
    yo: "Tú",
    jugadores: (n: number) => `${n} jug.`,
    ver: "Ver plantilla",
    ocultar: "Ocultar",
    verCuandoCierre: "La plantilla de cada manager se verá cuando se cierren las plantillas.",
    cargando: "Cargando…",
    noDisponible: "No disponible.",
    capitan: "Capitán",
    desempate: "En caso de empate decide la suma de puntos reales de tus jugadores.",
    participantes: (n: number) => `${n} participante${n === 1 ? "" : "s"}`,
    sinPlantilla: "Sin plantilla en esta liga",
    juegaCon: (equipo: string) => `Juega con ${equipo}`,
    soloIndependientes: "Solo independientes",
  },
};

// Forma de la sección: euskera e inglés tienen que tener exactamente estas claves.
export type Seccion = Ancho<typeof es>;

export default es;
