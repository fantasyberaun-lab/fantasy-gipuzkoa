import type { Seccion } from "../es/avisosPush";

const eu: Seccion = {
  titulo: "Abisuak mugikorrean",
  intro:
    "Jaso abisua zure jokalariagatik puja egitean, klausulazoa jasotzean, txapelketa berri bat dagoenean edo administratzaileak abisu bat argitaratzen duenean, aplikazioa irekita izan gabe ere.",
  activar: "Gaitu abisuak",
  activando: "Gaitzen…",
  activados: "Abisuak gaituta",
  desactivar: "Desgaitu abisuak",
  noSoportado: "Zure nabigatzaileak ez ditu abisuak onartzen. Instalatu aplikazioa jasotzeko.",
  bloqueado:
    "Nabigatzaile honetan abisuak blokeatu dituzu. Aldatu nabigatzailearen ezarpenetan gaitzeko.",
  sinConfigurar: "Abisuak oraindik ez daude konfiguratuta.",
  error: "Ezin izan dira abisuak gaitu. Saiatu berriro.",
  inicial: {
    titulo: "Abisuak gaitu nahi dituzu?",
    texto:
      "Jakinarazpen bat jasoko duzu mugikorrean eskaintza edo klausulazo bat jasotzean, txapelketa berri bat dagoenean eta berrikuntzak argitaratzen ditugunean, aplikazioa irekita izan gabe ere.",
    activar: "Gaitu abisuak",
    masTarde: "Galdetu geroago",
    no: "Ez, eskerrik asko",
    hecho: "Eginda! Gailu honetan jasoko dituzu jakinarazpenak.",
    rechazado: (configuracion: string) =>
      `Ados. Iritziz aldatzen baduzu, nahi duzunean gaitu ditzakezu Ezarpenetan (goiko engranajea) > ${configuracion} > Abisuak mugikorrean.`,
    bloqueado:
      "Nabigatzaileak abisuak blokeatu ditu. Jaso nahi badituzu, baimendu nabigatzailearen edo mugikorraren ezarpenetan eta gero gaitu Ezarpenetan.",
    entendido: "Ados",
  },
};

export default eu;
