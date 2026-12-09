// People advisor (the Keeper of the Census): the Group's staff — by segment, by area and by fiscal year.
import { esc, fin } from "../core/util.js";
import { int } from "../core/fmt.js";
import { shareBar, barList, stackedBars } from "../core/charts.js";
import { section, setNote, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { rowsHighlight } from "../core/data.js";
import { year, latestFy, historySeries, lensRow, yearNote, sitesOfSegments, live, noHistory } from "./common.js";
import { segmentName } from "../../../ui/site.js";
import { SEGMENT_COLORS } from "./economy.js";
import { t } from "../../../i18n.js";

export function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  // Read when a value is drawn: the year changes under the open dashboard and every part below follows it.
  const Y = () => year(ctx);
  const h = app.data.history;
  const extra = app.data.nation?.extra || {};
  const staff = extra.staff || {};
  // Headline tiles: full-time equivalents in the year the map shows; then headcount and its spread as the latest
  // report states them — with its year named, so the two are not read as one report.
  el.appendChild(live(ctx, (host) => {
    const fte = Y().series("employees");
    host.innerHTML = `<div class="adv-tiles">
    <div class="adv-tile" style="--tc:#e8dcc0"><span class="k">Employees</span><b>${fin(fte) ? int(fte) : "–"}</b><span class="s">${esc(Y().fy)} · full-time equivalents</span></div>
    ${[["Headcount", staff.headcount, t("people at year end {}", [latestFy(app)])], ["In Germany", staff.germany, "of the headcount"], ["In the rest of the EU", staff.other_eu, "of the headcount"], ["Outside the EU", staff.abroad, "of the headcount"]]
      .map(([k, v, s]) => `<div class="adv-tile" style="--tc:#c9a45c"><span class="k">${k}</span><b>${fin(v) ? int(v) : "–"}</b><span class="s">${esc(s)}</span></div>`).join("")}
  </div>`;
  }));

  // --- by segment: the year the map shows -----------------------------------------------------------------------------
  const segs = ["sugar", "special", "cropenergies", "starch", "fruit"];
  const segRows = () => segs.map((s) => ({ key: s, name: segmentName(s), value: Y().seg(s, "employees") }));
  const segNote = () => `${Y().fy}. Hover a segment to light up its sites; click to keep them.`;
  let pinned = null, sb = null;
  const sitesFor = (s) => rowsHighlight(data.levels.sites, sitesOfSegments(data, [s]), { dim: true });
  const toggle = (k) => { pinned = k == null || pinned === k ? null : k; sb?.setSelected(pinned); link.base(pinned ? sitesFor(pinned) : null, { frame: false }); };
  const sBody = section(el, { origin: "group", title: "Staff by segment", note: segNote() });
  sBody.appendChild(live(ctx, (host) => {
    sb = shareBar(host, {
      parts: segRows().filter((r) => fin(r.value)).map((r) => ({ key: r.key, label: r.name, value: r.value, color: SEGMENT_COLORS[r.key], text: int(r.value) })),
      onHover: (p) => link.hover(p && p.key !== pinned ? sitesFor(p.key) : null),
      onClick: (p) => toggle(p?.key),
    });
    sb.setSelected(pinned);
  }));
  ctx.on("year", () => setNote(sBody, segNote()));

  // --- by fiscal year -------------------------------------------------------------------------------------------------
  const yBody = section(el, { origin: "group", title: "Staff by fiscal year", note: "Hover a year for its value; click it to travel there." });
  const chartHost = document.createElement("div");
  yBody.appendChild(chartHost);
  const draw = () => {
    const s = historySeries(app, "employees");
    seriesChart(chartHost, { years: s.years, selected: s.selected, fmt: int, series: [{ key: "employees", label: "Employees", values: s.values, color: "#e8dcc0", type: "bar" }], onPick: (i) => app.setYear(+s.years[i].split("/")[0]) });
  };
  draw();
  ctx.on("year", draw);
  yBody.appendChild(yearNote(ctx, "Before 2013/14 the reports give the average headcount of the year; from then full-time equivalents at the balance-sheet date."));

  // --- staff by segment and year (stacked) -------------------------------------------------------------------------------
  const tBody = section(el, { origin: "group", title: "Staff by segment and year", note: "Full-time equivalents at the end of each fiscal year where the reports state them." });
  const years = h.years;
  const hasSeg = years.map((_, i) => segs.some((s) => fin(h.segments?.[s]?.employees?.[i])));
  const firstIdx = hasSeg.indexOf(true);
  if (firstIdx >= 0) {
    stackedBars(tBody, {
      keys: segs.map((s) => ({ key: s, label: segmentName(s), color: SEGMENT_COLORS[s] })),
      rows: years.slice(firstIdx).map((fy, k) => ({ key: fy, label: fy.split("/")[0], parts: Object.fromEntries(segs.map((s) => [s, h.segments[s].employees[firstIdx + k]])), text: "" })),
      fmt: (v) => int(v),
      onHover: ({ row, part }) => link.hover(part ? sitesFor(part) : null),
    });
  }

  // --- sites with research: the sites the Group has in the year the map shows ---------------------------------------------
  const sites = data.levels.sites;
  const rBody = section(el, { origin: "group", title: "Sites with research and development", note: "Hover a site to see it on the map; click to open it." });
  rBody.appendChild(live(ctx, (host) => barList(host, {
    rows: sites.rows.filter((r) => r.v.rd).sort((a, b) => (b.v.size ?? 0) - (a.v.size ?? 0)).map((r) => ({ key: r.key, label: r.name, sub: r.sub, value: r.v.size ?? 0, text: String(r.v.size ?? "") })),
    onHover: (r) => link.hover(r ? rowsHighlight(sites, [r]) : null),
    onClick: (r) => sites.focus(r),
  })));
  sBody.appendChild(lensRow(ctx, [["density", "Population density lens"], ["median_age", "Median age lens"], ["old_share", "People 65+ lens"], ["division_reach", "Division reach lens"]]));
  // The population lenses are the Europe map's: its statistical source is named where they exist.
  el.insertAdjacentHTML("beforeend", sourcesHtml(data, app.scene.statistics ? ["sz_annual_reports", "sz_locations", "eurostat"] : ["sz_annual_reports", "sz_locations"], [
    "Staff by area follows the latest report's categories (Germany, other EU countries, outside the EU); earlier reports grouped countries differently.",
  ]));
  return {};
}
