// Agriculture advisor (the Surveyor General): sugar beet in Europe and in the Group — area, yield and production by
// country and by region, the Group's beet by year, and the map lenses that go with them.
import { decimal, num } from "../../../format.js";
import { t } from "../../../i18n.js";
import { esc, fin } from "../core/util.js";
import { int, pct } from "../core/fmt.js";
import { barList, histogram } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { section, segmented, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { rowsHighlight } from "../core/data.js";
import { yearTiles, historySeries, lensRow, yearNote, live, noHistory } from "./common.js";

const tonnes = (v) => (fin(v) ? `${int(v / 1000)} kt` : "–");
const ha = (v) => (fin(v) ? `${int(v)} ha` : "–");

export function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  const countries = data.levels.countries;
  el.appendChild(yearTiles(ctx, [
    ["Beet area", "beet_area", ha, "grown for the Group", "#7fbf3f"],
    ["Beets processed", "beets_processed", tonnes, null, "#7fbf3f"],
        ["Beet yield", "beet_yield", (v) => `${num(v, 2)} t/ha`, null, "#c2b84e"],
    ["Sugar content", "sugar_content", (v) => `${num(v, 1)}%`, "of the beet's weight", "#c9a45c"],
  ]));

  // --- beet by country -----------------------------------------------------------------------------------------------
  const cRows = countries.rows.filter((r) => fin(r.v.beet_area_ha)).sort((a, b) => b.v.beet_area_ha - a.v.beet_area_ha);
  const bBody = section(el, { origin: "external", title: "Sugar beet by country", note: "Eurostat, latest year available. Hover a country to outline it, click to open it." });
  let sort = "area";
  const draw = () => barList(host, {
    rows: [...cRows].sort((x, y) => (sort === "area" ? y.v.beet_area_ha - x.v.beet_area_ha : y.v.beet_yield - x.v.beet_yield)).map((r) => ({
      key: r.key, label: r.name, sub: sort === "area" ? `${num(r.v.beet_yield, 2)} t/ha` : ha(r.v.beet_area_ha), value: sort === "area" ? r.v.beet_area_ha : r.v.beet_yield,
      text: sort === "area" ? ha(r.v.beet_area_ha) : `${num(r.v.beet_yield, 2)} t/ha`,
    })),
    ariaLabel: sort === "area" ? "Beet area by country" : "Beet yield by country", rank: true,
    onHover: (r) => link.hover(r ? rowsHighlight(countries, [r]) : null),
    onClick: (r) => countries.focus(r),
  });
  const segRow = document.createElement("div");
  segRow.className = "adv-row";
  bBody.appendChild(segRow);
  segmented(segRow, { label: "Rank by", value: sort, options: [{ value: "area", label: "Area" }, { value: "yield", label: "Yield" }], onChange: (v) => { sort = v; host.innerHTML = ""; draw(); } });
  const host = document.createElement("div");
  bBody.appendChild(host);
  draw();
  bBody.appendChild(lensRow(ctx, [["beet_area", "Beet area lens"], ["beet_yield", "Yield lens"], ["beet_production", "Beet harvested lens"], ["sugar_content", "Sugar content lens"], ["beet_risk", "Harvest risk lens"], ["beet_change", "Beet area change lens"]]));

  // --- beet and sugar by fiscal year ----------------------------------------------------------------------------------
  let metric = "beet_area";
  const SERIES = [
    ["beet_area", "Beet area", ha], ["beets_processed", "Beets processed", tonnes], ["sugar_production", "Sugar produced", tonnes],
    ["sugar_sales", "Sugar sold", tonnes], ["beet_yield", "Beet yield", (v) => `${num(v, 2)} t/ha`], ["campaign_days", "Campaign days", (v) => `${int(v)} ${t("days")}`],
  ];
  const yBody = section(el, { origin: "group", title: "The Group's beet by fiscal year", note: "Sugar segment of the annual reports; not every year states every figure. Click a year to travel there." });
  const controls = document.createElement("div");
  controls.className = "adv-row";
  yBody.appendChild(controls);
  const chartHost = document.createElement("div");
  yBody.appendChild(chartHost);
  const drawSeries = () => {
    const [name, label, fmt] = SERIES.find(([n]) => n === metric);
    const s = historySeries(app, name, "sugar");
    seriesChart(chartHost, { years: s.years, selected: s.selected, fmt, series: [{ key: name, label, values: s.values, color: "#7fbf3f", type: "bar" }], onPick: (i) => app.setYear(+s.years[i].split("/")[0]) });
  };
  segmented(controls, { label: "Series", value: metric, options: SERIES.map(([n, label]) => ({ value: n, label })), onChange: (v) => { metric = v; drawSeries(); } });
  drawSeries();
  ctx.on("year", drawSeries);
  yBody.appendChild(yearNote(ctx));

  // --- beet around the Group's sites ----------------------------------------------------------------------------------
  // The sites the Group has in the year the map shows; the list is drawn again when the year changes.
  const sites = data.levels.sites;
  const sBody = section(el, { origin: "external", title: "Beet around the Group's sites", note: "Sugar-beet area of the NUTS-2 region around each site (Eurostat). German regions publish 2003 only, so most German sites have no recent figure here — the beet-area lens uses the national figure for them." });
  sBody.appendChild(live(ctx, (host) => barList(host, {
    rows: sites.rows.filter((r) => fin(r.v.region_beet)).sort((a, b) => b.v.region_beet - a.v.region_beet).slice(0, 14).map((r) => ({ key: r.key, label: r.name, sub: r.sub, value: r.v.region_beet, text: ha(r.v.region_beet) })),
    rank: true, ariaLabel: "Beet area in the regions around the sites",
    onHover: (r) => link.hover(r ? rowsHighlight(sites, [r]) : null),
    onClick: (r) => sites.focus(r),
  })));

  // --- how much of a hex is beet ----------------------------------------------------------------------------------------
  const lens = app.lensById.get("beet_area");
  const vals = (lens?.values || []).map((v, i) => ({ key: i, v })).filter((d) => fin(d.v));
  const hBody = section(el, { origin: "external", title: "Share of the land under beet", note: "All land hexes of the map with beet (the beet-area lens); hover a bar to see its hexes." });
  histogram(hBody, {
    values: vals, bins: 24, fmt: (v) => pct(v, 1), label: "beet share of the hex", color: "#a8a82a",
    onHover: (bin) => link.hover(bin ? { cells: new Set(bin.keys), dimOthers: true, color: "#fff3c4" } : null),
  });

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["eurostat", "landcover", "sz_annual_reports"], [
    "Eurostat's regional beet statistics are confidential in some countries and years (Germany's regions: 2003 only); the map then spreads the national figure over the country's cropland.",
    "The Group's beet figures are for the sugar segment — Sugar (Südzucker), Sugar (AGRANA) and Südzucker Agriculture — as the annual reports state them.",
  ]));
  return {};
}
