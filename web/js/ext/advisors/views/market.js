// Market advisor (the Minister of Sugar): the sugar the Group makes and sells by year, Europe's beet by country,
// and the market's own series — the EU and world sugar price, the beet price, the EU sugar balance, world production
// and Germany's beet area by Land (web/data/market.json, loaded when the view opens).
import { esc, fin } from "../core/util.js";
import { safeUrl } from "../../../ui/site.js";
import { int } from "../core/fmt.js";
import { nf, bi, t } from "../../../i18n.js";
import { barList } from "../core/charts.js";
import { section, segmented, sourcesHtml } from "../core/view.js";
import { seriesChart } from "../core/series.js";
import { timeChart } from "../core/timechart.js";
import { rowsHighlight } from "../core/data.js";
import { yearTiles, historySeries, yearNote, lensRow, noHistory } from "./common.js";

const kt = (v) => (fin(v) ? `${nf(v / 1000)} kt` : "–");
const byPrefix = (market, prefix, exclude = []) => (market?.series || []).filter((s) => s.id.startsWith(prefix) && !exclude.some((x) => s.id.includes(x)));
// The series name without its frequency suffix, in both languages ("…, monthly" / "…, monatlich").
const nameOf = (s) => bi(s, "name").replace(/, (monthly|per marketing year|per calendar year|by harvest year|monatlich|je Wirtschaftsjahr|je Kalenderjahr|je Erntejahr)$/g, "");
const month = (p) => { const m = /^(\d{4})-(\d{2})$/.exec(String(p)); return m ? `${m[1]}-${m[2]}` : String(p); };

async function loadMarket(app) {
  if (app.data.market !== undefined) return app.data.market;
  try {
    const r = await fetch("data/market.json", { cache: "no-store" });
    app.data.market = r.ok ? await r.json() : null;
  } catch {
    app.data.market = null;
  }
  return app.data.market;
}

const lowHigh = (pts) => pts.reduce((o, [p, v]) => (fin(v) ? { lo: v < o.lo[1] ? [p, v] : o.lo, hi: v > o.hi[1] ? [p, v] : o.hi } : o), { lo: [null, Infinity], hi: [null, -Infinity] });

/** A table of a few series over the same periods: one row per series, one column per period. */
function seriesTable(host, rows, fmt) {
  const periods = [...new Set(rows.flatMap((r) => r.series.points.map(([p]) => p)))].sort();
  const at = (s, p) => (s.points.find(([q]) => q === p) || [null, null])[1];
  host.insertAdjacentHTML("beforeend", `<div class="mc-scroll"><table class="mc-table"><thead><tr><th></th>${periods.map((p) => `<th>${esc(p)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) => `<tr><th>${esc(r.label)}</th>${periods.map((p) => `<td>${fmt(at(r.series, p))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
}

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  if (!app.data.history) return noHistory(el);
  el.appendChild(yearTiles(ctx, [
    ["Sugar produced", "sugar_production", kt, null, "#d9823b"],
    ["Sugar sold", "sugar_sales", kt, null, "#d9823b"],
    ["Beets processed", "beets_processed", kt, null, "#7fbf3f"],
    ["Campaign days", "campaign_days", (v) => `${nf(v)} ${t("days")}`, null, "#c9a45c"],
  ]));

  // --- by fiscal year ---------------------------------------------------------------------------------------------
  let metric = "sugar_production";
  const SERIES = [["sugar_production", "Sugar produced", kt], ["sugar_sales", "Sugar sold", kt], ["beets_processed", "Beets processed", kt], ["beet_area", "Beet area", (v) => `${nf(v)} ha`]];
  const yBody = section(el, { origin: "group", title: "Sugar by fiscal year", note: "Sugar segment of the annual reports. Click a year to travel there." });
  const controls = document.createElement("div");
  controls.className = "adv-row";
  yBody.appendChild(controls);
  const chartHost = document.createElement("div");
  yBody.appendChild(chartHost);
  const draw = () => {
    const [name, label, fmt] = SERIES.find(([n]) => n === metric);
    const s = historySeries(app, name, "sugar");
    seriesChart(chartHost, { years: s.years, selected: s.selected, fmt, series: [{ key: name, label, values: s.values, color: "#d9823b", type: "bar" }], onPick: (i) => app.setYear(+s.years[i].split("/")[0]) });
  };
  segmented(controls, { label: "Series", value: metric, options: SERIES.map(([n, label]) => ({ value: n, label })), onChange: (v) => { metric = v; draw(); } });
  draw();
  ctx.on("year", draw);
  yBody.appendChild(yearNote(ctx));

  // --- Europe's sugar beet by country ------------------------------------------------------------------------------
  const countries = data.levels.countries;
  const cRows = countries.rows.filter((r) => fin(r.v.beet_production)).sort((a, b) => b.v.beet_production - a.v.beet_production);
  const cBody = section(el, { origin: "external", title: "Europe's sugar beet by country", note: "Eurostat, latest year available; hover a country to outline it, click to open it." });
  barList(cBody, {
    rows: cRows.map((r) => ({ key: r.key, label: r.name, sub: `${nf(r.v.beet_area_ha)} ha`, value: r.v.beet_production, text: kt(r.v.beet_production) })),
    rank: true, ariaLabel: "Sugar beet harvested by country",
    onHover: (r) => link.hover(r ? rowsHighlight(countries, [r]) : null),
    onClick: (r) => countries.focus(r),
  });
  cBody.appendChild(lensRow(ctx, [["beet_production", "Beet harvested lens"], ["sugar_content", "Sugar content lens"], ["beet_change", "Beet area change lens"]]));

  // --- the market's own series --------------------------------------------------------------------------------------
  const mBody = section(el, { origin: "external", title: "Sugar prices", open: true, note: "" });
  const market = await loadMarket(app);
  if (!market || !Array.isArray(market.series)) {
    mBody.innerHTML = `<p class="adv-empty pad">The market series are not in this build.</p>`;
  } else {
    const eu = byPrefix(market, "eu_white_sugar_price_eur_per_t")[0];
    const world = byPrefix(market, "world_raw_sugar_no11_nearby")[0];
    const first = +app.data.history.years[0].split("/")[0], last = +app.data.history.years.at(-1).split("/")[0];
    const travel = (y) => { if (y >= first && y <= last) app.setYear(y); };
    // The price of sugar: the EU's white sugar and the world's raw sugar, each on its own axis.
    if (eu) {
      const { lo, hi } = lowHigh(eu.points);
      const [lp, lv] = eu.points.at(-1);
      mBody.insertAdjacentHTML("beforeend", `<div class="adv-tiles">
        <div class="adv-tile" style="--tc:#d9823b"><span class="k">${esc(t("EU white sugar price"))}</span><b>${nf(lv)} €/t</b><span class="s">${esc(month(lp))}</span></div>
        <div class="adv-tile" style="--tc:#d9823b"><span class="k">${esc(t("Lowest in the series"))}</span><b>${nf(lo[1])} €/t</b><span class="s">${esc(month(lo[0]))}</span></div>
        <div class="adv-tile" style="--tc:#d9823b"><span class="k">${esc(t("Highest in the series"))}</span><b>${nf(hi[1])} €/t</b><span class="s">${esc(month(hi[0]))}</span></div>
      </div>`);
    }
    const pHost = document.createElement("div");
    mBody.appendChild(pHost);
    const drawPrices = () => timeChart(pHost, {
      year: app.year, height: 230, digitsRight: 1,
      series: [
        eu && { key: "eu", label: nameOf(eu), color: "#d9823b", unit: "€/t", points: eu.points },
        world && { key: "world", label: nameOf(world), color: "#8fb8ec", unit: world.unit, points: world.points },
      ].filter(Boolean),
      marks: [{ at: "2017-09", label: t("End of the quotas") }],
      onPick: travel,
    });
    drawPrices();
    ctx.on("year", drawPrices);
    if (world) mBody.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(nameOf(world))}: <b>${nf(world.points.at(-1)[1], 2)} ${esc(world.unit)}</b> <span class="muted">(${esc(month(world.points.at(-1)[0]))})</span>. ${esc(t("Each series on its own axis; nothing is converted."))}</p>`);

    // The price of beet
    const beet = byPrefix(market, "eu_sugar_beet_price_eur_per_t");
    if (beet.length) {
      const bBody = section(el, { origin: "external", title: "The price of beet", note: "EU average price for sugar beet per marketing year, and by EU sugar region. DG AGRI price reporting." });
      const bHost = document.createElement("div");
      bBody.appendChild(bHost);
            const drawBeet = () => timeChart(bHost, { year: app.year, height: 170, digitsLeft: 0, series: beet.map((s, k) => ({ key: s.id, label: nameOf(s), color: ["#7fbf3f", "#b9d98a", "#4f8f2f", "#2f5f1f"][k], unit: "€/t", points: s.points })), onPick: travel });
      drawBeet();
      ctx.on("year", drawBeet);
    }

    // The EU sugar balance
    const balance = ["eu_sugar_production", "eu_sugar_consumption_1000t", "eu_sugar_exports_1000t_wse", "eu_sugar_imports_1000t_wse", "eu_sugar_ending_stocks"].map((p) => byPrefix(market, p)[0]).filter(Boolean);
    if (balance.length) {
      const sBody = section(el, { origin: "external", title: "The EU sugar balance", note: "Thousand tonnes of white-sugar equivalent per marketing year, from the Commission's balance sheet. 2026/27 is an early estimate." });
      seriesTable(sBody, balance.map((s) => ({ series: s, label: nameOf(s) })), (v) => (fin(v) ? nf(v) : "–"));
    }

    // World production
    const producers = [["fas_brazil_sugar_production", "Brazil"], ["fas_india_sugar_production", "India"], ["fas_thailand_sugar_production", "Thailand"], ["fas_eu_sugar_production", "EU"]].map(([p]) => byPrefix(market, p)[0]).filter(Boolean);
    if (producers.length) {
      const wBody = section(el, { origin: "external", title: "World production", note: "Sugar production of the largest producers and the EU, thousand tonnes (raw value), per marketing year. USDA FAS." });
      const wHost = document.createElement("div");
      wBody.appendChild(wHost);
            const drawWorld = () => timeChart(wHost, { year: app.year, height: 190, series: producers.map((s, k) => ({ key: s.id, label: nameOf(s).replace(/: sugar, centrifugal, production.*$/i, ""), color: ["#e0b23a", "#d9823b", "#9a58d0", "#3b7dd8"][k], unit: s.unit, points: s.points })) });
      drawWorld();
      ctx.on("year", drawWorld);
    }

    // Germany's beet area by Land
    const laender = byPrefix(market, "de_sugar_beet_area_ha_", ["faostat"]);
    if (laender.length) {
      const lBody = section(el, { origin: "external", title: "Germany's beet area by Land", note: "Hectares under sugar beet, by harvest year; the latest year each Land has published (Destatis 41241-0010)." });
      barList(lBody, {
        rows: laender.map((s) => { const [p, v] = s.points.at(-1); return { key: s.id, label: nameOf(s).replace(/^Germany, /, ""), sub: String(p), value: v, text: `${nf(v)} ha` }; })
          .sort((a, b) => b.value - a.value),
        ariaLabel: "Sugar beet area by Land",
      });
    }
    const used = [eu, world, ...beet, ...balance, ...producers, ...laender].filter(Boolean);
    const urls = [...new Set(used.flatMap((s) => s.source_urls || []))].slice(0, 8);
    await (await import("./marketMore.js")).mountMarketMore(ctx); // 464 more public series, UN Comtrade trade flows, the sector's representations in Brussels
    el.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("Market series: 104 public series, each with the source it was read from; the first sources:"))} ${urls.map(safeUrl).filter(Boolean).map((u, k) => `<a class="adv-src" href="${esc(u)}" target="_blank" rel="noopener">${k + 1}</a>`).join(" ")}</p>`);
  }
  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_annual_reports", "eurostat"], ["Beet statistics by country: Eurostat APRO_CPSH1."]));
  return {};
}
