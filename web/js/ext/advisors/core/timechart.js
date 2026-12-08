// A chart over calendar time of two series that may have different units (one axis on each side), for the market
// series: points are [period, value] with period "YYYY-MM" (monthly), "YYYY/MM" (a marketing year) or "YYYY".
// SVG, no libraries: a crosshair with the values under the pointer, the fiscal year the map shows as a band, dated
// marks (the end of the quotas). Clicking travels to the year under the pointer.
//
// The pointer and the keyboard read the same: a line under the chart (a status region, so a screen reader reads it)
// and the tooltip. ←/→ step through the periods any series has, Home/End jump to the first and the last, Enter travels
// to the period under the cursor. Every drawn value is also a visually hidden table, the chart's description.
import { fin, clamp, ticks } from "./util.js";
import { esc } from "./util.js";
import { nf, t } from "../../../i18n.js";
import { statusLine, valueTable, keysLabel, cursorKeys } from "./charta11y.js";

/** "2006-07" → 2006.5, "2017/18" → 2017.5, "2017" → 2017.5: years as decimal numbers. */
export function periodYear(p) {
  const m = /^(\d{4})(?:[-/](\d{1,2}))?$/.exec(String(p ?? "").trim());
  if (!m) return null;
  const y = +m[1], rest = m[2];
  if (rest == null || m[0].includes("/")) return y + 0.5; // a calendar year, or a marketing year such as 2017/18
  return y + (+rest - 1) / 12; // a month
}

/** The decimals an axis needs so that no two of its labels read the same (a 0.05 step needs two), never fewer than `want`. */
const digitsFor = (list, want) => {
  for (let d = Math.max(0, want ?? 0); d < 8; d++) {
    const labels = list.map((v) => nf(v, d));
    if (new Set(labels).size === labels.length) return d;
  }
  return 8;
};

/**
 * opts: {series: [{key, label, color, points, unit}], marks: [{at: "YYYY-MM", label}], year: fiscal-year start | null,
 *        height = 220, onPick(year), digitsLeft = 0, digitsRight = 0, shared (every series on one axis: they share a unit)}
 */
export function timeChart(host, opts) {
  const hadFocus = host.contains(document.activeElement); // a redraw while the chart had the keyboard focus (a year change) gives it back
  host.innerHTML = "";
  const root = document.createElement("div");
  root.className = "adv-series tchart";
  const series = (opts.series || []).map((s) => ({ ...s, pts: (s.points || []).map(([p, v]) => [periodYear(p), v, String(p)]).filter(([x, v]) => x != null && fin(v)) })).filter((s) => s.pts.length > 1);
  if (!series.length) {
    root.innerHTML = `<p class="adv-empty">${esc(t("No data."))}</p>`;
    host.appendChild(root);
    return { el: root };
  }
  const W = 440, H = opts.height || 220, m = opts.shared ? { l: 56, r: 14, t: 14, b: 24 } : { l: 56, r: 56, t: 14, b: 24 };
  const x0 = Math.min(...series.flatMap((s) => s.pts.map(([x]) => x))), x1 = Math.max(...series.flatMap((s) => s.pts.map(([x]) => x)));
  const left = series[0], right = opts.shared ? null : series.find((s) => s.unit && s.unit !== left.unit) || null;
  const domain = (list) => {
    const v = list.flatMap((s) => s.pts.map(([, y]) => y));
    let lo = Math.min(...v), hi = Math.max(...v);
    const pad = (hi - lo) * 0.08 || hi * 0.05 || 1;
    return [lo - pad, hi + pad];
  };
  const [ly0, ly1] = opts.shared ? domain(series) : domain([left]); // shared: the pad of the whole, one axis for every series
  const [ry0, ry1] = right ? domain([right]) : [0, 1];
  const x = (t) => m.l + ((t - x0) / (x1 - x0 || 1)) * (W - m.l - m.r);
  const yl = (v) => m.t + (1 - (v - ly0) / (ly1 - ly0)) * (H - m.t - m.b);
  const yr = (v) => m.t + (1 - (v - ry0) / (ry1 - ry0)) * (H - m.t - m.b);
  const path = (s, yf) => s.pts.map(([t, v], k) => `${k ? "L" : "M"}${x(t).toFixed(1)} ${yf(v).toFixed(1)}`).join("");
  const year = opts.year;
  const fyLabel = year != null ? `${year}/${String(year + 1).slice(-2)}` : null;
  // Each axis gets as many decimals as its ticks need to read apart: a series of 0.06–0.31 EUR/kWh no longer reads 0 | 0 | 0.
  const lt = ticks(ly0, ly1, 5), rt = right ? ticks(ry0, ry1, 5) : [];
  const dl = digitsFor(lt, opts.digitsLeft), dr = digitsFor(rt, opts.digitsRight);
  const grid = lt.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${yl(v).toFixed(1)}" y2="${yl(v).toFixed(1)}" class="axis"/><text x="${m.l - 5}" y="${(yl(v) + 3).toFixed(1)}" text-anchor="end" class="ax">${esc(nf(v, dl))}</text>`).join("");
  const gridR = right ? rt.map((v) => `<text x="${W - m.r + 5}" y="${(yr(v) + 3).toFixed(1)}" text-anchor="start" class="ax" style="fill:${right.color}">${esc(nf(v, dr))}</text>`).join("") : "";
  const xTicks = [];
  for (let t = Math.ceil(x0); t <= x1; t += x1 - x0 > 12 ? 5 : 2) xTicks.push(t);
  const marks = (opts.marks || []).filter((k) => periodYear(k.at) != null && periodYear(k.at) >= x0 && periodYear(k.at) <= x1)
    .map((k) => `<line x1="${x(periodYear(k.at)).toFixed(1)}" x2="${x(periodYear(k.at)).toFixed(1)}" y1="${m.t}" y2="${H - m.b}" class="mark"/><text x="${(x(periodYear(k.at)) + 3).toFixed(1)}" y="${m.t + 10}" class="ax">${esc(k.label)}</text>`).join("");
  const title = series.map((s) => s.label).join(" · ");
  // A unit is interface text ("1000 t raw value", "EUR per kWh"): the dictionary has it, the data has only the English.
  const unitOf = (s) => t(s.unit || "");
  root.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="100%" tabindex="0" role="img" aria-label="${esc(`${title}. ${keysLabel(!!opts.onPick)}`)}">
      ${year != null && year + 1 >= x0 && year <= x1 ? `<rect x="${x(Math.max(year, x0)).toFixed(1)}" y="${m.t}" width="${(x(Math.min(year + 1, x1)) - x(Math.max(year, x0))).toFixed(1)}" height="${H - m.t - m.b}" class="fyband"/>` : ""}
      ${grid}${gridR}
      ${marks}
      ${xTicks.map((t) => `<text x="${x(t).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="ax">${t}</text>`).join("")}
      ${series.map((s) => `<path d="${path(s, s === right ? yr : yl)}" fill="none" stroke="${esc(s.color)}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`).join("")}
      <line class="cross" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" style="display:none"/>
      ${series.map((s) => `<circle r="3" fill="${esc(s.color)}" stroke="#0e0c08" stroke-width="1" style="display:none"/>`).join("")}
    </svg>
    <div class="tchart-tip" hidden></div>
    <div class="tchart-key">${series.map((s) => `<span><i style="background:${esc(s.color)}"></i>${esc(s.label)} <span class="muted">(${esc(unitOf(s))})</span></span>`).join("")}${fyLabel ? `<span class="muted">· ${esc(fyLabel)}</span>` : ""}</div>`;
  // The line under the chart, and every value as a table for a screen reader (a row per period any series has).
  const line = statusLine();
  const key = root.querySelector(".tchart-key");
  root.insertBefore(line.el, key);
  const periods = [...new Set(series.flatMap((s) => s.pts.map(([x]) => x)))].sort((a, b) => a - b);
  const nameOf = new Map(series.flatMap((s) => s.pts.map(([x, , p]) => [x, p])).reverse()); // the first series' way of writing a period wins
  const digitsL = opts.digitsLeft ?? 0, digitsR = opts.digitsRight ?? 1;
  const tableId = valueTable(root, { caption: title, head: [t("Period"), ...series.map((s) => `${s.label} (${unitOf(s)})`)], rows: periods.map((px) => [nameOf.get(px), ...series.map((s) => { const q = s.pts.find(([x]) => x === px); return q ? nf(q[1], s === right ? digitsR : digitsL) : ""; })]) });
  host.appendChild(root);
  const svg = root.querySelector("svg"), cross = root.querySelector(".cross"), dots = [...root.querySelectorAll("circle")], tip = root.querySelector(".tchart-tip");
  if (tableId) svg.setAttribute("aria-describedby", tableId);
  let hot = null, byKey = false;
  const nearest = (s, tt) => { let best = null; for (const p of s.pts) if (!best || Math.abs(p[0] - tt) < Math.abs(best[0] - tt)) best = p; return best; };
  // The crosshair, the dots, the tooltip and the line at a point in time.
  const at = (tt) => {
    cross.setAttribute("x1", x(tt)); cross.setAttribute("x2", x(tt)); cross.style.display = "";
    const rows = [];
    series.forEach((s, k) => {
      const best = nearest(s, tt);
      dots[k].setAttribute("cx", x(best[0])); dots[k].setAttribute("cy", (s === right ? yr : yl)(best[1])); dots[k].style.display = "";
      const d = s === right ? digitsR : digitsL;
      rows.push({ s, best, d, html: `<div><i style="background:${esc(s.color)}"></i>${esc(s.label)} <b>${esc(nf(best[1], d))}</b> ${esc(unitOf(s))} <span class="muted">${esc(best[2])}</span></div>` });
    });
    tip.innerHTML = rows.map((r) => r.html).join("");
    tip.hidden = false;
    const tr = root.getBoundingClientRect(), pr = svg.getBoundingClientRect();
    const sx = pr.left - tr.left + ((x(tt) / W) * pr.width), sy = pr.top - tr.top + m.t;
    tip.style.left = `${clamp(sx + 8, 0, Math.max(0, tr.width - tip.offsetWidth - 4))}px`;
    tip.style.top = `${sy}px`;
    line.set(`<b>${esc(rows[0].best[2])}</b> ${rows.map((r) => `${esc(r.s.label)} <b>${esc(nf(r.best[1], r.d))}</b> ${esc(unitOf(r.s))}`).join(" · ")}`);
    root._t = tt;
  };
  const nearestIndex = (tt) => { let best = 0; periods.forEach((px, i) => { if (Math.abs(px - tt) < Math.abs(periods[best] - tt)) best = i; }); return best; };
  const leave = () => {
    cross.style.display = "none"; tip.hidden = true; dots.forEach((d) => (d.style.display = "none")); root._t = null;
    // Without a cursor the line shows the fiscal year the map shows (the middle of its band), so the chart follows the year.
    const mid = year != null && year + 1 >= x0 && year <= x1 ? year + 0.5 : null;
    const rows = mid == null ? [] : series.map((s) => ({ s, best: nearest(s, mid) }));
    line.set(mid == null ? "" : `<b>${esc(fyLabel)}</b> ${rows.map(({ s, best }) => `${esc(s.label)} <b>${esc(nf(best[1], s === right ? digitsR : digitsL))}</b> ${esc(unitOf(s))}`).join(" · ")}`);
  };
  leave();
  const goTo = (i) => { hot = i; if (i == null) leave(); else at(periods[i]); };
  svg.addEventListener("pointermove", (ev) => {
    const r = svg.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * W;
    const tt = x0 + ((px - m.l) / (W - m.l - m.r)) * (x1 - x0);
    if (tt < x0 || tt > x1) { if (!byKey) goTo(null); return; }
    byKey = false;
    hot = nearestIndex(tt); // the keyboard continues from where the pointer is
    at(tt);
  });
  svg.addEventListener("pointerleave", () => { if (!byKey) goTo(null); });
  svg.addEventListener("click", () => { if (root._t != null && opts.onPick) opts.onPick(Math.floor(root._t)); });
  svg.addEventListener("keydown", () => { byKey = true; });
  svg.addEventListener("focusout", () => { if (byKey) { byKey = false; goTo(null); } });
  // The keyboard starts at the fiscal year the map shows; at the latest one (no year travelled) at the last period.
  const from = year != null ? periods.findIndex((px) => px >= year + 0.5) : periods.length - 1;
  cursorKeys(svg, { count: periods.length, from, index: () => hot, set: goTo, pick: (i) => opts.onPick?.(Math.floor(periods[i])) });
  if (hadFocus) svg.focus({ preventScroll: true });
  return { el: root };
}
