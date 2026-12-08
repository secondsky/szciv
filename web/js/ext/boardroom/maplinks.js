// The map links of a role: its lens (the mode sets it and restores the viewer's on exit) and its highlight — the sites
// its highlight kind names in the fiscal year — with the site table that lists them and lights a row's site on the map
// (the advisors' linker). A click on a row opens the site; "Frame on map" flies to the highlight.
import { rowsHighlight } from "../advisors/core/data.js";
import { frameBox } from "../advisors/core/frame.js";
import { live } from "../advisors/views/common.js";
import { section } from "../advisors/core/view.js";
import { esc, fin } from "../advisors/core/util.js";
import { bi, nf, pick, t } from "../../i18n.js";
import { cityName, segmentName } from "../../ui/site.js";
import { SEGMENT_COLORS, SEGMENTS, etsYear, fmt, plantEvents, segOf } from "./model.js";

const COLORS = { closes: "#f0a080", joins: "#9ad98a", emitters: "#f3b560" };

/** What a role highlights in the fiscal year: {title, color, none, valueHead?, rows: [{id, sub, value}]} — city ids with what the table says of them. */
export function highlightOf(D) {
  const { app, board, role } = D, fy = D.fy(), h = app.data.history;
  const kind = role.highlight?.kind || "none";
  if (kind === "closed_in_year" || kind === "joined_in_year") {
    const k = kind === "closed_in_year" ? "closes" : "joins";
    const keys = new Set(plantEvents(h, k, fy).flatMap((e) => e.plants)); // the plants the events name
    const rows = [];
    for (const c of app.data.cities) {
      const named = (c.plants || []).filter((p) => keys.has(p.key)).map((p) => bi(p, "title"));
      if (named.length) rows.push({ id: c.id, sub: named.join(", "), value: "" });
    }
    return { title: t(k === "closes" ? "Plants closed in {}" : "Plants joined in {}", [fy.fy]), color: COLORS[k], rows,
      none: k === "closes" ? t("No plant closed in this fiscal year.") : t("No plant joined the Group in this fiscal year.") };
  }
  if (kind === "largest_emitters") {
    const y = etsYear(board, fy), n = role.highlight?.n || 5;
    if (!y) return { title: t("The largest emitters"), color: COLORS.emitters, rows: [], none: t("No year of the emissions trading at or before this fiscal year has verified figures.") };
    const top = (board.data.ets.sites || []).map((s) => ({ id: s.id, v: s.verified?.[y.year] ?? null })).filter((s) => fin(s.v)).sort((a, b) => b.v - a.v).slice(0, n);
    return { title: t("The {} largest emitters in ETS {}", [top.length || n, y.year]), color: COLORS.emitters, valueHead: t("Verified emissions"),
      rows: top.map((s, k) => ({ id: s.id, sub: t("rank {}", [k + 1]), value: fmt("t", s.v) })), none: t("No site has a verified figure for this ETS year.") };
  }
  if (kind === "segment_cut") {
    let seg = null; // the segment with the largest fall in employees on the previous year
    for (const s of SEGMENTS) {
      const cur = segOf(h, s, "employees", fy.i), prev = fy.i > 0 ? segOf(h, s, "employees", fy.i - 1) : null;
      if (fin(cur) && fin(prev) && cur < prev && (!seg || prev - cur > seg.fall)) seg = { s, fall: prev - cur };
    }
    if (!seg) return { title: t("The segment that shed most staff"), color: "#c9a45c", rows: [], none: t("No segment with published figures had fewer employees than in the previous fiscal year.") };
    const rows = D.data.levels.sites.rows.filter((r) => (r.o.segments || []).includes(seg.s)).map((r) => ({ id: r.key, sub: t("{} plants", [r.v.plants]), value: "" }));
    return { title: t("{} shed {} employees on the previous year", [segmentName(seg.s), nf(seg.fall)]), color: SEGMENT_COLORS[seg.s], rows };
  }
  return null;
}

/** The Group's sites on the statistical map, framed beside the dock: the box main.js frames at home. */
export function frameGroup(app) {
  const g = app.w.grid, owner = app.w.raw.owner;
  const placed = app.data.cities.filter((c) => c.cell != null);
  const inMap = placed.filter((c) => owner[c.cell] >= 0);
  const cells = (inMap.length ? inMap : placed).map((c) => c.cell);
  if (!cells.length) return false;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const i of cells) { x0 = Math.min(x0, g.cx(i)); x1 = Math.max(x1, g.cx(i)); y0 = Math.min(y0, g.cy(i)); y1 = Math.max(y1, g.cy(i)); }
  const pad = 3 * g.R; // two hexes of country around the outermost sites, plus the banner height above them
  return frameBox(app, { x0: x0 - g.R - pad, y0: y0 - g.R - pad - 2 * g.R, x1: x1 + g.R + pad, y1: y1 + g.R + pad }, { pad: 16, maxScale: Infinity }) != null;
}

function tableHtml(hl, app) {
  const value = hl.rows.some((r) => r.value);
  return `<div class="bd-table-wrap"><table class="bd-table"><thead><tr><th scope="col">${esc(t("Site"))}</th><th scope="col">${esc(t("What the map highlights"))}</th>${value ? `<th scope="col" class="n">${esc(hl.valueHead)}</th>` : ""}</tr></thead>
    <tbody>${hl.rows.map((r) => {
      const c = app.cityById.get(r.id);
      return `<tr data-row="${esc(r.id)}"><th scope="row"><button type="button" class="bd-site" data-site="${esc(r.id)}">${c ? esc(cityName(c)) : esc(r.id)}</button><small>${c ? esc(pick(c, "country")) : ""}</small></th><td>${esc(r.sub)}</td>${value ? `<td class="n">${esc(r.value)}</td>` : ""}</tr>`;
    }).join("")}</tbody></table></div>`;
}

/** The section "On the map": the lens and the highlight of the fiscal year, with the table of the highlighted sites. */
export function renderMap(main, D) {
  const { app, role, link } = D;
  const body = section(main, { title: t("On the map") });
  body.parentElement.dataset.bd = "map";
  body.appendChild(live(D, (host) => {
    const fy = D.fy();
    const lens = app.state.lens;
    const own = role.lens ? app.lensById.get(role.lens) : null;
    const line = own ? t("Lens: {}", [pick(own, "name")]) : lens ? t("Your lens stays on the map: {}.", [pick(lens, "name")]) : t("The map shows the terrain.");
    const hl = highlightOf(D);
    const ids = new Set((hl?.rows || []).map((r) => r.id));
    const level = D.data.levels.sites;
    link.base(ids.size ? rowsHighlight(level, level.allRows.filter((r) => ids.has(r.key)), { dim: true, color: hl.color, label: hl.title }) : null);
    host.innerHTML = `<p class="bd-note">${esc(line)} <button type="button" class="bd-mini" data-group>${esc(t("Show the Group on the map"))}</button></p>
      ${hl ? `<p class="bd-note bd-hl"><i class="bd-sw" style="background:${esc(hl.color)}" aria-hidden="true"></i><span>${esc(hl.title)}</span>${ids.size ? ` <button type="button" class="bd-mini" data-frame>${esc(t("Frame on map"))}</button>` : ""}</p>
        ${ids.size ? tableHtml(hl, app) : `<p class="bd-empty">${esc(hl.none || t("No site to highlight in {}.", [fy.fy]))}</p>`}` : ""}`;
    // A row under the pointer or the focus lights its site on the map (the linker keeps the base's dimming).
    for (const tr of host.querySelectorAll("tr[data-row]")) {
      const c = app.cityById.get(tr.dataset.row);
      if (!c || c.cell == null) continue;
      const on = () => link.hover({ cells: new Set(c.footprint || [c.cell]), label: cityName(c) });
      const off = () => link.hover(null);
      tr.addEventListener("pointerenter", on);
      tr.addEventListener("pointerleave", off);
      tr.addEventListener("focusin", on);
      tr.addEventListener("focusout", off);
    }
  }));
}
