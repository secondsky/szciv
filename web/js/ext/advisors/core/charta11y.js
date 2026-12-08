// What a chart says to a screen reader and to the keyboard, shared by the time charts of core/series.js and
// core/timechart.js: a status line under the chart that names the values under the cursor (the pointer's or the
// keyboard's), a visually hidden table of every drawn value as the chart's description, and the keys that move
// the cursor. Nothing here is drawn: the charts look the same as before.
import { esc, uid } from "./util.js";
import { t } from "../../../i18n.js";

const LONG = 40; // rows up to which the value table is read as the chart's description (a longer one is navigated, not read)

/** A status line: set(html) shows values under the cursor and announces them (role="status"). */
export function statusLine(cls = "adv-cstat") {
  const p = document.createElement("p");
  p.className = cls;
  p.setAttribute("role", "status");
  const api = { el: p, set(html) { if (p.innerHTML !== html) p.innerHTML = html; } };
  return api;
}

/**
 * A visually hidden table of the values a chart draws: caption, head: [str], rows: [[str, …]] (already formatted).
 * Returns the id for the chart's aria-describedby — or null when the table is too long to be read as a description
 * (it stays in the page for the table navigation of a screen reader).
 */
export function valueTable(host, { caption, head, rows }) {
  const id = uid("adv-vals");
  host.insertAdjacentHTML("beforeend", `<table class="sr-only adv-vals" id="${id}"><caption>${esc(caption)}</caption><thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join("")}</tr></thead><tbody>${
    rows.map((r) => `<tr>${r.map((c, k) => (k ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table>`);
  return rows.length <= LONG ? id : null;
}

/** What a focusable chart says about its keys. */
export const keysLabel = (canPick) => (canPick ? t("Use the left and right arrow keys to read a period; Enter travels to it.") : t("Use the left and right arrow keys to read a period."));

/**
 * The keys of a chart whose cursor walks its `count` periods: ←/→ step, Home/End jump to the ends, Enter (or Space)
 * picks the period under the cursor through pick(index). index() → the cursor's period or null (it then starts from
 * `from`, the marked period). The keys do not reach the page: arrows would pan the map.
 */
export function cursorKeys(el, { count, index, set, pick, from = -1 }) {
  const go = (i) => set(Math.max(0, Math.min(count - 1, i)));
  el.addEventListener("keydown", (e) => {
    if (!count) return;
    const cur = index();
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowLeft") {
      // From nothing the cursor starts next to the marked period (from), which the line already shows; without one at the
      // first period going right and at the last going left.
      const start = cur != null ? cur : from >= 0 ? from : k === "ArrowRight" ? -1 : count;
      go(k === "ArrowRight" ? start + 1 : start - 1);
    } else if (k === "Home") go(0);
    else if (k === "End") go(count - 1);
    else if ((k === "Enter" || k === " ") && cur != null) pick?.(cur);
    else if (k === "Escape" && cur != null) set(null);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });
}
