// The alerts of a role (board.json → roles[].alerts): one evaluator per alert id, by the contract's table and the
// parameters of board.json → alerts.<id>.params. An evaluator returns the values its sentence names — one object per
// firing, none when it does not fire; an alert that does not fire is not shown. The sentence is the file's, with its
// named placeholders filled: {fy} as 2025/26, {year} as 2025, values with their unit; a value computed here carries
// the derived mark where it stands.
import { section } from "../advisors/core/view.js";
import { live } from "../advisors/views/common.js";
import { esc, fin } from "../advisors/core/util.js";
import { bi, t, nf } from "../../i18n.js";
import { decimal } from "../../format.js";
import { segmentName } from "../../ui/site.js";
import { SEGMENTS, biMarked, derived, etsYear, eventsOf, fmt, fyValue, pctText, plantEvents, segOf, seriesOf, signedPct } from "./model.js";

const money2 = (v) => `${v < 0 ? "−" : ""}€${decimal(Math.abs(v).toFixed(2))}`; // two decimals, a trailing zero included: €0,20, not €0,2
const days = (v) => `${nf(v)} ${t("days")}`;
const pctOf = (v) => pctText(v / 100); // a figure the file states in percent
const median = (sorted) => (sorted.length ? (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2 : null);
/** A fall of at least `min` (a share) on the previous year: from two published values, over a positive base. */
function down(arr, fy, min) {
  const v = arr?.[fy.i], prev = fy.i > 0 ? arr?.[fy.i - 1] : null;
  if (!fin(v) || !fin(prev) || prev <= 0) return [];
  const ch = (v - prev) / prev;
  return ch <= -min ? [{ change: signedPct(ch) }] : [];
}
const plants = (h, kind, fy) => { const n = plantEvents(h, kind, fy).reduce((a, e) => a + e.plants.length, 0); return n ? [{ n: nf(n) }] : []; };
/** A figure of the sustainability statement as a fiscal year reads it: the latest of its years at or before the fiscal year. */
function stated(board, metric, fy) {
  const s = board.data?.sustainability, m = s?.metrics?.[metric];
  let v = null;
  s?.years?.forEach((y, j) => { if (+String(y).split("/")[0] <= fy.start && fin(m?.values?.[j])) v = m.values[j]; });
  return v;
}
const group = (h, name) => seriesOf(h, name);
const staffOf = (h, s) => h?.segments?.[s]?.employees || null;

const EVAL = {
  // The losses of a segment are read on its operating EBITDA — the figure the segment tiles show.
  sugar_segment_loss: ({ h, fy }) => { const v = segOf(h, "sugar", "operating_ebitda", fy.i); return fin(v) && v < 0 ? [{ value: fmt("eurm", v) }] : []; },
  any_segment_loss: ({ h, fy }) => SEGMENTS.flatMap((s) => { const v = segOf(h, s, "operating_ebitda", fy.i); return fin(v) && v < 0 ? [{ segment: segmentName(s), value: fmt("eurm", v) }] : []; }),
  net_loss: ({ h, fy }) => { const v = group(h, "net_result")?.[fy.i]; return fin(v) && v < 0 ? [{ value: fmt("eurm", v) }] : []; },
  dividend_suspended: ({ h, fy }) => {
    const a = group(h, "dividend"), v = a?.[fy.i], prev = fy.i > 0 ? a?.[fy.i - 1] : null;
    return v === 0 && fin(prev) && prev > 0 ? [{ prev: money2(prev) }] : []; // a published zero after a dividend
  },
  revenues_down_10: ({ h, fy, p }) => down(group(h, "revenues"), fy, p.min ?? 0.1),
  capex_above_cash_flow: ({ h, fy }) => {
    const capex = group(h, "capex")?.[fy.i], cash = group(h, "cash_flow_operating")?.[fy.i] ?? group(h, "cash_flow")?.[fy.i];
    return fin(capex) && fin(cash) && capex > cash ? [{ capex: fmt("eurm", capex), cash: fmt("eurm", cash) }] : [];
  },
  roce_below_5: ({ h, fy, p }) => { const v = group(h, "roce")?.[fy.i]; return fin(v) && v < (p.max ?? 5) ? [{ value: pctOf(v) }] : []; },
  beet_area_down_10: ({ h, fy, p }) => down(group(h, "beet_area"), fy, p.min ?? 0.1),
  campaign_short_10: ({ h, fy, p }) => {
    const a = group(h, "campaign_days"), v = a?.[fy.i], n = p.years ?? 10;
    if (!fin(v)) return [];
    const before = [];
    for (let k = fy.i - 1; k >= 0 && before.length < n; k--) if (fin(a[k])) before.push(a[k]); // the previous ten published years
    if (before.length < n) return [];
    const med = median(before.sort((x, y) => x - y));
    return v < med ? [{ value: days(v), median: days(med) }] : [];
  },
  ets_gap_above_1mt: ({ board, fy, p }) => { const y = etsYear(board, fy); return y && y.gap >= (p.min_t ?? 1e6) ? [{ year: String(y.year), gap: fmt("t", y.gap) }] : []; },
  plants_closed: ({ h, fy }) => plants(h, "closes", fy),
  plants_joined: ({ h, fy }) => plants(h, "joins", fy),
  ets_streak_5: ({ board, fy, p }) => { const y = etsYear(board, fy); return y && y.streak >= (p.min_years ?? 5) ? [{ year: String(y.year), n: nf(y.streak) }] : []; },
  allocation_down_20_5y: ({ board, fy, p }) => {
    const y = etsYear(board, fy);
    if (!y) return [];
    const j = y.k - (p.years ?? 5), from = board.data.ets.allocated[j], to = board.data.ets.allocated[y.k];
    return j >= 0 && fin(from) && fin(to) && from > 0 && (from - to) / from >= (p.min ?? 0.2)
      ? [{ year: String(y.year), from: fmt("t", from), to: fmt("t", to), change: signedPct((to - from) / from) }] : [];
  },
  fossil_share_80: ({ board, fy, p }) => { const v = stated(board, "share_of_fossil_sources_in_total_energy_consumption", fy); return fin(v) && v > (p.max ?? 80) ? [{ value: pctOf(v) }] : []; },
  headcount_down_3: ({ h, fy, p }) => down(group(h, "employees"), fy, p.min ?? 0.03),
  segment_headcount_down_10: ({ h, fy, p }) => SEGMENTS.flatMap((s) => down(staffOf(h, s), fy, p.min ?? 0.1).map((a) => ({ segment: segmentName(s), ...a }))),
  restructuring_2019: ({ h, fy, p }) => {
    const dates = new Set(p.dates || []);
    const n = eventsOf(h, fy, (e) => dates.has(e.date)).length; // the owner's year rule places the dated announcements
    return n ? [{ n: nf(n) }] : [];
  },
  price_moved_30: ({ board, fy, p }) => {
    const s = board.data?.market?.eu_white_sugar_price;
    const v = fyValue(s, fy).value, prev = fy.i > 0 ? fyValue(s, { ...fy, start: fy.start - 1 }).value : null;
    if (!fin(v) || !fin(prev) || prev <= 0) return [];
    const ch = (v - prev) / prev;
    return Math.abs(ch) >= (p.min ?? 0.3) ? [{ change: signedPct(ch) }] : [];
  },
  price_below_reference: ({ board, fy }) => {
    const v = fyValue(board.data?.market?.eu_white_sugar_price, fy).value, ref = fyValue(board.data?.market?.eu_white_reference_price, fy).value;
    return fin(v) && fin(ref) && v < ref ? [{ value: fmt("eur_t", v), ref: fmt("eur_t", ref) }] : [];
  },
  stocks_low_10: ({ board, fy, p }) => {
    const b = board.data?.market?.eu_balance, s = fyValue(b?.ending_stocks, fy).value, c = fyValue(b?.consumption, fy).value;
    if (!fin(s) || !fin(c) || c <= 0) return [];
    return s / c <= (p.max_share ?? 0.1) ? [{ year: String(fy.start), share: pctText(s / c) }] : [];
  },
};

// The placeholders whose value is computed here, and the formula it comes from (board.json → derived).
const DERIVED = { change: "change", share: "share", median: "median", gap: "gap" };
const DERIVED_OF = { ets_streak_5: { n: "streak" }, price_below_reference: { value: "fiscal_year_average" } };

/** The file's sentence with its named placeholders filled: {fy} as 2025/26, {year} as 2025, a value with its unit — and the derived mark where the value is computed here. */
function sentence(board, id, args, fy) {
  const kind = { ...DERIVED, ...(DERIVED_OF[id] || {}) };
  return esc(bi(board.alerts?.[id] || {}, "text")).replace(/\{(\w+)\}/g, (m, k) => {
    const v = k === "fy" ? fy.fy : k === "year" ? args.year ?? String(fy.start) : args[k] ?? "–";
    return kind[k] ? derived(board, kind[k], esc(v)) : esc(v);
  });
}

/** The alerts of a role that fire in the fiscal year of ctx ({app, board, h, fy}): [{id, args, text}] in the role's order, one per args object. */
export function evaluateAlerts(role, ctx) {
  const out = [];
  for (const id of role.alerts || []) {
    let fired = [];
    try { fired = EVAL[id]?.({ ...ctx, p: ctx.board.alerts?.[id]?.params || {} }) || []; } catch (err) { console.error(`alert "${id}" failed`, err); }
    for (const args of fired) out.push({ id, args, text: sentence(ctx.board, id, args, ctx.fy) });
  }
  return out;
}

/** An alert as it stands: its sentence, and the rule it fired on under a details (open when it was open before a year change). */
export function alertHtml(a, board, open = new Set()) {
  const def = board.alerts?.[a.id] || {};
  return `<li class="bd-alert" data-alert="${esc(a.id)}">
    <p class="bd-alert-t"><span class="bd-mark" aria-hidden="true">!</span><span class="bd-alert-x">${a.text}</span></p>
    <details class="bd-rule"${open.has(a.id) ? " open" : ""}><summary data-key="${esc(a.id)}">${esc(t("Rule"))}</summary>${biMarked(def, "rule", "p", "bd-rule-t") || `<p class="bd-rule-t">${esc(t("The file states no rule for this alert."))}</p>`}</details>
  </li>`;
}

/** The section of the role's alerts for the fiscal year, drawn again on every "year" event; a year without one says so. */
export function renderAlerts(main, D) {
  const body = section(main, { title: t("Alerts") });
  body.parentElement.dataset.bd = "alerts";
  // The rules a reader opened stay open when the year changes and the section is drawn again: the toggle events are
  // kept as they come (details do not bubble them), because the old markup is gone before the new one is built.
  const open = new Set();
  body.addEventListener("toggle", (e) => {
    const k = e.target.querySelector("summary[data-key]")?.dataset.key;
    if (k) (e.target.open ? open.add(k) : open.delete(k));
  }, true);
  body.appendChild(live(D, (host) => {
    const fired = evaluateAlerts(D.role, { app: D.app, board: D.board, h: D.app.data.history, fy: D.fy() });
    host.innerHTML = fired.length
      ? `<ul class="bd-alerts">${fired.map((a) => alertHtml(a, D.board, open)).join("")}</ul>`
      : `<p class="bd-empty">${esc(t("No alert fires for fiscal year {}.", [D.fy().fy]))}</p>`;
  }));
}
