// The six tiles of a dashboard (board.json → roles[].tiles): one evaluator per kind of the contract's table.
// A tile is {spec, value, derivedKind, qual, so, wide, body}: the figure of the fiscal year (published, or derived and
// then marked), what qualifies it (which series, which period, which year), and the one "so what" sentence composed
// here from the figures. A figure a source does not publish is a dash — never 0 and never "€0".
import { barList, shareBar } from "../advisors/core/charts.js";
import { section } from "../advisors/core/view.js";
import { live } from "../advisors/views/common.js";
import { esc, fin } from "../advisors/core/util.js";
import { bi, t, nf } from "../../i18n.js";
import { originBadge } from "../../ui/provenance.js";
import { cityName, plantState, segmentName } from "../../ui/site.js";
import {
  SEGMENT_COLORS, SEGMENTS, biMarked, dateLabel, derived, derivedTag, derivedTitle, etsYear, extremeSince, fmt, formatOf, fyValue,
  movement, pctText, periodLabel, plantEvents, pointsIn, segOf, seriesLabel, seriesOf, signedPct, staffByArea,
} from "./model.js";

const NO_FIGURE = () => esc(t("The report of this fiscal year states no figure."));
const prevYear = (fy) => (fy.i > 0 ? fy.years[fy.i - 1] : null);
const AREA = { germany: "Germany", austria: "Austria", eastern_europe: "Eastern Europe", other_eu: "other EU countries", other_countries: "outside the EU", abroad: "outside the EU" };
const GROUP_SERIES = { revenues: "revenues", operating_ebitda: "ebitda", operating_result: "operating_result", employees: "employees" };
const RESULT_METRICS = new Set(["operating_ebitda", "operating_result"]);
const sitesIn = (app, year) => app.data.cities.filter((c) => (c.plants || []).some((p) => plantState(p, year) !== "absent")).length;

// --- the evaluators ------------------------------------------------------------------------------------------------
function tileSeries(out, spec, { board, h, fy, role }, series = spec.series) {
  const arr = seriesOf(h, series, spec.scope);
  const f = formatOf(spec.format);
  const v = arr?.[fy.i] ?? null, prev = fy.i > 0 ? arr?.[fy.i - 1] ?? null : null;
  const prevFy = prevYear(fy);
  if (spec.show === "change") { // the tile shows the change itself
    out.derivedKind = "change";
    if (!fin(v) || !fin(prev)) { out.so = NO_FIGURE(); return; }
    if (prev <= 0) { out.so = esc(t("No percentage over a base of zero or below; no change is shown.")); return; }
    out.value = signedPct((v - prev) / prev);
    // The tile's format is the change's (a percentage); the value it compares with takes the series' own format, the one
    // the role's tile of that series uses.
    const own = role?.tiles.find((s) => s.kind === "series" && s.series === spec.series && (s.scope || "group") === (spec.scope || "group") && !s.show)?.format || "int";
    out.so = esc(t("{} in {}", [fmt(own, prev), prevFy]));
    return;
  }
  out.value = fmt(spec.format, v);
  if (!fin(v)) { out.so = NO_FIGURE(); return; }
  out.so = [movement(board, f, v, prev, prevFy), extremeSince(board, fy.years, arr, fy.i)].filter(Boolean).join(" ")
    || esc(t("No published year before it in this series, so no change is given."));
}

function tileSeriesAlt(out, spec, ctx) {
  if (fin(seriesOf(ctx.h, spec.series, spec.scope)?.[ctx.fy.i])) return tileSeries(out, spec, ctx);
  tileSeries(out, spec, ctx, spec.fallback); // where the series is not published, the earlier definition stands…
  if (out.value !== "–") out.qual = esc(seriesLabel(ctx.h, spec.fallback)); // …and the tile says which
}

// The period ending last: Q1 < H1 = Q2 < 9M = Q3; among equals the cumulative one; a period the rule does not know
// follows the known ones in the file's order; a report's own figure comes before its prior-year column.
const RANK = { Q1: 1, Q2: 2, H1: 2, Q3: 3, "9M": 3 };
function tileInterim(out, spec, { app, board, fy }) {
  const it = app.data.keyfigures?.interim;
  if (!Array.isArray(it?.rows)) { out.so = esc(t("The interim figures are not part of this data build.")); return; }
  const order = Object.keys(it.periods || {});
  const rank = (p) => RANK[p] ?? 5 + Math.max(0, order.indexOf(p));
  const cum = (p) => +(p === "H1" || p === "9M");
  const same = (r, y, p) => r.fiscal_year === y && r.period === p && (r.segment || null) === null && r.metric === spec.metric && fin(r.value);
  const rows = it.rows.filter((r) => same(r, fy.fy, r.period));
  if (!rows.length) { out.so = esc(t("No interim figure of this metric for the fiscal year.")); return; }
  rows.sort((a, b) => rank(b.period) - rank(a.period) || cum(b.period) - cum(a.period) || +!!b.current - +!!a.current || order.indexOf(a.period) - order.indexOf(b.period));
  const row = rows[0];
  out.value = fmt(spec.format, row.value);
  out.qual = esc(bi(it.periods?.[row.period] || {}, "label") || row.period);
  const prevFy = prevYear(fy);
  const before = prevFy ? it.rows.filter((r) => same(r, prevFy, row.period)).sort((a, b) => +!!b.current - +!!a.current)[0] : null;
  out.so = movement(board, formatOf(spec.format), row.value, before?.value, prevFy, true)
    || esc(t("No figure for the same period of the previous fiscal year, so no change is given."));
}

function tileSegments(out, spec, { board, h, fy }) {
  const f = formatOf(spec.format);
  const parts = SEGMENTS.map((s) => ({ s, v: segOf(h, s, spec.metric, fy.i) })).filter((x) => fin(x.v));
  out.wide = true;
  if (!parts.length) { out.so = esc(t("The report of this fiscal year states no segment figures.")); return; }
  const sum = parts.reduce((a, x) => a + x.v, 0);
  const g = seriesOf(h, GROUP_SERIES[spec.metric]);
  const cur = g?.[fy.i] ?? null, prev = fy.i > 0 ? g?.[fy.i - 1] ?? null : null;
  if (fin(cur)) out.value = fmt(spec.format, cur);
  else { out.value = fmt(spec.format, sum); out.derivedKind = "sum"; } // the Group's figure is the sum of its segments
  const neg = parts.filter((x) => x.v < 0), pos = parts.filter((x) => x.v > 0);
  const loss = -neg.reduce((a, x) => a + x.v, 0), gain = pos.reduce((a, x) => a + x.v, 0);
  const names = neg.map((x) => segmentName(x.s)).join(", ");
  let what;
  if (RESULT_METRICS.has(spec.metric)) {
    if (!neg.length) what = esc(t("No segment with a published figure is in the red."));
    else if (!pos.length) what = derived(board, "sum", esc(t("No segment with a published figure is in the black; {} in the red ({}).", [fmt(spec.format, loss), names])));
    else what = derived(board, "sum", esc(t("Segments in the black add up to {} against {} in the red ({}).", [fmt(spec.format, gain), fmt(spec.format, loss), names])));
  } else {
    const big = parts.reduce((m, x) => (x.v > m.v ? x : m));
    what = fin(cur) && Math.abs(sum - cur) <= 1 // a share only where the segments add up to the Group's figure
      ? derived(board, "share", esc(t("{} is the largest: {} of the Group's figure.", [segmentName(big.s), pctText(big.v / cur)])))
      : esc(t("{} is the largest with {}.", [segmentName(big.s), fmt(spec.format, big.v)]));
  }
  out.so = [movement(board, f, cur ?? sum, prev, prevYear(fy)), what].filter(Boolean).join(" ");
  out.body = { draw: spec.draw, parts: parts.map((x) => ({ key: x.s, label: segmentName(x.s), value: x.v, color: SEGMENT_COLORS[x.s], text: fmt(spec.format, x.v) })) };
}

function tileSites(out, spec, { board, app, fy }) {
  const n = sitesIn(app, app.year), before = fy.i > 0 ? sitesIn(app, fy.start - 1) : null;
  // Plants of the directory without a published joining year are on the map in the present only: at "now" a change on
  // the year before would count them as joined, so it is not given.
  const undated = fy.latest ? (app.data.cities || []).filter((c) => (c.plants || []).some((p) => p.since == null && plantState(p, null) !== "absent")).length : 0;
  out.value = fmt(spec.format, n);
  out.so = undated ? esc(t("{} sites stand on the map in the present only: their plants' year of joining is not published, so no change on the year before is given.", [undated]))
    : before == null ? esc(t("The first fiscal year on the map."))
      : before === n ? esc(t("As many as in {}.", [prevYear(fy)]))
        : derived(board, "change", esc(t(n > before ? "{} more than in {}." : "{} fewer than in {}.", [fmt(spec.format, Math.abs(n - before)), prevYear(fy)])));
}

function tileStaffByArea(out, spec, { board, h, fy }) {
  const f = spec.format;
  const a = staffByArea(h, fy);
  if (!a.parts.length) { out.so = esc(t("The report of this fiscal year states no staff by area.")); return; }
  const big = a.parts.reduce((m, p) => (p.v > m.v ? p : m));
  out.value = fmt(f, big.v);
  out.qual = esc(t(AREA[big.k]));
  out.so = a.sums
    ? derived(board, "share", esc(a.byHeadcount
      ? t("{} of the Group's headcount of {}; the areas stated add up to it.", [pctText(big.v / a.total), fmt(f, a.total)])
      : t("{} of the Group's {}; the areas stated add up to the Group's figure.", [pctText(big.v / a.total), fmt(f, a.total)])))
    : derived(board, "sum", esc(t("The areas stated sum to {}, not the Group's {}: no share is shown.", [fmt(f, a.sum), fmt(f, a.total)])));
}

function tileSustainability(out, spec, { board, fy }) {
  const s = board.data?.sustainability, m = s?.metrics?.[spec.metric];
  if (!m || !Array.isArray(s.years)) { out.so = esc(t("The sustainability statement is not part of this data build.")); return; }
  let k = -1;
  s.years.forEach((y, j) => { if (+String(y).split("/")[0] <= fy.start && fin(m.values?.[j])) k = j; }); // the latest of its years at or before this one
  if (k < 0) { out.so = esc(t("No year of the sustainability statement at or before this fiscal year states the figure.")); return; }
  out.value = fmt(spec.format, m.values[k]) + (m.unit === "t CO2e" ? ` ${t("CO₂e")}` : "");
  out.qual = esc(`${s.years[k]} · ${t(m.confidence || "verified")}`);
  let j = -1;
  for (let q = k - 1; q >= 0; q--) if (fin(m.values[q])) { j = q; break; }
  out.so = movement(board, formatOf(spec.format), m.values[k], j >= 0 ? m.values[j] : null, s.years[j])
    || esc(t("The first year of the statement that states this figure."));
}

// The emissions trading: an ETS calendar year y belongs to fiscal year y.
function tileEts(out, spec, { board, fy }) {
  const y = etsYear(board, fy);
  if (!y) { out.so = esc(t("No year of the emissions trading at or before this fiscal year has verified figures.")); return; }
  const f = formatOf(spec.format), e = board.data.ets, k = y.k;
  const val = (j) => (spec.part === "verified" ? e.verified[j] : spec.part === "allocated" ? e.allocated[j]
    : fin(e.verified[j]) && fin(e.allocated[j]) ? e.verified[j] - e.allocated[j] : null);
  out.value = fmt(spec.format, val(k));
  if (spec.part === "gap") out.derivedKind = "gap";
  out.qual = esc(t("ETS {}", [y.year]));
  const parts = [movement(board, f, val(k), k > 0 ? val(k - 1) : null, k > 0 ? e.years[k - 1] : null)];
  if (y.gap > 0) {
    if (spec.part !== "gap") parts.push(derived(board, "gap", esc(t("{} above the free allocation.", [fmt(spec.format, y.gap)]))));
    if (y.streak >= 2) parts.push(derived(board, "streak", esc(t("{} years in a row above the free allocation.", [y.streak]))));
  } else if (y.gap < 0 && spec.part !== "gap") parts.push(derived(board, "gap", esc(t("{} below the free allocation.", [fmt(spec.format, -y.gap)]))));
  out.so = parts.filter(Boolean).join(" ") || NO_FIGURE();
}

/** The cost of the gap: the ETS year's gap (verified minus freely allocated) at the average allowance price of the fiscal year of the same
 *  name — derived, an estimate of covering it at auction prices, not a booked figure. A year before the auctions (2012) has no price: a dash. */
function tileEtsCost(out, spec, { board, fy }) {
  const y = etsYear(board, fy);
  if (!y) { out.so = esc(t("No year of the emissions trading at or before this fiscal year has verified figures.")); return; }
  const price = board.data?.market?.eua_price;
  const x = price ? fyValue(price, { ...fy, start: y.year }) : { value: null };
  if (!fin(x.value)) { out.so = esc(t("No allowance price for the year of this figure: the auctions start in 2012.")); return; }
  out.value = fmt(spec.format, (y.gap * x.value) / 1e6);
  out.derivedKind = "gap_cost";
  out.qual = esc(t("ETS {}", [y.year]));
  out.so = derived(board, "gap_cost", esc(t("{} at {} a tonne.", [fmt("t", Math.abs(y.gap)), fmt("eur_t", x.value)])))
    + (y.gap < 0 ? ` ${esc(t("The free allocation was above the verified emissions: a negative figure is a surplus."))}` : "");
}

function tileGuidance(out, spec, { board, h, fy }) {
  const g = (board.data?.guidance?.rows || []).find((r) => r.fy === fy.years[fy.i]);
  if (!g) { out.so = esc(t("No forecast of the operating result for this fiscal year was read in a press release.")); return; }
  out.value = `${fmt("eurm", g.low)} – ${fmt("eurm", g.high)}`;
  out.qual = esc(t("forecast of {}", [dateLabel(g.as_of)]));
  const v = seriesOf(h, "operating_result", "group")?.[fy.i] ?? null;
  if (!fin(v)) { out.so = esc(t("The operating result of this fiscal year is not published, so no comparison is given.")); return; }
  const at = v < g.low ? t("below the low end of the range by {}", [fmt("eurm", g.low - v)]) : v > g.high ? t("above the high end of the range by {}", [fmt("eurm", v - g.high)]) : t("inside the range");
  out.so = derived(board, "guidance_position", esc(t("Reported operating result {}: {}.", [fmt("eurm", v), at])));
}

function tileTopEmitter(out, spec, { app, board, fy }) {
  const y = etsYear(board, fy);
  if (!y) { out.so = esc(t("No year of the emissions trading at or before this fiscal year has verified figures.")); return; }
  let best = null, n = 0;
  for (const s of board.data.ets.sites || []) {
    const v = s.verified?.[y.year] ?? null;
    if (!fin(v)) continue;
    n++;
    if (!best || v > best.v) best = { s, v };
  }
  if (!best) { out.so = esc(t("No site has a verified figure for this ETS year.")); return; }
  const city = app.cityById.get(best.s.id);
  out.value = fmt(spec.format, best.v);
  out.qual = esc(city ? cityName(city) : best.s.id);
  out.so = derived(board, "rank", esc(t("The largest of {} sites with a verified figure in ETS {}.", [n, y.year])));
}

function tileEvents(out, spec, ctx) {
  const n = plantEvents(ctx.h, spec.part, ctx.fy).reduce((a, e) => a + e.plants.length, 0);
  const joins = spec.part === "joins", fy = ctx.fy.fy;
  out.value = fmt(spec.format, n);
  out.so = esc(n === 0 ? (joins ? t("No plant joined the Group in this fiscal year.") : t("No plant closed in this fiscal year."))
    : n === 1 ? (joins ? t("1 plant joined the Group in {}.", [fy]) : t("1 plant closed in {}.", [fy]))
      : (joins ? t("{} plants joined the Group in {}.", [n, fy]) : t("{} plants closed in {}.", [n, fy])));
}

// A count that does not follow the year: the tile names the date it is as of.
function tileCount(out, spec, { board }) {
  const d = board.data || {};
  if (spec.what === "entities") {
    const lists = [...(d.entities?.lists || [])].filter((x) => fin(x.count)).sort((a, b) => String(b.as_of).localeCompare(String(a.as_of)));
    if (!lists.length) { out.so = NO_FIGURE(); return; }
    out.value = fmt(spec.format, lists[0].count);
    out.qual = esc(t("as of {}", [dateLabel(lists[0].as_of)]));
    out.so = esc(lists[1] ? t("{} a year earlier.", [fmt(spec.format, lists[1].count)]) : t("The count does not follow the fiscal year."));
  } else if (spec.what === "brands") {
    const divs = (d.brands?.by_division || []).filter((x) => fin(x.count) && x.count > 0);
    if (!fin(d.brands?.count)) { out.so = NO_FIGURE(); return; }
    out.value = fmt(spec.format, d.brands.count);
    out.qual = esc(t("as published"));
    out.so = divs.length ? esc(t("In {} divisions; {} has the most ({}).", [divs.length, bi(divs.reduce((m, x) => (x.count > m.count ? x : m), divs[0]), "name"), fmt(spec.format, Math.max(...divs.map((x) => x.count)))]))
      : esc(t("The count does not follow the fiscal year."));
  }
}

function tileMarket(out, spec, { board, fy }) {
  const s = board.data?.market?.[spec.series];
  if (!s?.points?.length) { out.so = esc(t("This market series is not part of this data build.")); return; }
  const f = formatOf(spec.format), prevFy = prevYear(fy);
  if (spec.agg === "fy_average") {
    const x = fyValue(s, fy);
    if (!fin(x.value)) { out.so = esc(t("No point of the series within this fiscal year.")); return; }
    out.value = fmt(spec.format, x.value);
    if (s.frequency === "monthly") { out.derivedKind = "fiscal_year_average"; out.qual = esc(t("average of {} monthly points", [x.n])); }
    else out.qual = esc(periodLabel(x.period));
    out.so = movement(board, f, x.value, prevFy ? fyValue(s, { ...fy, start: fy.start - 1 }).value : null, prevFy)
      || esc(t("No point of the series within the previous fiscal year, so no change is given."));
  } else {
    const pts = pointsIn(s, fy);
    if (!pts.length) { out.so = esc(t("No point of the series within this fiscal year.")); return; }
    out.value = fmt(spec.format, pts.at(-1)[1]);
    out.qual = esc(t("latest: {}", [periodLabel(pts.at(-1)[0])]));
    out.so = pts.length > 1 ? movement(board, f, pts.at(-1)[1], pts.at(-2)[1], periodLabel(pts.at(-2)[0])) : esc(t("The only point of the series within this fiscal year."));
  }
}

// The EU sugar balance: production, consumption and ending stocks of the latest marketing year within the fiscal year
// (the file's unit is 1,000 t white sugar equivalent).
function tileEuBalance(out, spec, { board, fy }) {
  const b = board.data?.market?.eu_balance;
  const rows = [["production", "Production"], ["consumption", "Consumption"], ["ending_stocks", "Ending stocks"]]
    .map(([k, name]) => { const pts = pointsIn(b?.[k], fy); return { label: t(name), v: pts.length ? pts.at(-1)[1] : null, year: pts.length ? String(pts.at(-1)[0]) : "" }; });
  if (!rows.some((r) => fin(r.v))) { out.so = esc(t("No EU sugar balance for this fiscal year.")); return; }
  const mt = (v) => (fin(v) ? t("{} Mt", [nf(v / 1000, 1)]) : "–");
  out.wide = true;
  out.value = mt(rows[0].v);
  out.qual = esc(t("EU production, {}", [rows[0].year]));
  out.body = { balance: rows.map((r) => ({ label: r.label, text: mt(r.v) })) };
  out.so = fin(rows[2].v) && fin(rows[1].v) && rows[1].v > 0
    ? derived(board, "share", esc(t("Ending stocks cover {} of consumption.", [pctText(rows[2].v / rows[1].v)])))
    : esc(t("No stock figure against a consumption figure, so no share is shown."));
}

const EVAL = {
  series: tileSeries, series_alt: tileSeriesAlt, interim: tileInterim, segments: tileSegments, sites_in_year: tileSites,
  staff_by_area: tileStaffByArea, sustainability: tileSustainability, ets: tileEts, top_emitter: tileTopEmitter,
  events_in_year: tileEvents, count: tileCount, market: tileMarket, eu_balance: tileEuBalance, ets_cost: tileEtsCost, guidance: tileGuidance,
};

/** The tile a spec of board.json gives in the fiscal year of ctx ({app, board, h, fy}). */
export function evaluateTile(spec, ctx) {
  const out = { spec, value: "–", derivedKind: null, qual: "", so: "", wide: false, body: null };
  try { EVAL[spec.kind]?.(out, spec, ctx); } catch (err) { console.error(`tile "${spec.id}" failed`, err); out.so = esc(t("This figure could not be computed.")); }
  return out;
}

// Whose figure a tile shows: the Group's own (its reports, directory and lists), a third party's (the EU registers, markets), or a mix.
const ORIGIN = { ets: "external", ets_cost: "external", top_emitter: "external", market: "external", eu_balance: "external", events_in_year: "mixed" };
export const tileOrigin = (kind) => ORIGIN[kind] || "group";

/** A tile as it stands in the dashboard. The figure carries data-derived (with the tag and the formula as its title) when it is derived. */
export function tileHtml(x, board) {
  const note = bi(x.spec, "note");
  const title = x.derivedKind ? derivedTitle(board, x.derivedKind) : note;
  return `<div class="bd-tile${x.wide ? " bd-wide" : ""}" data-kind="${esc(x.spec.kind)}" data-tile="${esc(x.spec.id)}"${x.spec.show ? ` data-show="${esc(x.spec.show)}"` : ""}>
    ${biMarked(x.spec, "label", "span", "k")}<span class="bd-or">${originBadge(tileOrigin(x.spec.kind), { size: 13 })}</span>
    <b class="v"${x.derivedKind ? ` data-derived="${esc(x.derivedKind)}" title="${esc(title)}"` : title ? ` title="${esc(title)}"` : ""}>${esc(x.value)}${x.derivedKind ? derivedTag(x.derivedKind) : ""}</b>
    ${x.qual ? `<span class="q">${x.qual}</span>` : ""}
    <p class="s">${x.so}</p>
    ${note ? biMarked(x.spec, "note", "p", "n") : ""}
    ${x.body ? `<div class="bd-tilebody"></div>` : ""}
  </div>`;
}

// The bars of a wide tile: a share bar where every published segment is above zero, else a diverging bar list.
function wireBody(host, body) {
  if (body.parts) {
    if (body.draw === "share_bar" && body.parts.every((p) => p.value > 0)) shareBar(host, { parts: body.parts });
    else barList(host, { rows: body.parts, diverging: true, compact: true });
  } else if (body.balance) {
    host.innerHTML = `<table class="bd-kv"><tbody>${body.balance.map((r) => `<tr><th scope="row">${esc(r.label)}</th><td>${esc(r.text)}</td></tr>`).join("")}</tbody></table>`;
  }
}

/** The section of the six tiles, drawn again on every "year" event — in place, so the scroll and the keyboard focus stay. */
export function renderTiles(main, D) {
  const body = section(main, { title: t("The fiscal year in figures") });
  body.parentElement.dataset.bd = "tiles";
  body.appendChild(live(D, (host) => {
    const ctx = { app: D.app, board: D.board, h: D.app.data.history, fy: D.fy(), role: D.role };
    const tiles = D.role.tiles.map((spec) => evaluateTile(spec, ctx));
    host.innerHTML = `<div class="bd-tiles">${tiles.map((x) => tileHtml(x, D.board)).join("")}</div>`;
    for (const el of host.querySelectorAll(".bd-tilebody")) {
      const x = tiles.find((t) => t.spec.id === el.closest(".bd-tile").dataset.tile);
      if (x?.body) wireBody(el, x.body);
    }
  }));
}
