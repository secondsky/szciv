// The advisors' data model (this fork): two levels — sites (cities.json) and countries (states.json) — of rows with
// typed fields, plus the Group's history (history.json) and the links between rows and the hex map (row → highlight,
// cell → row). Built once from app.data. Lens values (lenses.json) become columns, so any lens can be explored.
//
//   level = {id, label, noun, rows: [row], fields: [field], field(key), value(row, key),
//            highlight(rows, opts) → app.state.highlight, rowAtCell(cell) → row | null, focus(row), byKey: Map}
//   row   = {key, name, sub, level, ref, v: {fieldKey: value}}
//   field = {key, label, format, unit, higher_is, source, description, lens?, group, derived?}
import { fin } from "./util.js";
import { pick } from "../../../i18n.js";
import { cityName, plantState } from "../../../ui/site.js";

export const LAND_KEYS = ["forest", "crop", "pasture", "grass", "shrub", "wetland", "developed"];
export const LAND_LABEL = {
  forest: "Forest", crop: "Cropland", pasture: "Pasture & hay", grass: "Grassland", shrub: "Scrub & heath", wetland: "Wetland", developed: "Built-up",
};
export const LAND_COLOR = {
  forest: "#3f7a3a", crop: "#d2c457", pasture: "#93b852", grass: "#b9b06a", shrub: "#c9a874", wetland: "#4f9a86", developed: "#9a8f9e",
};

const F = (key, label, format, o = {}) => ({
  key, label, format, unit: o.unit || null, higher_is: o.higher_is || "neutral", source: o.source || "", description: o.description || "",
  lens: o.lens || null, group: o.group || "The site",
});

/** One fiscal year's figures of the Group (the year the app shows, or the latest). */
export function yearOf(data, app) {
  const h = app.data.history;
  if (!h || !Array.isArray(h.years) || !h.years.length) return null;
  const y = app.year;
  const fy = y == null ? h.years.at(-1) : `${y}/${String(y + 1).slice(-2)}`;
  const i = Math.max(0, h.years.indexOf(fy));
  return { fy, i, key: +h.years[i].split("/")[0], h, series: (name) => h.series?.[name]?.[Object.keys(h.series[name])[0]]?.[i] ?? null, seg: (seg, name) => h.segments?.[seg]?.[name]?.[i] ?? null };
}

export function buildData(app) {
  const { cities = [], states = [], nation = {}, sources = [], lenses, meta } = app.data;
  const w = app.w;
  const grid = w.grid;
  const owner = w.raw.owner;
  const lensById = new Map((lenses?.lenses || []).map((l) => [l.id, l]));
  const lv = (id, cell) => lensById.get(id)?.values?.[cell] ?? null;
  const srcTitle = new Map(sources.map((s) => [s.id, s]));
  const vintage = nation.vintage || "";
  const de = (document.documentElement.lang || "en") === "de";
  // meta.json names divisions and segments `name_en` / `name_de`.
  const divName = (d) => (de ? meta?.divisions?.[d]?.name_de : null) || meta?.divisions?.[d]?.name_en || d;

  // --- sites -------------------------------------------------------------------------------------------------------
  const siteRows = cities.filter((c) => c.cell != null).map((c) => ({
    key: c.id, name: cityName(c), full: pick(c, "full"), sub: (c.states || []).join(", "), level: "sites", ref: c.cell, o: c,
    v: {
      // The chosen fiscal year decides both: main.js sizes a city by the plants operating in it (closed ones keep their
      // size), and a plant that has not joined the Group is not counted. They are read when a value is drawn.
      get size() { return c.size ?? null; },
      get plants() { return (c.plants || []).filter((p) => plantState(p, app.year) !== "absent").length; },
      divisions: (c.divisions || []).length,
      rd: (c.plants || []).some((p) => p.has_rd) ? 1 : 0,
      kinds: pick(c, "full"),
      division: (c.divisions || []).map(divName).join(", "),
      country: (c.states || []).join(", "), country_name: c.country || (c.states || [])[0] || "",
      region_population: c.region_population ?? null,
      region_gdp: c.gdp ?? null,
      region_beet: c.region_beet?.area_ha ?? null,
      beet_area: lv("beet_area", c.cell), beet_yield: lv("beet_yield", c.cell), beet_production: lv("beet_production", c.cell),
      site_distance: lv("site_distance", c.cell), beet_distance: lv("beet_distance", c.cell),
      density: lv("density", c.cell), gdp_pc: lv("gdp_per_capita", c.cell), median_age: lv("median_age", c.cell),
      forest: lv("forest", c.cell), farmland: lv("farmland", c.cell), developed: lv("developed", c.cell),
    },
  }));
  const siteByCell = new Map(siteRows.map((r) => [r.ref, r]));
  const sites = makeLevel({
    id: "sites", label: "Sites", noun: "site",
    rows: siteRows,
    // `rows` are the sites the Group has in the fiscal year the map shows (app.state.cities holds the same city objects:
    // a ruin counts, a site that joins later does not); `allRows` is every site of the map, whatever the year.
    rowsOf: () => {
      const has = new Set((app.state.cities || []).map((c) => c.id));
      return siteRows.filter((r) => has.has(r.key));
    },
    fields: [
      F("size", "Size", "int", { unit: "score", description: "Sum of the plants' weights (a factory 4–5, a seat 5, a farm 1): not a headcount." }),
      F("plants", "Plants", "int", { unit: "plants", description: "Number of the Group's plants, labs and seats at the site." }),
      F("divisions", "Divisions", "int", { unit: "divisions", description: "Divisions with a plant at the site." }),
      F("rd", "Research", "int", { unit: "1 = R&D on site", description: "1 when a plant at the site does research and development." }),
      F("kinds", "What it makes", "text", { description: "The kinds of plant at the site." }),
      F("division", "Division", "text", { description: "The division(s) the site belongs to." }),
      F("country", "Country", "text", { description: "ISO code of the country." }),
      F("region_population", "Region", "int", { unit: "residents of the NUTS-2 region", source: "eurostat", group: "Region", description: "Population of the NUTS-2 region around the site (Eurostat)." }),
      F("region_gdp", "Region GDP", "eur", { unit: "€ per year", source: "eurostat", group: "Region", description: "GDP of the NUTS-2 region around the site, current prices (Eurostat)." }),
      F("region_beet", "Beet in region", "int", { unit: "ha", source: "eurostat", group: "Region", description: "Sugar-beet area of the NUTS-2 region (Eurostat; blank where the region does not report it)." }),
      F("beet_area", "Beet area", "pct", { unit: "of the hex's land", source: "eurostat", lens: "beet_area", group: "Hex", description: "Share of the site's hex under sugar beet (the beet-area lens)." }),
      F("beet_yield", "Beet yield", "float", { unit: "t/ha", source: "eurostat", lens: "beet_yield", group: "Hex", description: "Regional beet yield (t/ha)." }),
      F("beet_production", "Beet harvested", "int", { unit: "t per hex", source: "eurostat", lens: "beet_production", group: "Hex", description: "Tonnes of beet harvested in the site's hex." }),
      F("site_distance", "Nearest site", "int", { unit: "km", source: "sz_locations", lens: "site_distance", group: "The Group", description: "Distance to the Group's nearest site (0 for the site itself)." }),
      F("beet_distance", "Nearest sugar factory", "int", { unit: "km", source: "sz_locations", lens: "beet_distance", group: "The Group", description: "Distance to the Group's nearest sugar factory." }),
      F("density", "Density", "int", { unit: "people per km²", source: "eurostat", lens: "density", group: "Region", description: "Population density of the NUTS-3 district (Eurostat)." }),
      F("gdp_pc", "GDP per person", "eur", { unit: "€ per inhabitant", higher_is: "good", source: "eurostat", lens: "gdp_per_capita", group: "Region", description: "GDP per inhabitant of the NUTS-2 region (Eurostat)." }),
      F("median_age", "Median age", "years", { unit: "years", source: "eurostat", lens: "median_age", group: "Region", description: "Median age in the NUTS-3 district (Eurostat)." }),
      F("forest", "Forest", "pct", { unit: "of the hex's land", source: "landcover", lens: "forest", group: "Land", description: "Share of the site's hex under trees." }),
      F("farmland", "Farmland", "pct", { unit: "of the hex's land", source: "landcover", lens: "farmland", group: "Land", description: "Share of the site's hex under crops and pasture." }),
      F("developed", "Built-up", "pct", { unit: "of the hex's land", source: "landcover", lens: "developed", group: "Land", description: "Share of the site's hex that is built up." }),
    ],
    highlight: (rows) => ({ cities: new Set(rows.map((r) => r.key)) }),
    rowAtCell: (cell) => siteByCell.get(cell) || null,
    focus: (row) => app.selectCity(row.o, { fly: true }),
  });

  // --- countries ---------------------------------------------------------------------------------------------------
  const countryRows = states.map((s, i) => ({
    key: s.abbr, name: pick(s, "name"), full: pick(s, "name"), sub: s.abbr, level: "countries", ref: i, o: s,
    v: {
      population: s.population ?? null,
      gdp: s.gdp ?? null,
      gdp_pc: s.population ? (s.gdp ?? null) / s.population : null,
      staff: s.employed ?? null,
      sites: s.sites ?? 0,
      beet_area_ha: s.beet?.area_ha ?? null,
      beet_production: s.beet?.production_t ?? null,
      beet_yield: s.beet?.yield_t_ha ?? null,
      sugar_content: s.beet?.sugar_content_pct != null ? s.beet.sugar_content_pct / 100 : null,
      forest: s.land?.forest ?? null, farmland: s.land ? (s.land.crop ?? 0) + (s.land.pasture ?? 0) : null, developed: s.land?.developed ?? null,
    },
  }));
  const countryByState = new Map(countryRows.map((r) => [r.ref, r]));
  const countries = makeLevel({
    id: "countries", label: "Countries", noun: "country",
    rows: countryRows,
    fields: [
      F("population", "Population", "int", { unit: "residents", source: "eurostat", group: "People", description: `Population of the country (Eurostat, ${states[0]?.population_year || ""}).` }),
      F("gdp", "GDP", "eur", { unit: "€ per year", source: "eurostat", group: "Prosperity", description: "Gross domestic product, current prices (Eurostat)." }),
      F("gdp_pc", "GDP per person", "eur", { unit: "€ per inhabitant", higher_is: "good", source: "eurostat", group: "Prosperity", description: "GDP ÷ population." }),
      F("staff", "Group staff", "int", { unit: "people", source: "sz_annual_reports", group: "The Group", description: "Group staff in the country, where the annual report states it." }),
      F("sites", "Group sites", "int", { unit: "sites", source: "sz_locations", lens: "sites_country", group: "The Group", description: "Production, research and administrative sites of the Group in the country." }),
      F("beet_area_ha", "Beet area", "int", { unit: "ha", source: "eurostat", group: "Sugar beet", description: "Sugar-beet area of the country (Eurostat APRO_CPSH1, latest year)." }),
      F("beet_production", "Beet harvested", "int", { unit: "t", source: "eurostat", group: "Sugar beet", description: "Sugar beet harvested in the country (Eurostat)." }),
      F("beet_yield", "Beet yield", "float", { unit: "t/ha", source: "eurostat", group: "Sugar beet", description: "National beet yield (Eurostat)." }),
      F("sugar_content", "Sugar content", "pct", { unit: "of the beet's weight", source: "eurostat", group: "Sugar beet", description: "Sugar content of the beet (Eurostat; not every country reports it)." }),
      F("forest", "Forest", "pct", { unit: "of the land", source: "landcover", lens: "forest", group: "Land", description: "Share of the country under trees (World Cover)." }),
      F("farmland", "Farmland", "pct", { unit: "of the land", source: "landcover", lens: "farmland", group: "Land", description: "Share of the country under crops and pasture." }),
      F("developed", "Built-up", "pct", { unit: "of the land", source: "landcover", lens: "developed", group: "Land", description: "Share of the country that is built up." }),
    ],
    highlight: (rows) => ({ states: new Set(rows.map((r) => r.ref)) }),
    rowAtCell: (cell) => (owner[cell] >= 0 ? countryByState.get(owner[cell]) || null : null),
    focus: (row) => app.selectState(row.ref, { fly: true }),
  });

  return {
    app, nation, vintage, levels: { sites, countries },
    yearOf: () => yearOf(null, app),
    source: (id) => srcTitle.get(id) || null,
  };
}

function makeLevel(def) {
  const fieldByKey = new Map(def.fields.map((f) => [f.key, f]));
  const byKey = new Map(def.rows.map((r) => [r.key, r]));
  return {
    ...def,
    allRows: def.rows,
    // A level with rowsOf() shows the rows of the fiscal year the map shows; the others have one fixed list.
    get rows() { return def.rowsOf ? def.rowsOf() : def.rows; },
    byKey,
    field: (k) => fieldByKey.get(k) || null,
    value: (row, k) => row.v[k] ?? null,
    numericFields: () => def.fields.filter((f) => f.format !== "text"),
    addFields(list) {
      for (const f of list) {
        if (fieldByKey.has(f.key)) continue;
        def.fields.push(f);
        fieldByKey.set(f.key, f);
      }
    },
  };
}

/** The highlight for a set of rows of one level, with defaults (gold outline, other land dimmed when asked). */
export function rowsHighlight(level, rows, opts = {}) {
  if (!level || !rows || !rows.length) return null;
  const one = rows.length === 1 ? rows[0] : null;
  const label = opts.label ?? (one ? (one.level === "countries" ? one.name : `${one.full || one.name}${one.sub ? `, ${one.sub}` : ""}`) : "");
  return { ...level.highlight(rows, opts), dimOthers: !!opts.dim, color: opts.color, label };
}
