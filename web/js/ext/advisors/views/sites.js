// Sites advisor (the Steward of the Hearth): every site of the Group by division and country, linked to the map.
// The dashboard shows the fiscal year the map shows — the sites the Group has in it, the plants operating in it or
// closed by then — and is drawn again when the year changes.
import { esc } from "../core/util.js";
import { int } from "../core/fmt.js";
import { barList, shareBar } from "../core/charts.js";
import { createTable } from "../core/table.js";
import { section, segmented, sourcesHtml } from "../core/view.js";
import { rowsHighlight } from "../core/data.js";
import { lensRow, year, live } from "./common.js";
import { divisionColor, divisionName, kindIcon, kindName, segmentName, productsText, plantState, safeUrl } from "../../../ui/site.js";
import { pick, t } from "../../../i18n.js";

export async function mount(ctx) {
  const { app, data, el, link } = ctx;
  const sites = data.levels.sites; // rows: the sites the Group has in the fiscal year the map shows (core/data.js)
  const countries = data.levels.countries;
  // The plants the Group has at a site in that year: operating or closed by then; one that joins later is not counted.
  const plantsOf = (r) => (r.o.plants || []).filter((p) => plantState(p, app.year) !== "absent");
  const divsOf = (r) => [...new Set(plantsOf(r).map((p) => p.division).filter(Boolean))];
  const kindsOf = (r) => [...new Set(plantsOf(r).map((p) => kindName(p.kind)))].join(" · ");
  // A site's records are its plants — and, on the world map, the Group's sales and representative offices (pipeline/build/sites.py).
  const withOffices = app.scene.statistics === false;
  const countText = (n) => (withOffices ? (n === 1 ? t("1 plant or office") : t("{} plants and offices", [n])) : (n === 1 ? t("1 plant") : t("{} plants", [n])));

  // --- the year in figures --------------------------------------------------------------------------------------------
  el.appendChild(live(ctx, (host) => {
    const rows = sites.rows;
    const nCountries = new Set(rows.map((r) => r.o.states?.[0]).filter(Boolean)).size;
    const divisions = new Set(rows.flatMap(divsOf));
    host.innerHTML = `<div class="adv-tiles">
    <div class="adv-tile" style="--tc:#c9a45c"><span class="k">Sites on the map</span><b>${int(rows.length)}</b><span class="s">${esc((app.scene.statistics ? t("production, research and seats in {}", [year(ctx)?.fy || "—"]) : t("production, research, seats and offices in {}", [year(ctx)?.fy || "—"])))}</span></div>
    <div class="adv-tile" style="--tc:#d9823b"><span class="k">${esc(withOffices ? "Plants and offices" : "Plants")}</span><b>${int(rows.reduce((a, r) => a + r.v.plants, 0))}</b><span class="s">on this map</span></div>
    <div class="adv-tile" style="--tc:#4fa3e0"><span class="k">Countries</span><b>${int(nCountries)}</b><span class="s">with Group sites</span></div>
    <div class="adv-tile" style="--tc:#2fb3b0"><span class="k">Divisions</span><b>${int(divisions.size)}</b><span class="s">companies</span></div>
  </div>`;
  }));

  // --- by division -------------------------------------------------------------------------------------------------
  let pinned = null, sb = null, table = null;
  const byDiv = (d) => sites.rows.filter((r) => divsOf(r).includes(d));
  const hl = (d) => rowsHighlight(sites, byDiv(d), { dim: true, color: divisionColor(d) });
  const toggle = (d) => {
    pinned = d == null || pinned === d ? null : d;
    sb?.setSelected(pinned);
    table?.setSelected(pinned ? new Set(byDiv(pinned).map((r) => r.key)) : null);
    link.base(pinned ? hl(pinned) : null, { frame: false });
  };
  const dBody = section(el, { origin: "group", title: "Sites by division", note: "Hover a division to light up its sites on the map; click to keep them." });
  dBody.appendChild(live(ctx, (host) => {
    const parts = [...new Set(sites.rows.flatMap(divsOf))].map((d) => ({ key: d, label: divisionName(d), value: byDiv(d).length, color: divisionColor(d), text: `${byDiv(d).length}` }));
    sb = shareBar(host, {
      parts,
      onHover: (p) => link.hover(p && p.key !== pinned ? hl(p.key) : null),
      onClick: (p) => toggle(p?.key),
    });
    sb.setSelected(pinned);
  }));
  dBody.appendChild(lensRow(ctx, [["division_reach", "Division reach lens"], ["site_distance", "Nearest site lens"], ["beet_distance", "Nearest sugar factory lens"]]));

  // --- by country --------------------------------------------------------------------------------------------------
  const cBody = section(el, { origin: "group", title: "Sites by country", note: "Hover a country to light up its sites; click to open the country." });
  cBody.appendChild(live(ctx, (host) => {
    const byCountry = new Map();
    for (const r of sites.rows) {
      const k = r.o.states?.[0] || "?";
      if (!byCountry.has(k)) byCountry.set(k, []);
      byCountry.get(k).push(r);
    }
    const cRows = [...byCountry.entries()].map(([k, rs]) => {
      const c = countries.byKey.get(k);
      return { key: k, label: c?.name || rs[0].v.country_name || k, sub: k, value: rs.length, text: `${rs.length}`, plants: rs.reduce((a, r) => a + r.v.plants, 0) };
    }).sort((a, b) => b.plants - a.plants || b.value - a.value);
    barList(host, {
      rows: cRows.map((r) => ({ key: r.key, label: r.label, sub: `${r.sub} · ${countText(r.plants)}`, value: r.plants, text: `${r.plants}` })),
      ariaLabel: withOffices ? t("Plants and offices by country") : t("Plants by country"),
      onHover: (r) => link.hover(r ? rowsHighlight(sites, byCountry.get(r.key), { dim: true }) : null),
      onClick: (r) => countries.byKey.get(r.key) && countries.focus(countries.byKey.get(r.key)),
    });
  }));

  // --- every site of the year ----------------------------------------------------------------------------------------
  const tBody = section(el, { origin: "group", title: "Every site", note: "Sort by any column; hover a site to see it on the map; click to open it." });
  let kind = "all";
  const segs = ["all", ...new Set(sites.allRows.flatMap((r) => r.o.segments || []))];
  const segRow = document.createElement("div");
  segRow.className = "adv-row";
  tBody.appendChild(segRow);
  const tableHost = document.createElement("div");
  tBody.appendChild(tableHost);
  const inSeg = () => (kind === "all" ? sites.rows : sites.rows.filter((r) => (r.o.segments || []).includes(kind)));
  table = createTable(tableHost, {
    caption: "Sites", rank: true, maxHeight: 360, search: "Find a site",
    rows: inSeg(), rowKey: (r) => r.key,
    columns: [
      { key: "name", label: "Site", align: "l", width: "minmax(0,1.3fr)", value: (r) => r.name, text: (r) => r.name },
      { key: "kinds", label: "Makes", align: "l", width: "minmax(0,1.5fr)", value: kindsOf, text: kindsOf },
      { key: "division", label: "Division", align: "l", width: "minmax(0,1.2fr)", value: (r) => divsOf(r).map(divisionName).join(", "), html: (r) => divsOf(r).map((d) => `<span class="dot" style="background:${esc(divisionColor(d))}"></span>${esc(divisionName(d))}`).join("<br>") },
      { key: "country", label: "Country", align: "l", width: "52px", value: (r) => r.v.country, text: (r) => r.v.country },
      { key: "plants", label: withOffices ? "Plants and offices" : "Plants", value: (r) => r.v.plants, text: (r) => String(r.v.plants) },
      { key: "size", label: "Size", value: (r) => r.v.size, text: (r) => String(r.v.size ?? "–") },
    ],
    sort: { key: "size", dir: "desc" },
    onHover: (r) => link.hover(r ? rowsHighlight(sites, [r]) : null),
    onClick: (r) => sites.focus(r),
  });
  segmented(segRow, {
    label: "Segment", value: kind,
    options: segs.map((s) => ({ value: s, label: s === "all" ? "All segments" : segmentName(s) })),
    onChange: (v) => { kind = v; table.setRows(inSeg()); },
  });
  ctx.on("year", () => table.setRows(inSeg()));
  // --- outside the map: the Group's plants beyond this scene, listed by country, with the way to the other map ----------
  // (offmap.json of the Europe scene; the world map has none beyond it).
  let off = null;
  try { off = await app.loadData("offmap"); } catch { off = null; }
  if (Array.isArray(off) && off.length) {
    const oBody = section(el, { origin: "group", title: "Outside the Europe map", note: "Plants of the Group beyond this scene, by country: they are not drawn, but their facts are the same curated ones." });
    oBody.insertAdjacentHTML("beforeend", `<p class="adv-other-map"><button type="button" class="btn" data-other-map>${esc(t("Open the world map"))}</button></p>`);
    // The other map's address is computed when the button is used: it then holds the year and the selection of that moment.
    oBody.querySelector("[data-other-map]").onclick = () => { location.href = app.scene.otherUrl(); };
    oBody.appendChild(live(ctx, (host) => {
      const list = off.filter((p) => plantState(p, app.year) !== "absent");
      const byCountry = new Map();
      for (const p of list) {
        if (!byCountry.has(p.country_code)) byCountry.set(p.country_code, { code: p.country_code, name: pick(p, "country"), plants: [] });
        byCountry.get(p.country_code).plants.push(p);
      }
      host.innerHTML = "";
      barList(host, {
        rows: [...byCountry.values()].sort((a, b) => b.plants.length - a.plants.length).map((c) => ({ key: c.code, label: c.name, sub: c.code, value: c.plants.length, text: String(c.plants.length) })),
        ariaLabel: "Plants outside the map by country",
      });
      host.insertAdjacentHTML("beforeend", list.length ? `<ul class="adv-offmap">${list.map((p) => `<li><span style="color:${divisionColor(p.division)}">${kindIcon(p.kind, 14)}</span><span><b>${esc(pick(p, "title"))}</b>${
        p.since != null ? ` <span class="muted">${esc(t("in the Group since {}", [p.since]))}</span>` : ""}${p.until != null ? ` <span class="lq closed">${esc(t("closed"))}</span>` : ""}<br><span class="muted">${esc(pick(p, "town"))}, ${esc(pick(p, "country"))} · ${esc(kindName(p.kind))} · ${esc(divisionName(p.division))}${
        (p.facts?.products || []).length ? ` · ${esc(productsText({ products: p.facts.products.slice(0, 3) }))}` : ""}</span>${(p.source_urls || []).some(safeUrl) ? ` <a class="adv-src" href="${esc(p.source_urls.find(safeUrl))}" target="_blank" rel="noopener">${esc(t("source"))}</a>` : ""}</span></li>`).join("")}</ul>` : `<p class="adv-empty">${esc(t("No data."))}</p>`);
    }));
  }
  el.insertAdjacentHTML("beforeend", sourcesHtml(data, ["sz_locations"], [
    "Size is a score of a site's plants (a factory 4–5, a seat 5, a farm 1), not a headcount: the Group publishes no staff numbers per plant.",
  ]));
  return { destroy() {} };
}
