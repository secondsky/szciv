import { css, parseHex } from "../color.js";
import { esc, locale, eurBn } from "../format.js";
import { isCapital, isOutlineCanvas } from "../world.js";
import { showPanel, hidePanel, tintDivisionColours } from "./infoPanel.js";
import { divisionChip, divisionColor, divisionName, kindIcon, kindName, cityName, plantState, plantTag, factBits, siteChronicle, sourceLinks, productsText } from "./site.js";
import { num as fnum } from "../format.js";
import { formatLensValue } from "./lenses.js";
import { terrainOf } from "./tooltip.js";
import { glyph } from "./icon.js";
import { pick, t } from "../i18n.js";

/**
 * The panel of a city — here: a Group site with its plants (its "districts").
 * ctx: {w, nation, year, lens (the active lens or null), onClose, onPedia, onState(stateIndex)}
 */
export function openCityPanel(city, ctx) {
  // The country the site stands in, as a link to its panel: the country its record names, which is also the owner of
  // its hex — except for a banner that stands on a neighbour's hex because its country owns none (Singapore on the
  // world map). Where the map has no state for that country (land beyond the statistical map of Europe: Egypt,
  // Algeria, Morocco, Russia) there is no country panel to open: the chip names the country and is no link.
  const owner = ctx.w.raw.states.findIndex((s) => s.abbr === (city.states || [])[0]);
  const state = owner >= 0 ? ctx.w.raw.states[owner] : null;
  const country = !state
    ? (city.country ? `<span class="chip" translate="no">${esc(pick(city, "country"))}</span>` : "")
    : ctx.onState
        ? `<button class="chip" data-state="${owner}" aria-label="${esc(t("Open {}", [pick(state, "name")]))}" title="${esc(t("Open {}", [pick(state, "name")]))}">${esc(state.abbr)}</button>`
    : `<span class="chip">${esc(state.abbr)}</span>`;
  const plants = city.plants || [];
  const year = ctx.year ?? null;
  // The divisions with a plant at the site in this fiscal year (one that has not joined yet does not count).
  const here = new Set(plants.filter((p) => plantState(p, year) !== "absent").map((p) => p.division));
  const divisions = (city.divisions || []).filter((d) => here.has(d));
  const plantRows = plants.map((p) => {
    const f = p.facts || {};
    return `<div class="ind plant ${plantState(p, year)}${p.former ? " former" : ""}">
      <span aria-hidden="true" style="color:${esc(divisionColor(p.division))}">${kindIcon(p.kind, 20)}</span>
      <span>${esc(pick(p, "title"))}${p.has_rd ? ` <span class="lq hi" title="${esc(t("Research and development on site"))}">R&amp;D</span>` : ""}${plantTag(p, year)}
        <span class="p-sub">${esc(kindName(p.kind))} · <span style="color:${esc(divisionColor(p.division))}">${esc(divisionName(p.division))}</span>${
          p.description ? ` · ${esc(pick(p, "description"))}` : ""}</span>
        ${factBits(p) ? `<span class="p-facts">${factBits(p)}</span>` : ""}
                ${f.products?.length ? `<span class="p-sub"><span class="lbl">${esc(t("Products"))}</span> ${esc(productsText(f))}</span>` : ""}
        ${f.brands?.length ? `<span class="p-sub"><span class="lbl">${esc(t("Brands"))}</span> ${esc(f.brands.join(", "))}</span>` : ""}
        ${f.notes || f.capacity_note ? `<details class="p-note"><summary>${esc(t("Research note"))}</summary>${f.notes ? `<p translate="no">${esc(f.notes)}</p>` : ""}${f.capacity_note ? `<p>${esc(f.capacity_note)}</p>` : ""}</details>` : ""}
        ${f.source_urls?.length ? `<span class="p-srcs">${sourceLinks(f.source_urls)}</span>` : ""}
      </span>
      <span class="n">${esc((p.companies || []).join(", "))}</span></div>`;
  }).join("");
  const chronicle = siteChronicle(city);
  const rb = city.region_beet || {};
  const row = (ic, fallback, label, value, note = "") =>
    value == null ? "" : `<div class="stat-row"><span class="sl">${ic ? `<span style="color:#c9a45c">${ic}</span>` : ""}${esc(label)}</span><span><b>${value}</b>${note ? `<span class="cmp">${esc(note)}</span>` : ""}</span></div>`;
  // What the hex's tooltip says — the land of the site's hex and, with a lens on, its value there — as rows, for
  // readers who have no pointer to hover with.
  const [terrain, elevation] = city.cell != null && ctx.w ? terrainOf(ctx.w, city.cell) : ["", ""];
  const lensValue = ctx.lens && city.cell != null ? ctx.lens.values?.[city.cell] ?? null : null;
  const lensRow = ctx.lens && lensValue != null ? row("", "", pick(ctx.lens, "name"), esc(formatLensValue(ctx.lens, lensValue))) : "";
  // A map drawn from outlines only (the world scene) has no regional statistics: its land is one class and no public
  // figure is mapped on it. What is left of this block there is the lens's value, which is the Group's own.
  const outlines = isOutlineCanvas(ctx.w);
  // On the world map a site's records include the Group's sales and representative offices (pipeline/build/sites.py):
  // where it holds one, they are called plants and offices, not plants.
  const officesHere = outlines && (city.plants || []).some((p) => p.kind === "office" || p.kind === "sales");
  const countText = (n) => (officesHere ? (n === 1 ? t("1 plant or office") : t("{} plants and offices", [n])) : (n === 1 ? t("1 plant") : t("{} plants", [n])));
  const regionRows = [
    city.region_name ? `<div class="stat-row"><span class="sl">${esc(t("Region"))}</span><span><b>${esc(pick(city, "region_name"))}</b>${city.counties?.[0] ? `<span class="cmp">${esc(city.counties[0])}</span>` : ""}</span></div>` : "",
    row("", "", "Population of the region", city.region_population != null ? esc(city.region_population.toLocaleString(locale())) : null, city.region_population_year ? `${city.region_population_year}` : ""),
    row("", "", "GDP of the region", city.gdp != null ? esc(eurBn(city.gdp)) : null, city.gdp_year ? `${city.gdp_year}` : ""),
    row("", "", "Sugar beet grown in the region", rb.area_ha != null ? esc(rb.area_ha.toLocaleString(locale())) + " ha" : null, rb.area_year ? `${rb.area_year}${rb.yield_t_ha != null ? ` · ${fnum(rb.yield_t_ha, 1)} t/ha` : ""}` : ""),
    terrain ? `<div class="stat-row"><span class="sl">${esc(t("Terrain of the site's hex"))}</span><span><b>${esc(terrain)}</b>${elevation ? `<span class="cmp">${esc(elevation)}</span>` : ""}</span></div>` : "",
    lensRow,
  ].join("");
  const yields = Object.values(city.yields || {});
  showPanel({
    related: ["place", "site"],
    kind: "city",
    stripe: css(parseHex(city.color || "#3b7dd8")),
    title: cityName(city),
    titleHtml: `${isCapital(city) ? `<span class="cap" title="${esc(t("Group headquarters"))}">★</span> ` : ""}${esc(cityName(city))}`,
    sub: `${esc(pick(city, "full"))}<div class="chips">${country}${divisions.map((d) => divisionChip(d)).join("")}</div>`,
        headExtra: `<div class="cp-pop">${esc(t("Size"))} <b>${city.size ?? "–"}</b> · ${esc(countText(plants.length))}${
      city.ruin ? ` · <span class="lq closed">${esc(t("ruins"))}</span>` : ""}</div>`,
    sections: [
      { title: officesHere ? "Plants and offices" : "Plants", origin: "group", html: plantRows || `<p class="muted">${esc(t("No plant details."))}</p>` },
      { title: "History", origin: outlines ? "group" : "mixed", html: chronicle.length
        ? `<ol class="chron">${chronicle.map((e) => `<li><span class="yr">${e.year ?? "–"}</span><span translate="no">${esc(e.text)}</span></li>`).join("")}</ol>`
        : `<p class="muted">${esc(t((city.plants || []).some((p) => p.group_only === false) && window.__app?.scene?.statistics === false
          ? "No dates of this site are shown on this map: the research on its plants names sources that are not the Group's. The Europe map shows them with their sources." : "No dates are published for this site."))}</p>` },
      outlines ? null : { title: "Region around the site", origin: "external", html: regionRows || `<p class="muted">No regional statistics for this site.</p>` },
      outlines && lensRow ? { title: pick(ctx.lens, "name"), origin: ctx.lens.origin || "group", html: lensRow } : null,
      outlines || !yields.some((v) => v != null) ? null : { title: "Yields", origin: "external", html: `<div class="yield-grid">${yieldTiles(ctx.nation, city.yields)}</div>` },
    ],
    foot: outlines
      ? esc(t("Sources: Südzucker Group location directory (sites); the Group's annual and interim reports, press releases and company pages (joining, closure and sale years, capacities, staff; see each plant). Size is a score of the plants, not a headcount."))
      : `Sources: Südzucker Group location directory (sites); company history pages, press releases and Wikipedia (founding, closure and sale years, capacities, staff; see each plant); Eurostat regional statistics (region: NUTS-2, latest year). Size is a score of the plants, not a headcount.`,
    onClose: ctx.onClose,
    onPedia: ctx.onPedia,
    wire(panel) {
      panel.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => ctx.onState(+b.dataset.state)));
      tintDivisionColours(panel);
    },
  });
}

const glyphOf = (y, size) => glyph(y, size);

function yieldTiles(nation, yields) {
  return (nation.yields || [])
    .filter((y) => yields?.[y.key] != null)
    .map((y) => `<div class="yield-tile"><div class="ico" style="color:${esc(y.color)}">${glyphOf(y, 20)}</div><div class="val" style="color:${esc(y.color)}">${esc(String(yields[y.key]))}</div><div class="lbl">${esc(y.label)}</div></div>`)
    .join("");
}

export const closeCityPanel = hidePanel;
