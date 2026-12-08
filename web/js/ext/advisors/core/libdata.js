// The Library's data for the advisors and the Boardroom: the index and the dataset files (web/data/<scene>/library*), how a
// cell is written, and the rule that puts a row in a fiscal year. The files are the research files typed as they are
// (pipeline/build/library.py); nothing here corrects them.
import { esc } from "./util.js";
import { bi, isDe, nf } from "../../../i18n.js";
import { originBadge, originOfUrls } from "../../../ui/provenance.js";

const SCENE = new URLSearchParams(location.search).get("scene") || "europe";
const files = new Map(); // id → Promise<{id, columns, rows} | null>

/** The index: groups and the datasets with their titles, licences, columns, row counts and year rules. */
export const loadIndex = (app) => app.loadData("library");

/** One dataset's file, once per session; null when it cannot be read. */
export function loadDataset(id) {
  if (!/^[a-z0-9-]+$/.test(String(id))) return Promise.resolve(null);
  if (!files.has(id)) {
    files.set(id, fetch(`data/${SCENE}/library/${id}.json`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return files.get(id);
}

export const colLabel = (c) => bi(c, "label");

const PALETTE = ["#d9823b", "#4fa3e0", "#6e9a3c", "#c25b9a", "#e0b23a", "#3f9c82", "#9a7bc9", "#c46a4f"];
export const colorOf = (k) => PALETTE[k % PALETTE.length];

/** A cell as text in the interface language: numbers in its number format, a pair by language, null as nothing. */
export function cellText(col, v) {
  if (v == null) return "";
  if (col.type === "bi") return (isDe() ? v[1] || v[0] : v[0] || v[1]) || "";
  if (typeof v === "number") {
    if (col.type === "year") return String(v);
    return nf(v, Number.isInteger(v) ? 0 : v >= 100 ? 1 : 2);
  }
  return String(v);
}

/** What a column sorts by: the number, or the text in lower case; null sorts last. */
export function sortValue(col, v) {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (col.type === "bi") return cellText(col, v).toLowerCase();
  return String(v).toLowerCase();
}

const FIRST_URL = /https?:\/\/[^\s;,]+/g;
/** The addresses a cell holds (one, several, or none: a note). */
export const addresses = (v) => (typeof v === "string" ? v.match(FIRST_URL) || [] : []);
export function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}
/** A cell of addresses as links named by their host: "ec.europa.eu", "ec.europa.eu +2". */
export function linkHtml(v) {
  const urls = addresses(v);
  if (!urls.length) return esc(typeof v === "string" ? v : "");
  const more = urls.length > 1 ? ` +${urls.length - 1}` : "";
  return `${originBadge(originOfUrls(urls), { size: 11 })} <a href="${esc(urls[0])}" target="_blank" rel="noopener" title="${esc(urls.join("\n"))}">${esc(hostOf(urls[0]))}${more}</a>`;
}

/** The rows of the dataset as objects {i, cells} — the table's rows. */
export const toRows = (ds) => ds.rows.map((cells, i) => ({ i, cells }));

const yearOfCell = (v) => {
  if (typeof v === "number") return v;
  const m = /^(\d{4})/.exec(String(v ?? ""));
  return m ? +m[1] : null;
};

/**
 * Whether a row lies in the fiscal year that starts in `start` (1 March to the end of February; a calendar year y belongs
 * to the fiscal year that starts in it, a date to the fiscal year that contains it). rule = the index's `year`:
 * {column, kind: fy | year | date | span, to?}; cols = the dataset's columns; cells = one row.
 */
export function inYear(rule, cols, cells, start) {
  if (!rule) return true;
  const at = (key) => cells[cols.findIndex((c) => c.key === key)];
  const v = at(rule.column);
  if (v == null) return false;
  if (rule.kind === "fy" || rule.kind === "year") return yearOfCell(v) === start;
  if (rule.kind === "span") {
    const a = yearOfCell(v), b = yearOfCell(at(rule.to)) ?? a;
    return a != null && a <= start && start <= Math.max(a, b);
  }
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(String(v)); // a date: YYYY, YYYY-MM or YYYY-MM-DD
  if (!m) return false;
  const y = +m[1];
  return m[2] == null ? y === start : +m[2] >= 3 ? y === start : y === start + 1;
}

/** The fiscal year the map shows, as its start year (the latest when not time travelling). */
export const startYear = (app) => app.year ?? +(app.data.history?.years?.at(-1) || "0").split("/")[0];
