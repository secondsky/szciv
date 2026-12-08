// Climate advisor (the Keeper of the Earth): the Group's greenhouse-gas emissions, scope by scope and by year, its
// installations in the emissions trading, and — for the German factories — the energy and emissions per tonne of products
// that the environmental statements print (energyTable.js).
import { esc, fin } from "../core/util.js";
import { decimal } from "../../../format.js";
import { int } from "../core/fmt.js";
import { t } from "../../../i18n.js";
import { barList } from "../core/charts.js";
import { section, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { rowsHighlight } from "../core/data.js";
import { segmentName } from "../../../ui/site.js";
import { historySeries, year, latestFy, lensRow, live, noHistory } from "./common.js";

const Mt = (v) => (fin(v) ? `${decimal((v / 1e6).toFixed(2))} Mt` : "–");

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  // Read when a value is drawn: the year changes under the open dashboard and every part below follows it.
  const Y = () => year(ctx);
  const ghg = app.data.nation?.extra?.ghg || {};
  const latest = latestFy(app);
  // Tiles: scope 1 + 2 of the year the map shows (the series of the sustainability statements; a dash where that year's
  // report states none), then scope 1 and scope 2 as the latest report states them — with its year, so a dashboard at
  // 1995/96 does not pass the figures of 2025/26 off as that year's.
  el.appendChild(live(ctx, (host) => {
    host.innerHTML = `<div class="adv-tiles">
    <div class="adv-tile" style="--tc:#6fc28b"><span class="k">Scope 1 + 2</span><b>${Mt(Y().series("ghg"))}</b><span class="s">${esc(Y().fy)} · CO2e</span></div>
    <div class="adv-tile" style="--tc:#6fc28b"><span class="k">Scope 1</span><b>${fin(ghg.scope1) ? Mt(ghg.scope1) : "–"}</b><span class="s">${esc(t("own combustion and processes, {}", [latest]))}</span></div>
    <div class="adv-tile" style="--tc:#6fc28b"><span class="k">Scope 2</span><b>${fin(ghg.scope2_market) ? Mt(ghg.scope2_market) : "–"}</b><span class="s">${esc(t("bought energy, market-based, {}", [latest]))}</span></div>
  </div>`;
  }));
  const base = (fin(ghg.base_scope1) ? ghg.base_scope1 : 0) + (fin(ghg.base_scope2_market) ? ghg.base_scope2_market : 0);
  const now = (fin(ghg.scope1) ? ghg.scope1 : 0) + (fin(ghg.scope2_market) ? ghg.scope2_market : 0);
  if (base > 0 && now > 0) {
    const by = decimal(Math.abs(((1 - now / base) * 100)).toFixed(1));
    el.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t(now < base ? "Since the base year {} the emissions of {} fell by" : "Since the base year {} the emissions of {} rose by", [ghg.base_year || "2018/19", latest]))} <b>${by}%</b>.</p>`);
  }

  // --- by fiscal year ---------------------------------------------------------------------------------------------
  const yBody = section(el, { origin: "group", title: "Emissions by fiscal year", note: "Sustainability statement of the annual report: the base year and the years since. Click a year to travel there." });
  const chartHost = document.createElement("div");
  yBody.appendChild(chartHost);
  const draw = () => {
    const s = historySeries(app, "ghg");
    seriesChart(chartHost, { years: s.years, selected: s.selected, fmt: Mt, series: [{ key: "ghg", label: "Scope 1 + 2 (CO2e)", values: s.values, color: "#6fc28b", type: "bar" }], onPick: (i) => app.setYear(+s.years[i].split("/")[0]) });
  };
  draw();
  ctx.on("year", draw);

  // --- where the Group's energy comes from (the sites of the emitting segments in the year the map shows) -----------------------
  const sites = data.levels.sites;
  const bySeg = ["sugar", "cropenergies", "starch"].map((s) => [s, segmentName(s)]);
  const segSites = (s) => sites.rows.filter((r) => (r.o.segments || []).includes(s));
  const segRows = () => bySeg.map(([s, name]) => ({ key: s, label: name, sub: t("{} sites", [segSites(s).length]), value: segSites(s).length, text: String(segSites(s).length) }));
  yBody.appendChild(live(ctx, (host) => barList(host, {
    rows: segRows(),
    ariaLabel: "Sites of the energy-intensive segments",
    onHover: (r) => link.hover(r ? rowsHighlight(sites, segSites(r.key), { dim: true }) : null),
    onClick: (r) => link.base(rowsHighlight(sites, segSites(r.key), { dim: true }), { frame: false }),
  })));
  yBody.appendChild(lensRow(ctx, [["forest", "Forest lens"], ["developed", "Built-up lens"]]));
  barList(section(el, { origin: "group", title: "Scope 2 by method", note: "The location-based method counts the grids' average intensity; the market-based method the contracts the Group holds." }), {
    rows: [["Market-based", ghg.scope2_market], ["Location-based", ghg.scope2_location]].filter(([, v]) => fin(v)).map(([k, v]) => ({ key: k, label: k, sub: latest, value: v, text: Mt(v) })),
    ariaLabel: "Scope 2 emissions by method",
  });
  // --- the installations in the EU emissions trading (calendar years) ---------------------------------------------------
  // web/data/europe/emissions.json: verified emissions and free allocation per installation and year, summed for
  // the Group; the sites of the map by verified emissions in the year the slider shows.
  const em = await app.loadData("emissions");
  const sources = ["sz_annual_reports"];
  if (em?.sites) {
    sources.push("eu_ets");
    const kt = (x) => (fin(x) ? `${int(Math.round(x / 1000))} kt` : "–");
    const years = em.years.map(String);
    const latestWithFigure = years.filter((y) => em.totals[y]?.[0] != null).at(-1);
    const eBody = section(el, { origin: "external", title: "The installations in the EU emissions trading", note: "Verified emissions of the Group's installations and the allowances allocated to them free of charge, thousand tonnes of CO2 equivalent by calendar year (Union Registry). Follows the time slider; click a year to travel there." });
    const eHost = document.createElement("div");
    const eList = document.createElement("div");
    eBody.append(eHost, eList);
    const drawEts = () => {
      seriesChart(eHost, {
        years, selected: app.year != null ? years.indexOf(String(app.year)) : -1, fmt: (x) => `${Math.round(x / 1000)} kt`,
        series: [
          { key: "verified", label: t("Verified emissions"), values: years.map((y) => em.totals[y]?.[0] ?? null), color: "#d9823b", type: "bar" },
          { key: "free", label: t("Free allocation"), values: years.map((y) => em.totals[y]?.[1] ?? null), color: "#8fb8ec", type: "line" },
        ],
        onPick: (i) => app.setYear(+years[i]), // only a click travels: moving the pointer just reads a year (the line under the chart)
      });
      // The year the slider shows when the registry has it, else the latest one it has.
      const y = app.year != null && em.totals[String(app.year)]?.[0] != null ? String(app.year) : latestWithFigure;
      eList.innerHTML = "";
      // Every site of the map: the registry's years are calendar years, and a work reports after it left the Group too.
      const rows = sites.allRows.filter((r) => em.sites[r.key]?.ets?.years?.[y]?.[0] != null)
        .map((r) => ({ key: r.key, label: r.name, sub: `${y} · ${t("{} installations", [em.sites[r.key].ets.installations.length])}${em.sites[r.key].match !== "high" ? " · " + em.sites[r.key].match : ""}`,
                       value: em.sites[r.key].ets.years[y][0], text: kt(em.sites[r.key].ets.years[y][0]), row: r }))
        .sort((a, b) => b.value - a.value);
      const unplaced = em.unplaced.filter((u) => u.ets.years[y]?.[0] != null);
      barList(eList, {
        rows: [...rows, ...unplaced.map((u) => ({ key: u.key, label: u.plant.replace(/ \(closed\)$/, ""), sub: `${y} · ${t("closed work, not a site of the map")}`, value: u.ets.years[y][0], text: kt(u.ets.years[y][0]) }))],
        ariaLabel: "Verified emissions by site",
        onHover: (r) => link.hover(r && r.row ? rowsHighlight(sites, [r.row], { dim: true }) : null),
        onClick: (r) => r?.row && sites.focus(r.row),
      });
    };
    drawEts();
    ctx.on("year", drawEts);
  } else {
    // A missing file says so; it is not a statement about the Group's installations.
    el.insertAdjacentHTML("beforeend", `<p class="adv-note pad">${esc(t("The figures of the EU emissions trading are not part of this data build."))}</p>`);
  }
  await (await import("./energyTable.js")).mountEnergy(ctx); // the German factories' energy per tonne of products (EMAS)
  await (await import("./keyfigures.js")).mountSustainability(ctx); // the statement by fiscal year
  el.insertAdjacentHTML("beforeend", sourcesHtml(data, sources, ["Emissions of the sustainability statement are stated only for the base year and the years since 2023/24; the figures of the emissions trading are calendar years as the registry publishes them."]));
  return {};
}
