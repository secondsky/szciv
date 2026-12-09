// Facts (web/data/<scene>/facts.json): short, sourced, bilingual statements, shared by the Heritage advisor, the Site View's
// chronicle and the Boardroom. A fact's year is its fiscal year by the owner's rule (pipeline/build/facts.py); an undated fact
// has none and is never placed in a year.
import { esc } from "./util.js";
import { addresses, hostOf } from "./libdata.js";
import { originBadge, originOfUrls } from "../../../ui/provenance.js";
import { bi, isDe, t } from "../../../i18n.js";
import { locale } from "../../../format.js";

/** The facts file once per session (null when it cannot be read). */
export const loadFacts = (app) => app.loadData("facts");

/** The facts of the file as an array ([] while it is not loaded). */
export const allFacts = (app) => app.data.facts?.facts || [];

export const factsOfYear = (app, start) => allFacts(app).filter((f) => f.fy === start);
// A site's plants are the same on every scene while its id is not (pipeline/build/facts.py): a fact also names their keys,
// which is how a site's chronicle finds it on either map. And facts.json is written per scene: each scene's file names a
// fact's sites there (`site_ids`), and on a scene without public statistics it holds the facts whose sources are the Group's alone.
const sceneFacts = (app) => allFacts(app);
export const factsOfSite = (app, id, city) => sceneFacts(app).filter((f) => f.site_ids?.includes(id) || (city?.plants || []).some((p) => f.plants?.includes(p.key)));

export const categoryName = (app, id) => bi(app.data.facts?.categories?.find((c) => c.id === id) || {}, "name") || id;

/** "27 May 1951", "May 1951", "1951" in the interface language; "" for an undated fact. */
export function dateLabel(f) {
  if (!f.date) return "";
  const [y, m, d] = f.date.split("-").map(Number);
  const loc = locale();
  if (d) return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(loc, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  if (m) return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(loc, { year: "numeric", month: "long", timeZone: "UTC" });
  return String(y);
}

/** One fact as html: its date and category, the statement, its sources named by their host, and "likely" where a source was second-hand. */
export function factHtml(app, f, { sites = true } = {}) {
  const links = f.source_urls.flatMap(addresses).slice(0, 3)
    .map((u) => `${originBadge(originOfUrls([u]), { size: 11 })} <a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(u)}">${esc(hostOf(u))}</a>`).join(", ");
  const places = sites && f.site_ids?.length
    ? ` <span class="fact-sites">${f.site_ids.slice(0, 3).map((id) => `<button type="button" class="adv-mini fact-site" data-site="${esc(id)}">${esc(app.cityById.get(id) ? (isDe() ? app.cityById.get(id).name_de || app.cityById.get(id).name : app.cityById.get(id).name) : id)}</button>`).join(" ")}</span>`
    : "";
  return `<div class="fact" data-fact="${esc(f.id)}">
    <p class="fact-m"><span class="fact-cat">${esc(categoryName(app, f.category))}</span>${f.date ? ` · ${esc(dateLabel(f))}` : ""}${f.confidence === "likely" ? ` · <span class="fact-likely" title="${esc(t("A source read second-hand or summed up: not read in the cited page itself."))}">${esc(t("likely"))}</span>` : ""}</p>
    <p class="fact-t"><b>${esc(bi(f, "title"))}</b> ${esc(bi(f, "text"))}</p>
    <p class="fact-s">${links}${places}</p></div>`;
}

/** A fact for the day: stable within a day, different the next. Only verified, dated facts qualify (a statement worth opening with). */
export function factOfTheDay(app, salt = "") {
  const pool = allFacts(app).filter((f) => f.confidence === "verified" && f.date);
  if (!pool.length) return null;
  const day = Math.floor(Date.now() / 86400000);
  let h = day;
  for (const ch of salt) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return pool[h % pool.length];
}

/** The free photographs of a site (the Library's `photos` dataset, 161 Wikimedia Commons files at 33 sites) as a row of thumbnails with
 *  their author and licence, each linked to its Commons page; "" for a site without one or until the file has loaded. */
export function photosHtml(ds, siteId, max = 6) {
  if (!ds) return "";
  const at = (key) => ds.columns.findIndex((c) => c.key === key);
  const [si, im, ti, au, li, yr, su, cu] = ["site_id", "image", "file_title", "author", "licence", "year", "subject", "commons_url"].map(at);
  const rows = ds.rows.filter((r) => r[si] === siteId && r[im]).slice(0, max);
  if (!rows.length) return "";
  return `<h4 class="cv-h4">${esc(t("Photographs"))}</h4><div class="photos">${rows.map((r) => `<figure class="photo">
      <a href="${esc(r[cu] || r[im])}" target="_blank" rel="noopener"><img src="${esc(r[im])}" alt="${esc(r[ti] || "")}${r[su] === "plant" ? ` (${esc(t("plant"))})` : ""}" loading="lazy"></a>
      <figcaption>${esc([r[au], r[li], r[yr]].filter(Boolean).join(" · "))}</figcaption></figure>`).join("")}</div>`;
}
