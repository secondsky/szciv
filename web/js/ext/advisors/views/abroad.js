// Abroad advisor (the Ambassador): the Group outside Europe — its plants, offices and companies by country, the figures
// the Group publishes by region, and what its reports say about a site — from the Group's own publications alone
// (abroad.json, pipeline/build/abroad.py). The view sits on both maps: on the world map a row opens the site or the
// country; on the Europe map it leads to the world map. Parts that show the fiscal year the map shows are drawn again
// when the year changes.
import { esc, fin, refocus } from "../core/util.js";
import { barList } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { section, segmented, sourcesHtml } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { year, live } from "./common.js";
import { divisionColor, divisionName, kindIcon, kindName, plantState, safeUrl, segmentName } from "../../../ui/site.js";
import { dateWords, decimal, int, num } from "../../../format.js";
import { bi, pick, t } from "../../../i18n.js";

const METRICS = ["revenue", "non_current_assets", "capital_expenditure", "employees"];
const BREAKDOWNS = ["region", "continent", "eastern_europe"];
const SEGMENT_KEY = { "Sugar segment": "sugar", "Special products segment": "special", "CropEnergies segment": "cropenergies", "Starch segment": "starch", "Fruit segment": "fruit" };
// Labels of the keys the data carries, each handed to t() as a literal so the German dictionary is checked for it.
const metricLabel = () => ({ revenue: t("Revenue"), non_current_assets: t("Non-current assets"), capital_expenditure: t("Capital expenditure"), employees: t("Staff") });
// the figure in a sentence ("figures by region for staff"): the German needs the dative form
const metricTopic = () => ({ revenue: t("revenue"), non_current_assets: t("non-current assets"), capital_expenditure: t("capital expenditure"), employees: t("staff") });
const breakdownLabel = () => ({ region: t("By region"), continent: t("By continent"), eastern_europe: t("Eastern European companies") });
const factLabel = () => ({ joined_group: t("In the Group since"), founded: t("Founded"), closed: t("Closed"), sold: t("Sold"), employees: t("Staff"), capacity: t("Capacity"),
  output: t("Output"), investment: t("Investment"), products: t("Products"), raw_material: t("Raw material"), ownership_pct: t("Shareholding"), other: t("Also stated") });
const unitWord = (u) => ({ year: "", people: t("people"), "t/year": t("t/year"), "%": "%", "EUR million": t("€ million"), "text": "" }[u] ?? u);

/** A figure by region as the report prints it: DM and euros in millions (AGRANA prints thousands; they are shown in millions,
 *  which the note under the bars says), people, and the shares of the one pie chart. */
function figure(r) {
  if (!fin(r.value)) return "–";
  if (r.unit === "%") return `${decimal(String(r.value))} %`;
  if (r.unit === "people") return int(r.value);
  if (r.unit === "EUR thousand") return num(r.value / 1000, 1);
  return num(r.value, 1);
}
const regionUnit = (r) => (r.unit === "DM million" ? t("DM million") : r.unit === "%" ? "%" : r.unit === "people" ? t("people") : t("€ million"));
const srcLink = (url) => (safeUrl(url) ? `<a class="adv-src" href="${esc(url)}" target="_blank" rel="noopener">${esc(t("source"))}</a>` : "");
const isOffice = (s) => s.kind === "office" || s.kind === "sales";
/** "1 plant" or "2 plants": the interface languages form the plural differently, so both forms go through t() —
 *  the plural with its number (a template handed to t() without arguments would lose its placeholder). "" for none. */
const count = (n, singular, plural) => (n ? (n === 1 ? t(singular) : t(plural, [n])) : "");

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  const world = app.scene.id === "world";
  let ab = null;
  try { ab = await app.loadData("abroad"); } catch { ab = null; }
  if (!ab || !Array.isArray(ab.sites)) {
    el.insertAdjacentHTML("beforeend", `<p class="adv-empty pad">${esc(t("The figures of the Group outside Europe are not part of this data build."))}</p>`);
    return { destroy() {} };
  }
  const sites = data.levels.sites;
  const countries = data.levels.countries;
  const state = countries.byKey.get.bind(countries.byKey);
  const countryName = (code) => pick(state(code)?.o || {}, "name") || ab.countries.find((c) => c.code === code)?.name || code;
  // A row's way to its place: the site or the country on this map, or on the world map with the year the map shows
  // (app.year — the address bar follows the view a tick later).
  const toWorld = (params) => {
    const h = new URLSearchParams();
    if (app.year != null) h.set("fy", String(app.year));
    for (const [k, v] of Object.entries(params)) h.set(k, v);
    return app.scene.otherUrl({ city: null, hash: h.toString() });
  };
  const siteRow = (key) => sites.allRows.find((r) => (r.o.plants || []).some((p) => p.key === key));
  const openSite = (key) => {
    const r = siteRow(key);
    if (world) { if (r) sites.focus(r); return; } // a site of this map: opened here, or nowhere (it is not in the fiscal year)
    location.href = toWorld({ city: key });
  };
  const openCountry = (code) => {
    if (world && state(code)) return countries.focus(state(code));
    location.href = toWorld({ state: code });
  };
  const placeBtn = (attrs, label) => `<button type="button" class="adv-mini" ${attrs}>${esc(label)}</button>`;
  const siteBtn = (key) => placeBtn(`data-site="${esc(key)}"`, world ? t("Show on the map") : t("Open on the world map"));
  const countryBtn = (code) => placeBtn(`data-country="${esc(code)}"`, countryName(code));
  el.addEventListener("click", (e) => {
    const s = e.target.closest("[data-site]");
    const c = e.target.closest("[data-country]");
    if (s) openSite(s.dataset.site);
    else if (c) openCountry(c.dataset.country);
  });
  // The sites the Group has in the fiscal year the map shows: one that joins later is not listed; a closed one is (as closed).
  const shown = (s) => plantState({ since: s.since, until: s.until }, app.year) !== "absent";

  if (!world) {
    // The way to the other map, computed when it is used: the address then holds the year and the selection of that moment.
    el.insertAdjacentHTML("beforeend", `<p class="adv-callout">${esc(t("These sites lie beyond the Europe map. The world map draws them where they are, from the Group's own publications alone."))} <button type="button" class="btn" data-other-map>${esc(t("Open the world map"))}</button></p>`);
    el.querySelector("[data-other-map]").onclick = () => { location.href = app.scene.otherUrl(); };
  }

  // --- the year in figures --------------------------------------------------------------------------------------------
  const officeKeys = new Set(ab.offices.map((o) => o.key));
  el.appendChild(live(ctx, (host) => {
    const plants = ab.sites.filter((s) => !isOffice(s) && shown(s));
    const closed = plants.filter((s) => plantState({ since: s.since, until: s.until }, app.year) === "ruin").length;
    const offices = ab.sites.filter((s) => isOffice(s) && shown(s));
    const dated = offices.filter((s) => officeKeys.has(s.key)).length;
    const nCountries = new Set(plants.map((s) => s.country)).size;
    const divisions = new Set(plants.map((s) => s.division).filter(Boolean));
    const fy = year(ctx)?.fy || "—";
    host.innerHTML = `<div class="adv-tiles">
    <div class="adv-tile" style="--tc:#c9a45c"><span class="k">${esc(t("Countries"))}</span><b>${int(nCountries)}</b><span class="s">${esc(t("with Group plants"))}</span></div>
    <div class="adv-tile" style="--tc:#d9823b"><span class="k">${esc(t("Plants"))}</span><b>${int(plants.length)}</b><span class="s">${esc(closed ? t("in {}, {} of them closed", [fy, closed]) : t("in {}", [fy]))}</span></div>
    <div class="adv-tile" style="--tc:#4fa3e0"><span class="k">${esc(t("Offices"))}</span><b>${int(offices.length)}</b><span class="s">${esc(dated === offices.length ? t("in the lists of shareholdings") : t("{} of them dated in the lists of shareholdings", [dated]))}</span></div>
    <div class="adv-tile" style="--tc:#2fb3b0"><span class="k">${esc(t("Companies"))}</span><b>${int(ab.companies.length)}</b><span class="s">${esc(t("as of {}", [dateWords(ab.as_of)]))}</span></div>
    <div class="adv-tile" style="--tc:#9a58d0"><span class="k">${esc(t("Divisions"))}</span><b>${int(divisions.size)}</b><span class="s">${esc(t("with plants here"))}</span></div>
  </div>`;
  }));

  // --- figures by region -----------------------------------------------------------------------------------------------
  // What the Group's reports print by region for the fiscal year the map shows: the leaf rows of each printed table as bars
  // (a subtotal would count its rows twice) and the table's total beneath. The region names are the report's own.
  let metric = METRICS[0];
  let entity = null;
  const rBody = section(el, { origin: "group", title: t("Figures by region"), note: t("What the Group's reports state by region for the fiscal year the map shows. The region names are the report's own and change over the years.") });
  const drawRegions = (host) => {
    const fy = year(ctx)?.fy;
    const of = (m, e) => ab.regions.filter((r) => r.metric === m && r.fy === fy && r.entity === e);
    // the reports read by region are the two groups' (the Südzucker Group first, then AGRANA); a segment's rows have their own table below
    const entities = (m) => [...new Set(ab.regions.filter((r) => r.metric === m && r.fy === fy && r.entity.endsWith("Group")).map((r) => r.entity))]
      .sort((a, b) => (a === "Südzucker Group" ? -1 : b === "Südzucker Group" ? 1 : a.localeCompare(b)));
    if (!entity || !entities(metric).includes(entity)) entity = entities(metric)[0] || entity; // keep the choice while it has figures
    const controls = document.createElement("div");
    controls.className = "adv-row";
    const out = document.createElement("div");
    host.append(controls, out);
    const paint = () => {
      out.replaceChildren();
      const rows = of(metric, entity);
      const tables = [...new Set(rows.map((r) => r.breakdown))].sort((a, b) => BREAKDOWNS.indexOf(a) - BREAKDOWNS.indexOf(b));
      for (const b of tables) {
        const tr = rows.filter((r) => r.breakdown === b);
        const leaves = tr.filter((r) => r.role === "leaf").sort((a, c) => c.value - a.value);
        const total = tr.find((r) => r.role === "total");
        const details = tr.filter((r) => r.role === "detail");
        if (tables.length > 1) out.insertAdjacentHTML("beforeend", `<h4 class="adv-h4">${esc(breakdownLabel()[b] || b)}</h4>`);
        barList(out, {
          ariaLabel: t("Figures by region"),
          rows: leaves.map((r) => {
            const own = details.filter((d) => d.part_of === r.region);
            return { key: r.region, label: pick(r, "region"), value: r.value, text: figure(r), sub: own.map((d) => pick(d, "region")).join(", ") };
          }),
        });
        const notes = [
          total ? `${pick(total, "region")}: ${figure(total)} ${regionUnit(total)}` : "",
          ...details.map((d) => t("{}: {} {} (part of {})", [pick(d, "region"), figure(d), regionUnit(d), pick({ region: d.part_of }, "region")])),
          tr[0].unit === "EUR thousand" ? t("The report prints € thousand; shown here in € million.") : "",
          metric === "employees" && entity === "AGRANA Group" && b === "region" ? t("Average full-time equivalents of the year.") : "",
          metric === "employees" && entity === "AGRANA Group" && b === "continent" ? t("Headcount at the balance sheet date, as the sustainability statement prints it.") : "",
          b === "eastern_europe" ? t("The companies of Eastern Europe as the note defines them: Hungary, Slovakia, the Czech Republic, Romania, Bulgaria, Poland, Russia, Ukraine and Turkey, which lie in several of the regions above.") : "",
        ].filter(Boolean);
        if (notes.length) out.insertAdjacentHTML("beforeend", `<p class="adv-note">${notes.map(esc).join(" ")}</p>`);
      }
      if (!tables.length) out.insertAdjacentHTML("beforeend", `<p class="adv-empty">${esc(t("For fiscal year {}, the Group published no figures by region for {}.", [fy || "—", metricTopic()[metric]]))}</p>`);
    };
    const repaint = () => refocus(host, () => { host.replaceChildren(); drawRegions(host); });
    segmented(controls, {
      label: t("Figure"), value: metric,
      options: METRICS.map((m) => ({ value: m, label: metricLabel()[m] })),
      onChange: (v) => { metric = v; repaint(); },
    });
    const es = entities(metric);
    if (es.length > 1) segmented(controls, { label: t("Report"), value: entity, options: es.map((e) => ({ value: e, label: e })), onChange: (v) => { entity = v; repaint(); } });
    paint();
  };
  rBody.appendChild(live(ctx, drawRegions));

  // --- revenues by segment and destination -------------------------------------------------------------------------------
  const sBody = section(el, { origin: "group", title: t("Revenues by segment and destination"), note: t("What the Group's revenue note states for the United Kingdom, the USA and the other countries outside the EU, by segment.") });
  sBody.appendChild(live(ctx, (host) => {
    const fy = year(ctx)?.fy;
    const rows = ab.regions.filter((r) => r.metric === "revenue" && r.fy === fy && r.entity in SEGMENT_KEY);
    host.innerHTML = "";
    if (!rows.length) {
      host.insertAdjacentHTML("beforeend", `<p class="adv-empty">${esc(t("For fiscal year {}, the Group prints no revenues by segment and destination.", [fy || "—"]))}</p>`);
      return;
    }
    const segs = Object.keys(SEGMENT_KEY).filter((s) => rows.some((r) => r.entity === s));
    const dests = [...new Set(rows.map((r) => r.region))];
    const cell = (seg, dest) => { const r = rows.find((x) => x.entity === seg && x.region === dest); return r ? num(r.value, 1) : "·"; };
    host.insertAdjacentHTML("beforeend", `<p class="adv-note">${esc(t("€ million, fiscal year {}. A dot is a cell the note does not print.", [fy]))}</p>
      <div class="mc-scroll"><table class="mc-table"><thead><tr><th>${esc(t("Segment"))}</th>${dests.map((d) => `<th>${esc(pick(rows.find((r) => r.region === d), "region"))}</th>`).join("")}</tr></thead>
      <tbody>${segs.map((s) => `<tr><th scope="row">${esc(segmentName(SEGMENT_KEY[s]))}</th>${dests.map((d) => `<td>${cell(s, d)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
  }));

  // --- plants and offices by country ------------------------------------------------------------------------------------
  const cBody = section(el, { origin: "group", title: t("Plants and offices by country"), note: world ? t("Hover a country to light up its sites; click to open it.") : t("Click a country to open it on the world map.") });
  cBody.appendChild(live(ctx, (host) => {
    const by = new Map();
    for (const s of ab.sites.filter(shown)) {
      if (!by.has(s.country)) by.set(s.country, { code: s.country, plants: 0, offices: 0, rows: [] });
      const c = by.get(s.country);
      c[isOffice(s) ? "offices" : "plants"] += 1;
      const r = siteRow(s.key);
      if (r) c.rows.push(r);
    }
    const list = [...by.values()].sort((a, b) => b.plants - a.plants || b.offices - a.offices || a.code.localeCompare(b.code));
    host.innerHTML = "";
    barList(host, {
      ariaLabel: t("Plants and offices by country"),
      rows: list.map((c) => ({ key: c.code, label: countryName(c.code), sub: c.code, value: c.plants + c.offices,
        text: [count(c.plants, "1 plant", "{} plants"), count(c.offices, "1 office", "{} offices")].filter(Boolean).join(" · ") })),
      onHover: (r) => link.hover(r && world ? rowsHighlight(sites, by.get(r.key).rows, { dim: true }) : null),
      onClick: (r) => r && openCountry(r.key),
    });
  }));

  // --- every plant and office ---------------------------------------------------------------------------------------------
  const tBody = section(el, { origin: "group", title: t("Every plant and office"), note: t("Sort by any column; hover a site to see it on the map; click to open it.") });
  const tableHost = document.createElement("div");
  tBody.appendChild(tableHost);
  const rowsIn = () => ab.sites.filter(shown);
  const makes = (r) => [kindName(r.kind), (r.products || []).join(", ")].filter(Boolean).join(" · ");
  // the site's name, with the year its last campaign ended when it is closed by the year the map shows
  const nameOf = (r) => `${pick(r, "title")}${r.until != null && (app.year == null || app.year > r.until) ? ` — ${t("closed {}", [r.until + 1])}` : ""}`;
  const table = createTable(tableHost, {
    caption: t("Plants and offices"), rank: true, maxHeight: 360, search: t("Find a site"),
    searchText: (r) => `${pick(r, "title")} ${pick(r, "town")} ${countryName(r.country)}`,
    rows: rowsIn(), rowKey: (r) => r.key,
    columns: [
      { key: "name", label: t("Site"), align: "l", width: "minmax(0,1.6fr)", value: (r) => pick(r, "title"), text: nameOf },
      { key: "town", label: t("Town"), align: "l", width: "minmax(0,1fr)", value: (r) => pick(r, "town"), text: (r) => pick(r, "town") },
      { key: "country", label: t("Country"), align: "l", width: "minmax(0,0.9fr)", value: (r) => countryName(r.country), text: (r) => countryName(r.country) },
      { key: "makes", label: t("Makes"), align: "l", width: "minmax(0,1.3fr)", value: makes, text: makes, hideBelow: 520 },
      { key: "division", label: t("Division"), align: "l", width: "minmax(0,0.9fr)", value: (r) => divisionName(r.division), text: (r) => divisionName(r.division), hideBelow: 620 },
      { key: "since", label: t("Since"), value: (r) => r.since, text: (r) => (r.since != null ? String(r.since) : "–"), title: t("The year the site joined the Group; a dash where the Group does not state it.") },
      { key: "facts", label: t("Facts"), value: (r) => r.facts.length, text: (r) => String(r.facts.length), title: t("Figures the Group publishes about the site") },
    ],
    sort: { key: "facts", dir: "desc" },
    onHover: (r) => link.hover(r && world ? rowsHighlight(sites, [siteRow(r.key)].filter(Boolean)) : null),
    onClick: (r) => openSite(r.key),
  });
  ctx.on("year", () => table.setRows(rowsIn()));

  // --- events abroad -------------------------------------------------------------------------------------------------------
  const eBody = section(el, { origin: "group", title: t("Events abroad"), note: t("Dated events as the Group states them: all of them in the latest year, otherwise those up to the fiscal year the map shows; newest first.") });
  eBody.appendChild(live(ctx, (host) => {
    const y = app.year;
    const list = ab.events.filter((e) => y == null || e.fy == null || e.fy <= y).slice().sort((a, b) => b.date.localeCompare(a.date));
    host.innerHTML = list.length ? `<ol class="adv-events">${list.map((e) => `<li class="adv-event adv-evt"><span class="yr">${esc(e.date)}</span><span class="tx"><b>${esc(bi(e, "title"))}</b>${bi(e, "title") ? " " : ""}${esc(bi(e, "text"))}${
      e.site_key ? ` ${siteBtn(e.site_key)}` : ""}${e.country ? ` ${countryBtn(e.country)}` : ""}<span>${esc(e.quote)}</span> ${srcLink(e.source_url)}</span></li>`).join("")}</ol>`
      : `<p class="adv-empty">${esc(t("No event on record up to fiscal year {}.", [year(ctx)?.fy || "—"]))}</p>`;
  }));

  // --- what the Group publishes per site -----------------------------------------------------------------------------------
  const withFacts = ab.sites.filter((s) => s.facts.length);
  const fBody = section(el, { origin: "group", title: t("What the Group publishes per site"), note: t("Every figure with the sentence it stands in and its source, as the Group publishes it. Where it publishes nothing about a site, the site has no entry here."), open: false });
  fBody.insertAdjacentHTML("beforeend", `<ul class="adv-facts">${withFacts.map((s) => `<li><details><summary><span class="ic" style="color:${divisionColor(s.division)}">${kindIcon(s.kind, 14)}</span><b>${esc(pick(s, "title"))}</b><span class="muted">${esc(pick(s, "town"))} · ${esc(t("{}", [s.facts.length]))}</span></summary>
    <div class="adv-fact-body">${siteBtn(s.key)}
    ${s.facts.map((f) => `<p class="adv-fact"><span class="k">${esc(factLabel()[f.metric] || f.metric)}</span> <b>${esc(f.unit === "text" ? t(f.value) : `${num(Number(f.value), 1)}${unitWord(f.unit) ? ` ${unitWord(f.unit)}` : ""}`)}</b>${
      f.year ? ` <span class="muted">(${esc(f.year)})</span>` : ""}${f.note && f.note !== f.value ? ` ${esc(t(f.note))}` : ""}<br><q>${esc(f.quote)}</q> ${srcLink(f.source_url)}</p>`).join("")}
    </div></details></li>`).join("")}</ul>`);

  // --- offices in the lists of shareholdings ----------------------------------------------------------------------------------
  const oBody = section(el, { origin: "group", title: t("Offices in the lists of shareholdings"), note: t("What the lists of shareholdings state about the Group's sales and representative offices outside Europe; the stake is printed as the list prints it.") });
  createTable(oBody, {
    caption: t("Offices"), maxHeight: 280,
    rows: ab.offices, rowKey: (r) => r.key,
    columns: [
      { key: "name", label: t("Office"), align: "l", width: "minmax(0,1.7fr)", value: (r) => r.title, text: (r) => r.title },
      { key: "country", label: t("Country"), align: "l", width: "minmax(0,1fr)", value: (r) => countryName(r.country), text: (r) => countryName(r.country) },
      { key: "first", label: t("Listed since"), value: (r) => r.first_listed, text: (r) => r.first_listed || "–" },
      { key: "last", label: t("Listed until"), value: (r) => r.last_listed, text: (r) => r.last_listed || "–" },
      { key: "pct", label: t("Stake"), value: (r) => Number(String(r.ownership_pct ?? "").replace(",", ".")) || null, text: (r) => (r.ownership_pct != null ? `${r.ownership_pct} %` : "–"), title: t("as the list prints it") },
      { key: "form", label: t("Legal form"), align: "l", width: "minmax(0,0.8fr)", value: (r) => r.legal_form, text: (r) => r.legal_form || "–", hideBelow: 640 },
      { key: "activity", label: t("Activity"), align: "l", width: "minmax(0,1.8fr)", value: (r) => r.activity, text: (r) => (r.activity ? t(r.activity) : "–"), hideBelow: 560 },
    ],
    sort: { key: "country", dir: "asc" },
    onClick: (r) => openSite(r.key),
  });

  // --- companies --------------------------------------------------------------------------------------------------------------
  const mBody = section(el, { origin: "group", title: t("Group companies"), note: t("The companies outside Europe in the lists of shareholdings of {}, as the lists name them; click a row for its country.", [dateWords(ab.as_of)]) });
  createTable(mBody, {
    caption: t("Group companies"), maxHeight: 300, search: t("Find a company"),
    rows: ab.companies, rowKey: (r) => r.name,
    columns: [
      { key: "name", label: t("Company"), align: "l", width: "minmax(0,1.9fr)", value: (r) => r.name, text: (r) => r.name },
      { key: "country", label: t("Country"), align: "l", width: "minmax(0,1fr)", value: (r) => countryName(r.country), text: (r) => countryName(r.country) },
      { key: "town", label: t("Town"), align: "l", width: "minmax(0,0.9fr)", value: (r) => r.town, text: (r) => r.town || "–", hideBelow: 520 },
      { key: "pct", label: t("Stake"), value: (r) => r.ownership_pct, text: (r) => (r.as_printed ? `${r.as_printed} %` : "–"), title: t("as the list prints it") },
      { key: "segment", label: t("Segment"), align: "l", width: "minmax(0,0.9fr)", value: (r) => r.segment, text: (r) => (r.segment ? segmentName(r.segment) : "–"), hideBelow: 420 },
      { key: "activity", label: t("Activity"), align: "l", width: "minmax(0,1.8fr)", value: (r) => r.activity, text: (r) => pick(r, "activity") || "–", hideBelow: 640 },
    ],
    sort: { key: "country", dir: "asc" },
    onClick: (r) => openCountry(r.country),
  });

  // --- no longer listed --------------------------------------------------------------------------------------------------------
  const gBody = section(el, { origin: "group", title: t("No longer listed"), note: t("Companies the lists of shareholdings named outside Europe in earlier years, as far back as the list of 2007, and name no longer.") });
  createTable(gBody, {
    caption: t("No longer listed"), maxHeight: 300, search: t("Find a company"),
    rows: ab.gone, rowKey: (r) => `${r.name} ${r.first_as_of}`,
    columns: [
      { key: "name", label: t("Company"), align: "l", width: "minmax(0,2fr)", value: (r) => r.name, text: (r) => r.name },
      { key: "country", label: t("Country"), align: "l", width: "minmax(0,1fr)", value: (r) => countryName(r.country), text: (r) => countryName(r.country) },
      { key: "first", label: t("First list"), value: (r) => r.first_as_of, text: (r) => (r.first_as_of ? r.first_as_of.slice(0, 4) : "–"), title: t("The year of the list of shareholdings that first names the company") },
      { key: "last", label: t("Last list"), value: (r) => r.last_as_of, text: (r) => (r.last_as_of ? r.last_as_of.slice(0, 4) : "–"), title: t("The year of the last list of shareholdings that names the company") },
      { key: "pct", label: t("Stake"), value: (r) => Number(String(r.ownership_pct_as_printed ?? "").replace(",", ".")) || null, text: (r) => r.ownership_pct_as_printed || "–" },
      { key: "activity", label: t("Activity"), align: "l", width: "minmax(0,1.8fr)", value: (r) => r.activity, text: (r) => pick(r, "activity") || "–", hideBelow: 640 },
    ],
    sort: { key: "last", dir: "desc" },
    onClick: (r) => openCountry(r.country),
  });

  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_locations", "hgb_lists", "listed_reports"], [
    t("Everything here is from the Group's own publications: its location directory, its lists of shareholdings and its annual reports. No public statistic is shown."),
    t("Each figure is taken from the report of its own year, as that report prints it: the region names and their outlines change, and a later report may restate a figure."),
    t("Staff by region is what each report prints: a headcount in the older reports, full-time equivalents in the newer ones."),
    t("The lists of shareholdings print the share of the direct holder where another company of the Group holds the stake."),
    t("A company missing from a later list is not necessarily sold: the lists name what the law requires, no more."),
  ]));
  return { destroy() {} };
}
