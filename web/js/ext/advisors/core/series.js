// A small chart of the Group's figures by fiscal year for the advisor dashboards (SVG, no libraries): lines and
// bars, a marker on the year the map shows, hover and click on a year. Clicking travels to that year.
//
// The pointer and the keyboard read the same line under the chart: moving over a year shows its values there (a
// status region, so a screen reader reads them); with nothing under the cursor the line shows the marked year. The
// values are also a visually hidden table, the chart's description for assistive technology.
import { esc, fin, clamp, ticks } from "./util.js";
import { t } from "../../../i18n.js";
import { statusLine, valueTable, keysLabel, cursorKeys } from "./charta11y.js";

/**
 * opts: {years: [str], series: [{key, label, values: [number|null], color, type: "line"|"bar"}], selected: index,
 *        height = 170, fmt(v) → str, onYear(index|null), onPick(index), title}
 */
export function seriesChart(host, opts) {
  const hadFocus = host.contains(document.activeElement); // a redraw while the chart had the keyboard focus (a year change) gives it back
  host.innerHTML = "";
  const years = opts.years || [];
  const series = (opts.series || []).filter((s) => s.values && s.values.some(fin));
  const root = document.createElement("div");
  root.className = "adv-series";
  const fmt = opts.fmt || ((v) => String(v));
  const title = opts.title || series.map((s) => s.label).join(", ");
  if (!years.length || !series.length) {
    root.innerHTML = `<p class="adv-empty">${esc(t("No data."))}</p>`;
    host.appendChild(root);
    return { el: root };
  }
  const W = 440, H = opts.height || 170, m = { l: 64, r: 10, t: 10, b: 22 };
  const vals = series.flatMap((s) => s.values.filter(fin));
  const hasBar = series.some((s) => s.type === "bar");
  let lo = Math.min(...vals, hasBar || vals.some((v) => v < 0) ? 0 : Infinity);
  let hi = Math.max(...vals, hasBar || vals.some((v) => v < 0) ? 0 : -Infinity);
  if (!(hi > lo)) hi = lo + 1;
  const pad = (hi - lo) * 0.06;
  hi += pad;
  lo -= vals.some((v) => v < 0) ? pad : 0;
  const n = years.length;
  const x = (i) => m.l + (n > 1 ? (i / (n - 1)) * (W - m.l - m.r) : (W - m.l - m.r) / 2);
  const y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const bw = hasBar ? Math.max(2, ((W - m.l - m.r) / Math.max(1, n - 1)) * 0.62) : 0;
  const yt = ticks(lo, hi, 4).filter((v) => v >= lo && v <= hi);
  let out = `<svg viewBox="0 0 ${W} ${H}" width="100%" tabindex="0" role="img" aria-label="${escape(`${title}. ${keysLabel(!!opts.onPick)}`)}">`;
  for (const v of yt) {
    out += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" class="grid"/><text x="${m.l - 6}" y="${y(v) + 3}" text-anchor="end" class="ax">${escape(fmt(v))}</text>`;
  }
  for (const s of series) {
    if (s.type === "bar") {
      s.values.forEach((v, i) => { if (fin(v)) out += `<rect x="${x(i) - bw / 2}" y="${Math.min(y(v), y(0))}" width="${bw}" height="${Math.abs(y(0) - y(v))}" fill="${s.color}" opacity="0.5"/>`; });
    } else {
      let d = "", pen = false;
      s.values.forEach((v, i) => { if (!fin(v)) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = true; });
      out += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`;
      s.values.forEach((v, i) => { if (fin(v)) out += `<circle cx="${x(i)}" cy="${y(v)}" r="2.1" fill="${s.color}" stroke="#131e2a" stroke-width="0.8"/>`; });
    }
  }
  // The year the map shows (a dashed marker) and the cursor (the pointer's or the keyboard's, a solid line).
  const sel = opts.selected >= 0 && opts.selected < n ? opts.selected : null;
  if (sel != null) out += `<line x1="${x(sel)}" x2="${x(sel)}" y1="${m.t}" y2="${H - m.b}" class="marker"/>`;
  // About eight year labels; a regular one that would sit on the last (2024 next to 2025) gives way to it.
  const every = Math.max(1, Math.ceil(n / 8));
  years.forEach((yy, i) => { if (i === n - 1 || (i % every === 0 && n - 1 - i > every * 0.6)) out += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="ax">${escape(String(yy).split("/")[0])}</text>`; });
  // hover / click bands
  years.forEach((yy, i) => { out += `<rect class="band" data-i="${i}" x="${x(i) - (W - m.l - m.r) / Math.max(1, n - 1) / 2}" y="${m.t}" width="${(W - m.l - m.r) / Math.max(1, n - 1)}" height="${H - m.t - m.b}" fill="transparent"/>`; });
  out += `<line class="cursor" x1="0" x2="0" y1="${m.t}" y2="${H - m.b}" style="display:none"/>`;
  if (series.length > 1) {
    series.forEach((s, k) => { out += `<rect x="${m.l + k * 118}" y="${m.t - 8}" width="9" height="9" fill="${s.color}" opacity="${s.type === "bar" ? 0.6 : 1}"/><text x="${m.l + k * 118 + 13}" y="${m.t}" class="ax lg">${escape(s.label)}</text>`; });
  }
  out += `</svg>`;
  root.innerHTML = out;
  // The values under the cursor (the marked year when there is none), and every value as a table for a screen reader.
  const line = statusLine();
  root.appendChild(line.el);
  const isFy = years.some((yy) => String(yy).includes("/"));
  const lineFor = (i) => (i == null ? "" : `<b>${esc(isFy ? t("Fiscal year {}", [years[i]]) : String(years[i]))}</b> ${series.map((s) => `${esc(s.label)} <b>${fin(s.values[i]) ? esc(fmt(s.values[i])) : "–"}</b>`).join(" · ")}`);
  const tableId = valueTable(root, { caption: title, head: [t("Year"), ...series.map((s) => s.label)], rows: years.map((yy, i) => [yy, ...series.map((s) => (fin(s.values[i]) ? fmt(s.values[i]) : "–"))]) });
  host.appendChild(root);
  const svg = root.querySelector("svg"), cursor = root.querySelector(".cursor");
  if (tableId) svg.setAttribute("aria-describedby", tableId);
  let hot = null, byKey = false, drawn = false;
  const show = (i) => {
    if (drawn && i === hot) return;
    drawn = true;
    hot = i;
    if (i == null) cursor.style.display = "none";
    else { cursor.setAttribute("x1", x(i)); cursor.setAttribute("x2", x(i)); cursor.style.display = ""; }
    line.set(lineFor(i ?? sel));
    opts.onYear?.(i);
  };
  show(null);
  svg.addEventListener("pointermove", (e) => {
    const b = e.target.closest(".band");
    const i = b ? +b.dataset.i : -1;
    if (i !== hot) { byKey = false; show(i >= 0 ? i : null); }
  });
  svg.addEventListener("pointerleave", () => { if (!byKey) show(null); });
  svg.addEventListener("click", (e) => { const b = e.target.closest(".band"); if (b) opts.onPick?.(+b.dataset.i); });
  svg.addEventListener("keydown", () => { byKey = true; });
  svg.addEventListener("focusout", () => { if (byKey) { byKey = false; show(null); } });
  cursorKeys(svg, { count: n, from: sel ?? -1, index: () => hot, set: show, pick: (i) => opts.onPick?.(i) });
  if (hadFocus) svg.focus({ preventScroll: true });
  return { el: root };
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export { clamp };
