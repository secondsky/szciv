// Shared pieces of this fork's advisor views: the fiscal year the map shows, headline tiles of the Group's figures,
// the series of history.json, and small map links.
//
// The year changes under an open dashboard (the timeline, a link, a click on a chart), so a view never keeps it: the
// parts that show the year — tiles, notes, bars — are built through live() and stand again on every "year" event.
import { esc, fin, refocus } from "../core/util.js";
import { t } from "../../../i18n.js";
import { eurM, locale } from "../../../format.js";
import { int } from "../core/fmt.js";
import { tiles, lensButton } from "../core/view.js";
import { yearOf } from "../core/data.js";

export { tiles, lensButton, int, eurM };

/** The fiscal year the map shows (latest when not time travelling), with the Group's series at that year. Read it when a
 *  value is drawn: an object kept from an earlier call shows the figures of that earlier year. */
export function year(ctx) {
  return yearOf(ctx.data, ctx.app);
}

/** The latest fiscal year on record ("2025/26"): the year the latest report's extra figures are from. */
export const latestFy = (app) => app.data.history?.years?.at(-1) || "";

export const eur = (v, d = 2) => (fin(v) ? `€${Number(v).toLocaleString(locale(), { maximumFractionDigits: d })}` : "–");

/** The years and one series of history.json: {years, values, selected}. */
export function historySeries(app, name, scope) {
  const h = app.data.history;
  if (!h || !h.series?.[name]) return null;
  const key = scope || Object.keys(h.series[name])[0];
  const years = h.years;
  const y = app.year;
  const fy = y == null ? years.at(-1) : `${y}/${String(y + 1).slice(-2)}`;
  return { years, values: h.series[name][key], selected: Math.max(0, years.indexOf(fy)), fy };
}

/** A part of a dashboard that shows the fiscal year the map shows. build(host) fills the part; it is built again whenever
 *  the year changes — in place, so the scroll and the keyboard focus stay — and after(host) may wire the new content. */
export function live(ctx, build, after) {
  const host = document.createElement("div");
  const draw = () => {
    refocus(host, () => { host.replaceChildren(); build(host); }); // emptied first: a build appends its new content
    after?.(host);
  };
  draw();
  ctx.on("year", draw);
  return host;
}

/** Tiles of the Group's figures in the year the map shows, drawn again when the year changes: an element for the view to
 *  append. specs: [[label, seriesName, formatter, sub, color]]. A figure the report of that year does not state is a
 *  dash; the tile stays, so the row does not jump from year to year. */
export function yearTiles(ctx, specs) {
  return live(ctx, (host) => {
    const Y = year(ctx);
    host.innerHTML = tiles(specs.map(([label, s, f, sub, color]) => {
      const v = Y?.series(s) ?? null;
      return { label, value: v == null ? "–" : f ? f(v) : String(v), sub: sub ?? (Y ? Y.fy : "—"), color };
    }));
  });
}

/** A row of lens buttons for the lenses a view is about (only those that exist). */
export function lensRow(ctx, ids) {
  const row = document.createElement("div");
  row.className = "adv-row";
  for (const [id, label] of ids) {
    const b = lensButton(ctx.app, id, label);
    if (b) row.appendChild(b);
  }
  return row;
}

/** A note that says which fiscal year the dashboard shows and offers the timeline: an element, following the year. */
export function yearNote(ctx, extra = "") {
  return live(ctx, (host) => {
    host.innerHTML = `<p class="adv-note">${extra ? `${extra} ` : ""}Figures are for <b>fiscal year ${year(ctx)?.fy || "—"}</b>. <button type="button" class="adv-mini" data-timeline>Travel to another year</button></p>`;
  }, (host) => host.querySelector("[data-timeline]")?.addEventListener("click", () => ctx.app.timeTravel?.open()));
}

/** The site rows of the segments (history keys: sugar, special, cropenergies, starch, fruit) in the year the map shows. */
export function sitesOfSegments(data, segments) {
  const set = new Set(segments);
  return data.levels.sites.rows.filter((r) => (r.o.segments || []).some((s) => set.has(s)));
}

export const noHistory = (el) => {
  el.innerHTML = `<p class="adv-empty pad">${esc(t("The figures by fiscal year are not part of this data build."))}</p>`;
  return {};
};
