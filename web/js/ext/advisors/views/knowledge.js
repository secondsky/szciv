// Knowledge advisor (the Royal Scholar): research and development — what the Group spends, who does it and where.
import { esc, fin } from "../core/util.js";
import { int } from "../core/fmt.js";
import { barList } from "../core/charts.js";
import { section, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { rowsHighlight } from "../core/data.js";
import { year, latestFy, eurM, historySeries, yearNote, lensRow, live, noHistory } from "./common.js";
import { kindIcon, kindName } from "../../../ui/site.js";
import { t } from "../../../i18n.js";

export function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  // Read when a value is drawn: the year changes under the open dashboard and every part below follows it.
  const Y = () => year(ctx);
  const extra = app.data.nation?.extra || {};
  el.appendChild(live(ctx, (host) => {
    const rd = Y().series("rd_expense"), sites = data.levels.sites.rows.filter((r) => r.v.rd).length;
    host.innerHTML = `<div class="adv-tiles">
    <div class="adv-tile" style="--tc:#4fa3e0"><span class="k">R&amp;D costs</span><b>${eurM(rd)}</b><span class="s">${esc(Y().fy)}</span></div>
    <div class="adv-tile" style="--tc:#4fa3e0"><span class="k">R&amp;D staff</span><b>${fin(extra.staff?.rd) ? int(extra.staff.rd) : "–"}</b><span class="s">${esc(t("as the annual report {} states it", [latestFy(app)]))}</span></div>
    <div class="adv-tile" style="--tc:#4fa3e0"><span class="k">Sites with research</span><b>${int(sites)}</b><span class="s">${esc(t("{} · research on site", [Y().fy]))}</span></div>
  </div>`;
  }));

  // --- by fiscal year ---------------------------------------------------------------------------------------------
  const yBody = section(el, { origin: "group", title: "Research and development costs by fiscal year", note: "Only some annual reports state the figure. Click a year to travel there." });
  const chartHost = document.createElement("div");
  yBody.appendChild(chartHost);
  const draw = () => {
    const s = historySeries(app, "rd_expense");
    seriesChart(chartHost, { years: s.years, selected: s.selected, fmt: (v) => eurM(v), series: [{ key: "rd", label: "R&D costs (€m)", values: s.values, color: "#4fa3e0", type: "bar" }], onPick: (i) => app.setYear(+s.years[i].split("/")[0]) });
  };
  draw();
  ctx.on("year", draw);
  yBody.appendChild(yearNote(ctx));

  // --- the research sites: the sites the Group has in the year the map shows --------------------------------------------
  const sites = data.levels.sites;
  const rBody = section(el, { origin: "group", title: "Where the Group researches", note: "Sites with research and development on location. Hover to see a site, click to open it." });
  rBody.appendChild(live(ctx, (host) => barList(host, {
    rows: sites.rows.filter((r) => r.v.rd).sort((a, b) => (b.v.size ?? 0) - (a.v.size ?? 0)).map((r) => ({
      key: r.key, label: r.name, sub: `${r.sub} · ${(r.o.plants || []).filter((p) => p.has_rd).map((p) => kindName(p.kind)).join(", ")}`, value: r.v.size ?? 0,
      text: String(r.v.size ?? ""), icon: kindIcon(r.o.kinds?.[0] || "other", 15),
    })),
    onHover: (r) => link.hover(r ? rowsHighlight(sites, [r]) : null),
    onClick: (r) => sites.focus(r),
  })));
  rBody.appendChild(lensRow(ctx, [["gdp_per_capita", "GDP per person lens"], ["division_reach", "Division reach lens"]]));
  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_annual_reports", "sz_locations"], [
    "The location directory tags each site's categories; a site counts as a research site when the Group lists R&D there.",
  ]));
  return {};
}
