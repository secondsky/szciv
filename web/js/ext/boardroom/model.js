// What a dashboard reads: the fiscal year the map shows, the formats of the tile figures, and the small calculations
// every part shares (a change on the previous year, the ETS year that belongs to a fiscal year, the market points
// within one). Values are read when a figure is drawn — the year changes under an open dashboard.
//
// Rules of the feature (docs/DATA_CONTRACTS.md, "board.json"): a figure a source does not publish is a dash, never 0;
// a change is computed only from two published values; every figure computed here is derived and carries its mark.
import { compact, decimal, eurM, pct } from "../../format.js";
import { bi, isDe, nf, t } from "../../i18n.js";
import { esc, fin } from "../advisors/core/util.js";
import { fyOfEvent } from "../../ui/timeTravel.js";

export const SEGMENTS = ["sugar", "special", "cropenergies", "starch", "fruit"];
export const SEGMENT_COLORS = { sugar: "#6ea0ec", special: "#5fd0cc", cropenergies: "#62c58a", starch: "#ecc45a", fruit: "#8f9cec" };
const NB = "\u00a0"; // keeps a number and its unit on one line
const MINUS = "\u2212";

/** The fiscal year the map shows, or another one by its start year: {fy: "2005/06", start: 2005, i: its place in history.json, latest: true at "now"}. */
export function fiscal(app, year = app.year) {
  const years = app.data.history?.years || [];
  const fy = year == null ? years.at(-1) : `${year}/${String(year + 1).slice(-2)}`; // null = the latest year
  return { fy, start: +String(fy).split("/")[0], i: Math.max(0, years.indexOf(fy)), latest: year == null, years };
}

// --- formats --------------------------------------------------------------------------------------------------------
// The tile formats of board.json. v: the figure; d: a signed difference in the same unit.
const sgn = (v, f) => (fin(v) ? `${v > 0 ? "+" : v < 0 ? MINUS : ""}${f(Math.abs(v))}` : "–");
const money2 = (v) => (fin(v) ? `${v < 0 ? MINUS : ""}€${decimal(Math.abs(v).toFixed(2))}` : "–"); // a per-share figure has its two decimals, a published zero included
const perTonne = (v) => (isDe() ? `${nf(v)}${NB}€/t` : `€${nf(v)}/t`);
export const FORMATS = {
  int: { v: (v) => nf(v), d: (v) => sgn(v, nf) },
  num1: { v: (v) => nf(v, 1), d: (v) => sgn(v, (a) => nf(a, 1)) },
  num2: { v: (v) => nf(v, 2), d: (v) => sgn(v, (a) => nf(a, 2)) },
  // a difference carries its sign like every other format here: +750 Mio. € is a rise, not a level
  eurm: { v: (v) => eurM(v), d: (v) => sgn(v, (a) => eurM(a)) },
  eur2: { v: (v) => money2(v), d: (v) => sgn(v, (a) => money2(a)) },
  pct1: { v: (v) => pct(v, 1), d: () => "–" }, // the figure is a change itself
  mt: { v: (v) => `${nf(v / 1e6, 2)}${NB}${t("Mt")}`, d: (v) => sgn(v, (a) => `${nf(a / 1e6, 2)}${NB}${t("Mt")}`) },
  m3: { v: (v) => `${nf(v, 1)}${NB}${t("million m³")}`, d: (v) => sgn(v, (a) => `${nf(a, 1)}${NB}${t("million m³")}`) },
  t: { v: (v) => `${compact(v)}${NB}t`, d: (v) => sgn(v, (a) => `${compact(a)}${NB}t`) },
  eur_t: { v: (v) => perTonne(v), d: (v) => sgn(v, perTonne) },
  cents_lb: { v: (v) => `${nf(v, 1)}${NB}¢/lb`, d: (v) => sgn(v, (a) => `${nf(a, 1)}${NB}¢/lb`) },
  days: { v: (v) => `${nf(v)}${NB}${t("days")}`, d: (v) => sgn(v, (a) => `${nf(a)}${NB}${t("days")}`) },
  ha: { v: (v) => `${nf(v)}${NB}ha`, d: (v) => sgn(v, (a) => `${nf(a)}${NB}ha`) },
};
export const formatOf = (name) => FORMATS[name] || FORMATS.num2;
export const fmt = (name, v) => formatOf(name).v(fin(v) ? v : null);

/** A signed percentage the way the rules write it: +12.3 % / −4.5 % / –. */
export const signedPct = (x, d = 1) => (fin(x) ? `${x > 0 ? "+" : x < 0 ? MINUS : ""}${nf(Math.abs(x * 100), d)}${NB}%` : "–");
/** A share as a percentage: 22.9 % / –. */
export const pctText = (x, d = 1) => (fin(x) ? `${nf(x * 100, d)}${NB}%` : "–");

/** The change on the previous year: a percentage over a positive base, else the difference in the unit; null without two published values. */
export function change(f, cur, prev) {
  if (!fin(cur) || !fin(prev)) return null;
  return prev > 0 ? signedPct((cur - prev) / prev) : f.d(cur - prev);
}

// --- marks ----------------------------------------------------------------------------------------------------------
/** The row of board.json → derived that names a formula, in the interface language. */
export const derivedRow = (board, kind) => board?.derived?.find((d) => d.kind === kind) || {};
/** What names a derived figure's formula: the formula in words, else its name, else a word that sends to the Almanac. */
export const derivedTitle = (board, kind) => bi(derivedRow(board, kind), "formula") || bi(derivedRow(board, kind), "name")
  || t("Computed from published figures; the formula stands in the Almanac.");
/** The visible tag of a derived figure. */
export const derivedTag = (kind) => `<span class="bd-tag" data-derived-kind="${esc(kind)}">${esc(t("derived"))}</span>`;
/** A derived figure: the element carries data-derived = the formula's kind, the tag, and the formula as its title. html is trusted markup. */
export const derived = (board, kind, html) => `<span class="bd-d" data-derived="${esc(kind)}" title="${esc(derivedTitle(board, kind))}">${html}${derivedTag(kind)}</span>`;
/** A modelled figure of the what-if. html is trusted markup. */
export const modelled = (html) => `<span class="bd-m" data-modelled="true" title="${esc(t("Modelled: computed from the bases and the assumptions printed beside it — a sensitivity, not a forecast."))}">${html}<span class="bd-tag bd-tag-m">${esc(t("modelled"))}</span></span>`;

/** A text of the data in the interface language, marked as English when only the English one exists. */
export function biMarked(row, key, tag = "span", cls = "") {
  const text = esc(bi(row, key));
  if (!text) return "";
  const missing = isDe() && !row?.[`${key}_de`];
  return `<${tag}${cls ? ` class="${cls}"` : ""}${missing ? ' lang="en"' : ""}>${text}</${tag}>`;
}

// --- history --------------------------------------------------------------------------------------------------------
/** A series of history.json at a scope: the Group's (series.name.group), or a segment's own (segments.<segment>.name). */
export const seriesOf = (h, name, scope) => (scope && scope !== "group" && h?.segments?.[scope]?.[name])
  || h?.series?.[name]?.[scope && h.series[name]?.[scope] ? scope : Object.keys(h.series[name] || {})[0]] || null;
export const segOf = (h, seg, metric, i) => h?.segments?.[seg]?.[metric]?.[i] ?? null;
export const seriesLabel = (h, name) => (isDe() ? h?.labels?.[name]?.[1] : h?.labels?.[name]?.[0]) || name;

/** The highest or lowest of the last ten published years at or before index i, and since when — a derived figure (extreme_since). */
export function extremeSince(board, years, arr, i) {
  const v = arr?.[i];
  if (!fin(v)) return null;
  const win = [];
  for (let k = i; k >= 0 && win.length < 10; k--) if (fin(arr[k])) win.push(k);
  if (win.length < 10) return null;
  const others = win.filter((k) => k !== i);
  const high = others.every((k) => arr[k] <= v), low = others.every((k) => arr[k] >= v);
  if (high === low) return null; // neither, or all ten alike
  let since = null;
  for (let k = i - 1; k >= 0; k--) if (fin(arr[k]) && (high ? arr[k] >= v : arr[k] <= v)) { since = years[k]; break; }
  const text = high
    ? (since ? t("; the highest of the last ten published years, none higher since {}.", [since]) : t("; the highest of the last ten published years and of every year published before."))
    : (since ? t("; the lowest of the last ten published years, none lower since {}.", [since]) : t("; the lowest of the last ten published years and of every year published before."));
  return derived(board, "extreme_since", esc(text));
}

/** "+12.3 % on 2024/25": the movement on a published value, as a derived figure (change). */
export function movement(board, f, cur, prev, prevLabel, samePeriod = false) {
  const txt = change(f, cur, prev);
  if (txt == null) return null;
  return derived(board, "change", `${esc(txt)} ${esc(samePeriod ? t("on {}, same period", [prevLabel]) : t("on {}", [prevLabel]))}`);
}

// --- events ---------------------------------------------------------------------------------------------------------
/** The dated events of a fiscal year by the owner's year rule (ui/timeTravel.js fyOfEvent); at "now" those of the years after the last. */
export function eventsOf(h, fy, filter = () => true) {
  const last = +String(fy.years.at(-1)).split("/")[0];
  return (h?.events || []).filter((e) => e.year != null && filter(e)
    && (fyOfEvent(e) === fy.start || (fy.latest && fyOfEvent(e) > last)));
}
/** The joins or closes events of a fiscal year: the plants that joined or closed. */
export const plantEvents = (h, kind, fy) => eventsOf(h, fy, (e) => e.scope === "sites" && e.kind === kind && e.plants?.length);

// --- the emissions trading ------------------------------------------------------------------------------------------
/** The ETS calendar year a fiscal year reads: an ETS year y belongs to fiscal year y; the latest with verified figures at or before its start year. */
export function etsYear(board, fy) {
  const e = board?.data?.ets;
  if (!Array.isArray(e?.years)) return null;
  let k = -1;
  e.years.forEach((y, j) => { if (+y <= fy.start && fin(e.verified[j]) && fin(e.allocated[j])) k = j; });
  if (k < 0) return null;
  let streak = 0; // years in a row, this one included, with verified emissions above the free allocation
  for (let j = k; j >= 0 && fin(e.verified[j]) && fin(e.allocated[j]) && e.verified[j] > e.allocated[j]; j--) streak++;
  return { year: +e.years[k], k, verified: e.verified[k], allocated: e.allocated[k], gap: e.verified[k] - e.allocated[k], streak };
}

// --- the market -----------------------------------------------------------------------------------------------------
const fyOfPeriod = (p) => {
  const s = String(p);
  if (s.includes("/")) return +s.split("/")[0];
  const m = /^(\d{4})-(\d{2})/.exec(s);
  return m ? +m[1] - (+m[2] < 3 ? 1 : 0) : null; // a month before March lies in the fiscal year that started the year before
};
/** The points of a market series within a fiscal year, in the file's order. */
export const pointsIn = (series, fy) => (series?.points || []).filter((p) => fin(p[1]) && fyOfPeriod(p[0]) === fy.start);
/** The fiscal year's value of a market series: a monthly series' average (derived), or the point that names the year. */
export function fyValue(series, fy) {
  const pts = pointsIn(series, fy);
  if (!pts.length) return { value: null, n: 0 };
  if (series.frequency === "monthly") return { value: pts.reduce((a, p) => a + p[1], 0) / pts.length, n: pts.length };
  return { value: pts.at(-1)[1], n: pts.length, period: pts.at(-1)[0] };
}
const MONTHS = { en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."] };
const MONTHS_LONG = { en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"] };
/** A monthly period ("2026-02") as "Feb 2026" / "Feb. 2026"; a marketing year as it is written. */
export function periodLabel(p) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(p));
  return m ? `${MONTHS[isDe() ? "de" : "en"][+m[2] - 1]} ${m[1]}` : String(p);
}
/** An ISO date ("2026-02-28") as "28 February 2026" / "28. Februar 2026". */
export function dateLabel(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) return String(iso);
  const lang = isDe() ? "de" : "en";
  return `${+m[3]}${lang === "de" ? "." : ""} ${MONTHS_LONG[lang][+m[2] - 1]} ${m[1]}`;
}

/** The staff by area of a fiscal year: the parts in a fixed order, their sum, and whether it is the Group's figure (± 1). */
export function staffByArea(h, fy) {
  const a = h?.staff_by_area?.[fy.fy] || {};
  const order = ["germany", "austria", "eastern_europe", "other_eu", "other_countries", "abroad"];
  const parts = order.filter((k) => fin(a[k])).map((k) => ({ k, v: a[k] }));
  const twice = fin(a.abroad) && fin(a.other_countries); // two names of one region ("outside the EU")
  const counted = twice && a.abroad === a.other_countries ? parts.filter((p) => p.k !== "other_countries") : parts;
  // The parts are the Group's headcount by area: they are compared with the headcount the report prints (where it
  // does), and only where it prints none with the employees series.
  const total = fin(h?.staff_headcount?.[fy.fy]) ? h.staff_headcount[fy.fy] : h?.series?.employees?.group?.[fy.i] ?? null;
  const sum = counted.reduce((s, p) => s + p.v, 0);
  return { parts, sum, total, byHeadcount: fin(h?.staff_headcount?.[fy.fy]), sums: counted.length > 0 && fin(total) && !(twice && a.abroad !== a.other_countries) && Math.abs(sum - total) <= 1 };
}

/** A list of source addresses with one address per host, in the order met (http(s) only). */
export function byHost(urls) {
  const seen = new Set(), out = [];
  for (const u of urls || []) {
    if (!/^https?:\/\//i.test(String(u ?? ""))) continue;
    let host = "";
    try { host = new URL(u).host.replace(/^www\./, ""); } catch { /* not an address */ }
    if (seen.has(host)) continue;
    seen.add(host);
    out.push(u);
  }
  return out;
}
