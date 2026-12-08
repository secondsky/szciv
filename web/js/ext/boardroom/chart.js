// The chart of the role's series over the fiscal years (the advisors' seriesChart), the selected year marked; a click
// travels. For the sources `ets` and `market` the x axis is the fiscal year too: an ETS calendar year y is fiscal year
// y; a monthly market series shows each fiscal year's average of its points (derived), a dash where a year has none.
// Series of different units never share an axis: the chart is drawn once per unit.
import { seriesChart } from "../advisors/core/series.js";
import { section } from "../advisors/core/view.js";
import { el, esc, fin } from "../advisors/core/util.js";
import { eurMUnit } from "../../format.js";
import { bi, t, nf } from "../../i18n.js";
import { segmentName } from "../../ui/site.js";
import { SEGMENT_COLORS, derivedTag, derivedTitle, etsYear, fyValue, seriesLabel, seriesOf } from "./model.js";

const PALETTE = ["#ecd08e", "#7fb8e8", "#f0a080", "#8fd18a", "#c9a0e0", "#f3d56b", "#7fcfc6", "#e79bb8"];
// How a unit reads on the axis: digits, a scale (t → million t), and the unit's name where a figure needs it.
const UNITS = {
  "EURm": { d: 0, name: () => eurMUnit() }, persons: { d: 0 }, t: { d: 1, scale: 1e-6, name: () => t("Mt") }, days: { d: 0, name: () => t("days") },
  "million m3": { d: 1, name: () => t("million m³") }, "t/ha": { d: 1 }, "%": { d: 1 }, EUR: { d: 2, name: () => t("€") },
  "EUR/t": { d: 0, name: () => t("€/t") }, "EUR/t beet": { d: 0, name: () => t("€/t") }, "US cents/lb": { d: 0, name: () => t("US cents/lb") },
};
const unit = (u) => UNITS[u] || { d: 1 };
const colorFor = (scope, k) => SEGMENT_COLORS[scope] || PALETTE[k % PALETTE.length];
const travelTo = (D, i, years) => D.travel(+String(years[i]).split("/")[0].split("-")[0]);

/** The charts of a role: [{years, selected, series, fmt, unit, title, onPick, derivedKind?}] per unit, in the role's order. */
export function chartsOf(D) {
  const { app, board, role } = D;
  const h = app.data.history, fy = D.fy();
  const specs = role.chart?.series || [];
  if (role.chart?.source === "ets") {
    const e = board.data?.ets;
    if (!Array.isArray(e?.years)) return [];
    // The structure names the parts as {series: "verified" | "allocated", type}; a bare name is accepted too.
    const parts = (specs.length ? specs : ["verified", "allocated"]).map((x) => (typeof x === "string" ? { series: x } : x));
    const series = parts.map((x, k) => ({ key: x.series, label: x.series === "verified" ? t("Verified emissions") : x.series === "allocated" ? t("Free allocation") : x.series, values: e[x.series] || [], color: ["#f0a080", "#7fb8e8"][k % 2], type: x.type || "line" }));
    const at = etsYear(board, fy)?.k ?? e.years.findIndex((y) => +y === fy.start); // the ETS year the tiles read
    return [{ years: e.years.map(String), selected: at, series, fmt: (v) => nf(v * unit("t").scale, 2), unit: "t", title: t("Emissions trading by calendar year"), onPick: (i) => D.travel(+e.years[i]) }];
  }
  if (role.chart?.source === "market") {
    const m = board.data?.market || {};
    const keys = specs.map((x) => (typeof x === "string" ? x : x.series)); // the structure names them as {series, type}
    const series = keys.map((key, k) => {
      const s = m[key];
      return { key, label: bi(s || {}, "name"), values: fy.years.map((_, i) => fyValue(s, { ...fy, start: +fy.years[i].split("/")[0] }).value), color: PALETTE[k % PALETTE.length], type: specs[k]?.type || "line", monthly: s?.frequency === "monthly" };
    }).filter((s) => s.values.some(fin));
    if (!series.length) return [];
    const u = unit(m[keys[0]]?.unit);
    return [{ years: fy.years, selected: fy.i, series, fmt: (v) => nf(v * (u.scale || 1), u.d), unit: m[keys[0]]?.unit, title: t("Market series by fiscal year"), onPick: (i) => travelTo(D, i, fy.years),
      derivedKind: series.some((s) => s.monthly) ? "fiscal_year_average" : null }];
  }
  const groups = new Map(); // unit → its series
  for (const s of specs) {
    const arr = seriesOf(h, s.series, s.scope);
    if (!arr) continue;
    const u = h.units?.[s.series] || "";
    if (!groups.has(u)) groups.set(u, { unit: u, series: [] });
    const g = groups.get(u);
    const name = seriesLabel(h, s.series);
    g.series.push({ key: `${s.series}:${s.scope}`, label: s.scope && s.scope !== "group" ? `${name} (${segmentName(s.scope)})` : name, values: arr, color: colorFor(s.scope, g.series.length), type: s.type || "line" });
  }
  return [...groups.values()].map((g) => {
    const u = unit(g.unit);
    return { years: fy.years, selected: fy.i, series: g.series, fmt: (v) => nf(v * (u.scale || 1), u.d), unit: g.unit, title: t("{} by fiscal year", [g.series.map((s) => s.label).join(", ")]), onPick: (i) => travelTo(D, i, fy.years) };
  });
}

/** The section of the chart: the marker follows the year, and the text keeps its size in a dock of any width. */
export function renderChart(main, D) {
  const body = section(main, { title: t("By fiscal year") });
  body.parentElement.dataset.bd = "chart";
  const box = el("div", "bd-chartbox");
  body.appendChild(box);
  const draw = () => {
    box.replaceChildren();
    for (const c of chartsOf(D)) {
      const wrap = el("div", "bd-chart");
      if (c.derivedKind) {
        wrap.setAttribute("data-derived", c.derivedKind);
        wrap.title = derivedTitle(D.board, c.derivedKind);
        wrap.innerHTML = `<p class="bd-chartnote">${esc(t("A monthly series shows each fiscal year's average of its points; a year without a point is a dash."))} ${derivedTag(c.derivedKind)}</p>`;
      }
      const u = unit(c.unit);
      wrap.insertAdjacentHTML("beforeend", `<div class="bd-legend">${c.series.map((s) => `<span class="bd-lg"><i style="background:${esc(s.color)}"></i>${esc(s.label)}${s.type === "bar" ? ` (${esc(t("bars"))})` : ""}</span>`).join("")}${u.name ? `<span class="bd-lg-unit">${esc(t("in {}", [u.name()]))}</span>` : ""}</div>`);
      const host = el("div", "bd-chart-host");
      wrap.appendChild(host);
      box.appendChild(wrap);
      // The chart is 440 units wide whatever the dock: its text keeps 12.5 css px by scaling with the dock's width.
      host.style.setProperty("--ax", `${(12.5 * 440 / Math.max(220, host.clientWidth || 440)).toFixed(1)}px`);
      seriesChart(host, { years: c.years, series: c.series, selected: c.selected, height: 170, fmt: c.fmt, onPick: c.onPick, title: c.title });
      host.querySelectorAll("text.lg").forEach((x) => { x.previousElementSibling?.remove(); x.remove(); }); // the legend stands above, as text
      // The chart's value table for screen readers (sr-only) is a table of as many columns as series: a table does not
      // shrink below its content, so it is clipped by a box of its own instead of widening the dock.
      const table = host.querySelector("table.adv-vals");
      if (table) host.appendChild(el("div", "bd-sr-clip")).appendChild(table);
    }
    if (!box.children.length) box.innerHTML = `<p class="bd-empty">${esc(t("The figures by fiscal year are not part of this data build."))}</p>`;
  };
  draw();
  D.on("year", draw);
  D.on("resize", draw);
}
