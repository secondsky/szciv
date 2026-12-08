// "Moments that mattered": the years the builder picked for a role (board.json → roles[].moments), in order of their
// fiscal year. A click travels there and the map follows; a moment before the map's first fiscal year is a label
// without a click and says so.
import { section } from "../advisors/core/view.js";
import { live } from "../advisors/views/common.js";
import { esc } from "../advisors/core/util.js";
import { bi, t } from "../../i18n.js";
import { biMarked, derived, eventsOf, fmt, seriesLabel } from "./model.js";

const fyLabel = (y) => `${y}/${String(y + 1).slice(-2)}`;

/** What a moment says: the titles of its events, the change of a series it marks (both published figures), and — for a
 *  moment the builder derived from a rule — what the rule picked (a derived statement, marked so). */
function momentText(m, D) {
  const out = [];
  for (const e of m.events || []) out.push(biMarked(e, "title", "span", "bd-moment-x"));
  const c = m.change;
  if (c) {
    const f = D.role.tiles.find((s) => s.series === c.series && (s.scope || "group") === (c.scope || "group") && s.format)?.format || "num1";
    out.push(`<span class="bd-moment-x">${esc(seriesLabel(D.app.data.history, c.series))}: ${esc(fmt(f, c.from))} → ${esc(fmt(f, c.to))}</span>`);
  }
  if (m.text_en || m.text_de) out.push(biMarked(m, "text", "span", "bd-moment-x"));
  if ((m.derived || []).includes("ets_crossing")) out.push(derived(D.board, "gap", esc(t("First year with verified emissions above the free allocation"))));
  return out.join(" ");
}

/** The section of the moments; the one of the fiscal year shown is marked, and the mark follows the year. */
export function renderMoments(main, D) {
  const { role } = D;
  const body = section(main, { title: t("Moments that mattered") });
  body.parentElement.dataset.bd = "moments";
  const first = +String(D.fy().years[0]).split("/")[0], last = +String(D.fy().years.at(-1)).split("/")[0];
  const moments = [...(role.moments || [])].filter((m) => Number.isFinite(+m.fy)).sort((a, b) => a.fy - b.fy);
  body.innerHTML = `<div class="bd-moments">${moments.map((m) => m.fy < first
    ? `<span class="bd-moment bd-moment-off"><b class="y">${fyLabel(m.fy)}</b>${momentText(m, D)}<small>${esc(t("Before {}, the first fiscal year on the map: the map cannot travel there.", [fyLabel(first)]))}</small></span>`
    : `<button type="button" class="bd-moment" data-moment="${m.fy}" title="${esc(t("Travel to fiscal year {}", [fyLabel(m.fy)]))}"><b class="y">${fyLabel(m.fy)}</b>${momentText(m, D)}</button>`).join("")}</div>
    ${moments.some((m) => m.fy >= first) ? `<p class="bd-note">${esc(t("A click travels to the fiscal year; the map follows."))}</p>` : ""}`;
  const sync = () => {
    const y = D.app.year; // null = the latest year, where the moments after the last one are shown too
    for (const b of body.querySelectorAll("[data-moment]")) {
      const on = y == null ? +b.dataset.moment >= last : +b.dataset.moment === y;
      b.classList.toggle("on", on);
      b.setAttribute("aria-pressed", String(on));
    }
  };
  sync();
  D.on("year", sync);
}

/** "In that year": the dated events of the fiscal year by the owner's year rule (ui/timeTravel.js), as the timeline lists them. */
export function renderEvents(main, D) {
  const body = section(main, { title: t("In that year") });
  body.parentElement.dataset.bd = "events";
  body.appendChild(live(D, (host) => {
    const events = eventsOf(D.app.data.history, D.fy()).sort((a, b) => String(a.date || a.year).localeCompare(String(b.date || b.year)));
    host.innerHTML = events.length
      ? `<ul class="bd-events">${events.map((e) => `<li><b>${esc(e.date || e.year)}</b><div>${biMarked(e, "title")}${bi(e, "text") ? biMarked(e, "text", "span", "bd-event-x") : ""}</div></li>`).join("")}</ul>`
      : `<p class="bd-empty">${esc(t("No events recorded for this fiscal year yet."))}</p>`;
  }));
}
