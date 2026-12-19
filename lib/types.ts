// Tipos de dominio, alineados con supabase/migrations/0001_init.sql
// y con el Reglamento V3.1. Cuando conectemos Supabase de verdad,
// estos tipos pueden sustituirse/complementarse con los generados por
// `npm run supabase:types`.

export type Categoria = 1 | 2 | 3;

export interface Jugador {
  id: string;
  nombre: string;
  club: string;
  categoria: Categoria;
  elo: number;
  valorMercado: number;
  activo: boolean;
}

export type ResultadoPartida = "victoria" | "tablas" | "derrota";

// Puntos de un jugador (o de un equipo) en una jornada. "jornada" es el
// número DENTRO de su torneo, así que se repite entre torneos: para
// distinguir jornadas usa "id". Los campos opcionales los rellena la base
// de datos (ver 0020_*.sql); pueden faltar en datos de prueba.
export interface PuntosJornada {
  jornada: number;
  puntos: number;
  id?: string;
  torneo?: string | null;
  creada?: string;
  // Jornada en la que el jugador quedó sin emparejar: puntúa gameConfig.puntosPorDescanso.
  descanso?: boolean;
}

// Próxima partida de un jugador según los emparejamientos publicados de la
// última jornada de su torneo (matchday_pairings) que aún no tiene resultado.
// Si "descansa" es true, el jugador queda sin emparejar esa jornada.
export interface ProximoRival {
  jornada: number;
  torneo: string | null;
  tablero: number | null;
  descansa: boolean;
  rivalId: string | null; // null = rival que no está en la base
  rivalNombre: string;
  rivalElo: number | null;
  color: "blancas" | "negras" | null; // color del jugador, no del rival
}

export interface PlantillaSlot {
  jugador: Jugador;
  puntosJornada: number;
  valorMercadoDelta: number;
  clausula: number;
  resultadosRecientes: ResultadoPartida[];
  esJugadorDeLaJornada?: boolean;
  historialPuntos: PuntosJornada[];
  // Fichado por clausulazo o mercado en la jornada actual: no se le puede
  // hacer un clausulazo durante una semana (candado_hasta, 0113).
  candado?: boolean;
  candadoHasta?: string | null;
  // Blindado (pagado por su dueño): no se le puede hacer un clausulazo
  // durante una semana (blindado_hasta, 0113).
  blindado?: boolean;
  blindadoHasta?: string | null;
  // Torneos en los que está inscrito el jugador (para el límite de titulares
  // por torneo).
  torneos?: { id: string; nombre: string }[];
  // Próximo rival (uno por torneo en el que tenga partida pendiente).
  proximosRivales?: ProximoRival[];
  // Ligas privadas (0101): puesto a la venta y, si ya ha llegado, la oferta de
  // la máquina (null mientras espera la próxima tanda o si la rechazaste).
  enVenta?: boolean;
  ofertaMaquina?: number | null;
  // Ofertas directas de otros managers por este jugador (se rellenan en la página).
  ofertasManagers?: OfertaRecibida[];
}

export interface MercadoListing {
  jugador: Jugador;
  rival?: Pick<Jugador, "nombre" | "elo">;
  numeroPujas: number;
  historialPuntos: PuntosJornada[];
}

export interface ClasificacionEntry {
  posicion: number;
  // Id del equipo (opcional para no romper los datos de prueba de mockData).
  equipoId?: string;
  nombreEquipo: string;
  // Nombre de usuario del manager (profiles.nombre).
  nombreManager?: string;
  puntos: number;
  esMiEquipo?: boolean;
  historialPuntos: PuntosJornada[];
  // Puntos quitados por el administrador de la liga (0100); ya descontados de "puntos".
  puntosSancion?: number;
}

export interface EquipoManager {
  id: string;
  leagueId: string;
  nombreEquipo: string;
  saldo: number;
}

export interface JugadorLiga extends Jugador {
  puntosTotales: number;
  propietario: string | null;
  esMiEquipo?: boolean;
  clausula: number;
  // Fichado por clausulazo o mercado en la jornada actual: no se le puede
  // hacer un clausulazo durante una semana (candado_hasta, 0113).
  candado?: boolean;
  candadoHasta?: string | null;
  blindado?: boolean;
  blindadoHasta?: string | null;
  // Inscrito en algún torneo. Solo los inscritos salen en el mercado de la
  // liga pública (false = no se puede fichar; undefined se trata como true).
  inscrito?: boolean;
  // Torneos en los que está inscrito (para filtrar el mercado por torneo).
  // archivado: el torneo ya terminó (el mercado de la liga pública solo enseña
  // a quien juega alguno sin archivar).
  torneos?: { id: string; nombre: string; archivado?: boolean }[];
  proximosRivales?: ProximoRival[];
  historialPuntos: PuntosJornada[];
}

export interface MercadoDelDia extends Jugador {
  listingId: string;
  puntosTotales: number;
  historialPuntos: PuntosJornada[];
  numeroPujas: number;
  // Torneos en los que está inscrito (para filtrar el mercado por torneo).
  // archivado: el torneo ya terminó (el mercado de la liga pública solo enseña
  // a quien juega alguno sin archivar).
  torneos?: { id: string; nombre: string; archivado?: boolean }[];
  proximosRivales?: ProximoRival[];
}

// Puja de un equipo por un jugador de la tanda de mercado abierta.
export interface PujaMercado {
  listingId: string;
  equipoId: string;
  nombreEquipo: string;
  importe: number;
  esMia: boolean;
}

export interface OfertaPendiente {
  id: string;
  jugadorId: string;
  importe: number;
}

// Oferta directa que ha recibido uno de TUS jugadores (jugador de otro
// equipo en tu plantilla). Distinto de OfertaPendiente, que es al revés:
// una oferta que TÚ has hecho por un jugador ajeno.
export interface OfertaRecibida {
  id: string;
  jugadorId: string;
  jugadorNombre: string;
  equipoOferenteId: string;
  equipoOferenteNombre: string;
  importe: number;
  creada: string;
}

export type TipoNotificacion =
  | "oferta_recibida"
  | "fichaje"
  | "clausulazo"
  | "clausula_subida"
  | "oferta_rechazada"
  | "venta"
  | "actualizacion_elo"
  | "pago_jornada"
  // Acciones del administrador de una liga privada (0100).
  | "sancion"
  | "advertencia"
  | "expulsion"
  | "nuevo_admin"
  // Oferta de la máquina por un jugador puesto a la venta (ligas privadas, 0101).
  | "oferta_maquina"
  // Foros (0112): te mencionan o te responden en un tema.
  | "foro_mencion"
  | "foro_respuesta";

// Sanción, advertencia o expulsión (0100). "importe" de la notificación son los
// puntos o millones quitados.
export interface DatosAdminLiga {
  subtipo: "puntos" | "millones" | "advertencia" | null;
  motivo: string;
  // Solo en una expulsión: el equipo ya no existe.
  nombreEquipo: string | null;
}

// Tema del foro al que apunta un aviso de mención o respuesta (0112).
export interface DatosForo {
  temaId: number;
  titulo: string;
  mensajeId: number | null;
}

// Millones ingresados al cerrar una jornada (0068). "importe" de la
// notificación es lo ingresado; en una corrección puede ser negativo.
export interface DatosPagoJornada {
  jornada: number | null;
  puntos: number;
  correccion: boolean;
}

// Resumen de una actualización mensual de Elo para UN equipo (0061).
export interface DatosActualizacionElo {
  periodo: string; // YYYY-MM-DD
  valorAntes: number;
  valorDespues: number;
  jugadoresConCambio: number; // de TU plantilla
  mejor: { nombre: string; delta: number } | null;
  peor: { nombre: string; delta: number } | null;
  jugadoresActualizados: number; // en toda la base
}

// Un aviso del panel de notificaciones (ver 0022_notificaciones.sql).
// "actor" es quien hace la acción (ofertar, fichar, pagar cláusula);
// "objetivo" es el otro equipo implicado: el dueño del jugador en una
// oferta, o a quien se le ha quitado el jugador en un clausulazo.
export interface Notificacion {
  id: string;
  tipo: TipoNotificacion;
  actorId: string | null;
  actorNombre: string;
  objetivoId: string | null;
  objetivoNombre: string | null;
  jugadorId: string | null;
  jugadorNombre: string;
  importe: number | null;
  creada: string;
  // Solo en tipo "actualizacion_elo".
  datosElo?: DatosActualizacionElo | null;
  // Solo en tipo "pago_jornada".
  datosPago?: DatosPagoJornada | null;
  // Solo en sancion, advertencia y expulsion.
  datosAdmin?: DatosAdminLiga | null;
  // Solo en foro_mencion y foro_respuesta.
  datosForo?: DatosForo | null;
}

// "privada": liga de amigos (máx. 9, plantilla inicial, mercado por tandas,
// clausulazos). "publica": liga abierta "todos contra todos" (mismo
// presupuesto para todos, sin plantilla inicial, todos los jugadores siempre
// disponibles y compra/venta instantánea).
export type TipoLiga = "privada" | "publica";

// Resumen de una liga en la que el usuario tiene equipo (para el
// selector de "liga activa" y la pantalla de crear/unirse).
export interface LigaResumen {
  ligaId: string;
  tipo: TipoLiga;
  nombre: string;
  codigo: string;
  miembros: number;
  maxMiembros: number;
  equipoId: string;
  nombreEquipo: string;
  saldo: number;
  // Eres el administrador de esta liga (la creaste; solo ligas privadas, 0100).
  soyAdmin: boolean;
}

// Perfil de un manager, visto a través de su equipo en una liga.
export interface PerfilManager {
  equipoId: string;
  nombreEquipo: string;
  nombreManager: string;
  ligaNombre: string;
  ligaPublica: boolean;
  miembroDesde: string; // ISO
  ligasGanadas: number;
  ligasJugadas: number;
  puntosTotales: number;
  mejorJornada: number;
  esMio: boolean;
}

// Un día de la evolución del valor de una plantilla.
export interface PuntoValorPlantilla {
  dia: string; // YYYY-MM-DD
  valor: number; // en M
  jugadores: number;
}
// Comunicado del administrador para todos los jugadores (ver 0066_comunicados.sql).
export type EtiquetaComunicado =
  | "importante"
  | "actualizacion"
  | "novedad"
  | "aviso"
  | "mercado"
  | "torneo";

export interface Comunicado {
  id: string;
  titulo: string;
  cuerpo: string;
  etiqueta: EtiquetaComunicado;
  fijado: boolean;
  creado: string; // ISO
  caduca: string | null; // ISO; null = sin caducidad
}
