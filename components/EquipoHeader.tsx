"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChat } from "@/components/ChatProvider";
import { useGameState } from "@/components/GameStateProvider";
import CambiarLigaModal from "@/components/CambiarLigaModal";
import SaldoConPujas from "@/components/SaldoConPujas";
import MenuAjustes from "@/components/MenuAjustes";
import InstallPwaButton from "@/components/InstallPwaButton";
import InfoReglasButton from "@/components/InfoReglasButton";
import AvatarPerfil from "@/components/AvatarPerfil";
import RachaDiaria from "@/components/RachaDiaria";
import TutorialNiveles from "@/components/TutorialNiveles";
import TutorialMisiones from "@/components/TutorialMisiones";
import NivelChip from "@/components/NivelChip";
import MinijuegosChip from "@/components/MinijuegosChip";
import { useIdioma, useT } from "@/components/IdiomaProvider";
import { useReyes, type SaldoReyes } from "@/components/ReyesProvider";
import { precioTexto } from "@/lib/reyes";
import { fetchReyesEstado } from "@/lib/supabase/reyesQueries";
import { sonar } from "@/lib/sonido";
import { createClient } from "@/lib/supabase/client";
import { EVENTO_MISIONES, fetchEstadoMisiones } from "@/lib/supabase/misionesQueries";

// Contenido de la cabecera morada: escudo, nombre del equipo, liga y saldo.
export default function EquipoHeader() {
  const { equipo, cargando, misLigas, comprometidoEnPujas, avatar, avisosNoLeidos } = useGameState();
  // Avatares en prueba: solo root, y solo si ha elegido uno (ver 0077).
  const conAvatar = !cargando && avatar !== null;
  const t = useT();
  const { globo } = useChat();
  const enChat = usePathname()?.startsWith("/chat") ?? false;
  const ligaActiva = misLigas.find((l) => l.ligaId === equipo.leagueId);

  // Durante el Torneo de Reyes la cabecera enseña el "Saldo Reyes" (presupuesto que queda) en todas las
  // pestañas, no el saldo del juego normal, que se confundía con él. Dentro de /reyes se usa el de la
  // plantilla que estás montando (borrador); fuera, el de la plantilla guardada.
  const { locale } = useIdioma();
  const { activo: reyesActivo, borrador } = useReyes();
  const [guardadoReyes, setGuardadoReyes] = useState<SaldoReyes | null>(null);
  const sinBorrador = borrador === null;
  const ligaId = equipo.leagueId || null;
  useEffect(() => {
    if (!reyesActivo || cargando || !sinBorrador) return;
    let vivo = true;
    const cargar = async () => {
      const e = await fetchReyesEstado(createClient(), ligaId);
      if (!vivo) return;
      if (!e) return setGuardadoReyes(null);
      const mios = new Set(e.mi.jugadores);
      const gastado = e.jugadores.filter((j) => mios.has(j.id)).reduce((n, j) => n + j.precio, 0);
      setGuardadoReyes({ restante: e.presupuesto - gastado, presupuesto: e.presupuesto });
    };
    cargar();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") cargar();
    }, 5 * 60 * 1000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, [reyesActivo, cargando, sinBorrador, ligaId]);
  const saldoReyes = borrador ?? guardadoReyes;

  return (
    <div className="flex flex-col gap-5 text-white">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Image
            src="/icons/icon-192.png"
            alt={t.ajustes.escudoAlt}
            width={36}
            height={36}
            className="rounded-full"
            priority
          />
          <span className="hidden text-sm font-medium text-white/70 sm:inline">
            Beraun Fantasy
          </span>
        </div>
        <div className="flex items-center gap-2">
          <InstallPwaButton onDark />
          <InfoReglasButton onDark />
          {/* Chat: antes era una pestaña de la barra de abajo; aquí la descarga. */}
          <Link
            href="/chat"
            onClick={() => !enChat && sonar("pestana")}
            aria-label={globo > 0 ? `${t.nav.chat}, ${t.nav.sinLeer(globo)}` : t.nav.chat}
            aria-current={enChat ? "page" : undefined}
            title={t.nav.chat}
            className={`relative flex h-9 w-9 items-center justify-center rounded-full border transition-colors hover:border-gold hover:text-gold ${
              enChat ? "border-gold text-gold" : "border-white/25 text-white/80"
            }`}
          >
            <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155" />
            </svg>
            {!enChat && globo > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-gold px-1 py-[3px] text-[9px] font-semibold leading-none text-brand-950">
                {globo > 9 ? "9+" : globo}
              </span>
            )}
          </Link>
          <Link
            href="/notificaciones"
            aria-label={t.chat.campana(avisosNoLeidos)}
            title={t.nav.avisos}
            className="relative flex h-9 w-9 items-center justify-center rounded-full border border-white/25 text-white/80 transition-colors hover:border-gold hover:text-gold"
          >
            <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
            </svg>
            {avisosNoLeidos > 0 && (
              <span className="absolute -right-1 -top-1 rounded-full bg-gold px-1 py-[3px] text-[9px] font-semibold leading-none text-brand-950">
                {avisosNoLeidos > 9 ? "9+" : avisosNoLeidos}
              </span>
            )}
          </Link>
          <MenuAjustes />
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          {conAvatar && (
            <AvatarPerfil
              avatar={avatar}
              nombre={equipo.nombreEquipo}
              tamano={64}
              ampliable
              className="shrink-0 ring-1 ring-white/25"
            />
          )}
          <div className="min-w-0">
            <h1 className="break-words font-display text-3xl font-semibold leading-tight sm:text-4xl">
              {cargando ? t.comun.cargando : equipo.nombreEquipo}
            </h1>
            {!cargando && ligaActiva && (
              <p className="mt-0.5 truncate text-sm text-white/70">
                {ligaActiva.nombre}
                {ligaActiva.tipo === "publica" ? t.ajustes.todosContraTodos : ""}
              </p>
            )}
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:shrink-0 sm:flex-nowrap sm:gap-2">
          <NivelChip />
          <RachaDiaria />
          <MinijuegosChip />
          <TutorialNiveles />
          <TutorialMisiones />
          {/* En móvil, caja y cifra más compactas: con saldos de 3 cifras (100 M o
              más) si no, no cabe junto a los chips y salta a otra línea. */}
          <div className="ml-auto shrink-0 rounded-xl bg-white/10 px-3 py-2 ring-1 ring-white/15 sm:ml-0 sm:px-4">
            <p className="text-xs font-medium text-white/70">
              {reyesActivo ? t.reyes.saldoReyes : t.ajustes.saldo}
            </p>
            <p className="font-display text-xl font-semibold leading-tight text-gold sm:text-2xl [&_span]:text-red-300">
              {cargando ? (
                "…"
              ) : reyesActivo ? (
                saldoReyes ? (
                  <span className={saldoReyes.restante < 0 ? "" : "!text-gold"}>
                    {precioTexto(saldoReyes.restante, locale)} M
                  </span>
                ) : (
                  "…"
                )
              ) : (
                <SaldoConPujas saldo={equipo.saldo} comprometido={comprometidoEnPujas} debajo />
              )}
            </p>
            {!cargando && !reyesActivo && equipo.saldo < 0 && (
              <p
                role="status"
                title={t.ajustes.saldoNegativoTitle}
                className="mt-1 flex max-w-[11.5rem] items-start gap-1 text-[10.5px] leading-snug text-red-200/90"
              >
                <svg
                  className="mt-[1px] h-3 w-3 shrink-0"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M10 2 1 18h18L10 2Zm-1 6h2v5H9V8Zm0 6h2v2H9v-2Z" />
                </svg>
                <span>{t.ajustes.saldoNegativo}</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Icono de trazo (heroicons) para las tarjetas de acciones.
function Icono({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.8}
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d={d} />
    </svg>
  );
}

const D_USUARIO =
  "M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z";
const D_CAMBIAR = "M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5";
const D_FLECHA = "M8.25 4.5l7.5 7.5-7.5 7.5";

// Mismo estilo que las filas del menú de ajustes (MenuAjustes).
const TARJETA =
  "group flex min-w-0 items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-accent hover:bg-brand-50 disabled:pointer-events-none disabled:opacity-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-accent dark:hover:bg-neutral-800 sm:gap-3";

function ContenidoTarjeta({
  icono,
  titulo,
  detalle,
  destacado = false,
}: {
  icono: React.ReactNode;
  titulo: string;
  detalle: string;
  destacado?: boolean;
}) {
  return (
    <>
      {icono}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold leading-tight text-neutral-900 dark:text-neutral-100 sm:text-[15px]">
          {titulo}
        </span>
        <span
          className={`mt-0.5 block truncate text-xs ${
            destacado ? "font-semibold text-accent" : "text-neutral-500"
          }`}
        >
          {detalle}
        </span>
      </span>
      <Icono
        d={D_FLECHA}
        className="hidden h-4 w-4 shrink-0 text-neutral-400 transition-colors group-hover:text-accent sm:block"
      />
    </>
  );
}

// Fila de acciones justo debajo de la cabecera: "Mi perfil", "Cambiar o crear
// liga". Misiones vive en la pestaña de Mi perfil y Minijuegos en el chip de la
// cabecera y en el menú de ajustes. Lo de la cuenta (cerrar sesión, eliminarla,
// admin...) está en el menú de ajustes (MenuAjustes).
export function EquipoAcciones() {
  const { equipo, cargando, avatar } = useGameState();
  const t = useT();
  const [mostrarModalLiga, setMostrarModalLiga] = useState(false);
  // Misiones listas para reclamar: marca en la tarjeta "Mi perfil".
  const [misionesListas, setMisionesListas] = useState(0);
  useEffect(() => {
    // Las misiones no son urgentes y la consulta es de las más lentas: se esperan a que
    // termine la carga principal para no competir con ella por la red.
    if (cargando) return;
    let vigente = true;
    const supabase = createClient();
    async function cargarListas() {
      const e = await fetchEstadoMisiones(supabase);
      if (vigente && e) setMisionesListas(e.pendientes);
    }
    cargarListas();
    window.addEventListener(EVENTO_MISIONES, cargarListas);
    return () => {
      vigente = false;
      window.removeEventListener(EVENTO_MISIONES, cargarListas);
    };
  }, [equipo.leagueId, cargando]);
  // Avatares en prueba: solo root, y solo si ha elegido uno (ver 0077).
  const conAvatar = !cargando && avatar !== null;
  const circulo =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/10 text-accent transition-colors group-hover:bg-accent group-hover:text-white";

  return (
    <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3">
      {!cargando && equipo.id ? (
        <Link
          href={`/managers/${equipo.id}${misionesListas > 0 ? "?tab=misiones" : ""}`}
          onClick={() => sonar("pestana")}
          className={`${TARJETA} ${
            misionesListas > 0
              ? "!border-gold !bg-gold/10 dark:!border-gold/70 dark:!bg-gold/10"
              : ""
          }`}
          data-tutorial="perfil"
        >
          <ContenidoTarjeta
            icono={
              conAvatar ? (
                <AvatarPerfil avatar={avatar} nombre={equipo.nombreEquipo} tamano={36} />
              ) : (
                <span className={circulo}>
                  <Icono d={D_USUARIO} />
                </span>
              )
            }
            titulo={t.ajustes.miPerfil}
            detalle={
              misionesListas > 0
                ? t.misiones.tarjetaListas(misionesListas)
                : t.ajustes.miPerfilDetalle
            }
            destacado={misionesListas > 0}
          />
        </Link>
      ) : (
        // Hueco del mismo tamaño mientras carga, para que no salte la fila.
        <div className={`${TARJETA} opacity-50`} aria-hidden="true">
          <ContenidoTarjeta
            icono={
              <span className={circulo}>
                <Icono d={D_USUARIO} />
              </span>
            }
            titulo={t.ajustes.miPerfil}
            detalle={t.ajustes.miPerfilDetalle}
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          sonar("pestana");
          setMostrarModalLiga(true);
        }}
        disabled={cargando}
        className={TARJETA}
      >
        <ContenidoTarjeta
          icono={
            <span className={circulo}>
              <Icono d={D_CAMBIAR} />
            </span>
          }
          titulo={t.ajustes.cambiarLigaCorto}
          detalle={t.ajustes.cambiarLigaDetalle}
        />
      </button>

      {mostrarModalLiga && (
        <CambiarLigaModal onCerrar={() => setMostrarModalLiga(false)} />
      )}
    </div>
  );
}
