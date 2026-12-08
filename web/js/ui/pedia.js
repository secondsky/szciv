// The Almanac: what every number means and exactly where it comes from — in English and German.
import { resolveTables } from "../terrain.js";
import { decimal, esc } from "../format.js";
import { parseHex, luminance } from "../color.js";
import { icon, glyph } from "./icon.js";
import { bi, pick, t, getLang, nf } from "../i18n.js";
import { divisionName, kindIcon, safeUrl, segmentName, srcLinks } from "./site.js";
import { companiesHtml, wireCompanies } from "./pediaCompanies.js";
import { originBadge, originOfPublisher } from "./provenance.js";

const de = () => getLang() === "de";
const L = (en, german) => (de() ? german : en);
const COVER_ICON = { forest_deciduous: "l-forest", forest_evergreen: "l-forest", forest_mixed: "l-forest", cropland: "l-farmland", pasture: "l-farmland", urban: "l-developed" };
const inkOn = (hex) => {
  try { return /^#[0-9a-f]{6}$/i.test(hex || "") && luminance(parseHex(hex)) > 0.4 ? "#1c1712" : "#f8f0d8"; } catch { return "#f8f0d8"; }
};

// The pipeline's terrain rules (pipeline/build/world.py), in German. Keyed by table id.
const WATER_DE = ["", "Mindestens 4 der 7 Stützpunkte eines Hexfelds (Mitte + 6) liegen in einem NUTS-Land oder auf einer Landfläche von Natural Earth — es sei denn, die Mitte ist Meer und der ETOPO1-Mittelwert liegt auf oder unter Null, oder mindestens die Hälfte der ETOPO1-Stützpunkte ebenfalls (Wattenmeere und Buchten bleiben Wasser).", "Meer tiefer als 200 m, das nicht an Land grenzt.", "Meer neben einem Landfeld, oder flacher als 200 m (ETOPO1-Mittelwert).", "Wasserfeld (die meisten seiner 7 Stützpunkte liegen nicht auf Land) mit Seepunkten von Natural Earth 1:10m, die die Meerpunkte überwiegen, oder über dem Meeresspiegel."];
const RELIEF_DE = ["Standardabweichung der Höhe im Hexfeld unter 70 m.", "Standardabweichung der Höhe ≥ 70 m.", "Standardabweichung der Höhe ≥ 220 m, oder mittlere Höhe ≥ 1.500 m.", "Mittlere Höhe ≥ 2.400 m oder ein Stützpunkt ≥ 4.000 m (Hochalpen)."];
const COVER_DE = ["", "Baumbestand ist die größte Gruppe, südlich des 49. Breitengrads und unter 800 m.", "Baumbestand ist die größte Gruppe, ab 56° Nord oder ab 1.200 m Höhe (borealer und alpiner Wald).", "Baumbestand ist die größte Gruppe, zwischen 49° und 56° Nord oder zwischen 800 und 1.200 m Höhe.", "Strauchland ist die größte Gruppe: mediterrane Macchie, Heide und Tundrenstrauch.", "Grasland ist die größte Gruppe eines Felds mit unter 10 % Ackerland: Steppe, Alp- und Moorgras.", "Grasland ist die größte Gruppe eines Felds mit mindestens 10 % Ackerland: Wirtschaftsgrünland.", "Ackerland ist die größte Gruppe.", "Staudenfeuchtes Feuchtgebiet (und Mangroven) ist die größte Gruppe.", "Bebaute Fläche macht ≥ 12 % der Landfläche des Felds aus, was auch sonst dort ist.", "Offener, spärlich bewachsener Boden ist die größte Gruppe.", "Schnee und Eis sind die größte Gruppe."];

export function initPedia(data) {
  const modal = document.getElementById("pedia");
  const card = modal.querySelector(".modal-card");
  const nav = document.getElementById("pedia-nav");
  const body = document.getElementById("pedia-body");
    // The source's title in the interface language, escaped by the callers that print it (it is data).
  const srcName = (id) => pick(data.sources?.find((s) => s.id === id) || { title: id || "" }, "title");
  // Links of the Almanac: only http(s) addresses, null otherwise. (.pd-srcs lays numbered links out with a gap.)
  const link = (u, text) => { const s = safeUrl(u); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener">${text}</a>` : esc(text); };
  let restoreFocus = null;

  const h2 = (ic, fb, en, german) => `<h2>${icon(ic, fb, { size: 24 })}<span>${esc(de() ? german : en)}</span></h2>`;
  const h4 = (en, german) => `<h4>${esc(de() ? german : en)}</h4>`;
  // A table's header row: each cell a column header ("" heads a column of icons or swatches).
  const th = (...cells) => `<thead><tr>${cells.map((c) => `<th scope="col">${esc(c)}</th>`).join("")}</tr></thead>`;
  const P = (en, german) => `<p>${de() ? german : en}</p>`;
  const g = data.world.grid;
  const meta = data.meta || {};
  const kinds = Object.entries(meta.kinds || {}).filter(([, k]) => k.weight > 0);
  const divisions = (meta.division_order || Object.keys(meta.divisions || {})).map((id) => [id, meta.divisions[id]]).filter(([, d]) => d);

  // The Boardroom's page (web/data/europe/board.json, loaded when the page is first opened): the prose of its almanac
  // block, then what the page prints from the data — the derived formulas, the alert rules, the what-if model with its
  // bases — and the limits. A figure the builder flagged derived carries the mark here too.
  const BASE_DIGITS = { "EUR/kWh": 4, "t/t": 3, "t/ha": 1 };
  const BASE_KIND = { extraction_rate: "mean_of_years", ets_gap: "gap" }; // the formula a base flagged derived comes from
  const HIGHLIGHT = {
    none: ["No highlight", "Keine Hervorhebung"],
    closed_in_year: ["The sites whose plants the closes events of the fiscal year name", "Die Standorte, deren Werke die Stilllegungsereignisse des Geschäftsjahrs nennen"],
    joined_in_year: ["The sites whose plants the joins events of the fiscal year name", "Die Standorte, deren Werke die Beitrittsereignisse des Geschäftsjahrs nennen"],
    largest_emitters: ["The {n} sites with the largest verified emissions of the ETS year", "Die {n} Standorte mit den größten geprüften Emissionen des Emissionshandelsjahres"],
    segment_cut: ["The sites of the segment with the largest fall in employees on the previous year", "Die Standorte des Segments mit dem größten Beschäftigtenrückgang gegenüber dem Vorjahr"],
  };
  const baseValue = (b) => (Number.isFinite(b?.value) ? `${nf(b.value, BASE_DIGITS[b.unit] ?? 0)} ${b.unit === "EURm" ? (de() ? "Mio. €" : "€m") : b.unit === "EUR/kWh" ? "€/kWh" : esc(b.unit)}` : "–");
  const boardHtml = (b) => {
    if (!b?.roles) return `${h2("g-people", "👥", "Boardroom", "Vorstandsblick")}<p class="muted">${esc(de() ? (b === null ? "Der Vorstandsblick ist in diesem Datenbestand nicht enthalten." : "Der Vorstandsblick wird geladen …") : (b === null ? "The Boardroom is not part of this data build." : "The Boardroom is being loaded…"))}</p>`;
    const a = b.almanac || {};
    const name = (r) => esc(bi(r, "name"));
    const roles = (id) => b.roles.filter((r) => (r.alerts || []).includes(id)).map(name).join(", ");
    const highlight = (r) => { const h = r.highlight || {}; const s = HIGHLIGHT[h.kind] || [h.kind, h.kind]; return esc(L(s[0], s[1]).replace("{n}", h.n ?? "")); };
    const scenarios = [...new Set(b.roles.flatMap((r) => r.scenarios || []))].filter((id) => b.scenarios?.[id]);
    return `
      ${h2("g-people", "👥", a.title_en || "Boardroom", a.title_de || "Vorstandsblick")}
      ${a.lead_en || a.lead_de ? `<p>${esc(bi(a, "lead"))}</p>` : ""}
      <table>${th(L("Role", "Rolle"), L("The question it answers", "Die Frage, die sie beantwortet"), L("Lens", "Linse"), L("Highlight", "Hervorhebung"))}${b.roles.map((r) => {
        const lens = (data.lenses.lenses || []).find((l) => l.id === r.lens);
        return `<tr><td class="nm"><b>${name(r)}</b></td><td>${esc(bi(r, "question"))}</td><td>${lens ? esc(pick(lens, "name")) : "–"}</td><td>${highlight(r)}</td></tr>`;
      }).join("")}</table>
      ${(a.sections || []).map((s) => `${h4(s.heading_en, s.heading_de)}${(s.paragraphs || []).map((p) => `<p>${esc(bi(p, "text"))}</p>`).join("")}`).join("")}
      ${h4("Derived figures and their formulas", "Abgeleitete Zahlen und ihre Formeln")}
      ${P("A derived figure is computed in the browser from published ones when a dashboard is drawn, and marked where it stands. Nothing derived is written into a series or stored.",
           "Eine abgeleitete Zahl wird im Browser aus veröffentlichten berechnet, wenn ein Dashboard gezeichnet wird, und gekennzeichnet, wo sie steht. Nichts Abgeleitetes wird in eine Reihe geschrieben oder gespeichert.")}
      <table>${th(L("Figure", "Zahl"), L("Formula", "Formel"))}${(b.derived || []).map((d) => `<tr><td class="nm"><b>${esc(bi(d, "name"))}</b> <span class="bd-tag" data-derived-kind="${esc(d.kind)}">${esc(de() ? "abgeleitet" : "derived")}</span></td><td>${esc(bi(d, "formula"))}</td></tr>`).join("")}</table>
      ${h4("Alert rules", "Regeln der Warnsignale")}
      ${P("An alert is shown only in the fiscal years in which its rule holds; the dashboard prints the rule under each alert.",
           "Ein Warnsignal wird nur in den Geschäftsjahren gezeigt, in denen seine Regel gilt; das Dashboard druckt die Regel unter jedes Warnsignal.")}
      <ol>${Object.entries(b.alerts || {}).map(([id, x]) => `<li>${esc(bi(x, "rule"))} <span class="muted">— ${esc(roles(id))}</span></li>`).join("")}</ol>
      ${h4("The what-if model", "Das Was-wäre-wenn-Modell")}
      ${P("Four assumptions become an operating effect, in € million: Δ revenue (price) = sugar revenues × Δ price; Δ revenue (volume) = (beet area × beet yield × (1 + Δ yield) × extraction rate − sugar sold) × (sugar revenues ÷ sugar sold); Δ energy = gas consumed × gas price × Δ gas, megawatt hours times a thousand for kilowatt hours; carbon cost = gap × allowance price, a dash while the price is empty; modelled operating effect = Δ revenue (price) + Δ revenue (volume) − Δ energy − carbon cost. Every result is marked modelled; nothing of it is stored or linked.",
           "Vier Annahmen ergeben einen Betriebseffekt, in Millionen Euro: Δ Umsatz (Preis) = Zuckerumsatz × Δ Preis; Δ Umsatz (Volumen) = (Rübenfläche × Rübenertrag × (1 + Δ Ertrag) × Ausbeute − verkaufter Zucker) × (Zuckerumsatz ÷ verkaufter Zucker); Δ Energie = verbrauchtes Erdgas × Gaspreis × Δ Gas, Megawattstunden mal tausend für Kilowattstunden; CO₂-Kosten = Lücke × Zertifikatspreis, ein Strich, solange der Preis leer ist; modellierter Betriebseffekt = Δ Umsatz (Preis) + Δ Umsatz (Volumen) − Δ Energie − CO₂-Kosten. Jedes Ergebnis ist als modelliert gekennzeichnet; nichts davon wird gespeichert oder verlinkt.")}
      <table>${th("", L("Assumption", "Annahme"), L("Formula", "Formel"))}${scenarios.map((id) => `<tr><td class="nm"><b>${esc(bi(b.scenarios[id], "label"))}</b></td><td>${esc(bi(b.scenarios[id], "assumption"))}</td><td>${esc(bi(b.scenarios[id], "formula"))}</td></tr>`).join("")}</table>
      <h4>${esc(de() ? "Die acht Grundlagen" : "The eight bases")}</h4>
      <table>${th(L("Base", "Grundlage"), L("Value", "Wert"), L("Fiscal year", "Geschäftsjahr"), L("Source", "Quelle"))}${Object.entries(b.scenarios?.bases || {}).map(([id, x]) => `<tr><td class="nm">${esc(bi(x, "label"))}</td><td>${baseValue(x)}${x.derived ? ` <span class="bd-tag" data-derived-kind="${esc(BASE_KIND[id] || "derived")}">${esc(de() ? "abgeleitet" : "derived")}</span>` : ""}</td><td>${esc(x.fy || "")}</td><td><span class="pd-srcs">${srcLinks(x.source_urls, "pd-src", 2)}</span></td></tr>`).join("")}</table>
      ${h4("Limits", "Grenzen")}
      ${b.limits?.intro_en || b.limits?.intro_de ? `<p>${esc(bi(b.limits, "intro"))}</p>` : ""}
      <ul>${(b.limits?.items || []).map((i) => `<li>${esc(bi(i, "text"))}</li>`).join("")}</ul>`;
  };

  // The Group's plants beyond the Europe map (offmap.json of the scene).
  const offmapHtml = () => {
    const off = data.offmap;
    if (!Array.isArray(off) || !off.length) return "";
    const by = new Map();
    for (const p of off) {
      if (!by.has(p.country_code)) by.set(p.country_code, { code: p.country_code, name: pick(p, "country"), n: 0 });
      by.get(p.country_code).n += 1;
    }
    const list = [...by.values()].sort((a, b) => b.n - a.n);
    const divisions = [...new Set(off.map((p) => p.division))];
    return `
      ${h4("Outside the Europe map", "Außerhalb der Europakarte")}
      ${P(`<b>${off.length} plants</b> of the Group lie beyond this map, in ${list.length} countries: ${divisions.map((d) => esc(divisionName(d))).join(", ")}. They are not drawn; the Sites advisor lists every one with its kind, its years and its source.`,
          `<b>${off.length} Werke</b> des Konzerns liegen außerhalb dieser Karte, in ${list.length} Ländern: ${divisions.map((d) => esc(divisionName(d))).join(", ")}. Sie sind nicht gezeichnet; der Berater „Standorte“ listet jedes mit Art, Jahreszahlen und Quelle.`)}
      <p>${list.map((c) => `<span class="chip">${esc(c.name)} ${c.n}</span>`).join(" ")}</p>`;
  };

  const pages = {
    "About this map": () => `
      ${h2("pedia", "📖", "About this map", "Über diese Karte")}
      ${P("This is the Südzucker Group, drawn like a strategy game on the real geography of Europe. Nothing is invented: every tile, site and number comes from public data, listed under <i>Sources</i>. The project is not affiliated with Südzucker AG.",
          "Dies ist die Südzucker Gruppe, gezeichnet wie ein Strategiespiel auf der realen Geografie Europas. Nichts ist erfunden: jedes Feld, jeder Standort und jede Zahl stammt aus öffentlichen Daten, die unter <i>Quellen</i> stehen. Das Projekt steht in keiner Verbindung zur Südzucker AG.")}
      ${h4("How it's built", "So ist sie gebaut")}
      ${P(`Europe is projected (Lambert azimuthal equal-area, the EU's map projection) and cut into ${g.cols}×${g.rows} hexes, each ${g.radius * 2} km corner to corner. Each hex belongs to the country and NUTS-2 region under its sample points. Terrain comes from elevation and land-cover samples inside each hex.`,
          `Europa wird abgebildet (Lambert-Azimutalprojektion, die Kartenprojektion der EU) und in ${g.cols}×${g.rows} Hexfelder geteilt, jedes ${g.radius * 2} km von Ecke zu Ecke. Jedes Feld gehört zu dem Land und der NUTS-2-Region unter seinen Stützpunkten. Das Terrain entsteht aus Höhen- und Landbedeckungsstichproben im Feld.`)}
      ${P(`<b>Cities</b> are the Group's sites: production plants, research centres and seats from the Group's own location directory. Sites that share a hex form one city with several <i>plants</i> — its districts. A site's <b>size</b> is a score of its plants, not a headcount.`,
          `<b>Städte</b> sind die Standorte des Konzerns: Produktionswerke, Forschungszentren und Verwaltungen aus dem öffentlichen Standortverzeichnis des Konzerns. Standorte im selben Hexfeld bilden eine Stadt mit mehreren <i>Werken</i> — ihren Stadtvierteln. Die <b>Größe</b> eines Standorts ist eine Punktzahl seiner Werke, keine Beschäftigtenzahl.`)}
      ${h4("Controls", "Bedienung")}
      ${P("Drag or arrow keys / WASD to pan · scroll, +/– or double-click to zoom · click a site or a country to open it · / or ⌘K to search · L to cycle lenses · <b>Turn</b> in the top bar travels through the fiscal years · ? for all shortcuts · Esc to close.",
          "Ziehen oder Pfeiltasten / WASD zum Verschieben · Scrollen, +/– oder Doppelklick zum Zoomen · Standort oder Land anklicken zum Öffnen · / oder ⌘K zum Suchen · L zum Durchschalten der Linsen · <b>Zug</b> in der Leiste oben reist durch die Geschäftsjahre · ? zeigt alle Tasten · Esc schließt.")}
      ${P("The address bar always holds a link to what you're looking at (lens, selection, view and year); use <i>Share</i> to copy it or to download a picture. <i>DE</i> / <i>EN</i> in the top bar switches the language.",
          "Die Adresszeile enthält immer einen Link auf die aktuelle Ansicht (Linse, Auswahl, Ausschnitt und Jahr); unter <i>Teilen</i> lässt er sich kopieren oder als Bild herunterladen. <i>DE</i> / <i>EN</i> in der Leiste oben wechselt die Sprache.")}
      ${P("An unofficial project: it is not affiliated with Südzucker AG, and company, division and product names are used only to describe public facts.", "Ein inoffizielles Projekt: Es steht in keiner Verbindung zur Südzucker AG; Unternehmens-, Divisions- und Produktnamen werden nur verwendet, um öffentliche Fakten zu beschreiben.")}
      ${P("Built on Andrej Karpathy's <i>usaciv</i> (MIT licence), which draws the United States the same way.", "Gebaut auf Andrej Karpathys <i>usaciv</i> (MIT-Lizenz), das die Vereinigten Staaten auf dieselbe Weise zeichnet.")}`,
    Yields: () => `
      ${h2("y-production", "⚙️", "Yields", "Erträge")}
      ${P("Civilization's yields mapped onto the Group's published figures of the fiscal year the map shows.",
          "Civilizations Erträge, übertragen auf die veröffentlichten Zahlen des Konzerns für das Geschäftsjahr, das die Karte zeigt.")}
      <table>${th("", L("Yield", "Ertrag"), L("What it means", "Bedeutung"))}${data.nation.yields.map((y) => `<tr><td class="ic" style="color:${esc(y.color)}">${glyph(y, 26)}</td><td><b style="color:${esc(y.color)}">${esc(pick(y, "label"))}</b><br>${esc(pick(y, "description"))}</td></tr>`).join("")}</table>
      ${h4("Reading the map honestly", "Die Karte ehrlich gelesen")}
      ${P("Yields are names given to real figures: Gold is revenue, Food is the sugar beet the Group processed, Production the sugar it made. Where a report does not state a figure, the map shows a dash — never zero. Modelled figures (the beet lenses, a site's size) say so in their rule.",
          "Erträge sind Namen für echte Zahlen: Gold ist der Umsatz, Nahrung die verarbeitete Zuckerrübe, Produktion der erzeugte Zucker. Nennt ein Bericht keine Zahl, zeigt die Karte einen Strich — nie Null. Modellierte Werte (die Rüben-Linsen, die Größe eines Standorts) sagen es in ihrer Regel.")}
      ${h4("Site and country panels", "Standort- und Länderpanele")}
      ${P("A site's panel lists its plants with their kind and division, and the figures of the NUTS-2 region around it (Eurostat). A country's panel shows the Group's sites there, the country's sugar beet, its economy and its land cover. Countries outside Eurostat's tables (the United Kingdom, Moldova) show Group sites only.",
          "Das Panel eines Standorts listet seine Werke mit Art und Division sowie die Zahlen der NUTS-2-Region um ihn (Eurostat). Das Panel eines Lands zeigt die Standorte des Konzerns dort, seine Zuckerrüben, seine Wirtschaft und seine Landbedeckung. Länder außerhalb der Eurostat-Tabellen (Vereinigtes Königreich, Moldau) zeigen nur Konzernstandorte.")}`,
    Sites: () => `
      ${h2("l-developed", "▦", "Sites", "Standorte")}
      ${P("Every location comes from the Group's location directory; each site was assigned its plant kind by hand from the company's own pages. A site's size is the sum of its plants' weights (a factory 4–5, a seat 5, a lab 2, a farm or a store 1): the Group publishes no staff numbers per plant. The map's zoom and city art follow this score.",
          "Jeder Standort stammt aus dem Standortverzeichnis des Konzerns; die Art jedes Werks wurde von Hand aus den Seiten des Unternehmens bestimmt. Die Größe eines Standorts ist die Summe der Gewichte seiner Werke (Fabrik 4–5, Verwaltung 5, Labor 2, Hof oder Lager 1): Der Konzern veröffentlicht keine Beschäftigtenzahlen je Werk. Zoom und Stadtgrafik der Karte folgen dieser Punktzahl.")}
      <table>${th("", L("Plant kind", "Werksart"), L("Weight", "Gewicht"))}${kinds.map(([id, k]) => `<tr><td class="ic">${kindIcon(id, 20)}</td><td class="nm"><b>${esc(pick(k, "name"))}</b></td><td class="num">${k.weight}</td></tr>`).join("")}</table>
      ${h4("Divisions", "Divisionen")}
      <table>${th("", L("Division", "Division"), L("Segment", "Segment"), L("Companies", "Unternehmen"))}${divisions.map(([id, d]) => `<tr><td class="ic"><span class="swatch" style="background:${esc(d.color)}"></span></td><td class="nm"><b>${esc(divisionName(id))}</b><br><span class="muted">${esc(segmentName(d.segment))}</span></td><td>${(d.companies || []).map(esc).join(", ")}</td></tr>`).join("")}</table>${offmapHtml()}`,
    Brands: () => {
      const b = data.brands?.brands;
      if (!Array.isArray(b) || !b.length) return `${h2("g-people", "🏷️", "Brands", "Marken")}${P("The brands are not part of this data build.", "Die Marken sind in diesem Datenbestand nicht enthalten.")}`;
      const groups = divisions.filter(([id]) => b.some((x) => x.division === id));
      return `
      ${h2("g-people", "🏷️", "Brands", "Marken")}
      ${P(`Brands the divisions' and companies' own pages name, with what the page says the brand is — the product itself stays the company's word. ${b.length} brands in ${groups.length} divisions; ${b.filter((x) => x.confidence === "verified").length} are read verbatim from a company page, the rest through a summarising fetch (marked “likely”). A brand belongs to the company named beside it, which may be a joint venture.`,
          `Marken, die die Seiten der Divisionen und Unternehmen nennen, mit dem, was die Seite über die Marke sagt — das Produkt bleibt der Wortlaut des Unternehmens. ${b.length} Marken in ${groups.length} Divisionen; ${b.filter((x) => x.confidence === "verified").length} wurden wörtlich von einer Unternehmensseite gelesen, die übrigen über ein zusammenfassendes Abrufwerkzeug (als „wahrscheinlich“ markiert). Eine Marke gehört zu dem daneben genannten Unternehmen, das auch ein Joint Venture sein kann.`)}
      ${groups.map(([id, d]) => `
        ${h4(divisionName(id), divisionName(id))}
        <table>${th(L("Brand", "Marke"), L("Company", "Unternehmen"), L("What it is", "Was sie ist"), L("Source", "Quelle"))}
          ${b.filter((x) => x.division === id).map((x) => `<tr><td class="nm"><b>${esc(x.brand)}</b>${x.note_de && de() || x.note_en && !de() ? `<br><span class="muted">${esc(de() ? x.note_de : x.note_en)}</span>` : ""}${x.confidence !== "verified" ? ` <span class="muted">(${esc(de() ? "wahrscheinlich" : "likely")})</span>` : ""}</td>
            <td>${esc(x.company)}</td><td>${esc(pick(x, "category"))}${x.markets ? `<br><span class="muted">${esc(x.markets)}</span>` : ""}</td><td><span class="pd-srcs">${srcLinks(x.source_urls, "pd-src", 2)}</span></td></tr>`).join("")}</table>`).join("")}`;
    },
    "Group companies": () => companiesHtml(data.entities),  // europe/entities.json as it is
    Countries: () => `
      ${h2("terrain", "🗺️", "Countries", "Länder")}
      ${P("Click any land hex without a site to open its country. The panel shows the Group's sites there, the country's sugar beet (Eurostat, latest year: area, harvest, yield, sugar content), its economy (GDP, GDP per person) and its land cover.",
          "Klicken Sie ein Landfeld ohne Standort an, um sein Land zu öffnen. Das Panel zeigt die Standorte des Konzerns dort, die Zuckerrüben des Landes (Eurostat, letztes Jahr: Fläche, Ernte, Ertrag, Zuckergehalt), seine Wirtschaft (BIP, BIP je Einwohner) und seine Landbedeckung.")}
      ${P("Ranks (“#3 of 41”) compare the countries on the map; 1 is the largest. Land outside Eurostat's statistical geography (Russia, Belarus, North Africa, the Middle East) is drawn under a light fog: it is shown for context and not mapped in detail.",
          "Ränge („#3 von 41“) vergleichen die Länder auf der Karte; 1 ist das größte. Land außerhalb der statistischen Geografie von Eurostat (Russland, Belarus, Nordafrika, Naher Osten) liegt unter einem leichten Nebel: es dient der Orientierung und ist nicht im Detail erfasst.")}`,
    Terrain: () => {
      const tb = data.w?.tables || resolveTables(data.world.tables);
      const hasCover = Array.isArray(data.world.cover);
      const nameDe = { Land: "Land", Ocean: "Meer", Coast: "Küste", Lake: "See", Flat: "Flachland", Hills: "Hügel", Mountains: "Gebirge", Peaks: "Gipfel", "Deciduous forest": "Laubwald", "Conifer forest": "Nadelwald", "Mixed forest": "Mischwald", "Scrub & heath": "Strauch & Heide", Grassland: "Grasland", Pasture: "Grünland", Cropland: "Ackerland", Wetland: "Feuchtgebiet", Urban: "Stadt", Barren: "Ödland", "Ice & snow": "Eis & Schnee" };
      // In German, the pipeline's rule text is replaced by its translation (rules[id]); the names come from nameDe.
      const row = (x, rules) => {
        const name = de() ? nameDe[x.name] || x.name : x.name;
        const rule = de() ? rules?.[x.id] || x.rule || "" : x.rule || "";
        return `<tr><td class="nm">${x.color ? `<span class="swatch" style="background:${esc(x.color)}"></span>` : ""}${
          COVER_ICON[x.key] ? icon(COVER_ICON[x.key], "", { size: 15 }) + " " : ""}<b>${esc(name)}</b></td><td>${esc(rule)}</td></tr>`;
      };
      return `
      ${h2("terrain", "🗺️", "Terrain", "Terrain")}
      ${P("Each hex averages the ETOPO1 elevation samples inside it. Relief comes from the mean elevation and roughness (standard deviation) of those samples; shading comes from elevation differences with neighbouring hexes, lit from the north-west.",
          "Jedes Hexfeld mittelt die ETOPO1-Höhenstichproben in seinem Inneren. Das Relief entsteht aus mittlerer Höhe und Rauheit (Standardabweichung) dieser Stichproben; die Schattierung aus Höhenunterschieden zu den Nachbarfeldern, Licht von Nordwest.")}
      ${h4("Land cover", "Landbedeckung")}
      ${hasCover
        ? `${P("The base colour of each hex is its dominant land-cover class (ESA World Cover 2021): the largest group among the ~400 raster cells sampled inside it. World Cover has one tree class; the split into deciduous, conifer and mixed forest follows latitude and altitude.",
               "Die Grundfarbe jedes Felds ist seine vorherrschende Landbedeckungsklasse (ESA World Cover 2021): die größte Gruppe unter den rund 400 im Feld entnommenen Rasterzellen. World Cover kennt nur eine Waldklasse; die Aufteilung in Laub-, Nadel- und Mischwald folgt Breitengrad und Höhe.")}
           <table>${th(L("Class", "Klasse"), L("Rule", "Regel"))}${tb.cover.filter((x) => x.id > 0).map((x) => row(x, COVER_DE)).join("")}</table>`
        : `<p class="muted">This data build has no land-cover layer yet; land is coloured by elevation.</p>`}
      ${h4("Relief", "Relief")}
      <table>${th(L("Class", "Klasse"), L("Rule", "Regel"))}${tb.relief.map((x) => row(x, RELIEF_DE)).join("")}</table>
      ${h4("Water", "Gewässer")}
      <table>${th(L("Class", "Klasse"), L("Rule", "Regel"))}${tb.water.filter((x) => x.id > 0).map((x) => row(x, WATER_DE)).join("")}</table>
      ${h4("Beyond the statistical map", "Jenseits der Statistikkarte")}
      ${P("Land outside Eurostat's NUTS geography is drawn under a light fog: it is shown for context and not mapped in detail.",
          "Land außerhalb der NUTS-Geografie von Eurostat liegt unter einem leichten Nebel: es dient der Orientierung und ist nicht im Detail erfasst.")}`;
    },
    Lenses: () => `
      ${h2("layers", "▤", "Lenses", "Linsen")}
      ${P("Lenses recolour the map by one measure. Eurostat publishes its regional figures for NUTS-2 and NUTS-3 regions: each hex knows which regions its seven sample points fell in, so an intensive figure (a yield, an income) is the sample-weighted average of the hex's regions, and an extensive one (beet area) is the region's total spread over its cropland hexes. Where a region publishes no recent beet figure — Germany's regions publish 2003 only — the country's beet area is spread over the cropland of all hexes that fall back to it. Countries without Eurostat data stay grey.",
          "Linsen färben die Karte nach einem Maß um. Eurostat veröffentlicht seine Regionalzahlen für NUTS-2- und NUTS-3-Regionen: Jedes Hexfeld weiß, in welchen Regionen seine sieben Stützpunkte lagen. Eine intensive Zahl (ein Ertrag, ein Einkommen) ist daher das stützpunktgewichtete Mittel der Regionen des Felds, eine extensive (Rübenfläche) die Gesamtzahl der Region, verteilt über ihre Ackerfelder. Veröffentlicht eine Region keine aktuelle Rübenzahl — die deutschen Regionen nur 2003 —, wird die Rübenfläche des Landes auf das Ackerland aller Felder verteilt, die darauf zurückgreifen. Länder ohne Eurostat-Daten bleiben grau.")}
      ${P("The legend shows how many hexes fall at each value. Hover or drag on it to show only that range on the map.",
          "Die Legende zeigt, wie viele Felder auf jeden Wert entfallen. Darüber fahren oder ziehen, um nur diesen Bereich auf der Karte zu zeigen.")}
      ${(data.lenses.groups || []).map((grp) => {
        const ls = data.lenses.lenses.filter((l) => l.group === grp.id);
        if (!ls.length) return "";
        return `${grp.name ? `<h3 class="grp">${icon(`g-${grp.id}`, "", { size: 16 })} ${esc(pick(grp, "name"))}</h3>` : ""}${ls.map((l) => `
          <div class="lens-entry"><div class="le-ic">${glyph(l, 26)}</div><div>
          <h4>${esc(pick(l, "name"))}</h4><p>${esc(pick(l, "description"))}<br>
          <i class="le-ramp" style="background:linear-gradient(90deg, ${(l.ramp || []).map(esc).join(",")})"></i>
          <span class="muted">${esc(de() ? "Skala" : "Scale")}: ${esc(l.scale === "log" ? (de() ? "logarithmisch" : "logarithmic") : (de() ? "linear" : "linear"))}, ${nf(l.domain[0], 3)}–${nf(l.domain[1], 3)} ${esc(pick(l, "unit"))}${
            l.higher_is === "good" ? (de() ? " · höher ist besser" : " · higher is better") : l.higher_is === "bad" ? (de() ? " · höher ist schlechter" : " · higher is worse") : ""}${l.source ? " · " + esc(srcName(l.source)) : ""}</span></p></div></div>`).join("")}`;
      }).join("")}`,
    History: () => {
      const h = data.history;
      if (!h) return `${h2("l-growth", "🕒", "History", "Geschichte")}<p class="muted">${esc(de() ? "Keine history.json in diesem Build." : "This data build has no history.json.")}</p>`;
      const eraRows = h.eras.map((e) => `<tr><td class="nm"><b>${e.from}–${e.to >= 2200 ? (de() ? "heute" : "today") : e.to}</b></td><td>${esc(pick(e, "name"))}</td></tr>`).join("");
      const events = (h.events || []).slice().sort((a, b) => (+a.year || 0) - (+b.year || 0));
      return `
      ${h2("l-growth", "🕒", "History", "Geschichte")}
      ${P(`The <b>Turn</b> control travels through the Group's fiscal years (1 March to the end of February): ${esc(h.years[0])} to ${esc(h.years.at(-1))}. Every figure comes from the annual reports, each with its page; the Deutsche-Mark years are converted at the fixed rate of 1.95583 and per-share figures before 1999/00 are restated from the DM 50 share to €1 shares.`,
          `Mit dem <b>Zug</b> reist man durch die Geschäftsjahre des Konzerns (1. März bis Ende Februar): ${esc(h.years[0])} bis ${esc(h.years.at(-1))}. Jede Zahl stammt aus den Geschäftsberichten, jede mit ihrer Seite; die DM-Jahre sind zum festen Kurs von 1,95583 umgerechnet, Aktienkennzahlen vor 1999/00 von der DM-50-Aktie auf €-1-Aktien.`)}
      <table>${th(L("Years", "Jahre"), L("Era", "Zeitalter"))}${eraRows}</table>
      ${P("The segment series have one break: before 2001/02 the reports counted the ice-cream business (Schöller Holding, sold in 2002) under special products, so its revenues and results of those years are not comparable with the later ones. The Group's figures are not affected.",
          "Die Segmentreihen haben eine Stelle, an der sie nicht vergleichbar sind: Bis 2001/02 rechneten die Berichte das Eiscremegeschäft (Schöller Holding, 2002 verkauft) zu den Spezialprodukten; dessen Umsätze und Ergebnisse dieser Jahre sind daher nicht mit den späteren vergleichbar. Die Konzernzahlen sind davon nicht betroffen.")}
      ${events.length ? `<h4>${esc(de() ? "Ereignisse" : "Events")}</h4><ol>${events.map((e) => `<li><b>${esc(String(e.date || e.year))}</b> ${esc(bi(e, "title"))}${bi(e, "text") ? `<br><span class="muted">${esc(bi(e, "text"))}</span>` : ""}</li>`).join("")}</ol>` : ""}`;
    },
    Resources: () => {
      const r = data.resources;
      const hexHa = Math.round((3 * Math.sqrt(3) / 2) * g.R * g.R * 100);
      if (!r) return `${h2("resources", "⛏️", "Resources", "Ressourcen")}${P("This data build has no resources file yet.", "Dieser Datenbestand hat noch keine Ressourcen-Datei.")}`;
      const nat = r.summary?.national || {};
      const drawn = (id) => r.items.filter((it) => it.type === id).length;
      return `
      ${h2("resources", "⛏️", "Resources", "Ressourcen")}
      ${P(`Like strategic resources on a Civ tile: the crops the Group's plants process — sugar beet for the sugar factories, wheat and grain maize for the ethanol and starch plants. Each hex's hectares come from the NUTS-2 region or regions under its sample points (Eurostat APRO_CPSHR); where a region publishes no current figure, the hex shares in its country's national figure (APRO_CPSH1), spread over the cropland of the hexes that fall back to it — the rule of the beet-area lens. Only hexes on a coarse lattice (one in four) with at least the minimum below get an icon, and each crop keeps its largest of those, so the layer shows where a crop is grown rather than a wall of icons. A hex is ${nf(hexHa)} hectares.`,
          `Wie strategische Ressourcen auf einem Civ-Feld: die Feldfrüchte, die die Werke des Konzerns verarbeiten — Zuckerrüben für die Zuckerfabriken, Weizen und Körnermais für die Ethanol- und Stärkewerke. Die Hektar eines Hexfelds stammen aus der NUTS-2-Region oder den Regionen unter seinen Stützpunkten (Eurostat APRO_CPSHR); veröffentlicht eine Region keine aktuelle Zahl, hat das Hexfeld Anteil an der nationalen Zahl seines Landes (APRO_CPSH1), verteilt über das Ackerland der Hexfelder, die darauf zurückgreifen — die Regel der Rübenflächen-Linse. Nur Hexfelder auf einem groben Raster (eines von vier) mit mindestens dem unten stehenden Minimum bekommen ein Symbol, und jede Fracht behält ihre größten davon: Die Ebene zeigt so, wo eine Frucht angebaut wird, statt einer Wand von Symbolen. Ein Hexfeld hat ${nf(hexHa)} Hektar.`)}
      <table>${th("", L("Crop", "Frucht"), L("Used by", "Verarbeitet von"), L("Minimum per hex", "Minimum je Hexfeld"), L("Hexes drawn", "Gezeichnete Hexfelder"), L("Hectares above the minimum", "Hektar über dem Minimum"))}
        ${r.types.map((t) => `<tr><td><i class="pd-swatch" style="background:${esc(t.color)}"></i></td><td>${esc(pick(t, "name"))}</td><td>${esc(pick(t, "description"))}</td><td>${nf(t.minimum)} ha</td><td>${nf(drawn(t.id))}</td><td>${nat[t.id]?.value != null ? `${nf(nat[t.id].value)} ha` : "–"}</td></tr>`).join("")}
      </table>
      ${P(`Sources: ${esc(srcName("eurostat"))} — crop area by region (APRO_CPSHR) and by country (APRO_CPSH1): sugar beet R2000, wheat and spelt C1100, grain maize C1500, latest year available; cropland from ${esc(srcName("landcover"))}. Apples, the raw material of the juice plants, are not in Eurostat's regional crop statistics and are therefore not shown.`,
          `Quellen: ${esc(srcName("eurostat"))} — Anbaufläche nach Region (APRO_CPSHR) und nach Land (APRO_CPSH1): Zuckerrüben R2000, Weizen und Dinkel C1100, Körnermais C1500, jeweils das letzte verfügbare Jahr; Ackerland aus ${esc(srcName("landcover"))}. Äpfel, der Rohstoff der Saftwerke, stehen nicht in den regionalen Anbaustatistiken von Eurostat und fehlen daher.`)}`;
    },
    Wonders: () => {
      const w = data.wonders?.wonders || [], rules = data.wonders?.rules || {};
      if (!w.length) return `${h2("w-landmark", "🏛️", "Wonders", "Wunder")}${P("The wonders are not part of this data build.", "Die Wunder sind in diesem Datenbestand nicht enthalten.")}`;
      const inGroup = (x) => (x.since != null ? `${de() ? "im Konzern seit" : "in the Group since"} ${x.since}` : "") + (x.until != null ? `${x.since != null ? ", " : ""}${de() ? "stillgelegt" : "closed"} ${x.until + 1}` : "");
      return `
      ${h2("w-landmark", "🏛️", "Wonders", "Wunder")}
      ${P(`Each wonder is picked by a published rule that reads the curated site facts, so every seal carries the sources of the plants it rests on. A wonder whose plants have not yet joined the Group is not shown in that fiscal year; one whose works have closed stays as a ruin. One seal per tile: when several rules pick the same place, the better-ranked wonder stands there.`,
          `Jedes Wunder wird nach einer veröffentlichten Regel ausgewählt, die die kuratierten Werksdaten liest; jedes Siegel trägt daher die Quellen der Werke, auf denen es beruht. Ein Wunder, dessen Werke noch nicht zum Konzern gehören, wird in diesem Geschäftsjahr nicht gezeigt; eines, dessen Werke stillgelegt sind, bleibt als Ruine. Ein Siegel je Feld: Treffen mehrere Regel dieselbe Stätte, steht dort das besser platzierte Wunder.`)}
      <table>${th(L("Rule", "Regel"), L("Wonders", "Wunder"))}${Object.entries(rules).filter(([k]) => w.some((x) => x.rule === k)).map(([k, r]) => `<tr><td>${esc(bi(r, "rule"))}</td><td>${w.filter((x) => x.rule === k).length}</td></tr>`).join("")}</table>
      <ol>${w.slice().sort((a, b) => a.rank - b.rank || a.name_en.localeCompare(b.name_en)).map((x) => `<li><b>${esc(bi(x, "name"))}</b> — ${esc(bi(x, "text"))} <span class="muted">(${esc(inGroup(x))})</span> <span class="pd-srcs">${srcLinks(x.source_urls, "pd-src", 2)}</span></li>`).join("")}</ol>`;
    },
    Rivals: () => {
      const r = data.rivals;
      if (!r) return `${h2("k-sugar_factory", "🏭", "Rivals", "Wettbewerber")}${P("The rival factories are not part of this data build.", "Die Fabriken der Wettbewerber sind in diesem Datenbestand nicht enthalten.")}`;
      const byCountry = {};
      for (const it of r.items) byCountry[it[de() ? "country_de" : "country"]] = (byCountry[it[de() ? "country_de" : "country"]] || 0) + 1;
      return `
      ${h2("k-sugar_factory", "🏭", "Rivals", "Wettbewerber")}
      ${P(`The factories of other sugar producers in Europe, like a rival empire's cities: one dark shield per factory, edged in its company's colour. The layer is off by default — switch it on under <i>Map</i>. Every point was verified (an OpenStreetMap object named for the plant, the company's own map or a Wikipedia coordinate) and every record carries its source.`,
          `Die Fabriken anderer Zuckerproduzenten in Europa, wie die Städte eines rivalisierenden Reichs: ein dunkler Schild je Fabrik, eingefasst in der Farbe ihres Unternehmens. Die Ebene ist standardmäßig aus — einschalten unter <i>Karte</i>. Jeder Punkt wurde geprüft (ein nach dem Werk benanntes OpenStreetMap-Objekt, die Karte des Unternehmens oder eine Wikipedia-Koordinate) und jeder Eintrag nennt seine Quelle.`)}
      <table>${th(L("Company", "Unternehmen"), L("Factories on the map", "Fabriken auf der Karte"))}
        ${Object.entries(r.companies).sort((a, b) => b[1].sites - a[1].sites).map(([k, c]) => `<tr><td><i class="pd-swatch" style="background:${esc(c.color)}"></i> ${esc(bi(c, "name"))}</td><td>${r.items.filter((it) => it.company === k).length}</td></tr>`).join("")}
      </table>
      <p><span class="muted">${esc(de() ? "Nach Land" : "By country")}: ${Object.entries(byCountry).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${esc(c)} ${n}`).join(", ")}.</span></p>
      ${P("Known gaps: only six of Ukraine's plants could be traced; Russia, Bosnia, Bulgaria, North Macedonia, Albania, Georgia, Moldova, Ireland and the North African refineries are not covered. Operation in 2025/26 is unconfirmed for the Belarusian and Dutch plants. Facts that could not be located are listed in the project's rivals notes.",
          "Bekannte Lücken: Von der Ukraine konnten nur sechs Werke ermittelt werden; Russland, Bosnien, Bulgarien, Nordmazedonien, Albanien, Georgien, Moldau, Irland und die nordafrikanischen Raffinerien sind nicht erfasst. Für die belarussischen und niederländischen Werke ist der Betrieb 2025/26 unbestätigt. Fakten, die sich nicht verorten ließen, stehen in den Wettbewerber-Notizen des Projekts.")}`;
    },
    "Sugar market": () => `
      ${h2("y-gold", "💰", "The sugar market", "Der Zuckermarkt")}
      ${P("The Sugar Market advisor shows the market's own series next to the Group's figures, exactly as public sources publish them — nothing is converted, interpolated or summed. The most important: the EU's average white-sugar price (monthly, DG AGRI price reporting), the world raw-sugar price (ICE Contract No. 11 nearby futures, USDA ERS), the EU beet price per marketing year, the EU sugar balance sheet (production, consumption, trade, stocks), world production of the largest producers (USDA FAS) and Germany's beet area by Land (Destatis).",
          "Der Berater Zuckermarkt zeigt die Reihen des Marktes neben den Zahlen des Konzerns, genau wie öffentliche Quellen sie veröffentlichen — nichts wird umgerechnet, interpoliert oder summiert. Die wichtigsten: der EU-Durchschnittspreis für Weißzucker (monatlich, Preisberichterstattung der Generaldirektion Landwirtschaft), der Weltmarktpreis für Rohrzucker (ICE-Kontrakt Nr. 11, USDA ERS), der EU-Rübenpreis je Wirtschaftsjahr, die EU-Zuckerbilanz (Erzeugung, Verbrauch, Handel, Bestände), die Welterzeugung der größten Erzeuger (USDA FAS) und die deutsche Rübenfläche je Land (Destatis).")}
      ${P("Sources: European Commission (DG AGRI price reporting, sugar balance sheet), USDA (ERS sugar yearbook, FAS Production, Supply and Distribution), World Bank Commodity Markets (Pink Sheet), IMF Primary Commodity Prices, Eurostat (selling prices of beet, wheat and maize), Destatis table 41241-0010, FAOSTAT. Each series names the address it was read from; the research notes list 104 series and the gaps (no free machine-readable series for the weekly EU price, EU ethanol or EU sugar trade).",
          "Quellen: Europäische Kommission (Preisberichterstattung und Zuckerbilanz der Generaldirektion Landwirtschaft), USDA (ERS Sugar Yearbook, FAS Production, Supply and Distribution), Weltbank-Rohstoffpreise (Pink Sheet), IMF Primary Commodity Prices, Eurostat (Verkaufspreise von Rüben, Weizen und Mais), Destatis-Tabelle 41241-0010, FAOSTAT. Jede Reihe nennt die Adresse, von der sie gelesen wurde; die Forschungsnotizen führen 104 Reihen und die Lücken auf (keine frei maschinenlesbare Reihe für den wöchentlichen EU-Preis, EU-Ethanol oder den EU-Zuckerhandel).")}
      ${P("The timeline of the regime — from Marggraf's discovery of beet sugar in 1747 to the end of the quotas in 2017 and the EU-Mercosur agreement — is in the Heritage advisor and on the time slider; each event carries its sources.",
          "Die Zeitleiste der Zuckerordnung — von Marggrafs Entdeckung des Rübenzuckers 1747 bis zum Ende der Quoten 2017 und dem EU-Mercosur-Abkommen — steht im Berater Erbe und auf der Zeitleiste; jedes Ereignis nennt seine Quellen.")}`,
    Boardroom: () => boardHtml(data.board),  // web/data/europe/board.json as it is (loaded on the first opening)
    Sources: () => `
      ${h2("pedia", "📖", "Sources", "Quellen")}
      ${P("Every file the pipeline downloaded, with its address, retrieval date, size and checksum.",
          "Jede Datei, die die Datenpipeline geladen hat, mit Adresse, Abrufdatum, Größe und Prüfsumme.")}
      ${data.sources.map((s) => `
        <h4>${esc(pick(s, "title"))}</h4>
        <p>${esc(pick(s, "description"))}<br>
        <span class="muted">${originBadge(originOfPublisher(s.publisher), { label: true })} · <span>${esc(pick(s, "publisher"))}</span> · <span>${esc(pick(s, "license"))}</span>${s.vintage ? ` · <span>${esc(pick(s, "vintage"))}</span>` : ""} ·
        ${s.homepage ? link(s.homepage, esc(de() ? "Homepage" : "homepage")) : ""}</span></p>
        <table>${th(L("File", "Datei"), L("Retrieved · size", "Abruf · Größe"))}${(s.files || []).map((f) => `<tr><td><code>${esc(f.url)}</code></td><td class="muted" style="white-space:nowrap">${esc((f.retrieved || "").slice(0, 10))}<br>${decimal(((f.bytes || 0) / 1e6).toFixed(1))} MB</td></tr>`).join("")}</table>`).join("")}`,
  };

  // Pages with behaviour of their own (the companies page filters its table) are wired after they are inserted.
  // The Boardroom's file (web/data/europe/board.json) is loaded when its page is first opened and shown when it has arrived.
  const WIRE = {
    "Group companies": wireCompanies,
    Boardroom: () => { const app = window.__app; if (app && data.board === undefined) app.loadData("board").then((d) => app.pedia?.set("board", d), () => {}); },
  };

  const show = (name) => {
    if (!pages[name]) name = "About this map";
    body.innerHTML = pages[name]();
    WIRE[name]?.(body);
    body.scrollTop = 0;
    data.onChange?.(); // the page is part of the link (#pedia=)
    nav.querySelectorAll("button").forEach((b) => {
      const on = b.dataset.page === name;
      b.classList.toggle("active", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
  };
  nav.innerHTML = `<div class="hd">${esc(de() ? "Almanach" : "Almanac")}</div>` + Object.keys(pages).map((p) => `<button data-page="${esc(p)}">${esc(t(p))}</button>`).join("");
  nav.onclick = (e) => {
    const b = e.target.closest("button[data-page]");
    if (b) show(b.dataset.page);
  };
  const close = () => {
    if (modal.hidden) return;
    modal.hidden = true;
    data.onChange?.();
    if (restoreFocus && document.contains(restoreFocus)) restoreFocus.focus();
    restoreFocus = null;
  };
  modal.onclick = (e) => {
    if (e.target === modal || e.target.closest("[data-close]")) close();
  };
  // Keep Tab inside the dialog.
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Tab") return;
    const f = [...card.querySelectorAll("button, a[href], [tabindex]:not([tabindex='-1'])")].filter((x) => x.offsetParent);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  return {
    open(page = "About this map") {
      if (modal.hidden) restoreFocus = document.activeElement;
      show(page);
      modal.hidden = false;
      (nav.querySelector("button.active") || card.querySelector("[data-close]"))?.focus();
    },
    close,
    /** Data that arrives after the Almanac was built (optional files such as wonders and rivals). */
    set(name, value) {
      data[name] = value;
      if (!modal.hidden) show(nav.querySelector("button.active")?.dataset.page || "About this map");
    },
    get isOpen() {
      return !modal.hidden;
    },
    /** The open page's name, null while the Almanac is closed. */
    get page() {
      return modal.hidden ? null : nav.querySelector("button.active")?.dataset.page || null;
    },
    pages: () => Object.keys(pages),
  };
}
