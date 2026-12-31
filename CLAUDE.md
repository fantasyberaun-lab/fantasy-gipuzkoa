# Fantasy Beraun Bera (repo: fantasy-gipuzkoa)

Fantasy de ajedrez basado en los Campeonatos de Gipuzkoa Individual (Reglamento V3.1).
Cada manager tiene una plantilla de jugadores reales, puntúa según resultados y Elo del rival,
y juega un mercado con pujas, ofertas directas y clausulazos. Lo gestiona el club
Gaztelu Beltza Xake Kluba (Beraun Bera Xake Taldea). Idioma de la app, del código de dominio
y de los comentarios: **español**. Responde siempre en español.

## Stack

- Next.js 14 (App Router) + React 18 + TypeScript + Tailwind CSS 3
- Supabase: Postgres + Auth + RLS + funciones SQL + pg_cron
- Vercel (despliegue automático desde GitHub) + `@vercel/analytics`
- Resend: correo de recuperación de cuenta (llamada directa a su API, sin SDK)
- PWA montada a mano (`public/sw.js`, `manifest.json`, `components/PwaProvider.tsx`), sin `next-pwa`
- GitHub Actions: `.github/workflows/actualizar-elo.yml` (Elo FIDE mensual)

## Comandos

```bash
npm install
npm run dev                # http://localhost:3000
npm run build              # ejecutar antes de subir cambios grandes
npm run lint
npm run test:importador    # pruebas sin red del importador (tsx scripts/test-importador.ts)
npm run supabase:types     # regenera lib/supabase/database.types.ts (necesita SUPABASE_PROJECT_ID)
supabase db push           # aplica migraciones nuevas al proyecto enlazado
```

No hay suite de tests general: la verificación es `npm run build` + `npm run lint` + prueba manual.

## Estructura

```
app/
  (auth)/        login, registro, recuperar
  (dashboard)/   plantilla, mercado, clasificacion, jugadores, torneos, managers/[id], notificaciones
  (legal)/       condiciones, privacidad
  admin/         panel root: resultados, torneos, comunicados, actividad
  api/           login, recuperar, importador, actividad (route handlers)
  auth/callback/ retorno de Supabase Auth
components/      UI (client y server); components/legal/ para RGPD y aceptaciones
lib/
  gameConfig.ts  parámetros del reglamento en código (ver "Reglas que viven en dos sitios")
  types.ts       tipos de dominio
  supabase/      client.ts, server.ts, middleware.ts + *Queries.ts por área
  importador/    lectores de Info64 y Chess-Results, emparejado de jugadores
  legal/         datos del responsable y versiones de los textos legales
scripts/         fide-elo.mjs (Elo FIDE), actualizar-elo.sh (manual), test-importador.ts
supabase/migrations/   0001 … 0103, la lógica de negocio vive aquí (misiones: 0103, el catálogo de escalones y XP está en misiones_catalogo())
middleware.ts    refresca la sesión de Supabase en cada petición
```

Alias de imports: `@/*` apunta a la raíz del repo.

## Convenciones

- **Dos clientes de Supabase**: `lib/supabase/client.ts` en componentes `"use client"`,
  `lib/supabase/server.ts` en Server Components y route handlers. No mezclarlos.
- Las consultas van en `lib/supabase/*Queries.ts`, no sueltas en componentes.
- La **service role key** solo se usa en servidor (`app/api/*`, `lib/recuperacion.ts`, scripts).
  Nunca en componentes cliente ni en variables `NEXT_PUBLIC_*`.
- La lógica de negocio crítica (fichajes, pujas, puntos, valores, cierre de jornada) está en
  **funciones SQL** (`security definer`, ejecutadas vía RPC), no en el frontend. Si cambias una
  regla, cambia la función SQL.
- Tailwind con modo oscuro (`dark:`). Mantén la paleta de `tailwind.config.ts`.
- TypeScript estricto: no uses `any` salvo que sea inevitable y comentado.
- Textos de la interfaz en español, tono cercano, tuteo.
- **Idiomas (es/eu/en)**: los textos viven en `lib/i18n/textos/{es,eu,en}/<seccion>.ts`, un directorio por
  idioma para que el navegador descargue solo el suyo (carga diferida en `components/idioma/`). El
  castellano (`es/`) define la forma (`export type Seccion`); `eu/` y `en/` hacen `const eu: Seccion = {…}`
  y TypeScript exige las mismas claves. Una sección nueva = los tres archivos + registrarla en los tres
  `index.ts`. En componentes cliente: `useT()`; en servidor: `getT()`. No importes `lib/i18n/textos/todos`
  (solo servidor) ni un idioma concreto desde un componente cliente: arrastraría su peso al layout.

## Migraciones de base de datos (lo más delicado)

- Las migraciones están numeradas (`0001_…` a `0074_…`). **Nunca edites una migración ya aplicada**:
  crea la siguiente (`0075_nombre_corto.sql`) con `create or replace function`, `if not exists`, etc.
- Cada migración lleva un comentario inicial explicando qué hace y por qué (sigue ese estilo).
- Toda tabla nueva: **RLS activada** y políticas explícitas. Una tabla con RLS y sin políticas
  es intencionada cuando solo debe tocarla la service role (ejemplo: `recuperaciones_cuenta`).
- El rol admin es `profiles.rol = 'root'`, comprobado con `public.es_root()` en las políticas.
- Funciones que solo debe llamar el servidor: `revoke` a `public/anon/authenticated` y `grant` solo
  a `service_role`.
- Los cron jobs (pg_cron) **no** los programan las migraciones: se dejan documentados al final del
  archivo y se activan a mano en Supabase.
- Antes de proponer una migración, avisa de su impacto en datos existentes y de si hay que
  lanzarla a mano en el SQL Editor o con `supabase db push`.

## Reglas que viven en dos sitios (mantener sincronizadas)

Algunos valores del reglamento están en `lib/gameConfig.ts` **y** en una función SQL. Si cambias
uno, cambia el otro y dilo en la respuesta:

| Regla | `gameConfig.ts` | SQL |
|---|---|---|
| Máx. titulares por equipo | `plantilla.maximoTitulares` (valor por defecto) | variable `plantilla_max_titulares` (0092/0094; `validar_max_titulares()` la lee) |
| Máx. titulares por torneo | `plantilla.maximoTitularesPorTorneo` (valor por defecto) | variable `plantilla_max_titulares_torneo` (0092/0094) |
| Puntos por descanso | `puntosPorDescanso` | variable `puntos_descanso` (0092/0094; `puntos_descanso()` la lee) |
| Multiplicador capitán | `capitan.multiplicador` | variable `capitan_multiplicador` (0096; `multiplicador_capitan()` la lee, global) |
| Blindaje (% del valor) | `blindaje.porcentaje` | variable `blindaje_porcentaje` (0096; `porcentaje_blindaje()` la lee, global) |
| Cláusula (% de lo pagado; sin pago, del valor) | `clausula.porcentaje` | variable `clausula_porcentaje` (0096/0111; `calcular_clausula()`, usada por `pagar_clausula_privada`, `player_status` y `fetchMiPlantilla`) |
| Subida de cláusula | `subidaClausula.multiplicador` | variable `clausula_multiplicador_subida` (0096; `subir_clausula`) |
| Tamaño de plantilla | `plantilla.tamanoPlantilla` | variable `plantilla_tamano` (0096; `validar_composicion_plantilla`) |
| Valor de la plantilla inicial (400 M) | — | variable `plantilla_inicial_valor_max` (0097; `asignar_plantilla_inicial`) |
| Puntos por diferencia de Elo | `puntuacionPorDiferenciaElo` | variable `puntos_por_diferencia_elo` (0096; `calcular_puntos_resultado`) |
| Horas de tanda del mercado (1, 2 o 3 al día) | `horasTandaMercado()` en `lib/mercadoCountdown.ts` | variable `mercado_tandas_dia` (0100; `horas_mercado()`, `pujas_ocultas(liga)`; la cambia también el administrador de la liga) |

Todas esas filas se editan desde Admin > Variables (global o por liga, según la variable) y la base de
datos las lee de la tabla: el valor de `gameConfig.ts` solo es el de respaldo, y el frontend usa el de
`reglas_liga()` (`lib/reglasJuego.ts`). Excepciones: "Límite de operaciones por periodo" sigue sin
aplicarse en ninguna función (solo lectura en el panel), y los textos de ayuda de las reglas
("Cómo funciona el juego") con la tabla de puntos por Elo son fijos.

Territorios (0093/0095): cada provincia o comunidad tiene su liga pública (`leagues.ambito/region`,
una pública por territorio). Las ligas existentes y las privadas son Gipuzkoa. Las demás están en
estado `prueba` (solo root). El selector del formulario de liga está en `lib/territorios.ts`.

Puntos por partida: según diferencia de Elo (tabla en `gameConfig.puntuacionPorDiferenciaElo`).
Valor de mercado dinámico: ver 0041 (K = 4 %, suelo 10 M, variación diaria con pg_cron).

## Variables de entorno

Plantilla en `.env.example`; los valores reales van en `.env.local` (ignorado por git) y en
Vercel → Settings → Environment Variables.

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`: públicas
- `SUPABASE_SERVICE_ROLE_KEY`: **secreta**, solo servidor
- `SUPABASE_PROJECT_ID`: para generar tipos
- `RESEND_API_KEY`, `EMAIL_FROM`: correo (dominio verificado en Resend)
- `NEXT_PUBLIC_SITE_URL`: URL pública para enlaces en correos
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PUBLIC_KEY`: clave pública Web Push (pública)
- `VAPID_PRIVATE_KEY`: **secreta**, solo servidor (firma los push)
- `VAPID_SUBJECT`: `mailto:` del contacto para los push
- `CRON_SECRET`: **secreto** que protege `/api/push/despachar`
- GitHub Actions usa los secrets `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`

Genera las claves VAPID con `npx web-push generate-vapid-keys` (la pública va en
las dos variables públicas; la privada solo en `VAPID_PRIVATE_KEY`).

**Nunca** escribas, muestres ni subas claves reales. Si ves una en un archivo, avísame.

## Flujo de trabajo con Git

- Trabaja en una rama (`git switch -c feature/nombre`) y no directamente en `main`;
  Vercel crea una preview por rama y `main` publica en producción.
- Antes de commitear: `npm run build` y `npm run lint` sin errores, y revisa `git diff`.
- Commits pequeños, mensaje en español, en imperativo y descriptivo.
- No hagas `git push` ni `supabase db push` sin que te lo pida.

## Datos legales y RGPD (hay menores entre los usuarios)

- Datos del responsable y versiones de documentos en `lib/legal/config.ts`. Si cambias el texto
  de `condiciones.ts` o `privacidad.ts`, **sube la versión** allí: la app volverá a pedir
  aceptación (`LegalGate`).
- Hay protección específica de menores (migración 0031) y consentimientos (0045). No muestres datos
  personales a usuarios no registrados ni fuera de la misma liga.
- Cualquier dato personal nuevo exige revisar la política de privacidad.

## Notificaciones push, resumen semanal y pronósticos

- Push: tabla `push_suscripciones` (0115). El cliente se suscribe desde ajustes
  (`components/AvisosPush.tsx`). El envío lo hace `/api/push/despachar` (service
  role + `web-push`, protegido con `CRON_SECRET`), que lee
  `notificaciones_push_pendientes()` y marca lo enviado con `marcar_push_enviados()`
  (0116). Solo se marca lo que ha salido bien o ha fallado de forma definitiva; lo
  pasajero se reintenta (registro por aviso y suscripción en `push_envios`).
- Qué se avisa por push: `oferta_recibida` y `clausulazo` (filas de `notificaciones`),
  torneo nuevo (trigger en `tournaments`) y cualquier comunicado del admin
  (trigger en `comunicados`); estos dos van por `push_difusiones`. No se avisa de
  movimientos de valor, de nueva jornada ni del resumen semanal.
- Despacho: pg_cron + pg_net cada 2-3 minutos (instrucciones y SQL al final de 0116;
  hay que activar `pg_net` y guardar el secreto en Vault). Variables en Vercel:
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`,
  `VAPID_SUBJECT` y `CRON_SECRET` (el mismo valor que en Vault).
- Resumen semanal (0117): pantalla "Tu semana" (`components/ResumenSemanal.tsx`) que se
  ve una vez al entrar tras cerrarse la jornada, con compartir y cerrar. Se calcula
  la primera vez que alguien entra; no necesita cron.
- Pronósticos (0118): categoría aparte dentro de Minijuegos, sin premios, por torneo y
  opcional; cierran el día que empieza la ronda. Los datos son privados y quedan
  guardados para estadísticas futuras.

## Evento del Mundial (Gukesh vs Sindarov, 0141)

Evento temporal, apagado por defecto y reversible. Tablas `mundial_*` (evento, calendario, pronósticos,
voto final, respaldo de saldos) y `clasificacion_archivos*` (histórico). Todo se escribe por funciones
`security definer` (`guardar_pronostico_mundial`, `admin_mundial_*`); el cierre de pronósticos lo valida el
servidor. Los puntos no se guardan: se calculan al leer (`mundial_puntos_usuario`). El interruptor
`mundial_evento.modo_match` cambia Plantilla por Match y oculta Mercado (`MundialProvider`, `TabNav`,
`useRedirigirAMatch`). Encender/cerrar (saldo 500 M con respaldo, restauración) y conceder el icono se
hacen a mano desde Admin > Mundial. Requiere 0140 (iconos especiales). El torneo del Mundial se crea a mano
(un `insert` en `tournaments` lanza un push a todos). Elo/valor de Gukesh y Sindarov son provisionales.

## Evento Torneo de Reyes (0148)

Evento temporal aparte (V Open Activo de Reyes Beraun Bera, 2 ene 2027, 7 rondas), apagado por defecto. NO toca
saldos, plantillas ni mercado: tablas `reyes_*`. Mientras está activo (o la cuenta está en modo prueba,
`reyes_preview`) la pestaña **Reyes** (`/reyes`) SUSTITUYE a Plantilla, es la primera y OCULTA el Mercado (`ReyesProvider`,
`TabNav`, `useRedirigirAReyes` en `/plantilla` y `/mercado`, como Match en el Mundial). Su clasificación va en
Clasificación > Actual (`ClasificacionReyesVista`; las ligas pasan a Histórico) y los datos del torneo en
Torneos (`DatosTorneoReyes`). `/reyes` tiene 3 subpestañas: Información (estrellas, premio por equipos, cómo se
juega), Fichajes (equipo en cuadrados grandes + lista con buscador/filtros/paginación al estilo Mercado) y Mi
plantilla (capitán). El borrador de plantilla vive en `useBorradorReyes` y se guarda con un botón.
Presupuesto 600 M, máx. 6 jugadores y de ellos máx. 2 jugadoras (`max_jugadoras`, 0162; se valida al guardar)
(`reyes_evento`, editables; 0149 puso el presupuesto y la escala antigua de precios; 0150 los sustituye por el mercado normal 0151 hace la carga robusta (errores por jugador) y 0152 añade el WHERE que exige pg_safeupdate (Supabase); ambas sobre 0148, ya aplicada). Puntos = puntos
reales del torneo (1/½/0); jugadoras x2; capitán x`capitan_mult`; un jugador nunca aporta más de `tope_jugador` (14).
Los puntos se calculan al leer (`reyes_puntos_fantasy`). PRECIOS = precio de mercado normal del juego
(`players.valor_mercado`; si el participante no está en `players` se da de alta con `calcular_valor_inicial(elo,
anio_nacimiento)`); `reyes_calcular_precio` y `precio_base/coef/factor_mujer` de 0148 quedan SIN USO. Se copia a
`reyes_jugadores.precio` al cargar o con "Actualizar precios y sexo desde el mercado" (foto del momento: el valor
real varía a diario). SEXO desde `players.sexo` (nuevo: ficha FIDE vía `/api/reyes/fide`, solo root; sin dato = 'M').
EQUIPOS automáticos (`reyes_recalcular_equipos`): clubs con MÁS de `equipo_min_jugadores` (15, estricto); los que
contienen "beraun" no optan al premio; estrellas = `estrellas_n` de mayor Elo. Carga de participantes (Admin > Reyes,
solo root, acción explícita): lee Chess-Results (`/api/importador`), consulta la FIDE (sexo y año de nacimiento) y
`admin_reyes_importar_jugadores` da de alta en `players` a los que falten (activo=false, categoria '3'; NO salen en
Mercado ni plantillas iniciales porque no están inscritos en un torneo, 0056; SÍ salen en la pestaña Jugadores). El año
de nacimiento solo vive en `players` (protegido por 0031: menores de 20 = "sub20"). Resultados por ronda desde Admin >
Reyes (importador). Cierre de plantillas: `reyes_evento.cierre`. Todo se escribe por funciones `security definer`
(`guardar_plantilla_reyes`, `admin_reyes_*`). Antes de encender: borrar datos DEMO. Euskera: borrador sin revisar. Con el evento en marcha (`reyes_evento_en_marcha()`: activo o cuentas en `reyes_preview`) Beraun Bera siempre es equipo (0164: `reyes_clubs_equipo()` incluye siempre el club "beraun", sin premio) y encender el evento recalcula los equipos (trigger) y `reyes_jugadores.club_forzado` impone el club (solo con el evento en marcha) a quien en Chess-Results sale sin él o con otro: `reyes_recalcular_equipos()` (se llama tras cada carga) lo copia a `club` antes de asignar equipos.

Cambios 0153 (Reyes): título FIDE en `reyes_jugadores.titulo` (GM, IM, FM, CM, WGM, WIM, WFM, WCM; se saca de la ficha FIDE en `/api/reyes/fide` y se edita a mano; se muestra como GM/MI/MF/GMF… en es/eu y con el código FIDE en en). ESTRELLAS a mano desde Admin > Reyes > "Estrellas y títulos" (`admin_reyes_jugador_editar`); ya no hay "los N de mayor Elo" y si no hay ninguna marcada la sección no sale. LEGAL (menores): en la carga (`admin_reyes_importar_jugadores`) quien no esté ya en `players` y haya nacido en 2013 o después (menor de 14 años en 2027) NO se guarda con nombre: 0154 lo guarda como fila anónima `Jugador externo <nº>` (`externo=true`, `rank_inicial` = nº del ranking inicial de Chess-Results; sin nombre, FIDE ID, año ni `player_id`; Elo, club oculto para contar el equipo y sexo para el x2), igual que la primera liga trata a los "rivales externos" (solo Elo, sin nombre). Desde 0163 NO salen en el mercado ni se pueden fichar (siguen contando para los equipos); sus resultados cuentan: el panel los empareja por el nº de ranking (carga final con la lista cerrada). Sin nº de ranking (lista pegada) se omiten. NO FEDERADOS (sin FIDE ID o sin edad/sexo en la FIDE): viven solo en `reyes_*` (`player_id` null, sexo M por defecto, precio `calcular_valor_inicial(elo, null)`); solo los adultos con FIDE ID, año y sexo se dan de alta en `players`. El panel obliga a consultar la FIDE antes de cargar y no carga los que fallaron (sin año no se sabe si son menores). Limpieza de lo cargado con la lógica antigua: `scripts/reyes-limpieza-consulta.sql` (solo lectura) y `scripts/reyes-limpieza-menores.sql` (transacción que termina en ROLLBACK; la ejecuta el usuario).

## Cosas que NO hacer

- No expongas el email de un usuario al navegador: el login por nombre de usuario se resuelve en
  servidor (`app/api/login`) para no revelar qué usuarios existen.
- No desactives RLS "para que funcione": arregla la política.
- No añadas dependencias nuevas sin avisar (el proyecto evita deps innecesarias: PWA a mano,
  Resend sin SDK).
- No toques `public/sw.js` sin comprobar el comportamiento offline y la caché.

## Notas

- El `README.md` está parcialmente desactualizado (habla de `mockData.ts` y de plantilla de 6;
  la plantilla real es de 10 con máximo 6 titulares). Fíate de este archivo, del código y de las
  migraciones.
- `scripts/actualizar-elo.sh` es la alternativa manual al workflow de Elo; pide la clave por
  teclado, no la guardes en el script.
