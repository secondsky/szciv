// Heritage advisor (the Keeper of Wonders): the Group's story — the eras, the dated events of the Group and of
// Europe's sugar regime, and the works that carry them, by founding and by closure. Clicks travel to a year.
import { esc, el } from "../core/util.js";
import { section, sourcesHtml, selectBox } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { lensRow } from "./common.js";
import { divisionColor, divisionName, safeUrl } from "../../../ui/site.js";
import { pick, bi, t } from "../../../i18n.js";
import { mountFacts } from "./heritageFacts.js";

const eraOf = (h, y) => h.eras?.find((e) => y >= e.from && y <= e.to) || null;
const SCOPE = { eu: "Europe", company: "Group", germany: "Germany", sites: "Sites" };
/** Numbered source links of an event, each followed by the event's title for assistive technology ("source 1: …"). */
const sources = (e, title) => (e.source_urls || []).map(safeUrl).filter(Boolean).slice(0, 2)
  .map((u, k) => `<a class="adv-src" href="${esc(u)}" target="_blank" rel="noopener">${esc(t("source {}", [k + 1]))}<span class="sr-only" translate="no">: ${esc(title)}</span></a>`).join("");

export async function mount(ctx) {
  const { app, data, el: root, link } = ctx;
  const h = app.data.history;
  if (!h) { root.innerHTML = `<p class="adv-empty pad">${esc(t("The history of the Group is not part of this data build."))}</p>`; return {}; }
  // Read when a value is drawn: the year changes under the open dashboard.
  const shownYear = () => app.year ?? +h.years.at(-1).split("/")[0];
  const sites = data.levels.sites;
  const siteOfPlant = new Map(), plantOf = new Map();
  for (const r of sites.allRows) for (const p of r.o.plants || []) { siteOfPlant.set(p.key, r); plantOf.set(p.key, p); }
  const rowsOfEvent = (e) => (e.plants || []).map((k) => siteOfPlant.get(k)).filter(Boolean);

  // --- the eras: the one of the year the map shows is marked (and pressed), on every year change ----------------------------
  const eBody = section(root, { origin: "mixed", title: t("{} eras", [(h.eras || []).length]), note: "The chapters the timeline names. Click one to travel to its first year on record." });
  const list = document.createElement("div");
  list.className = "adv-era-list";
  list.setAttribute("role", "group");
  list.setAttribute("aria-label", t("Eras"));
  eBody.appendChild(list);
  const eraButtons = [];
  for (const e of h.eras || []) {
    const first = h.years.find((fy) => +fy.split("/")[0] >= e.from) || h.years[0];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "adv-era";
    b.innerHTML = `<span class="yrs">${e.from}–${e.to >= 2200 ? esc(t("today")) : e.to}</span><span class="nm">${esc(pick(e, "name"))}</span><span class="go" aria-hidden="true">›</span>`;
    b.title = t("Travel to fiscal year {}", [first]);
    b.onclick = () => app.setYear(+first.split("/")[0]);
    list.appendChild(b);
    eraButtons.push([e, b]);
  }
  const drawEras = () => {
    const era = eraOf(h, shownYear());
    for (const [e, b] of eraButtons) {
      const on = era === e;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
  };
  drawEras();
  ctx.on("year", drawEras);

  // --- events, with a filter by scope and by division --------------------------------------------------------------------
  const events = (h.events || []).slice().sort((a, b) => (+a.year || 0) - (+b.year || 0));
  const vBody = section(root, { origin: "mixed", title: "The story", note: events.length ? "Dated events from the Group's history and from Europe's sugar regime, each with the sources read for it. Click an event to travel to its fiscal year." : "The dated events are compiled from public sources; none are in this build yet." });
  if (!events.length) {
    vBody.innerHTML = `<p class="adv-empty pad">No events yet.</p>`;
  } else {
    // The divisions an event touches: those of its plants (as they are organised today).
    const divsOf = (e) => [...new Set((e.plants || []).map((k) => plantOf.get(k)?.division).filter(Boolean))];
    const order = app.data.meta?.division_order || [];
    const scopes = [...new Set(events.map((e) => e.scope).filter((s) => s && SCOPE[s]))];
    const touched = new Set(events.flatMap(divsOf));
    const divisions = [...order.filter((d) => touched.has(d)), ...[...touched].filter((d) => !order.includes(d))];
    const f = { scope: "all", division: "all" };
    const bar = el("div", "adv-row adv-evfilter");
    vBody.appendChild(bar);
    const count = el("p", "adv-note");
    count.setAttribute("role", "status");
    vBody.appendChild(count);
    const host = el("div");
    vBody.appendChild(host);
    if (scopes.length > 1) selectBox(bar, { label: t("Scope"), value: f.scope, options: [{ value: "all", label: t("All scopes") }, ...scopes.map((s) => ({ value: s, label: t(SCOPE[s]) }))], onChange: (v) => { f.scope = v; draw(); } });
    if (divisions.length) selectBox(bar, { label: t("Division"), value: f.division, options: [{ value: "all", label: t("All divisions") }, ...divisions.map((d) => ({ value: d, label: divisionName(d) }))], onChange: (v) => { f.division = v; draw(); } });
    const draw = () => {
      const list = events.filter((e) => (f.scope === "all" || e.scope === f.scope) && (f.division === "all" || divsOf(e).includes(f.division)));
      const byEra = new Map();
      for (const e of list) {
        const name = pick(eraOf(h, +e.year) || { name: "Other", name_de: "Übrige" }, "name");
        if (!byEra.has(name)) byEra.set(name, []);
        byEra.get(name).push(e);
      }
      host.innerHTML = "";
      for (const [name, list2] of byEra) {
        const h4 = document.createElement("h4");
        h4.className = "adv-h4";
        h4.textContent = name;
        host.appendChild(h4);
        const ol = document.createElement("ol");
        ol.className = "adv-events";
        for (const e of list2) {
          const li = document.createElement("li");
          li.className = "adv-event";
          const rows = rowsOfEvent(e), title = bi(e, "title");
          li.innerHTML = `<button type="button" class="adv-event-b" data-year="${esc(String(e.year ?? ""))}">
          <span class="yr">${esc(String(e.year ?? "–"))}</span><span class="tx"><b>${esc(title)}</b>${
            e.date || bi(e, "text") ? `<span>${e.date ? `<i class="dt">${esc(String(e.date))}</i> · ` : ""}${esc(bi(e, "text"))}</span>` : ""}</span>${
            e.scope ? `<span class="adv-tag">${esc(t(SCOPE[e.scope] || e.scope))}</span>` : ""}</button>
          ${sources(e, title)}`;
          const b = li.querySelector("button");
          b.onclick = () => app.setYear(+e.year);
          // The works the event names light up on the map while it is hovered — or focused with the keyboard.
          const lit = (on) => link.hover(on && rows.length ? rowsHighlight(sites, rows, { dim: true }) : null);
          b.onmouseenter = b.onfocus = () => lit(true);
          b.onmouseleave = b.onblur = () => lit(false);
          ol.appendChild(li);
        }
        host.appendChild(ol);
      }
      count.textContent = list.length === events.length ? t("{} events", [events.length]) : t("{} of {} events", [list.length, events.length]);
      if (!list.length) host.innerHTML = `<p class="adv-empty">${esc(t("No event matches."))}</p>`;
    };
    draw();
  }

  // --- the works that carry the story: by founding year, and by closure --------------------------------------------
  const plants = (test) => sites.allRows.flatMap((row) => (row.o.plants || []).filter(test).map((p) => ({ row, p })));
  const tiles = (body, items, yearOf, cls) => {
    const row = document.createElement("div");
    row.className = "adv-row";
    body.appendChild(row);
    const items2 = document.createElement("div");
    items2.className = "adv-tiles adv-tiles-wrap";
    body.appendChild(items2);
    for (const { row: r, p } of items.sort((a, b) => (yearOf(a) ?? 9999) - (yearOf(b) ?? 9999))) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `adv-era ${cls || ""}`;
      b.style.setProperty("--tc", divisionColor(p.division));
      b.innerHTML = `<span class="yrs">${esc(String(yearOf({ row: r, p })))}</span><span class="nm">${esc(pick(r.o, "name"))}</span><span class="sub">${esc(pick(p, "title"))}</span>`;
      b.onmouseenter = b.onfocus = () => link.hover(rowsHighlight(sites, [r]));
      b.onmouseleave = b.onblur = () => link.hover(null);
      b.onclick = () => sites.focus(r);
      items2.appendChild(b);
    }
  };
  mountFacts(ctx, root); // the research's facts, between the story and the works
  const founded = plants((p) => p.facts?.founded != null);
  const fBody = section(root, { origin: "group", title: "Works by founding year", note: "The founding years of the plants, where a source states one. Hover a work to see its site; click to open it." });
  tiles(fBody, founded, ({ p }) => p.facts.founded);
  const closed = plants((p) => p.facts?.closed != null && !p.predecessor && (p.until == null || p.since == null || p.until >= p.since));
  const cBody = section(root, { origin: "group", title: "Works closed", note: "Plants whose production ended while they belonged to the Group, by the year of closure. Closed works stay on the map as ruins." });
  tiles(cBody, closed, ({ p }) => p.facts.closed, "closed");
  cBody.appendChild(lensRow(ctx, [["division_reach", "Division reach lens"], ["beet_change", "Beet area change lens"]]));

  // --- what the Group published in the fiscal year the map shows ------------------------------------------------------
  // web/data/europe/releases.json (pipeline/build/releases.py): 596 dated releases; a title exists in the release's
  // own language only, so it is shown as it is (marked with its language). The year is read whenever the list is
  // drawn, and the view hears every year change from here on: the file may arrive after the year has already moved.
  const fyOf = (y) => `${y}/${String(y + 1).slice(-2)}`;
  let rel = null;
  const rHost = document.createElement("div");
  let rTitle = null;
  const drawRel = () => {
    if (!rTitle) return;
    const year = shownYear();
    const from = `${year}-03-01`, to = `${year + 1}-02-99`;  // a fiscal year runs from 1 March to the end of February
    const items = (rel?.releases || []).filter((x) => x.date >= from && x.date <= to);
    const byType = new Map();
    for (const x of items) byType.set(x.type, [...(byType.get(x.type) || []), x]);
    const types = rel?.types || {};
    rHost.innerHTML = rel == null
      ? `<p class="adv-empty">${esc(t("The Group's releases are not part of this data build."))}</p>`
      : items.length
        ? [...byType].map(([type, xs]) => `<h4 class="kf-h4">${esc(bi(types[type] || {}, "label") || type)} <span class="muted">${xs.length}</span></h4><ul class="rel-list">${
          xs.map((x) => `<li><span class="yr">${esc(x.date)}</span>${safeUrl(x.url) ? `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener" lang="${esc(x.lang)}">${esc(x.title)}</a>` : `<span lang="${esc(x.lang)}">${esc(x.title)}</span>`}</li>`).join("")}</ul>`).join("")
        : `<p class="adv-empty">${esc(t("No release is recorded for this fiscal year."))}</p>`;
    rTitle.textContent = t("What the Group announced in fiscal year {}", [fyOf(year)]);
  };
  ctx.on("year", drawRel);
  rel = await app.loadData("releases"); // null when the file is missing or invalid: the section then says so
  const rBody = section(root, { origin: "group", title: t("What the Group announced in fiscal year {}", [fyOf(shownYear())]), note: t("Releases of the fiscal year the map shows: press releases, ad-hoc announcements, guidance, results and dividend notices, each with its date and address.") });
  rTitle = rBody.parentElement.querySelector("h3");
  rBody.appendChild(rHost);
  drawRel();
  root.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_annual_reports", "sz_locations"], ["Site years: company history pages, press releases and Wikipedia, named at each plant."]));
  return {};
}
