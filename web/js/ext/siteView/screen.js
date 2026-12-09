// The site screen: a docked dashboard (a bottom sheet on phones) with the header, Plants, Region and Peers.
// Plain HTML strings; render(el, city, app, handlers) fills `el`. The plant rows, the medallions, the History tab, the
// rank in size and the peers follow the fiscal year of the time slider (app.year; null = now): index.js renders the
// screen again when the year changes, carrying over what the viewer had opened and focused.
import { esc, locale, eurBn } from "../../format.js";
import { icon } from "../../ui/icon.js";
import { originBadge } from "../../ui/provenance.js";
import { css, parseHex } from "../../color.js";
import { isCapital, isOutlineCanvas } from "../../world.js";
import { divisionColor, divisionName, kindIcon, kindName, segmentName, cityName, plantState, plantTag, factBits, siteChronicle, sourceLinks, productsText } from "../../ui/site.js";
import { pick, t } from "../../i18n.js";
import { emissionsHtml } from "./emissions.js";
import { factHtml, factsOfSite } from "../advisors/core/facts.js";
import { relatedSlot } from "../../ui/related.js";
import { internalOf, internalTable, loadInternal } from "../../ui/internal.js";

const TABS = [
  ["plants", "Plants", "l-developed"],
  ["history", "History", "book"],
  ["region", "Region", "terrain"],
  ["env", "Emissions", "l-growth"],
  ["peers", "Peers", "layers"],
];
// The tabs of a map drawn from outlines only (the world scene): no region of public statistics and no EU emissions
// trading there — the site's country, with what the Group has in it, takes the region's place.
const TABS_OUTLINES = [
  ["plants", "Plants", "l-developed"],
  ["history", "History", "book"],
  ["country", "Country", "terrain"],
  ["peers", "Peers", "layers"],
];
export const ENV_HEADING = () => `${icon("l-growth", "🏭", { size: 15 })}Emissions & permits`;

const num = (v, digits = 0) => (v == null ? "–" : Number(v).toLocaleString(locale(), { maximumFractionDigits: digits }));

// The Group's sales and representative offices are records of a site on the world map only (pipeline/build/sites.py):
// where a site holds one, its records are called plants and offices, not plants.
const OFFICE_KINDS = new Set(["office", "sales"]);
const recordsLabel = (city, app) => (isOutlineCanvas(app.w) && (city.plants || []).some((p) => OFFICE_KINDS.has(p.kind)) ? "Plants and offices" : "Plants");
/** "1 plant" or "3 plants"; "" for no count and for none at all. */
const counted = (n, one, many) => (n == null || n === 0 ? "" : n === 1 ? t(one) : t(many, [n]));

/** A rank medal; "of N sites" is part of the text, so the number is a rank and not a score (the rule is the tooltip). */
function rankBadge(rank, of, label) {
  if (rank == null) return "";
  const tier = rank <= 3 ? "gold" : rank <= 12 ? "silver" : "bronze";
  return `<div class="cv-rank ${tier}" title="${esc(`${label}: ${t("#{} of {} sites (1 = largest)", [rank, of])}`)}">
    <span class="cv-medal">#${rank}</span><span class="cv-rank-l">${esc(label)}<br>${esc(t("of {} sites", [of]))}</span></div>`;
}

const medallion = (kind, division, size = 18) =>
  `<span class="cv-med sv-med" style="--bg:${esc(divisionColor(division))}">${kindIcon(kind, size)}</span>`;
// A division's label: the pure colour on the border, a lightened one on the name (the stylesheet), so the text passes 4.5:1.
const divisionChip = (d) => `<span class="chip" style="--dc:${esc(divisionColor(d))};border-color:${esc(divisionColor(d))}">${esc(divisionName(d))}</span>`;

// --- header --------------------------------------------------------------------------------------------------------
function header(city, app, tabs) {
  const cities = app.state.cities || app.data.cities || []; // the sites of the fiscal year the map shows, sized as it draws them
  const onMap = (app.data.cities || []).length;
  const outlines = isOutlineCanvas(app.w);
  const owner = app.w.raw.states.findIndex((s) => s.abbr === (city.states || [])[0]); // the country the record names (screen.js: countryHtml)
  const state = owner >= 0 ? app.w.raw.states[owner] : null;
  const col = css(parseHex(city.color || "#c9a45c"));
  const chips = [
    state ? `<button class="chip" data-state="${owner}" title="${esc(t("Open {}", [pick(state, "name")]))}">${esc(state.abbr)}</button>` : "",
    ...(city.divisions || []).map((d) => divisionChip(d)),
  ].join("");
  const plants = city.plants || [];
  const rb = city.region_beet || {};
  // The rank in size among the sites of that year (the map's own sizes; a ruin keeps those of its works). The region's
  // GDP is no figure of the Group and does not change with the year: its rank is among every site of the map.
  const bySize = (k) => city.ranks?.[k];
  const sizeRank = cities.includes(city) ? cities.filter((c) => (c.population || 0) > (city.population || 0)).length + 1 : null;
  const country = app.data.states?.[owner];
  const perPerson = city.gdp != null && city.region_population ? city.gdp / city.region_population : null;
  return `
  <div class="sheet-grip cv-grip" aria-hidden="true"></div>
  <div class="cv-head" style="--sc:${col}">
    <div class="cv-ribbon" aria-hidden="true"></div>
    <button class="icon-btn cv-close" data-close aria-label="Close the Site View (Esc)" title="Back to the map (Esc)">${icon("close", "✕", { size: 13 })}</button>
    <div class="cv-kind">${esc(t("Site View · {}", [(city.segments || []).map((s) => segmentName(s)).join(", ")]))}</div>
    <div class="cv-title">
      <div class="cv-crest" title="Size score: the sum of the plants' weights"><span aria-hidden="true">${city.size ?? "–"}</span><span class="sr-only" translate="no">${city.size ?? "–"}. </span>${esc(t("Size score: the sum of the plants' weights in the chosen fiscal year, not a headcount."))}</div>
      <div class="cv-tt">
        <h2 class="cv-name" tabindex="-1">${isCapital(city) ? `<span class="cv-cap" title="Group headquarters">★</span> ` : ""}${esc(cityName(city))}</h2>
        <div class="cv-full">${esc(pick(city, "full"))}</div>
        ${chips ? `<div class="chips">${chips}</div>` : ""}
      </div>
    </div>
    <div class="cv-headline">
      <div class="cv-big"><span class="lbl">${icon("l-developed", "▦", { size: 13 })} ${recordsLabel(city, app)}</span><b>${plants.length}</b>
        <span class="cv-sub">${esc((city.kinds || []).map((k) => kindName(k)).join(" · "))}</span></div>
      ${outlines ? "" : `<div class="cv-big"><span class="lbl">${icon("y-gold", "💰", { size: 13 })} GDP of the region${city.gdp_year ? ` ${city.gdp_year}` : ""}</span><b>${city.gdp != null ? eurBn(city.gdp) : "–"}</b>
        ${perPerson != null ? `<span class="cv-sub">${esc(t("{} per person", ["€" + num(perPerson)]))} · ${esc(pick(city, "region_name"))}</span>` : ""}</div>`}
    </div>
    <div class="cv-ranks" role="group" aria-label="${esc(t("Ranks"))}">
      ${rankBadge(sizeRank, cities.length, "Size")}
      ${!outlines && bySize("gdp") ? rankBadge(bySize("gdp"), onMap, "Region GDP") : ""}
    </div>
  </div>
  <nav class="cv-tabs" aria-label="Site View sections">
    ${tabs.map(([id, label, ic], k) => `<button type="button" data-tab="${id}" class="${k === 0 ? "on" : ""}">${icon(ic, "•", { size: 14 })}<span>${label}</span></button>`).join("")}
  </nav>`;
}

// --- plants ----------------------------------------------------------------------------------------------------------
function plantsHtml(city, year) {
  const states = (city.plants || []).map((p) => plantState(p, year));
  const n = { active: states.filter((x) => x === "active").length, ruin: states.filter((x) => x === "ruin").length, absent: states.filter((x) => x === "absent").length };
  const lead = [
    n.active ? `<span class="sv-state on">${n.active} operating</span>` : `<span class="sv-state">no plant operating</span>`,
    n.ruin ? `<span class="sv-state closed">${n.ruin} closed</span>` : "",
    n.absent ? `<span class="sv-state future">${n.absent} not yet in the Group</span>` : "",
  ].filter(Boolean).join('<span class="sep" aria-hidden="true">·</span>');
  const rows = (city.plants || []).map((p, k) => {
    const f = p.facts || {};
    return `<div class="sv-plant ${states[k]}${p.former ? " former" : ""}" data-plant="${k}">
    ${medallion(p.kind, p.division, 22)}
    <div class="sv-plant-t">
      <b>${esc(pick(p, "title"))}${plantTag(p, year)}</b>
      <div class="sv-plant-s">${esc(kindName(p.kind))} · <span class="sv-div" style="--dc:${esc(divisionColor(p.division))}">${esc(divisionName(p.division))}</span>${
        p.has_rd ? ` · <span class="lq hi">R&amp;D</span>` : ""}${p.description ? ` · ${esc(pick(p, "description"))}` : ""}</div>
      ${factBits(p) ? `<div class="sv-facts">${factBits(p)}</div>` : ""}
            ${(f.products || []).length ? `<div class="sv-plant-p"><span class="lbl">${esc(t("Products"))}</span> ${esc(productsText(f))}</div>` : ""}
      ${(f.brands || []).length ? `<div class="sv-plant-p"><span class="lbl">${esc(t("Brands"))}</span> ${esc(f.brands.join(", "))}</div>` : ""}
      ${f.notes || f.capacity_note ? `<details class="sv-note"><summary>${esc(t("Research note"))}</summary>${f.notes ? `<p translate="no">${esc(f.notes)}</p>` : ""}${f.capacity_note ? `<p>${esc(f.capacity_note)}</p>` : ""}</details>` : ""}
      ${(f.source_urls || []).length ? `<div class="p-srcs">${sourceLinks(f.source_urls)}</div>` : ""}
    </div>
    <span class="sv-plant-n">${esc((p.companies || []).join(", "))}</span>
  </div>`;
  }).join("");
  return `${lead ? `<p class="sv-lead">${lead}</p>` : ""}${rows}`;
}

/** The research's facts about the site, under its chronicle: dated ones in order, then the undated; "" until the facts file has loaded. */
export function factsSection(city, app) {
  const facts = factsOfSite(app, city.id, city);
  if (!facts.length) return "";
  const sorted = [...facts].sort((x, y) => (x.date || "9999").localeCompare(y.date || "9999"));
  return `<h4 class="cv-h4">Facts</h4><div class="facts sv-facts">${sorted.map((f) => factHtml(app, f, { sites: false })).join("")}</div>`;
}

// --- history ----------------------------------------------------------------------------------------------------------
function historyHtml(city, app) {
  const chronicle = siteChronicle(city);
  const fy = app.year;
  return `${chronicle.length
    ? `<ol class="sv-chron">${chronicle.map((e) => `<li class="${fy != null && e.year != null && e.year > fy ? "future" : ""}"><span class="yr">${e.year ?? "–"}</span><span>${esc(e.text)}</span></li>`).join("")}</ol>`
    : `<p class="cv-note">${esc(t((city.plants || []).some((p) => p.group_only === false) && window.__app?.scene?.statistics === false
          ? "No dates of this site are shown on this map: the research on its plants names sources that are not the Group's. The Europe map shows them with their sources." : "No dates are published for this site."))}</p>`}
    <div id="cv-facts">${factsSection(city, app)}</div>
    <div id="cv-photos"></div>
    <p class="cv-note">Years as the sources state them: founding, entry into the Group, closure and sale of each plant. The time slider counts a plant as operating from the fiscal year it joined to the last one before its closure.</p>`;
}

// --- country (a map drawn from outlines only) -----------------------------------------------------------------
// What the Group has in the country the site's record names, and its panel; the map carries no public statistics.
function countryHtml(city, app) {
  const owner = app.w.raw.states.findIndex((s) => s.abbr === (city.states || [])[0]);
  const state = owner >= 0 ? app.w.raw.states[owner] : null;
  const st = app.data.states?.[owner];
  if (!state) return `<p class="cv-note">${esc(t("No country of this map: the site lies outside its states."))}</p>`;
  // The Group's sites of that country in the selected fiscal year (states.json counts every year: the directory's plants
  // and offices and the closed plants the map draws).
  const sitesHere = app.state.cities.filter((c) => (c.states || []).includes(state.abbr)).length;
  const parts = [counted(st?.plants, "1 plant", "{} plants"), counted(st?.offices, "1 office", "{} offices"), st?.closed ? counted(st.closed, "1 closed plant", "{} closed plants") : ""]
    .filter(Boolean).join(" · ");
  return `<div class="sv-country"><span class="sl">${icon("terrain", "🗺️", { size: 14 })}${esc(t("Country"))}</span>
      <b>${esc(pick(state, "name"))}</b><small>${esc(counted(sitesHere, "1 Group site", "{} Group sites"))}${parts ? ` · ${esc(parts)}` : ""}</small>
      <button type="button" class="btn sv-link" data-state="${owner}">${esc(t("Open {} ›", [pick(state, "name")]))}</button></div>
    <p class="cv-note">${esc(t("This map carries the Group's own data alone: the country's panel lists what the Group has there, and no public statistics."))}</p>
    <div data-internal hidden></div>`;
}

// --- region ------------------------------------------------------------------------------------------------------------
function regionHtml(city, app) {
  const rb = city.region_beet || {};
  const row = (ic, label, value, sub = "") => (value == null ? "" : `<div class="cv-stat">
    <div class="cv-stat-top"><span class="sl">${ic ? icon(ic, "•", { size: 14 }) : ""}${esc(label)}</span>
      <span class="sv"><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></div></div>`);
  const owner = app.w.raw.states.findIndex((s) => s.abbr === (city.states || [])[0]);
  const state = owner >= 0 ? app.w.raw.states[owner] : null;
  const st = app.data.states?.[owner];
  // What the site's own hexes look like (World Cover classes), counted over its footprint.
  const w = app.w;
  const cover = new Map();
  for (const c of city.footprint || []) {
    if (w.water[c]) continue;
    const id = w.cover[c];
        const name = id > 0 ? w.tables.cover.find((x) => x.id === id)?.name : null;
    if (name) cover.set(name, (cover.get(name) || 0) + 1);
  }
      // The Group's sites of that country in the selected fiscal year (states.json counts the latest year).
  const sitesHere = state ? app.state.cities.filter((c) => (c.states || []).includes(state.abbr)).length : null;
  // A regional beet figure far older than the beet lenses' latest year (Germany's NUTS-2 regions publish 2003 only) is
  // not shown: the modelled catchment below speaks for the beet around a factory instead.
  const latestBeet = (app.data.lenses?.beet_years || []).at(-1);
  const staleBeet = rb.area_year != null && latestBeet != null && rb.area_year < latestBeet - 5;
  const coverTxt = [...cover.entries()].sort((a, b) => b[1] - a[1]).map(([n, k]) => `${esc(t(n))}${k > 1 ? ` ×${k}` : ""}`).join(", ");
  return `
    ${state ? `<div class="sv-country"><span class="sl">${icon("terrain", "🗺️", { size: 14 })}${esc(t("Country"))}</span>
      <b>${esc(pick(state, "name"))}</b><small>${sitesHere != null ? esc(t("{} Group sites", [sitesHere])) : ""}</small>
      <button type="button" class="btn sv-link" data-state="${owner}">${esc(t("Open {} ›", [pick(state, "name")]))}</button></div>` : ""}
    ${row("pop", "Population of the region", city.region_population != null ? num(city.region_population) : null, city.region_population_year ? `${city.region_population_year} · ${esc(pick(city, "region_name"))}${city.counties?.[0] ? ` ${esc(city.counties[0])}` : ""}` : "")}
    ${row("y-gold", "GDP of the region", city.gdp != null ? eurBn(city.gdp) : null, city.gdp_year ? String(city.gdp_year) : "")}
    ${rb.area_ha != null && !staleBeet ? row("y-food", "Sugar beet in the region", `${num(rb.area_ha)} ha`, rb.area_year ? `${rb.area_year}${rb.yield_t_ha != null ? ` · ${num(rb.yield_t_ha, 1)} t/ha` : ""}` : "") : ""}
    ${rb.production_t != null && !staleBeet ? row("y-production", "Beet harvested in the region", `${num(rb.production_t)} t`, rb.production_year ? String(rb.production_year) : "") : ""}
    ${coverTxt ? `<p class="cv-note">${esc(t("The site's {} hexes", [(city.footprint || []).length]))}: ${coverTxt}.</p>` : ""}
    <p class="cv-note">Region = NUTS-2 region around the site. Eurostat publishes beet statistics by region only where growers report them; German regions have gaps.</p>`;
}

// The beet quality of a German factory from Südzucker's campaign feed (BISZ): the campaigns as a small line of sugar
// content and extractable sugar, and the latest campaign week by week. Derived (weighted means), marked so.
function qualityHtml(q) {
  if (!q?.years?.length) return "";
  const n = q.years.length, last = q.years[n - 1];
  const spark = (vals, color) => {
    const lo = Math.min(...q.extractable) - 0.3, hi = Math.max(...q.sugar) + 0.3;
    const pts = vals.map((v, i) => `${(i / Math.max(1, n - 1)) * 200},${48 - ((v - lo) / (hi - lo)) * 44}`).join(" ");
    return `<polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.8"/>`;
  };
  const weeks = q.weeks?.[String(last)] || [];
  return `<h4 class="sv-catch-h">${esc(t("Beet quality (BISZ)"))} ${originBadge("group")} <span class="src-model">${esc(t("derived"))}</span></h4>
    <div class="cv-stat"><div class="cv-stat-top"><span class="sl">${icon("k-sugar_beet", "•", { size: 14 })}${esc(t("Sugar content {}", [last]))}</span>
      <span class="sv"><b>${num(q.sugar[n - 1], 2)} %</b><small>${esc(t("extractable {} %; {} in {}", [num(q.extractable[n - 1], 2), `${num(q.sugar[0], 2)} %`, q.years[0]]))}</small></span></div></div>
    <svg class="sv-spark" viewBox="0 -2 200 54" role="img" aria-label="${esc(t("Sugar content (gold) and extractable sugar (blue), campaigns {}–{}", [q.years[0], last]))}">${spark(q.sugar, "#e3b23c")}${spark(q.extractable, "#8fb4d8")}</svg>
    <p class="cv-note">${esc(t("Campaigns {}–{}: gold the sugar content, blue the extractable sugar. Campaign {}: {} weeks, from {} to {}.", [q.years[0], last, last, weeks.length, weeks[0]?.[0] || "", weeks.at(-1)?.[0] || ""]))}</p>`;
}

// The modelled catchment of the site's sugar factory, and what the Group or a growers' association published for it.
function catchmentHtml(city, S, app) {
  const f = (S.factories || []).find((x) => x.owner === "group" && x.id === city.id);
  if (!f) return "";
  const ref = S.reference || {};
  const vs = f.yield != null && ref.beet_yield ? (f.yield / ref.beet_yield - 1) * 100 : null;
  const row = (ic, label, value, sub = "") => `<div class="cv-stat"><div class="cv-stat-top"><span class="sl">${icon(ic, "•", { size: 14 })}${esc(t(label))}</span>
    <span class="sv"><b>${value}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span></div></div>`;
  const latest = {};
  for (const p of f.published || []) if (!latest[p.metric] || String(p.year) > String(latest[p.metric].year)) latest[p.metric] = p;
  const PUB = [["beet_area_ha", "Beet area"], ["beet_yield_t_ha", "Beet yield"], ["sugar_content_pct", "Sugar content"], ["beets_processed_t", "Beets processed"], ["campaign_days", "Campaign days"], ["growers", "Growers"], ["catchment_radius_km", "Catchment radius"]];
  const pub = PUB.filter(([m]) => latest[m]).map(([m, label]) => row("k-sugar_beet", label, `${num(latest[m].value, latest[m].value % 1 ? 1 : 0)} ${esc(latest[m].unit)}`, `${latest[m].year}${latest[m].confidence !== "verified" ? ` · ${t(latest[m].confidence)}` : ""}`)).join("");
  return `<h4 class="sv-catch-h">${esc(t("Beet catchment"))} ${originBadge("mixed")} <span class="src-model">${esc(t("model"))}</span></h4>
    ${row("y-food", "Beet nearest to this factory", `${num(f.beet_ha)} ha`, t("within {} km, no other factory nearer · Eurostat {}", [S.catchment_km, f.year || ""]))}
    ${f.yield != null ? row("y-food", ref.beet_yield ? "Yield in the catchment / Group average" : "Yield in the catchment", `${num(f.yield, 1)}${ref.beet_yield ? ` / ${num(ref.beet_yield, 1)}` : ""} t/ha`,  // both yields side by side: the catchment's (model) and the Group's average of all its growers
      vs != null ? t("{} against the Group average ({})", [`${vs >= 0 ? "+" : "−"}${num(Math.abs(vs), 1)} %`, ref.fy]) : "") : ""}
    ${f.neighbours?.length ? row("k-sugar_factory", "Rivals within reach", String(f.neighbours.length), f.neighbours.join(", ")) : ""}
    ${qualityHtml(f.quality)}
    ${pub ? `<h4 class="sv-catch-h">${esc(t("Published for this factory"))} ${originBadge("group")}</h4>${pub}` : ""}
    <button type="button" class="btn sv-link" data-open-sourcing>${esc(t("Sourcing advisor ›"))}</button>`;
}

// --- peers ---------------------------------------------------------------------------------------------------------------
function peersHtml(city, app) {
  // Peers are sites of the same fiscal year, with the size of that year: a site the Group does not have in it is not
  // offered (opening it would be refused).
  const all = (app.state.cities || app.data.cities || []).filter((c) => c.id !== city.id && c.cell != null);
  const shares = (c) => (c.divisions || []).some((d) => (city.divisions || []).includes(d));
  const peers = all
    .map((c) => ({ c, score: (shares(c) ? 0 : 100) + Math.abs((c.size ?? 0) - (city.size ?? 0)) * 2 + Math.hypot(c.x - city.x, c.y - city.y) / 400 }))
    .sort((a, b) => a.score - b.score)
    .slice(0, 8);
  return `<div class="sv-peers">${peers.map(({ c }) => `<button type="button" class="sv-peer" data-peer="${esc(c.id)}" title="${esc(t("Open {}", [cityName(c)]))}">
    ${medallion(c.kinds?.[0] || "other", c.division, 18)}
    <span class="sv-peer-t"><b>${esc(cityName(c))}</b><small>${esc(pick(c, "full"))} · ${esc((c.states || []).join(", "))}</small></span>
    <span class="sv-peer-n">${c.size ?? ""}</span></button>`).join("")}</div>
  <p class="cv-note">Sites of the same divisions first, then by size and distance.</p>`;
}

// --- render --------------------------------------------------------------------------------------------------------------
export function render(el, city, app, h) {
  el.classList.add("cv-dock");
  el.dataset.view = "site";
  const outlines = isOutlineCanvas(app.w);
  const tabList = outlines ? TABS_OUTLINES : TABS;
  el.innerHTML = `
    ${header(city, app, tabList)}
    <section class="cv-sec" id="cv-plants" data-sec="plants"><h3>${icon("l-developed", "▦", { size: 15 })}${recordsLabel(city, app)} ${originBadge("group")}</h3>
      <div class="sv-plants">${plantsHtml(city, app.year)}</div>
      <p class="cv-note">Each operating plant stands as a medallion on a hex around the site on the map (positions are schematic); closed ones as a grey ring.</p></section>
    <section class="cv-sec" id="cv-history" data-sec="history"><h3>${icon("book", "▤", { size: 15 })}History ${originBadge(outlines ? "group" : "mixed")}</h3>
      ${historyHtml(city, app)}</section>
    ${outlines ? `<section class="cv-sec" id="cv-country" data-sec="country"><h3>${icon("terrain", "🗺️", { size: 15 })}Country ${originBadge("group")}</h3>
      <div class="cv-stats">${countryHtml(city, app)}</div></section>`
    : `<section class="cv-sec" id="cv-region" data-sec="region"><h3>${icon("terrain", "🗺️", { size: 15 })}Region ${originBadge("external")}</h3>
      <div class="cv-stats">${regionHtml(city, app)}</div>
      <div class="sv-catch" data-catch="${esc(city.id)}" hidden></div></section>
    <section class="cv-sec" id="cv-env" data-sec="env"><h3>${ENV_HEADING()} ${originBadge("external")}</h3>${emissionsHtml(city, app)}</section>`}
    <section class="cv-sec" id="cv-peers" data-sec="peers"><h3>${icon("layers", "▦", { size: 15 })}Peers ${originBadge("group")}</h3>
      ${peersHtml(city, app)}</section>
    <section class="cv-sec sv-related">${relatedSlot("place", "site", { only: ["lens", "advisor", "role", "dataset"], max: 8, title: "Explore further" })}</section>
    ${outlines
      ? `<p class="cv-note sv-foot">${esc(t("Sources: Südzucker Group location directory; the Group's reports, press releases and company pages (years, capacities, staff; see each plant). Size is a score of the plants operating in the chosen fiscal year, not a headcount."))}</p>`
      : `<p class="cv-note sv-foot">Sources: Südzucker Group location directory; company history pages, press releases and Wikipedia (years, capacities, staff; see each plant); Eurostat regional statistics; ESA World Cover 2021. Size is a score of the plants operating in the chosen fiscal year, not a headcount.</p>`}`;
  el.querySelector("[data-close]").onclick = h.onClose;
  el.querySelectorAll("[data-state]").forEach((b) => (b.onclick = () => h.onState(+b.dataset.state)));
  el.querySelectorAll("[data-peer]").forEach((b) => (b.onclick = () => h.onPeer(b.dataset.peer)));
  el.querySelectorAll("[data-plant]").forEach((r) => {
    r.onmouseenter = () => h.onPlantHover(+r.dataset.plant);
    r.onmouseleave = () => h.onPlantHover(null);
  });
  // The tabs scroll to their section and mark the one in view — for the eye (the class) and for assistive technology
  // (aria-current). The strip may wrap to a second row on a narrow dock: a section then scrolls in below both rows.
  const tabs = [...el.querySelectorAll("[data-tab]")];
  const strip = el.querySelector(".cv-tabs");
  const sync = () => {
    const pad = strip.offsetHeight + 10;
    el.style.scrollPaddingTop = `${pad}px`;
    const top = el.getBoundingClientRect().top + pad + 34;
    let current = tabs[0];
    for (const t of tabs) {
      const s = el.querySelector(`#cv-${t.dataset.tab}`);
      if (s && s.getBoundingClientRect().top <= top) current = t;
    }
    tabs.forEach((t) => {
      t.classList.toggle("on", t === current);
      if (t === current) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current");
    });
  };
  tabs.forEach((t) => (t.onclick = () => goToSection(el, t.dataset.tab)));
  // The internal figures of a factory (the browser's upload slot) stand under the country on a map of outlines only.
  if (outlines) {
    loadInternal(app).then(() => {
      const host = el.querySelector("[data-internal]");
      if (!host?.isConnected) return;
      host.innerHTML = internalTable(internalOf("factory", city.id));
      host.hidden = !host.innerHTML;
    }, () => {});
  }
  // The beet catchment of a sugar factory (web/data/europe/sourcing.json, a model), filled once the file is in.
  const catchEl = el.querySelector("[data-catch]");
  if (!outlines) Promise.all([app.loadData("sourcing"), loadInternal(app)]).then(([S]) => {
    if (!S || !catchEl || !catchEl.isConnected) return;
    const html = catchmentHtml(city, S, app) + internalTable(internalOf("factory", city.id));
    catchEl.innerHTML = html;
    catchEl.hidden = !html;
    catchEl.querySelector("[data-open-sourcing]")?.addEventListener("click", () => app.advisors?.open("sourcing"));
  }, () => {});
  el.onscroll = sync;
  sync();
}

export function goToSection(el, id) {
  const sec = el.querySelector(`#cv-${id}`);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (sec) sec.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" });
  else el.scrollTop = 0;
}
