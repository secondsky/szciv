// Economy advisor (the Treasurer): the Group's revenues, results and staff by fiscal year, and the segments.
import { esc, fin } from "../core/util.js";
import { int } from "../core/fmt.js";
import { shareBar, barList } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { section, segmented, setNote, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { rowsHighlight } from "../core/data.js";
import { year, yearTiles, historySeries, eurM, lensRow, yearNote, sitesOfSegments, live, noHistory } from "./common.js";
import { segmentName } from "../../../ui/site.js";
import { decimal } from "../../../format.js";
import { t } from "../../../i18n.js";

export const SEGMENT_COLORS = { sugar: "#3b7dd8", special: "#2fb3b0", cropenergies: "#3aa865", starch: "#e2b23a", fruit: "#5b6fd8" };
const SERIES = [
  ["revenues", "Revenues", "€m", eurM], ["ebitda", "EBITDA", "€m", eurM], ["operating_result", "Operating result", "€m", eurM],
  ["net_result", "Earnings after tax", "€m", eurM], ["employees", "Employees", "", int], ["dividend", "Dividend per share", "€", (v) => `€${decimal(v.toFixed(2))}`],
  ["share_price", "Share price", "€", (v) => `€${decimal(v.toFixed(2))}`], ["total_assets", "Total assets", "€m", eurM], ["equity", "Equity", "€m", eurM],
];

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  // Read when a value is drawn: the year changes under the open dashboard and every part below follows it.
  const Y = () => year(ctx);
  el.appendChild(yearTiles(ctx, [
    ["Revenues", "revenues", eurM, null, "#f2c94c"],
    ["EBITDA", "ebitda", eurM, "operating", "#c9a43a"],
    ["Operating result", "operating_result", eurM, null, "#d9823b"],
    ["Earnings after tax", "net_result", eurM, null, "#d9823b"],
    ["Employees", "employees", int, "full-time equivalents", "#e8dcc0"],
  ]));

  // --- by fiscal year ---------------------------------------------------------------------------------------------
  let metric = "revenues";
  const cBody = section(el, { origin: "group", title: "The Group by fiscal year", note: "Hover a year for its value; click it to travel there. The Deutsche-Mark years are converted to euro." });
  const controls = document.createElement("div");
  controls.className = "adv-row";
  cBody.appendChild(controls);
  const chartHost = document.createElement("div");
  cBody.appendChild(chartHost);
  const draw = () => {
    const [name, label, unit, fmt] = SERIES.find(([n]) => n === metric);
    const s = historySeries(app, name);
    seriesChart(chartHost, {
      years: s.years, selected: s.selected, fmt: (v) => fmt(v),
      series: [{ key: name, label: `${label} (${unit})`, values: s.values, color: "#f2c94c", type: name === "revenues" ? "bar" : "line" }],
      onPick: (i) => app.setYear(+s.years[i].split("/")[0]),
    });
  };
  segmented(controls, { label: t("Series"), value: metric, options: SERIES.map(([n, label]) => ({ value: n, label })), onChange: (v) => { metric = v; draw(); } });
  draw();
  ctx.on("year", draw);
  cBody.appendChild(yearNote(ctx));

  // --- segments: the figures of the year the map shows, drawn again when it changes -------------------------------------
  const segs = ["sugar", "special", "cropenergies", "starch", "fruit"];
  const segRows = () => segs.map((s) => ({ key: s, name: segmentName(s), o: { revenues: Y().seg(s, "revenues"), ebitda: Y().seg(s, "operating_ebitda"), result: Y().seg(s, "operating_result"), employees: Y().seg(s, "employees") } }));
  const segNote = () => `${Y().fy}. Hover a segment to light up its sites on the map; click to keep them.`;
  let pinned = null, sb = null, bl = null;
  const sitesFor = (s) => rowsHighlight(data.levels.sites, sitesOfSegments(data, [s]), { dim: true });
  const toggle = (key) => { pinned = key == null || pinned === key ? null : key; sb?.setSelected(pinned); bl?.setSelected(pinned); link.base(pinned ? sitesFor(pinned) : null, { frame: false }); };
  const hover = (key) => link.hover(key != null && key !== pinned ? sitesFor(key) : null);
  const sBody = section(el, { origin: "group", title: "Segments", note: segNote() });
  sBody.appendChild(live(ctx, (host) => {
    const rows = segRows();
    if (!rows.some((r) => fin(r.o.revenues) || fin(r.o.result))) { // the report of that year states no segment figure (none before 1996/97)
      sb = bl = null;
      host.innerHTML = `<p class="adv-empty">${esc(t("No data."))}</p>`;
      return;
    }
    sb = shareBar(host, {
      parts: rows.filter((r) => fin(r.o.revenues)).map((r) => ({ key: r.key, label: r.name, value: r.o.revenues, color: SEGMENT_COLORS[r.key], text: eurM(r.o.revenues) })),
      onHover: (p) => hover(p?.key),
      onClick: (p) => toggle(p?.key),
    });
    bl = barList(host, {
      rows: rows.filter((r) => fin(r.o.result)).map((r) => ({ key: r.key, label: r.name, value: r.o.result, text: eurM(r.o.result), color: SEGMENT_COLORS[r.key], sub: fin(r.o.ebitda) ? `EBITDA ${eurM(r.o.ebitda)}` : "" })),
      diverging: true, ariaLabel: t("Operating result by segment"),
      onHover: (r) => hover(r?.key),
      onClick: (r) => toggle(r?.key),
    });
    sb.setSelected(pinned);
    bl.setSelected(pinned);
  }));
  ctx.on("year", () => setNote(sBody, segNote()));

  // --- the segments in the year the map shows ------------------------------------------------------------------------
  const tBody = section(el, { origin: "group", title: "Segments in detail", note: "Hover a segment to light up its sites." });
  const table = createTable(tBody, {
    caption: "Segments", rank: false, maxHeight: 220,
    rows: segRows(),
    columns: [
      { key: "name", label: "Segment", align: "l", width: "minmax(0,1.2fr)", value: (r) => r.name, text: (r) => r.name },
      { key: "revenues", label: "Revenues", value: (r) => r.o.revenues, text: (r) => eurM(r.o.revenues) },
      { key: "ebitda", label: "EBITDA", value: (r) => r.o.ebitda, text: (r) => eurM(r.o.ebitda) },
      { key: "result", label: "Operating result", value: (r) => r.o.result, text: (r) => eurM(r.o.result) },
      { key: "employees", label: "Employees", value: (r) => r.o.employees, text: (r) => (fin(r.o.employees) ? int(r.o.employees) : "–") },
    ],
    sort: { key: "revenues", dir: "desc" },
    onHover: (r) => hover(r?.key),
    onClick: (r) => toggle(r?.key),
  });
  ctx.on("year", () => table.setRows(segRows()));

  sBody.appendChild(lensRow(ctx, [["division_reach", "Division reach lens"], ["sites_country", "Sites by country lens"]]));
  try {
    await (await import("./keyfigures.js")).mountKeyfigures(ctx); // the listed subsidiaries and the interim periods
  } finally {
    // After the key figures, so the sources close the advisor (the Climate advisor's order).
    el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_annual_reports"], [
      "Before 2013/14 the reports give the average headcount of the year; from then full-time equivalents at the balance-sheet date.",
      "Deutsche-Mark figures (to 2001/02) are converted at the fixed rate of 1.95583. Dividends before 1999/00 are restated from the DM 50 share to €1 shares.",
    ]));
  }
  return {};
}
