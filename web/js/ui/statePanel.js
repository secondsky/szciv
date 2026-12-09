import { css } from "../color.js";
import { isOutlineCanvas } from "../world.js";
import { dateWords, esc, locale, eurBn, pct } from "../format.js";
import { showPanel, hidePanel, tintDivisionColours } from "./infoPanel.js";
import { cityName, divisionChip, divisionName, kindIcon } from "./site.js";
import { pick, getLang, t } from "../i18n.js";

/**
 * Opens the panel of a state — here: a country: what the Group has there, and what the land yields.
  * ctx: {w, nation, states (states.json or null), cities (the sites of the selected fiscal year), year (its start year or
 *       null), onClose, onPedia, onCity(country)}
 */
export function openStatePanel(idx, ctx) {
  const lang = getLang();
  const { w } = ctx;
  const geo = w.raw.states[idx] || {};
  // states.json is in the same order as world.json states; fall back to matching by code.
  let st = ctx.states?.[idx];
  if (st && geo.fips && st.fips && st.fips !== geo.fips) st = ctx.states.find((s) => s.fips === geo.fips);
  st = st || { ...geo };
  const name = pick(st, "name") || pick(geo, "name") || "Country";
  const abbr = st.abbr || geo.abbr || "";

  const cities = (ctx.cities || []).filter((c) => (c.states || []).includes(abbr)).sort((a, b) => (b.size ?? 0) - (a.size ?? 0));
  // The divisions at these sites in this fiscal year (ctx.cities holds the year's sites): the directory's list
  // covers every year and named divisions under a year in which the Group had no site here.
  const order = window.__app?.data?.meta?.division_order || [];
  const divisions = [...new Set(cities.flatMap((c) => c.divisions || []))]
    .sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  // The Group's staff in the country as this fiscal year's report states it (its by-area table names Germany); the
  // latest figure under an earlier year would be that of another year.
  const staffHere = ctx.staffArea && abbr === "DE" ? ctx.staffArea.germany ?? null : null;
  // A map drawn from outlines only (the world scene) carries the Group's data alone: its country panel lists what the
  // Group has there and says nothing about the land's statistics.
  const outlines = isOutlineCanvas(w);
  // The Group's companies in the country as its latest list of shareholdings names them (entities.json, a shared file).
  const shareholdings = window.__app?.data?.entities;
  // The companies of the latest list of shareholdings: the file holds a row per company and list date (entities.json).
  const companies = Array.isArray(shareholdings?.entities) ? shareholdings.entities.filter((e) => e.country === abbr && e.as_of === shareholdings.as_of).length : null;
  const cityRows = cities.length
    ? `<div class="city-list">${cities
        .map((c) => `<button class="city-row" data-city="${esc(c.id)}" title="${esc(pick(c, "full"))}">
            <span class="cr-ic" aria-hidden="true" style="color:${esc(c.color || "#c9a45c")}">${kindIcon(c.kinds?.[0] || "other", 15)}</span>
            <span class="cr-name">${esc(cityName(c))}<span class="cr-k">${esc(pick(c, "full"))}</span></span>
            <span class="cr-pop">${c.ruin ? `<span class="lq closed">${esc(t("ruins"))}</span> ` : ""}${c.size ?? ""}</span><span class="cr-go" aria-hidden="true">›</span></button>`)
        .join("")}</div>`
        : `<p class="muted">${esc(ctx.year != null ? t("The Group has no site in this country in fiscal year {}.", [`${ctx.year}/${String(ctx.year + 1).slice(-2)}`]) : t("The Group has no sites in this country."))}</p>`;

  const row = (label, value, note = "") =>
    value == null ? "" : `<div class="stat-row"><span class="sl">${esc(label)}</span><span><b>${value}</b>${note ? `<span class="cmp">${esc(note)}</span>` : ""}</span></div>`;
  const num = (v, digits = 0) => (v == null ? null : esc(Number(v).toLocaleString(locale(), { maximumFractionDigits: digits })));
  const beet = st.beet || {};
  const beetYear = beet.area_year || beet.production_year;
  const land = st.land || {};
  const landRows = [["forest", "Forest"], ["crop", "Cropland"], ["pasture", "Pasture"], ["grass", "Grassland"], ["shrub", "Shrub & heath"], ["wetland", "Wetland"], ["developed", "Built-up"]]
    .filter(([k]) => land[k] != null)
        .map(([k, label]) => `<div class="ind"><span aria-hidden="true"></span><span>${esc(t(label))}</span><span class="n">${pct(land[k], 1)}</span>
      <div class="bar"><i style="width:${(land[k] * 100).toFixed(1)}%"></i></div></div>`)
    .join("");

  showPanel({
    related: ["place", "country"],
    kind: "state",
    stripe: css(w.stateColor[idx] || [190, 190, 190]),
    title: name,
    sub: `${esc(abbr)}${lang === "en" && st.name_de ? ` · ${esc(st.name_de)}` : ""}`,
    headExtra: st.population != null
      ? `<div class="cp-pop">${esc(t("Population"))} <b>${num(st.population)}</b>${st.population_year ? ` (${esc(String(st.population_year))})` : ""}${staffHere != null ? ` · ${esc(t("Group staff"))} <b>${num(staffHere)}</b>` : ""}</div>`
      : "",
    sections: [
            // The count is the year's (ctx.cities); the directory's total covers every year, closed sites included.
      { title: "The Group here", origin: "group", html:
          // On the world map the count beside the sites is of every record the map draws in all years — the directory's plants
          // and offices and the closed plants — and the rows beneath it are the parts of that count.
          row("Sites", cities.length ? num(cities.length) : null, (outlines ? st.records : st.locations) != null
            ? (outlines ? (st.records === 1 ? t("1 record in all") : t("{} records in all", [st.records])) : t("{} places in the directory, all years", [st.locations])) : "")
          + (outlines ? row("Plants", st.plants != null ? num(st.plants) : null, st.closed ? t("in the location directory") : "")
            + row("Offices", st.offices != null ? num(st.offices) : null) + row("Closed plants", st.closed ? num(st.closed) : null) : "")
          + (outlines ? row(t("Earliest site in the Group since"), st.joined ?? null, t("as the Group publishes it")) : "")
          + (outlines && companies != null ? row("Companies", num(companies), shareholdings.as_of ? t("list of shareholdings, {}", [dateWords(shareholdings.as_of)]) : "") : "")
          + (divisions.length ? `<div class="chips">${divisions.map((d) => divisionChip(d)).join("")}</div>` : "") },
      { title: "Sites", origin: "group", html: cityRows },
      beet.area_ha != null || beet.production_t != null
        ? { title: `${t("Sugar beet in the country")}${beetYear ? ` (${esc(String(beetYear))})` : ""}`, origin: "external", html:
            `<p class="adv-note">${esc(cities.length ? t("National statistics (Eurostat), not Group figures: they cover every grower in the country.") : t("National statistics (Eurostat), not Group figures: the Group has no site here. Yield and sugar content are shown only where a country grows at least 1,000 ha.")) }</p>` +
            row("Beet area", beet.area_ha != null ? `${num(beet.area_ha)} ha` : null) +
            row("Beet harvested", beet.production_t != null ? `${num(beet.production_t)} t` : null) +
            row("Yield", beet.yield_t_ha != null ? `${num(beet.yield_t_ha, 1)} t/ha` : null) +
            row("Sugar content", beet.sugar_content_pct != null ? `${num(beet.sugar_content_pct, 1)}%` : null, beet.sugar_content_year && beet.sugar_content_year !== (beet.production_year || beet.area_year) ? String(beet.sugar_content_year) : "") +
            (beet.estimated ? `<p class="adv-note">${esc(t("Eurostat marks this harvest as an estimate or provisional."))}</p>` : "") }
        : null,
      st.gdp != null ? { title: "Economy", origin: "external", html: row("Gross domestic product", eurBn(st.gdp), `${st.gdp_year ?? ""}`) + row("GDP per person", st.population ? `€${num(st.gdp / st.population)}` : null) } : null,
      landRows ? { title: "Land cover", origin: "external", html: landRows } : null,
    ],
    foot: esc(outlines
      ? t("Sources: Südzucker Group location directory (sites, joining years); the Group's lists of shareholdings (companies). This map carries no public statistics: where the Group publishes no figure, the field stays empty.")
      : t("Sources: Südzucker Group location directory (sites); Eurostat — crop production (APRO_CPSH1), population (DEMO_R_D2JAN), GDP (NAMA_10R_2GDP); land cover: ESA World Cover 2021. Countries without Eurostat data (the United Kingdom, Moldova) show Group sites only.")),
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      tintDivisionColours(panel);
      panel.querySelectorAll("[data-city]").forEach((b) => {
        b.onclick = () => {
          const c = ctx.cities.find((x) => x.id === b.dataset.city);
          if (c) ctx.onCity(c);
        };
      });
    },
  });
}

export const hideStatePanel = hidePanel;
