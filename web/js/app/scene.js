// The scene shown: which hex map this page is (pipeline/scenes.py; `?scene=` in the address, "europe" when absent) and
// what the interface says about it. The names and descriptions here are interface text in both languages, not data:
// [English, German]. A scene is a URL parameter because switching it reloads the whole data set (web/js/main.js).
import { getLang } from "../i18n.js";

// The scene the address names, "europe" for anything else: an unknown or mis-spelt name would load the files of a folder
// that does not exist (pipeline/scenes.py lists the scenes that are built).
const asked = new URLSearchParams(location.search).get("scene");
export const SCENE = ["europe", "world"].includes(asked) ? asked : "europe";

export const SCENES = {
  europe: {
    id: "europe",
    // whether public statistics are mapped onto this scene (pipeline/scenes.py says the same, and world.json carries it)
    statistics: true,
    // what `?scene=` the other map has
    other: "world",
    // "Europe" / "the world": the object of a sentence ("a hex map of …")
    of: ["Europe", "Europas"],
    // "the Europe map" / "the world map"
    map: ["the Europe map", "die Europakarte"],
    // the other map's button
    other_label: ["World map", "Weltkarte"],
    other_title: ["Open the world map: the Group outside Europe, from the Group's own publications only",
      "Die Weltkarte öffnen: der Konzern außerhalb Europas, nur aus den eigenen Veröffentlichungen des Konzerns"],
  },
  world: {
    id: "world",
    statistics: false,
    other: "europe",
    of: ["the world", "der Welt"],
    map: ["the world map", "die Weltkarte"],
    other_label: ["Europe map", "Europakarte"],
    other_title: ["Open the Europe map: the Group in Europe, set against public statistics",
      "Die Europakarte öffnen: der Konzern in Europa, gesetzt gegen öffentliche Statistiken"],
    // The page's description and its social cards (index.html carries the Europe map's; these replace them at run time).
    description: [
      "The Südzucker Group on a hex map of the world: its plants, offices and companies outside Europe as sites, fiscal years as turns, and lenses from the Group's own publications only — in English and German.",
      "Die Südzucker Gruppe auf einer Hexkarte der Welt: ihre Werke, Büros und Gesellschaften außerhalb Europas als Standorte, Geschäftsjahre als Züge und Linsen nur aus den eigenen Veröffentlichungen des Konzerns — auf Deutsch und Englisch.",
    ],
    card: [
      "The world as a hex map, the Group's sites outside Europe as cities, fiscal years as turns — built from the Group's own publications.",
      "Die Welt als Hexkarte, die Standorte des Konzerns außerhalb Europas als Städte, Geschäftsjahre als Züge — gebaut aus den eigenen Veröffentlichungen des Konzerns.",
    ],
    card_short: [
      "The world as a hex map, the Group's sites outside Europe as cities, fiscal years as turns.",
      "Die Welt als Hexkarte, die Standorte des Konzerns außerhalb Europas als Städte, Geschäftsjahre als Züge.",
    ],
    image_alt: [
      "Hex map of the world with the Südzucker Group's sites as city banners, in the style of a strategy game",
      "Hexkarte der Welt mit den Standorten der Südzucker Group als Stadtbanner, im Stil eines Strategiespiels",
    ],
  },
};

/** The globe of the buttons that lead to the world map (the icon set has none): inline SVG, 16 px, as the other icons. */
export const GLOBE = `<svg class="icon" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9" fill="#1b4266" stroke="#cfe3f5" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="4.2" ry="9" fill="none" stroke="#cfe3f5" stroke-width="1.1"/><path d="M3.6 9h16.8M3.6 15h16.8" fill="none" stroke="#cfe3f5" stroke-width="1.1"/></svg>`;

/** The scene's texts (interface text in both languages); the Europe map's for a name the address got wrong. */
export const scene = () => SCENES[SCENE] || SCENES.europe;
/** One of the scene's texts in the interface language: say("of") is "Europe" or "Europas". */
export const say = (key) => scene()[key][getLang() === "de" ? 1 : 0];
export const isWorld = () => SCENE === "world";
