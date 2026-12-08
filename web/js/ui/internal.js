// Internal figures of the Group (the import slot): rows from web/data/europe/internal.json (built from the git-ignored
// data/internal/*.csv, never deployed) and from a CSV loaded in the browser, which lives only in this tab.
// Columns: scope,id,year,metric,value,unit,note (data/internal_example/README.md). Shown with an "internal" mark beside
// the public figures and the model, never mixed into them.
//
//   loadInternal(app) → Promise<rows>      the file's rows plus any loaded in the tab
//   internalOf(scope, id) → rows           after loadInternal
//   loadCsvFile(file) → Promise<{rows, errors}>   parse a CSV the reader picked and add its rows to the tab's
//   onInternalChange(fn) → off              called when rows arrive
//   internalBadge()                         the mark
import { esc } from "../format.js";
import { t } from "../i18n.js";

let fileRows = [];
let tabRows = [];
let loaded = null;
const listeners = new Set();

export function loadInternal(app) {
  if (!loaded) loaded = app.loadData("internal").then((d) => { fileRows = d?.rows || []; return all(); }, () => all());
  return loaded;
}
const all = () => [...fileRows, ...tabRows];
export const internalOf = (scope, id) => all().filter((r) => r.scope === scope && r.id === id);
export const hasInternal = () => all().length > 0;
export function onInternalChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** One CSV line into cells: commas, double quotes around a cell, "" for a quote inside. */
function cells(line) {
  const out = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export function parseCsv(text, name = "upload") {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const head = cells(lines.shift() || "");
  const col = (k) => head.indexOf(k);
  const errors = [];
  for (const k of ["scope", "id", "year", "metric", "value"]) if (col(k) < 0) errors.push(t("Column “{}” is missing.", [k]));
  if (errors.length) return { rows: [], errors };
  const rows = [];
  lines.forEach((line, k) => {
    const c = cells(line);
    const value = Number(String(c[col("value")]).replace(",", "."));
    const scope = c[col("scope")];
    if (scope !== "factory" && scope !== "region") { errors.push(t("Line {}: scope must be factory or region.", [k + 2])); return; }
    if (!Number.isFinite(value)) { errors.push(t("Line {}: the value is not a number.", [k + 2])); return; }
    rows.push({ scope, id: c[col("id")], year: c[col("year")], metric: c[col("metric")], value, unit: col("unit") >= 0 ? c[col("unit")] : "", note: col("note") >= 0 ? c[col("note")] : "", file: name });
  });
  return { rows, errors };
}

export async function loadCsvFile(file) {
  const { rows, errors } = parseCsv(await file.text(), file.name);
  tabRows = [...tabRows, ...rows];
  listeners.forEach((fn) => { try { fn(all()); } catch (err) { console.error(err); } });
  return { rows, errors };
}

export const internalBadge = () => `<span class="int-mark" title="${esc(t("Internal figure of the Group: from your own files, not public, never deployed"))}">${esc(t("internal"))}</span>`;

/** A small table of internal rows (newest first), or "" when there are none. */
export function internalTable(rows) {
  if (!rows.length) return "";
  const sorted = [...rows].sort((a, b) => String(b.year).localeCompare(String(a.year)));
  return `<table class="src-pub int-table"><caption>${internalBadge()} ${esc(t("Internal figures"))}</caption><tbody>${sorted.map((r) => `<tr><td>${esc(r.year)}</td><td>${esc(r.metric.replace(/_/g, " "))}</td><td class="n">${esc(Number(r.value).toLocaleString(document.documentElement.lang === "de" ? "de-DE" : "en-US"))} ${esc(r.unit)}</td><td>${esc(r.note || r.file)}</td></tr>`).join("")}</tbody></table>`;
}
