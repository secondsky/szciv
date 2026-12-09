// Map-art extension of this fork: the Group's wonders (landmarks picked by published rules, pipeline/build/wonders.py)
// and the factories of rival sugar producers (pipeline/build/rivals.py), each a static layer drawn into the cached
// map — nothing animates — with a switch in the map menu and a tooltip.
//
// Data: wonders.json and rivals.json of the scene (app.loadData(name)); a missing file leaves its layer off.
// Wonders follow the fiscal year: one whose plants have not joined the Group yet is not shown, one whose works
// closed is drawn as a ruin.
import { esc } from "../../format.js";
import { drawWonder, drawPlaque } from "../../render/art/sites.js";
import { drawIcon, hasIcon } from "../../icons.js";
import { bi, pick, t } from "../../i18n.js";
import { srcLinks } from "../../ui/site.js";

const RING = [[0.5, 0.42], [-0.5, 0.42], [0.5, -0.44], [-0.5, -0.44], [0, 0.6], [0, -0.64]]; // beside a city tile, in R
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wonderSize = (rank, Rpx) => clamp(Rpx * 1.3, rank <= 1 ? 15 : 13, 88);
const rivalSize = (Rpx) => clamp(Rpx * 0.9, 9, 26);

export async function install(app) {
  if (app.scene?.statistics === false) return; // wonders.json and rivals.json exist for a scene with statistics only
  const w = app.w;
  const grid = w.grid;
  const data = { wonders: [], rivals: [] };
  const companies = new Map();
  const on = { wonders: true, rivals: false };

  // Where a thing stands: the centre of its hex, or beside the city when the hex holds one.
  const place = (d, k) => {
    const off = w.cityByCell.has(d.cell) ? RING[k % RING.length] : [0, 0];
    return { ...d, x: grid.cx(d.cell) + off[0] * grid.R, y: grid.cy(d.cell) + off[1] * grid.R };
  };

  const wonders = () => {
    const year = app.year;
    const out = [];
    for (const [k, d] of data.wonders.entries()) {
            if (d.drawn === false) continue; // a second wonder of the same tile: listed in the Almanac, not drawn
      if (year != null && d.since != null && d.since > year) continue; // not yet in the Group
      out.push({ ...place(d, k), prio: d.rank ?? 9, ruin: d.until != null && (year == null || d.until < year) });
    }
    return out;
  };
  const rivals = () => data.rivals.map((d, k) => ({ ...place(d, k), prio: d.status === "active" ? 0 : 1 }));

  // The items drawn at this zoom: passing its zoom rule, then decluttered greedily by priority (an item is skipped
  // when it would cover more than ~40 % of one already kept). Depends only on the zoom, so hit tests agree with it.
  function visible(list, Rpx, sizeOf) {
    const s = Rpx / grid.R; // css px per km
    const kept = [];
    const out = [];
    for (const it of list.slice().sort((a, b) => a.prio - b.prio)) {
      const r = sizeOf(it) / 2, x = it.x * s, y = it.y * s;
      if (kept.some(([kx, ky, kr]) => (kx - x) ** 2 + (ky - y) ** 2 < ((kr + r) * 0.62) ** 2)) continue;
      kept.push([x, y, r]);
      out.push(it);
    }
    return out;
  }
  const hitList = (list, x, y, Rpx, sizeOf) => {
    const s = Rpx / grid.R;
    for (let k = list.length - 1; k >= 0; k--) {
      const it = list[k];
      const r = ((sizeOf(it) / 2) * 0.9 + 2) / s;
      if ((it.x - x) ** 2 + (it.y - y) ** 2 <= r * r) return it;
    }
    return null;
  };
  const inVp = (it, vp, pad) => it.x > vp.x0 - pad && it.x < vp.x1 + pad && it.y > vp.y0 - pad && it.y < vp.y1 + pad;
  const sig = () => `w${data.wonders.length}r${data.rivals.length}|${app.year ?? "now"}|${on.wonders ? 1 : 0}${on.rivals ? 1 : 0}`;
    const sources = (urls) => srcLinks(urls, "p-src", 2);
  // A rival's kind in words (the data holds the id) and its description without the coordinate provenance.
  const KIND = { sugar_factory: "sugar factory", refinery: "refinery", sugar_station: "sugar station" };

  const wonderLayer = {
    id: "wonders", z: 67, minRpx: 2.4,
    visible: () => on.wonders && data.wonders.length > 0,
    sig,
    list: (Rpx) => visible(wonders(), Rpx, (it) => wonderSize(it.rank, Rpx)),
    draw(ctx, vp, w_, o) {
      const s = vp.s, pad = 90 / s;
      for (const it of this.list(o.Rpx)) {
        if (!inVp(it, vp, pad)) continue;
        ctx.globalAlpha = it.ruin ? 0.55 : 1;
        drawWonder(ctx, it.kind || "landmark", it.x, it.y, wonderSize(it.rank, o.Rpx) / s, { variant: 0, motif: it.motif, rank: it.rank });
        ctx.globalAlpha = 1;
      }
    },
    hit: (x, y, Rpx) => hitList(wonderLayer.list(Rpx), x, y, Rpx, (it) => wonderSize(it.rank, Rpx)),
    tooltip: (it) => `<b>${esc(bi(it, "name"))}</b> <span class="lq">${esc(t("Wonder"))}</span>${it.ruin ? ` <span class="lq closed">${esc(t("ruins"))}</span>` : ""}<br><span class="muted">${esc(bi(it, "text"))}</span><br><span class="muted">${esc(t("Rule: {}", [bi(it, "rule")]))}</span>${it.source_urls?.length ? `<br>${sources(it.source_urls)}` : ""}`,
  };
  const plates = {
    id: "wonder-plates", z: 68, minRpx: 16,
    visible: () => on.wonders && data.wonders.length > 0,
    sig,
    draw(ctx, vp, w_, o) {
      o.screen();
      const scale = Math.min(1.2, 0.85 + o.Rpx / 200);
      const placed = [];
      // A box above each sizeable city tile, where its banner stands.
      for (const [cell, city] of w.cityByCell) {
        const x = grid.cx(cell), y = grid.cy(cell);
        if (x < vp.x0 || x > vp.x1 || y < vp.y0 || y > vp.y1) continue;
        const [sx, sy] = o.toScreen(x, y);
        const half = Math.min(110, 40 + String(city.name || "").length * 4);
        placed.push([sx - half, sy - o.Rpx * 0.75 - (o.Rpx > 24 ? 52 : 30), sx + half, sy - o.Rpx * 0.35]);
      }
      for (const it of wonderLayer.list(o.Rpx)) {
        if (!inVp(it, vp, 0)) continue;
        const [sx, sy] = o.toScreen(it.x, it.y);
        const y = sy + wonderSize(it.rank, o.Rpx) * 0.42;
        const box = drawPlaque(ctx, bi(it, "name"), sx, y, { kind: it.kind || "landmark", scale, measureOnly: true });
        if (placed.some((p) => box[0] < p[2] && p[0] < box[2] && box[1] < p[3] && p[1] < box[3])) continue;
        placed.push(box);
        drawPlaque(ctx, bi(it, "name"), sx, y, { kind: it.kind || "landmark", scale });
      }
      o.world();
    },
  };
  const rivalLayer = {
    id: "rivals", z: 66, minRpx: 5,
    visible: () => on.rivals && data.rivals.length > 0,
    sig,
    list: (Rpx) => visible(rivals(), Rpx, rivalSize),
    draw(ctx, vp, w_, o) {
      const s = vp.s, pad = 60 / s;
      for (const it of this.list(o.Rpx)) {
        if (!inVp(it, vp, pad)) continue;
        const size = rivalSize(o.Rpx) / s, r = size / 2;
        const color = it.color || "#b9ab88";
        // A dark shield with the company's colour: another shape than the Group's own cities and the round crop medallions.
        ctx.beginPath();
        ctx.moveTo(it.x, it.y - r);
        ctx.lineTo(it.x + r * 0.95, it.y - r * 0.3);
        ctx.lineTo(it.x + r * 0.62, it.y + r * 0.78);
        ctx.lineTo(it.x, it.y + r * 1.08);
        ctx.lineTo(it.x - r * 0.62, it.y + r * 0.78);
        ctx.lineTo(it.x - r * 0.95, it.y - r * 0.3);
        ctx.closePath();
        ctx.fillStyle = it.status === "active" ? "#14120d" : "rgba(20,18,13,0.5)";
        ctx.fill();
        ctx.lineWidth = Math.max(0.6, size * 0.07);
        ctx.strokeStyle = it.status === "active" ? color : "rgba(185,171,136,0.55)";
        ctx.stroke();
        const id = `k-${it.kind || "sugar_factory"}`;
        if (hasIcon(id)) drawIcon(ctx, id, it.x, it.y, size * 0.72, { medallion: false, color: it.status === "active" ? color : "#8f866f", shadow: false });
      }
    },
    hit: (x, y, Rpx) => hitList(rivalLayer.list(Rpx), x, y, Rpx, rivalSize),
    tooltip: (it) => {
      const c = companies.get(it.company) || {};
      const st = it.status === "closed" ? t("closed {}", [it.closed ?? ""]) : it.status === "mothballed" ? t("mothballed") : t("active");
      return `<b>${esc(it.name)}</b> <span class="lq">${esc(t("Rival"))}</span><br><span style="color:${esc(it.color || "#b9ab88")}">${esc(bi(c, "name") || it.company)}</span> · <span translate="no">${esc(it.town)}</span>, ${esc(pick(it, "country"))}<br><span class="muted">${esc(t(KIND[it.kind] || it.kind))} · ${esc(st)}${
        it.capacity_value != null ? ` · ${esc(t("capacity {} {}", [it.capacity_value, it.capacity_unit ? t(it.capacity_unit) : ""]))}` : ""}</span>${it.note ? `<br><span class="muted">${esc(pick(it, "note"))}</span>` : ""}${
        it.source_urls?.length ? `<br>${sources(it.source_urls)}` : ""}`;
    },
  };
  app.registerStaticLayer(wonderLayer);
  app.registerStaticLayer(plates);
  app.registerStaticLayer(rivalLayer);
  app.on("year", () => app.requestDraw());

  app.ui.addMapToggle({
    id: "wonders", label: "Wonders", icon: "w-landmark", title: "The Group's landmarks, each picked by a published rule", default: true,
    get: () => on.wonders, set: (v) => { on.wonders = !!v; app.requestDraw(); },
  });
  app.ui.addMapToggle({
    id: "rivals", label: "Rivals", icon: "k-sugar_factory", title: "Factories of other sugar producers in Europe", default: false,
    get: () => on.rivals, set: (v) => { on.rivals = !!v; app.requestDraw(); },
  });

  const take = (name) => (d) => {
    if (d && Array.isArray(d.wonders)) data.wonders = d.wonders;
    if (d && Array.isArray(d.items)) data.rivals = d.items;
    for (const [k, c] of Object.entries(d?.companies || {})) companies.set(k, c);
    app.requestDraw();
  };
  for (const name of ["wonders", "rivals"]) {
    if (app.data[name] !== undefined) take(name)(app.data[name]);
    else app.loadData(name).then(take(name), () => {});
  }
  app.mapLayers = { data, companies, on };
}
