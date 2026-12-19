import type { Seccion } from "../es/avisosPush";

const en: Seccion = {
  titulo: "Phone alerts",
  intro:
    "Get an alert when someone bids for your player, pays your clause, a new tournament is created or the admin posts a notice, even with the app closed.",
  activar: "Turn on alerts",
  activando: "Turning on…",
  activados: "Alerts on",
  desactivar: "Turn off alerts",
  noSoportado: "Your browser doesn't support alerts. Install the app to receive them.",
  bloqueado:
    "You've blocked alerts in this browser. Change it in your browser settings to turn them on.",
  sinConfigurar: "Alerts aren't set up yet.",
  error: "Couldn't turn on alerts. Please try again.",
  inicial: {
    titulo: "Turn on alerts?",
    texto:
      "You'll get a notification on your phone when you get an offer or someone pays your clause, when there's a new tournament and when we post news, even with the app closed.",
    activar: "Turn on alerts",
    masTarde: "Ask me later",
    no: "No, thanks",
    hecho: "Done! You'll get notifications on this device.",
    rechazado: (configuracion: string) =>
      `OK. If you change your mind, you can turn them on any time in Settings (the gear at the top) > ${configuracion} > Phone alerts.`,
    bloqueado:
      "Your browser has blocked alerts. To get them, allow them in your browser or phone settings and then turn them on in Settings.",
    entendido: "Got it",
  },
};

export default en;
