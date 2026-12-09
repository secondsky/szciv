// Names, colours and icons of the map's sites (this fork), from meta.json: pipeline/group.py written by the
// `sites` builder. Every helper falls back to the raw id, so a missing file degrades to readable keys.
import { esc } from "../format.js";
import { icon } from "./icon.js";
import { pick as pick2, t } from "../i18n.js";
import { num as fnum } from "../format.js";
import { originBadge, originOfUrls } from "./provenance.js";

export const currentLang = () => document.documentElement.lang || "en";
const meta = () => window.__app?.data?.meta || {};
// meta.json names the kinds `name` and the divisions and segments `name_en`; fall back to whichever language exists.
const pick = (table, key, lang) => {
  const row = table?.[key];
  if (!row) return key;
  return (lang === "de" ? row.name_de ?? row.name_en ?? row.name : row.name_en ?? row.name ?? row.name_de) || key;
};

export const kindName = (kind, lang = currentLang()) => pick(meta().kinds, kind, lang);
export const divisionName = (division, lang = currentLang()) => pick(meta().divisions, division, lang);
export const segmentName = (segment, lang = currentLang()) => pick(meta().segments, segment, lang);
export const divisionColor = (division) => meta().divisions?.[division]?.color || "#8a8378";
export const kindIcon = (kind, size = 16) => icon(`k-${kind}`, "•", { size });
export const kindWeight = (kind) => meta().kinds?.[kind]?.weight ?? 0;

/** A small coloured label: `<span class="chip">` with the division's colour. */
export const divisionChip = (division, lang) =>
  `<span class="chip" style="border-color:${esc(divisionColor(division))};color:${esc(divisionColor(division))}">${esc(divisionName(division, lang))}</span>`;

/** The product names of a plant in the interface language (data/curated/products_de.json). */
export const productsText = (f) => (f?.products || []).map((x) => t(x)).join(", ");

/** The name a city shows in the interface language. */
export const cityName = (city, lang = currentLang()) => (lang === "de" && city.name_de) || city.name;

/** A plant's state in a fiscal year (null = now): "active", "ruin" or "absent" — the rule of pipeline/build/sites.py. */
export const plantState = (p, year) => {
  if (p.since == null) return year != null ? "absent" : p.until != null || p.closed_unknown ? "ruin" : "active";
  if (year != null && year < p.since) return "absent";
  if (p.until != null && (year == null || year > p.until)) return "ruin";
  if (p.closed_unknown) return "ruin"; // known to be closed, year not published: never shown as operating
  return "active";
};

/** The dated facts of a plant, one span per phrase; each phrase is a template of the dictionary, the data
 *  (years, numbers, units) are its arguments — nothing of the data goes through a translation itself. */
export function factBits(p, { withNumbers = true } = {}) {
  const f = p.facts || {};
  const out = [];
  if (f.founded != null) out.push(t("founded {}", [f.founded]));
  if (p.predecessor) out.push(t("a predecessor company's works"));
  else if (p.since != null) out.push(t("in the Group since {}", [p.since]));
  else if (!p.former) out.push(t(p.group_only === false && window.__app?.scene?.statistics === false
    ? "joining year not shown on this map: the research on this plant also names sources that are not the Group's"
    : "year of joining the Group not published"));
  if (p.closed_unknown) out.push(t("closed, year not published"));
  else if (f.closed != null) out.push(p.until != null && p.since != null && p.until < p.since ? t("closed {}, before it joined", [f.closed]) : t("closed {}", [f.closed]));
  // The record's own closure sentence (a relocation, a suspension) says more than the year; the notes keep the research.
  if (f.closure_en) out.push(esc(pick2(f, "closure")));
  if (f.sold != null) out.push(t("sold {}", [f.sold]));
  if (withNumbers) {
    if (f.capacity_value != null) out.push(t("capacity {} {}", [fnum(f.capacity_value), f.capacity_unit ? t(f.capacity_unit) : ""]).trim());
    if (f.employees != null) out.push(t("about {} staff", [fnum(f.employees)]) + (f.employees_year ? ` (${f.employees_year})` : ""));
  }
  return out.map((text) => `<span>${esc(text)}</span>`).join('<span class="sep" aria-hidden="true">·</span>');
}

/** A small tag for a plant that is not operating in the chosen year (null = now). */
export function plantTag(p, year) {
  const st = plantState(p, year);
  if (st === "active") return "";
    if (st === "ruin") return ` <span class="lq closed">${esc(t(p.former || p.until != null ? "closed" : "not operating"))}</span>`;
  return ` <span class="lq future">${p.since != null ? esc(t("from {}", [p.since])) : esc(t("not dated"))}</span>`;
}

/** The dated steps of a site's life, sorted by year: [{year, text, plant}] (year null = not published). */
export function siteChronicle(city) {
  const out = [];
  (city.plants || []).forEach((plant, k) => {
    const f = plant.facts || {};
    const name = pick2(plant, "title");
        if (f.founded != null) out.push({ year: f.founded, text: t("{} founded", [name]), plant: k });
    if (plant.predecessor) out.push({ year: f.founded, text: t("{}: a predecessor company's works", [name]), plant: k });
    else if (plant.since != null && plant.since !== f.founded) out.push({ year: plant.since, text: t("{} joins the Group", [name]), plant: k });
    if (plant.closed_unknown) out.push({ year: null, text: t("{} closed (year not published)", [name]), plant: k });
    else if (f.closed != null) out.push({ year: f.closed, text: f.closure_en ? `${name}: ${pick2(f, "closure")}` : t("{} closed", [name]), plant: k });
    if (f.sold != null) out.push({ year: f.sold, text: t("{} sold", [name]), plant: k });
  });
  return out.sort((a, b) => (a.year ?? 1e4) - (b.year ?? 1e4));
}

// Only http(s) addresses become links (the data is curated, but a link builder does not trust a string).
export const safeUrl = (u) => (/^https?:\/\//i.test(String(u ?? "")) ? String(u) : null);

/** What a source link is called: the host it leads to ("de.wikipedia.org"), numbered when a list holds the same host
 *  twice; the full address is its title. A reader and a screen reader hear where a link goes, not "source 1". */
function sourceLinksOf(urls, cls, n) {
  const seen = new Map();
  return (urls || []).map(safeUrl).filter(Boolean).slice(0, n).map((u) => {
    let host = "";
    try { host = new URL(u).host.replace(/^www\./, ""); } catch { /* not a parsable address: the word below stands in */ }
    const count = (seen.get(host) || 0) + 1;
    seen.set(host, count);
    return `<span class="src-o">${originBadge(originOfUrls([u]), { size: 11 })}</span><a class="${cls}" href="${esc(u)}" target="_blank" rel="noopener" title="${esc(u)}">${esc(host ? (count > 1 ? `${host} (${count})` : host) : t("source {}", [count]))}</a>`;
  }).join("");
}

/** Up to `n` source links of a list of addresses (http(s) only). */
export const srcLinks = (urls, cls = "p-src", n = 3) => sourceLinksOf(urls, cls, n);

/** Links to a plant's sources. */
export const sourceLinks = (urls, n = 3) => sourceLinksOf(urls, "p-src", n);
